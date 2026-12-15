import {PPQ,METERS,TEMPO,staffStep,stepMidi} from './definitions.js';

const major=['C♭','G♭','D♭','A♭','E♭','B♭','F','C','G','D','A','E','B','F♯','C♯'];
const minor=['A♭','E♭','B♭','F','C','G','D','A','E','B','F♯','C♯','G♯','D♯','A♯'];
export const KEYS=[major,minor].flatMap((names,i)=>names.map((name,index)=>({
  id:name+(i?'m':''),label:name+(i?' minor':' major'),fifths:index-7,minor:!!i,
})));
export const keyInfo=id=>KEYS.find(key=>key.id===id);
export const meterName=meter=>typeof meter==='number'?meter+'/4':meter;
export const fields=['key','meter','bpm'];
export const initialSettings={key:'C',meter:4,bpm:108};
export const GRID=PPQ/16;
export function signatureSteps(key) {
  const count=keyInfo(key).fifths;
  return (count>0?[3,0,4,1,5,2,6]:[6,2,5,1,4,0,3]).slice(0,Math.abs(count));
}
export function adjustment(key,step) {
  return signatureSteps(key).includes(step%7)?Math.sign(keyInfo(key).fifths):0;
}
// Keep the MIDI pitch fixed while choosing the spelling implied by the key.
export function spell(midi,key,flat) {
  const base=staffStep(midi);
  for(const step of [base,base+1,base-1]) {
    if(stepMidi(step)+adjustment(key,step)===midi) return {step,accidental:null};
  }
  const step=staffStep(midi,flat||keyInfo(key).fifths<0);
  return {step,accidental:midi-stepMidi(step)};
}
function valid(settings) {
  const {bpm,key,meter}=settings;
  if(!keyInfo(key)||!METERS.includes(meter)||!Number.isInteger(bpm)||bpm<TEMPO[0]||bpm>TEMPO[1])
    throw new Error('Invalid key, time signature or tempo');
}
function section(bar,tick,seconds,{key,meter,bpm}) {
  valid({key,meter,bpm});
  const [beats,unit]=meterName(meter).split('/').map(Number);
  const beatTicks=PPQ*4/unit;
  return {bar,tick,seconds,key,meter,bpm,beats,unit,beatTicks,barTicks:beats*beatTicks,secondsPerTick:60/(PPQ*bpm)};
}

// Only explicit changes are saved. Derived spans are serializable and shared
// by the view, worker, renderer and export pipeline. Bar numbers are zero based.
export function timeline(song) {
  const list=[];
  let base={key:song.key,meter:song.meter,bpm:song.bpm};
  valid(base);
  const add=(bar,values)=>{
    const last=list.at(-1);
    const ticks=last?(bar-last.bar)*last.barTicks:0;
    list.push(section(bar,last?last.tick+ticks:0,last?last.seconds+ticks*last.secondsPerTick:0,values));
  };
  if(!Array.isArray(song.changes)) throw new Error('Invalid bar settings');
  if(song.changes[0]?.bar!==0) add(0,base);
  for(const [i,change] of song.changes.entries()) {
    const {bar,local,...values}=change;
    if(!Number.isSafeInteger(bar)||bar<0||bar>=song.bars||(i&&bar<=song.changes[i-1].bar)||
      (bar===0&&Object.keys(values).length)||(!local&&!Object.keys(values).length)||
      Object.keys(values).some(k=>!fields.includes(k))) throw new Error('Invalid bar change');
    base={...base,...values};
    valid(base);
    if(local!==undefined) {
      if(!local||typeof local!=='object'||!Object.keys(local).length||Object.keys(local).some(k=>!fields.includes(k)))
        throw new Error('Invalid single bar change');
      add(bar,{...base,...local});
      // Derive the return to the underlying settings. This also works when
      // the last bar is extended or a preceding tempo is edited later.
      if(song.changes[i+1]?.bar!==bar+1) add(bar+1,base);
    } else add(bar,base);
  }
  return list;
}
function find(list,field,value) {
  let lo=0,hi=list.length;
  while(lo+1<hi) {
    const mid=(lo+hi)>>>1;
    if(list[mid][field]<=value) lo=mid;else hi=mid;
  }
  return list[lo];
}
export const atTick=(list,tick)=>find(list,'tick',tick);
export const atBar=(list,bar)=>find(list,'bar',bar);
export function barStart(list,bar) {
  const s=atBar(list,bar);
  return s.tick+(bar-s.bar)*s.barTicks;
}
export function barIndex(list,tick) {
  const s=atTick(list,tick);
  return s.bar+Math.floor((tick-s.tick)/s.barTicks);
}
export function secondsAt(list,tick) {
  const s=atTick(list,tick);
  return s.seconds+(tick-s.tick)*s.secondsPerTick;
}
export function tickAt(list,seconds) {
  const s=find(list,'seconds',seconds);
  return s.tick+(seconds-s.seconds)/s.secondsPerTick;
}
export function visibleBars(list,first,last) {
  const bars=[];
  for(let bar=barIndex(list,first);barStart(list,bar)<last;bar++) {
    const start=barStart(list,bar);
    bars.push({bar,start,end:barStart(list,bar+1),settings:atBar(list,bar)});
  }
  return bars;
}
export function editSettings(song,bar,patch,only=false) {
  if(!Number.isInteger(bar)||bar<0||bar>=song.bars) throw new Error('Unknown bar');
  const result={...song,changes:song.changes.filter(c=>c.bar!==bar)};
  const row=structuredClone(song.changes.find(c=>c.bar===bar)??{bar});
  for(const [field,v] of Object.entries(patch)) {
    if(!fields.includes(field)) throw new Error('Unknown setting');
    if(only&&v!=null) {
      row.local??={};
      row.local[field]=v;
    } else {
      if(row.local) delete row.local[field];
      if(v==null) delete row[field];
      else if(bar===0) result[field]=v;
      else row[field]=v;
    }
  }
  if(row.local&&!Object.keys(row.local).length) delete row.local;
  if(Object.keys(row).length>1) {
    result.changes.push(row);
    result.changes.sort((a,b)=>a.bar-b.bar);
  }
  return result;
}
