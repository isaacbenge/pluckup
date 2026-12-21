import {Fourier} from './Fourier.js';

// A güiro can excite one strong resonance at every tooth. The regular
// millisecond-scale impacts and the quiet tail distinguish it from a bell.
export function scrapeGroups(sound){
  const levels=[];
  // Measure two milliseconds every millisecond, independently of the
  // much slower envelope used to distinguish whole notes.
  for(let start=0;start+96<=sound.length;start+=48){
    let power=0;
    for(let j=start;j<start+96;j++)power+=sound[j]*sound[j];
    levels.push(Math.sqrt(power/96));
  }
  const peak=Math.max(...levels),hits=[];
  for(let i=1;i<levels.length-1;i++){
    const v=levels[i];
    if(v<peak*.16||v<Math.max(...levels.slice(Math.max(0,i-5),i+6)))continue;
    const valley=Math.max(Math.min(...levels.slice(Math.max(0,i-9),i+1)),Math.min(...levels.slice(i,i+10)));
    if(v>2*valley)hits.push(i);
  }
  const groups=[];
  for(let i=0;i+3<hits.length;i++){
    const run=[hits[i]];
    let previous=0;
    for(const t of hits.slice(i+1)){
      const gap=t-run.at(-1);
      if(gap<8||gap>35||previous&&(gap<previous*.55||gap>previous*1.8))break;
      previous=gap;run.push(t);
    }
    if(run.length<4)continue;
    const first=run[0],last=run.at(-1);
    // A single strong block strike can leave a train of much weaker
    // rebounds. Look for another substantial contact within the run.
    if(!run.slice(1).some(t=>levels[t]>=.5*levels[first]))continue;
    // Require a bounded stroke, not an arbitrary slice of a beating tone.
    const quiet=[...levels.slice(Math.max(0,first-69),Math.max(0,first-34)),...levels.slice(last+35,last+70)];
    if(quiet.length<12||quiet.reduce((s,x)=>s+x,0)/quiet.length>peak*.09)continue;
    const fft=new Fourier(512);
    const bands=run.map(t=>{
      fft.analyze(sound,t*48-208);
      let top=0,bin=0,energy=0;
      for(let k=1;k<210;k++){
        const value=fft.magnitude(k);
        energy+=value*value;
        if(value>top){bin=k;top=value;}
      }
      return bin>=4&&top*top>energy*.15?bin:0;
    });
    // Wood rings in the same band on successive contacts. Reject isolated
    // clicks, irregular droplets and unpitched, broadband rubbing.
    const center=bands.slice().sort((a,b)=>a-b)[bands.length>>1];
    if(!center||bands.filter(b=>Math.abs(b-center)<=Math.max(1,center*.12)).length<.75*run.length)continue;
    groups.push(run.map(t=>[t,Math.round(1000*levels[t]/peak)]));
    i+=run.length-1;
  }
  if(!groups.length)return groups;
  // A short flurry in a much longer sustained note is insufficient.
  const total=levels.reduce((s,v)=>s+v*v,0);
  const covered=new Uint8Array(levels.length);
  for(const run of groups)covered.fill(1,Math.max(0,run[0][0]-10),run.at(-1)[0]+25);
  const energy=levels.reduce((s,v,i)=>s+covered[i]*v*v,0);
  return energy>total*.55?groups:[];
}

// A tooth briefly drives all the resonances. One envelope is shared by
// the oscillators and costs the same for a grace note or a long tie.
export function exciteRidges(tones,hits,voice,speed,texture,click,detail){
  const first=hits[0][0];
  const skip=voice?.gate<.15?Math.max(0,first-5):0;
  const position=t=>Math.max(0,first-skip+(t-first)/speed);
  const last=position(hits.at(-1)[0]);
  const shape=new Float32Array(Math.ceil(last)+56);
  const loss=.115+.13*texture;
  for(const [ms,level] of hits){
    const at=Math.round(position(ms));
    for(let i=-2;i<50;i++){
      if(at+i<0)continue;
      const energy=level*.001*(i<0?1+i/3:Math.exp(-loss*i));
      shape[at+i]=Math.max(shape[at+i],energy);
    }
  }
  // Continue a held stroke at the final contact spacing. Repeat only the
  // force pattern. The sine phases keep running across every contact.
  const period=Math.max(7,Math.round((hits.at(-1)[0]-hits.at(-2)[0])/speed));
  const repeat=voice?.follow&&voice.gate*1000>last+55;
  const ring={ridges:shape,period,repeat,last:Math.round(last),loss,boost:.5+click/100};
  for(const t of tones){
    if(t.detail){t.detail.skip=skip*48;continue;}
    t.decay=0;t.ring=ring;
    if(detail)t.gain*=1+detail*.22;
  }
}

export function ridgeGain(r,seconds){
  const ms=seconds*1000,i=Math.floor(ms);
  if(r.repeat&&ms>=r.last){
    const age=ms-r.last,k=age%r.period;
    const attack=Math.max(0,1-(r.period-k)/3);
    const v=Math.max(Math.exp(-r.loss*k),attack);
    const blend=Math.min(1,age/r.period);
    return v*((1-blend)*r.ridges[r.last]+blend*.68)*r.boost;
  }
  if(i>=r.ridges.length-1)return 0;
  return (r.ridges[i]+(ms-i)*(r.ridges[i+1]-r.ridges[i]))*r.boost;
}
