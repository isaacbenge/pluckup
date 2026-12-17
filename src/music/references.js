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
export const maxInstrumentBytes=768*1024;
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
  return Object.keys(takes).length?{...main,references:{version:1,takes}}:main;
}

// Re-estimate automatic intervals when the main selection changes. A
// non-default interval belongs to the user and stays attached to its role.
export function replaceMain(profile,fit){
  for(const [role,take] of Object.entries(profile.references?.takes??{})){
    const automatic=registerFor(profile,role,take.fit).steps===take.steps;
    fit=withTake(fit,role,take.fit,automatic?undefined:take.steps);
  }
  return fit;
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

export function recordingSpan(profile,detail){
  const span=p=>Math.max(p.duration,detail&&p.frames?p.frames.samples/48000:0);
  return Math.max(span(profile),...Object.values(profile.references?.takes??{}).map(t=>span(t.fit)));
}
