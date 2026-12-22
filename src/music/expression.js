import {ensembleControls,playableControl} from './ensemble.js';
import {instrumentInfo,clamp} from './definitions.js';

// Each column latches independently. A note can override one or more
// columns, including an explicit return to normal within a marked passage.
export const levels={pppp:.10,ppp:.16,pp:.245,p:.36,mp:.49,mf:.65,f:.83,ff:1.015,fff:1.23,ffff:1.3};
export const controls={
  dynamic:{label:'Dynamic',items:{normal:['Written velocity','ord.'],...Object.fromEntries(Object.keys(levels).map(k=>[k,[k,k]])),
    niente:['Niente · silent','n'],sfz:['Sforzando','sfz'],fp:['Forte-piano','fp'],sfp:['Sforzando-piano','sfp']}},
  accent:{label:'Articulation',items:{
    normal:['Normal','ord.'],accent:['Accent','>'],marcato:['Marcato','^'],staccato:['Staccato','stacc.'],
    short:['Staccatissimo','stacciss.'],tenuto:['Tenuto','ten.'],ring:['Let ring','l.r.']}},
  touch:{label:'String sound',string:true,items:{
    normal:['Default string sound','ord.'],arco:['Arco · bow','arco'],pizzicato:['Pizzicato · pluck','pizz.'],light:['Light palm mute · warm','P.M. light'],chug:['Tight palm mute · chug','P.M.'],
    chunk:['Chunk · percussive chop','chuck'],dead:['Dead note','×'],choke:['Chord mute · quick stop','choke'],
    harmonic:['Natural harmonic · octave','harm.'],grazed:['Attempted harmonic · soft catch','(harm.)'],artificial:['Artificial harmonic · fifth above octave','A.H.'],
    pinch:['Pinch harmonic','P.H.'],snap:['Snap pizzicato','snap'],scrape:['Pick slide / scrape','scrape'],
    swelled:['Slow swell','swell'],ebow:['Sustained magnetic swell','E-bow'],bridge:['Pick near bridge','pont.'],
    neck:['Pick over neck','tasto'],behind:['Behind the nut','nut']}},
  stroke:{label:'Picking & chords',string:true,items:{
    normal:['Normal pick','ord.'],down:['Downpick','↓'],up:['Uppick','↑'],alternate:['Alternate picking','↓↑'],
    tremolo:['Tremolo picking','trem.'],rake:['Rake into note','rake ↑'],reverseRake:['Reverse rake','rake ↓'],double:['Double stop','2×'],
    strumDown:['Strum down','strum ↓'],strumUp:['Strum up','strum ↑'],sweepDown:['Sweep down','sweep ↓'],
    sweepUp:['Sweep up','sweep ↑'],arpeggio:['Arpeggiate','arp.']}},
  motion:{label:'Pitch & legato',string:true,items:{
    normal:['Steady','ord.'],bendUp:['Bend up','bend ↑'],bendDown:['Bend down · release','bend ↓'],
    bendReturn:['Bend and release','↗↘'],vibrato:['Vibrato · gentle','vib.'],wide:['Vibrato · wide shake','vib. +'],
    hammer:['Hammer-on','H'],pull:['Pull-off','P'],slideUp:['Slide up','gliss. ↑'],slideDown:['Slide down','gliss. ↓'],
    bottle:['Bottleneck glide','btl.'],trill:['Trill','tr']}},
  interval:{label:'Pitch distance',string:true,items:{
    '0.5':['Quarter tone','¼'],1:['Semitone','1 st'],2:['Whole tone','2 st'],3:['Minor third','3 st'],
    4:['Major third','4 st'],5:['Fourth','5 st'],7:['Fifth','7 st'],12:['Octave','8va']}},
  ...ensembleControls,
};
export const fields=Object.keys(controls);
export const baseline=Object.fromEntries(fields.map(k=>[k,k==='interval'?'2':'normal']));
export const chordStrokes=['strumDown','strumUp','sweepDown','sweepUp','arpeggio','double'];
export const pitchedMotions=['bendUp','bendDown','bendReturn','hammer','pull','slideUp','slideDown','bottle','trill'];
export const stringed=instrument=>instrumentInfo[instrument].family==='plucked';
export function usesBow(track,playing=baseline){
  if(!track.patch.resonance||!stringed(track.instrument))return false;
  if(playing.touch==='arco')return true;
  const bow=track.board?.family==='bow'||instrumentInfo[track.instrument].bowed;
  return !!bow&&['normal','bridge','neck','harmonic'].includes(playing.touch??'normal')&&
    ['normal','double'].includes(playing.stroke??'normal');
}
export function validateExpression(obj) {
  const validCurve=c=>c&&typeof c==='object'&&Object.keys(c).length===4&&['from','to'].every(k=>
    typeof c[k]==='string'&&Object.hasOwn(levels,c[k]))&&c.from!==c.to&&Number.isFinite(c.a)&&Number.isFinite(c.b)&&c.a>=0&&c.a<=c.b&&c.b<=1;
  if(!obj||typeof obj!=='object'||Array.isArray(obj)||Object.entries(obj).some(([k,v])=>
    k==='curve'?!validCurve(v):!fields.includes(k)||typeof v!=='string'||!Object.hasOwn(controls[k].items,v)))
    throw new TypeError('Invalid expression marking');
}
export function describe(values,long=false) {
  const keys=fields.filter(k=>values[k]!=null&&k!=='interval');
  const texts=keys.filter(k=>values[k]!=='normal').map(k=>controls[k].items[values[k]][long?0:1]);
  if(values.interval&&(!keys.length||pitchedMotions.includes(values.motion))) texts.push(controls.interval.items[values.interval][long?0:1]);
  return texts.join(' · ')||(keys.length?(long?'Normal':'ord.'):'');
}
export function atPosition(marks,tick) {
  const value={...baseline};
  for(const m of marks) { if(m.start>tick) break;Object.assign(value,m.values); }
  return value;
}
export function forFamily(values,family) {
  const expr={...baseline,...values};
  for(const k of fields) if(!playableControl(controls[k],family))expr[k]=baseline[k];
  return expr;
}
export function resolveRow(track,events,marks) {
  const current={...baseline};
  let index=0,alternate=0,lastStart=-1,catchAt=-1;
  const family=instrumentInfo[track.instrument].family;
  for(const e of events) {
    if(e.type!=='note') continue;
    while(index<marks.length&&marks[index].start<=e.start) {
      const m=marks[index++];
      if(m.values.pedal)catchAt=m.values.pedal==='sostenuto'?m.start:-1;
      if(m.values.stroke) {alternate=0;lastStart=-1;}
      Object.assign(current,m.values);
    }
    const expr=e.playing=forFamily({...current,...e.expression},family);
    // Sostenuto catches only the keys down at the pedal change.
    if(expr.pedal==='sostenuto'&&e.start!==catchAt&&!e.expression.pedal)expr.pedal='normal';
    if(expr.stroke==='alternate') {
      if(e.start!==lastStart) {alternate++;lastStart=e.start;}
      e.upstroke=alternate%2===0;
    }
  }
}

// Use a reproducible take per event. Changing the seed changes the performance,
// while seeking, repainting, playback and the export passes remain identical.
export function randomFor(id) {
  let state=2166136261;
  for(const ch of String(id)) state=Math.imul(state^ch.charCodeAt(0),16777619);
  return ()=>{
    state=(Math.imul(state,1664525)+1013904223)>>>0;
    return state/2147483648-1;
  };
}
export const humanAmount=t=>t.patch.resonance?(t.humanize??(stringed(t.instrument)||t.profile?.references?.takes.repeat?28:t.kit?16:0)):0;
export function expressionPatch(values,patch) {
  const result={...values};
  for(const [k,v] of Object.entries(patch)) {
    if(!fields.includes(k)) throw new Error('Unknown expression control');
    if(v===null) delete result[k];else result[k]=v;
  }
  validateExpression(result);
  return result;
}
export function touchVelocity(velocity,{dynamic,accent},variation=0) {
  const mult=dynamic==='niente'?0:levels[dynamic]??({sfz:1.23,fp:1.1,sfp:1.2}[dynamic]??1);
  return clamp(velocity*mult*(accent==='accent'?1.15:accent==='marcato'?1.2:1)*(1+variation),0,1.32);
}
