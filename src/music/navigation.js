import {barStart,secondsAt,tickAt,atTick} from './timeline.js';

export const signs={none:'None',segno:'Segno 𝄋',coda:'Coda 𝄌'};
export const jumps={none:'None',fine:'Fine',toCoda:'To Coda',dc:'D.C.',dcFine:'D.C. al Fine',
  dcCoda:'D.C. al Coda',ds:'D.S.',dsFine:'D.S. al Fine',dsCoda:'D.S. al Coda'};
export const endings=['None','1st ending · Prima volta','2nd ending · Seconda volta'];
export const symbol=m=>[m.left?'|:':'',m.ending?m.ending+'.':'',m.sign==='segno'?'Segno':m.sign==='coda'?'Coda':'',
  m.right?':|':'',m.jump&&m.jump!=='none'?jumps[m.jump]:''].filter(Boolean).join(' ');
export function editNavigation(song,bar,data){
  const navigation=(song.navigation??[]).filter(m=>m.bar!==bar);
  if(data&&symbol(data))navigation.push({...data,bar});
  return navigation.sort((a,b)=>a.bar-b.bar);
}
export function checkNavigation(song){
  const {navigation:list=[]}=song;
  if(!Array.isArray(list))throw Error('Invalid repeats');
  const used=new Set();
  for(const [i,m] of list.entries()){
    if(!m||!Number.isSafeInteger(m.bar)||m.bar<0||m.bar>=song.bars||(i&&m.bar<=list[i-1].bar)||
      Object.keys(m).some(k=>!['bar','left','right','ending','sign','jump'].includes(k))||
      ['left','right'].some(k=>k in m&&typeof m[k]!=='boolean')||
      ![0,1,2].includes(m.ending??0)||!Object.hasOwn(signs,m.sign??'none')||!Object.hasOwn(jumps,m.jump??'none')||
      typeof (m.jump??'none')!=='string'||typeof (m.sign??'none')!=='string'||!symbol(m))throw Error('Invalid repeat or jump');
    if(m.sign&&m.sign!=='none'){
      if(used.has(m.sign))throw Error('Only one '+signs[m.sign]+' destination is supported');
      used.add(m.sign);
    }
  }
}

// A route consists of uninterrupted spans of the written score. Walk
// control points only, even when a song has thousands of empty bars.
export function routeFor(song,map){
  const list=song.navigation??[],controls=new Map(list.map(m=>[m.bar,m]));
  const segno=list.find(m=>m.sign==='segno')?.bar,coda=list.find(m=>m.sign==='coda')?.bar;
  const hasReturn=list.some(m=>/^d[cs]/.test(m.jump));
  // A pair of voltas also implies the repeat at the end of the first.
  let first;
  for(const m of list){
    if(m.ending===1)first=m.bar;
    if(m.ending===2&&first!=null){
      const bar=m.bar-1;
      controls.set(bar,{...controls.get(bar),bar,right:true});
      first=undefined;
    }
    if(m.right)first=undefined;
  }
  const points=[...new Set([0,...controls.keys(),song.bars])].sort((a,b)=>a-b);
  const index=new Map(points.map((b,i)=>[b,i]));
  const stack=[],pairs=new Map(),skip=new Map();
  let implicit=0,volta;
  for(const b of points){
    const m=controls.get(b);
    if(m?.left)stack.push(b);
    if(m?.ending===1)volta=b;
    if(m?.right){
      const start=stack.pop()??implicit;
      pairs.set(b,start);
      if(volta!=null&&volta>=start)skip.set(volta,b);
      volta=undefined;implicit=b+1;
    }
  }
  const runs=[],replayed=new Set();
  let at=0,returned='',codaTaken=false,steps=0;
  function add(a,b){
    if(a>=b)return;
    const last=runs.at(-1);
    if(last?.end===a)last.end=b;
    else runs.push({start:a,end:b});
  }
  while(at<song.bars){
    if(++steps>Math.max(4096,points.length*32))throw Error('Too many nested repeats');
    const b=points[index.get(at)??lowerBound(points,at)],m=controls.get(b);
    add(at,b);
    if(b===song.bars)break;
    at=b+1;
    const close=skip.get(b);
    if(close!=null&&(returned||replayed.has(close))){at=close+1;continue;}
    add(b,at);
    if(!returned&&m?.right&&!replayed.has(b)){
      at=pairs.get(b);
      for(const end of replayed)if(end>=at&&end<b)replayed.delete(end);
      replayed.add(b);continue;
    }
    const jump=m?.jump;
    if(jump==='fine'&&(!hasReturn||returned.endsWith('Fine')))break;
    if(jump==='toCoda'&&returned.endsWith('Coda')&&!codaTaken&&coda!=null){
      at=coda;codaTaken=true;continue;
    }
    if(!returned&&/^d[cs]/.test(jump)){
      const target=jump.startsWith('ds')?segno:0;
      if(target!=null&&target<=b){returned=jump;at=target;}
    }
  }
  let seconds=0,tick=0;
  for(const r of runs){
    r.from=barStart(map,r.start);r.to=barStart(map,r.end);
    r.offset=tick-r.from;
    r.time=seconds;r.origin=secondsAt(map,r.from);
    seconds+=secondsAt(map,r.to)-r.origin;
    r.stop=seconds;tick+=r.to-r.from;
  }
  return runs;
}
function lowerBound(arr,target,key=x=>x){
  let lo=0,hi=arr.length;
  while(lo<hi){
    const i=(lo+hi)>>>1;
    if(key(arr[i])<target)lo=i+1;else hi=i;
  }
  return lo;
}
export const playbackLength=s=>s.route?.at(-1).stop??s.seconds;
export function writtenTick(s,time){
  if(!s.route)return tickAt(s.timeline,time);
  const r=s.route.find(r=>time<r.stop)??s.route.at(-1);
  return Math.min(r.to,tickAt(s.timeline,r.origin+Math.max(0,time-r.time)));
}
export function runTime(s,tick,pass=0){
  if(!s.route)return secondsAt(s.timeline,tick);
  let r;
  for(const run of s.route){
    if(tick<run.from||tick>=run.to)continue;
    r=run;
    if(pass--<=0)break;
  }
  return r?r.time+secondsAt(s.timeline,tick)-r.origin:s.route.at(-1).stop;
}

// A written tick can be heard several times. Keep the same visit when
// the score changes, even if a tempo edit shifts that visit in seconds.
export function passAt(s,elapsed,tick){
  if(!s?.route||elapsed==null)return 0;
  let pass=0;
  for(const r of s.route){
    if(elapsed<r.stop)break;
    if(tick>=r.from&&tick<r.to)pass++;
  }
  return pass;
}

// Expand just the written events and tempo boundaries for the audio path.
// IDs and instruments stay shared. Visual editing always uses written ticks.
export function performed(s){
  if(!s.route)return s;
  const events=[],timeline=[],markings=new Map();
  function project(source,dest,r){
    for(let i=lowerBound(source,r.from,e=>e.start);i<source.length&&source[i].start<r.to;i++){
      const e=source[i];
      const entry={...e,start:e.start+r.offset};
      if(e.end!=null){
        entry.end=Math.min(e.end,r.to)+r.offset;
        if(e.end>=r.to)entry.link=null;
      }
      dest.push(entry);
      if(dest.length>Math.max(500000,source.length*8))throw Error('Repeat expansion is too large');
    }
  }
  for(const r of s.route){
    const append=(v,tick)=>timeline.push({...v,tick:tick+r.offset,seconds:r.time+secondsAt(s.timeline,tick)-r.origin});
    append(atTick(s.timeline,r.from),r.from);
    for(const change of s.timeline)if(change.tick>r.from&&change.tick<r.to)append(change,change.tick);
    project(s.events,events,r);
    for(const [id,ms] of s.markings){
      if(!markings.has(id))markings.set(id,[]);
      project(ms,markings.get(id),r);
    }
  }
  return {events,timeline,markings,seconds:s.route.at(-1).stop};
}
