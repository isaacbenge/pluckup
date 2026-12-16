import {duration,PPQ,MIDI,clamp} from './definitions.js';

// The written value remains independent of the sounding duration. Round
// adjacent boundaries, so even seven or nine 64ths close on the exact tick.
export const tuplets=['','','Duplet','Triplet','Quadruplet','Quintuplet','Sextuplet','Septuplet','Octuplet','Nonuplet'];
export const defaultSpace=[0,0,3,2,3,4,4,4,6,8];
export const graceSteps=[-12,-7,-5,-4,-3,-2,-1,1,2,3,4,5,7,12];
export function checkRhythm(e){
  const {tuplet:t,dots=0,slot=0,grace=0,link}=e;
  if(![0,1,2].includes(dots)||!Number.isInteger(slot)||slot<0||
      (t==null?slot!==0:(!Number.isInteger(t.count)||t.count<2||t.count>16||
        !Number.isInteger(t.space)||t.space<1||t.space>16||slot>=t.count||Object.keys(t).length!==2)))
    throw new TypeError('Invalid dotted value or tuplet');
  if((grace!==0&&!graceSteps.includes(grace))||(link!=null&&!['tie','slur'].includes(link))||
    (e.type!=='note'&&(grace||link)))throw new TypeError('Invalid note ornament or connection');
}
export const writtenTicks=e=>duration(e.duration).ticks*[1,1.5,1.75][e.dots??0];
const spacing=e=>writtenTicks(e)*(e.tuplet?e.tuplet.space/e.tuplet.count:1);
export function noteTicks(e){
  const step=spacing(e),i=e.slot??0;
  return Math.round(step*(i+1))-Math.round(step*i);
}
export function rhythmAt(pattern,start,origin=0){
  const {duration,dots=0,tuplet=null}=pattern;
  const data={duration,dots,tuplet};
  if(tuplet)data.slot=Math.round((start-origin)/spacing(data))%tuplet.count;
  else data.slot=0;
  return data;
}
export function snapTime(tick,origin,pattern,beat=PPQ){
  const step=typeof pattern==='number'?Math.min(pattern,beat):pattern.tuplet?spacing(pattern):
    Math.min(duration(pattern.duration).ticks,PPQ,beat)/2**(pattern.dots||0);
  return origin+Math.round(Math.round((tick-origin)/step)*step);
}
export const gracePitch=e=>clamp(e.midi+e.grace,...MIDI);
export const ratioLabel=t=>t.count+':'+t.space;

// Connections follow adjacent notes on this staff. They have no external
// IDs to lose when moving a phrase or copying it to another staff.
export function connections(row){
  const links=new Map(),starts=new Map();
  for(const e of row)if(e.type==='note'){
    if(!starts.has(e.start))starts.set(e.start,[]);
    starts.get(e.start).push(e);
  }
  for(const e of row)if(e.link){
    const choices=starts.get(e.end);
    if(!choices)continue;
    const target=e.link==='tie'?choices.find(n=>n.midi===e.midi):
      choices.find(n=>n.staff===e.staff)??choices[0];
    if(target)links.set(e,target);
  }
  return links;
}
export function phraseEvents(events){
  if(!events.some(e=>e.link||e.grace))return events;
  const rows=new Map(),skip=new Set(),connected=new Set(),result=[];
  for(const e of events){
    if(!rows.has(e.trackId))rows.set(e.trackId,[]);
    rows.get(e.trackId).push(e);
  }
  const links=new Map();
  for(const row of rows.values())for(const [a,b] of connections(row))links.set(a,b);
  for(const e of events){
    if(skip.has(e))continue;
    let tail=e;
    while(tail.link==='tie'&&links.has(tail)){
      tail=links.get(tail);
      skip.add(tail);
    }
    const slur=tail.link==='slur'&&links.has(tail);
    if(slur)connected.add(links.get(tail));
    result.push({...e,end:tail.end,slur,connected:connected.has(e)});
  }
  return result;
}
