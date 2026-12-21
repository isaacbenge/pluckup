// The pick often excites a louder body mode than the string. Follow
// complete harmonic series across the decay, giving each frame a vote.
export function pluckPitch(windows){
  const decay=windows.slice(1,13);
  const floor=Math.max(0,...decay.map(w=>w.peaks[0]?.level??0))*.046;
  const rows=decay.map(w=>w.peaks.slice(0,18)).filter(p=>p.length&&p[0].level>floor);
  if(rows.length<2)return;
  const votes=[];
  for(const peaks of rows){
    const top=peaks[0].level;
    const mass=peaks.reduce((s,p)=>s+(p.level/top)**.72,0);
    let best;
    for(const peak of peaks.slice(0,6))for(let d=1;d<=8;d++){
      const f=peak.hz/d;
      if(f<27||f>3000)continue;
      let sum=0,weight=0,hz=0,fund=0;
      const orders=new Set();
      for(const p of peaks){
        const k=Math.round(p.hz/f);
        if(k<1||k>18||orders.has(k)||Math.abs(p.hz-k*f)>Math.max(3,p.hz*.018))continue;
        const w=(p.level/top)**.72;
        if(k===1)fund=w;
        orders.add(k);
        sum+=w;
        const a=w/k**.32;
        weight+=a;hz+=a*p.hz/k;
      }
      const score=(.42*sum+.58*weight)/mass+.065*fund;
      if(!best||score>best.score)best={score,hz:hz/weight,purity:sum/mass,count:orders.size,top};
    }
    if(best)votes.push(best);
  }
  let winner,rank=0;
  for(const {hz} of votes){
    const group=votes.filter(v=>Math.abs(v.hz/hz-1)<.027);
    const total=group.reduce((s,v)=>s+v.score*Math.sqrt(v.top),0);
    if(total<=rank)continue;
    rank=total;
    winner={hz:group.reduce((s,v)=>s+v.hz*v.score*Math.sqrt(v.top),0)/total,
      purity:group.reduce((s,v)=>s+v.purity,0)/votes.length,
      support:group.filter(v=>v.count>=3).length,frames:group.length};
  }
  return winner;
}
