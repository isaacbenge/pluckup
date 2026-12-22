import {defaultBoard} from './workshop.js';

// One optional example per playing condition. Intervals are relative to
// the main recording, so remapping a board never rewrites the measurements.
export const takeRoles={
  low:{label:'Low note',direction:-1,guide:'Play a lower note at normal strength.'},
  high:{label:'High note',direction:1,guide:'Play a higher note at normal strength.'},
  soft:{label:'Soft',dynamic:'p',guide:'Play the main note gently.'},
  hard:{label:'Aggressive',dynamic:'fff',guide:'Play the main note firmly, without clipping.'},
  mute:{label:'Muted',guide:'Dampen the main note with your hand or a mute.'},
  repeat:{label:'Second take',guide:'Repeat the main note at normal strength.'}
};
export const maxInstrumentBytes=3*1024*1024;
export const maxPitchNotes=24;
export const pluckDetail=96;
export const detectedNote=fit=>Math.round(69+12*Math.log2(fit.rootHz/440));
export const fittedSteps=(profile,fit)=>detectedNote(fit)-detectedNote(profile);
// A role tells us which side of the keyboard the example describes.
// Keep a useful timbre anchor even for a scrape or a missing fundamental.
// Pitch correction stays independent of the playable keyboard range.
export function registerFor(profile,role,fit){
  const direction=takeRoles[role].direction;
  if(!direction)return {steps:0};
  const distance=12*Math.log2(fit.rootHz/profile.rootHz);
  const steps=Math.round(distance);
  if(Math.sign(steps)===direction&&Math.abs(steps)<=87)
    return {steps,estimated:!fit.pitched||!profile.pitched};
  return {steps:direction*4,estimated:true,relative:true};
}
export const validInterval=(role,steps)=>Number.isInteger(steps)&&Math.abs(steps)<=87&&
  Math.sign(steps)===(takeRoles[role].direction??0);

export function withTake(profile,role,fit,steps) {
  if(steps==null&&fit&&Object.hasOwn(takeRoles,role))steps=registerFor(profile,role,fit).steps;
  if(!Object.hasOwn(takeRoles,role)||fit&&!validInterval(role,steps))
    throw Error('Check the note played in this recording.');
  const {references,...main}=profile;
  const takes={...references?.takes};
  if(fit)takes[role]={steps,fit};
  else delete takes[role];
  return withKeys(main,takes,references?.keys,references?.styles);
}

function withKeys(main,takes,keys=[],styles=[]){
  const occupied=new Set([0,...Object.values(takes).map(t=>t.steps)]);
  for(const {steps} of keys){
    if(!Number.isInteger(steps)||Math.abs(steps)>87||occupied.has(steps))
      throw Error('Each pitch needs a separate key. Check the mapped notes in Recordings.');
    occupied.add(steps);
  }
  if(!Object.keys(takes).length&&!keys.length&&!styles.length)return main;
  const references={version:1,takes};
  if(keys.length)references.keys=keys;
  if(styles.length)references.styles=styles;
  return {...main,references};
}

// Keep the main, low and high slots editable. Extra pitches fill the
// spaces in between. Two notes need only main and high.
export function pluckedBoard(name,notes) {
  if(!notes.length||notes.length>maxPitchNotes)throw Error('Choose 1 to '+maxPitchNotes+' different notes.');
  const sorted=notes.slice().sort((a,b)=>a.midi-b.midi);
  const middle=Math.floor((sorted.length-1)/2);
  const {midi:root,fit}=sorted[middle];
  const takes={},keys=[];
  for(const [i,note] of sorted.entries()){
    if(!Number.isInteger(note.midi)||note.midi<21||note.midi>108||i&&note.midi===sorted[i-1].midi)
      throw Error('Choose a different key for each recording.');
    if(i===middle)continue;
    const take={steps:note.midi-root,fit:note.fit};
    if(!i)takes.low=take;
    else if(i===sorted.length-1)takes.high=take;
    else keys.push(take);
  }
  return {format:'pluck-board-1',profile:withKeys(fit,takes,keys),
    board:{...defaultBoard(name,'pluck',root),detail:pluckDetail}};
}

// Sustains and detached attacks may occupy the same key. Keep the main
// register map independent of the articulation selected by the player.
export const scanFamilies=['wind','reed','brass','bow'];
export function scannedBoard(name,notes,family){
  if(family==='pluck')return pluckedBoard(name,notes);
  if(!scanFamilies.includes(family)||!notes.length||notes.length>maxPitchNotes)
    throw Error('Choose up to '+maxPitchNotes+' sounds and a family.');
  notes=notes.map(n=>{
    if(!Number.isInteger(n.midi)||n.midi<21||n.midi>108||
      !['held','staccato','pizzicato'].includes(n.style)||n.style==='pizzicato'&&family!=='bow')
      throw Error('Check the key and articulation of each note.');
    const fit=n.fit.column?{...n.fit,column:{...n.fit.column,short:n.style==='staccato'}}:n.fit;
    return {...n,fit};
  });
  const held=notes.filter(n=>n.style==='held');
  const primary=held.length?held:notes.filter(n=>n.style==='staccato');
  if(!primary.length)throw Error('Keep at least one held or short note.');
  const base=pluckedBoard(name,primary);
  const root=base.board.root;
  const extras=notes.filter(n=>!primary.includes(n)).map(n=>({steps:n.midi-root,style:n.style,fit:n.fit}));
  const {references,...main}=base.profile;
  return {format:base.format,board:{...defaultBoard(name,family,root),detail:96},
    profile:withKeys(main,references?.takes??{},references?.keys,extras)};
}

// Omit the entire key, not just the take under test. A temporary model
// needs a new root if the reference was the main recording.
export function withoutPitch(data,midi){
  const {board,profile}=data;
  const {references:r,...main}=profile;
  const step=midi-board.root;
  const keep=t=>t.steps!==step;
  const takes=Object.fromEntries(Object.entries(r.takes).filter(([,t])=>keep(t)));
  const keys=(r.keys??[]).filter(keep),styles=(r.styles??[]).filter(keep);
  if(step)return {...data,profile:withKeys(main,takes,keys,styles)};
  const remaining=[...Object.values(takes),...keys].map(t=>({...t,midi:t.steps+midi}));
  const base=pluckedBoard(board.name,remaining);
  const {references,...newMain}=base.profile;
  const {tracking,...settings}=board;
  const root=base.board.root;
  return {...data,board:{...settings,root},
    profile:withKeys(newMain,references?.takes??{},references?.keys,
      styles.map(t=>({...t,steps:t.steps+midi-root})))};
}

export function removeStyle(profile,index){
  const {references,...main}=profile;
  return withKeys(main,references.takes,references.keys,references.styles.filter((_,i)=>i!==index));
}

export function mappedNotes(profile,includeKeys=true){
  return [0,...Object.values(profile.references?.takes??{}).map(t=>t.steps),
    ...(includeKeys?profile.references?.keys??[]:[]).map(t=>t.steps)].sort((a,b)=>a-b).filter((v,i,list)=>!i||v!==list[i-1]);
}

export function setMappedPitch(profile,steps,fit,replace=false){
  const {references,...main}=profile;
  const keys=references?.keys??[];
  const index=keys.findIndex(t=>t.steps===steps);
  const count=mappedNotes(profile).length+(references?.styles?.length??0);
  if(replace!==(index>=0)||!steps||!Number.isInteger(steps)||Math.abs(steps)>87)
    throw Error('Select a different key in Recordings.');
  if(!replace&&(count>=maxPitchNotes||keys.length>=maxPitchNotes-3))
    throw Error('Remove another mapped note to make room.');
  const next=keys.slice();
  next[index<0?keys.length:index]={steps,fit};
  return withKeys(main,references?.takes??{},next.sort((a,b)=>a.steps-b.steps),references?.styles);
}

export function removeKey(profile,steps){
  const {references,...main}=profile;
  return withKeys(main,references.takes,(references.keys??[]).filter(t=>t.steps!==steps),references.styles);
}

// Re-estimate automatic intervals when the main selection changes. A
// non-default interval belongs to the user and stays attached to its role.
export function replaceMain(profile,fit){
  for(const [role,take] of Object.entries(profile.references?.takes??{})){
    const automatic=registerFor(profile,role,take.fit).steps===take.steps;
    fit=withTake(fit,role,take.fit,automatic?undefined:take.steps);
  }
  if(!profile.references?.keys&&!profile.references?.styles)return fit;
  const {references,...main}=fit;
  const shift=fittedSteps(fit,profile);
  const adjust=t=>({...t,steps:t.steps+shift});
  return withKeys(main,references?.takes??{},profile.references.keys?.map(adjust),profile.references.styles?.map(adjust));
}

export function takeExample(board,role,steps){
  const playing={};
  if(takeRoles[role].dynamic)playing.dynamic=takeRoles[role].dynamic;
  if(role==='repeat')playing.repeatMix=1;
  if(role==='mute'){
    if(board.family==='pluck')playing.touch='chug';
    else playing.accent='short';
  }
  return {midi:board.root+steps,playing};
}

export function recordingSpan(profile,detail,board,midi){
  const span=p=>Math.max(p.duration,detail&&p.ringOut?2.5+.25*(p.ringOut.levels.length-1):0,detail&&p.frames?p.frames.samples/48000:0);
  const sources=[{steps:0,fit:profile},...Object.values(profile.references?.takes??{}),...(profile.references?.keys??[])];
  if(board?.family==='pluck'&&Number.isFinite(midi)){
    const offset=board.unpitched?0:midi-board.root;
    const range=mappedNotes(profile);
    const lo=range.filter(n=>n<=offset).at(-1)??range[0];
    const hi=range.find(n=>n>=offset)??range.at(-1);
    return Math.max(...sources.filter(t=>t.steps===lo||t.steps===hi).map(t=>span(t.fit)));
  }
  return Math.max(...sources.map(t=>span(t.fit)));
}
