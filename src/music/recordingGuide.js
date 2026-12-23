import {MIDI,pitchName,frequency} from './definitions.js';
import {detectedNote,maxPitchNotes,scanFamilies,takeRoles} from './references.js';

const inRange=n=>n>=MIDI[0]&&n<=MIDI[1];
const styles={held:'Held',staccato:'Staccato',pizzicato:'Pizzicato',normal:'Note'};
const span=ns=>!ns.length?'None':ns.length===1?pitchName(ns[0]):pitchName(ns[0])+'–'+pitchName(ns.at(-1));

// Observations belong to the capture. The judgement also depends on today's
// mapping, selected family and neighbouring takes. Never save that judgement.
export function takeEvidence(fit,expected=detectedNote(fit)){
  const c=fit.capture;
  const cents=Math.round(1200*Math.log2(fit.rootHz/frequency(detectedNote(fit))))||0;
  const pitch=!fit.pitched?'Unclear':detectedNote(fit)!==expected?'Check key':
    Math.abs(cents)>=35?'Between keys':!c?'Unverified':c.context==='mixed'?'Overlap':
    c.frames<3?'Brief':c.matches<.75*c.frames?'Unsteady':'Clear';
  const attack=!c?'Unverified':c.clipped?'Clipping risk':c.context==='linked'?'Connected':
    c.chord?'From chord':c.separated?'Separated':c.context==='mixed'?'Overlap':c.lead<5?'At start':'Clear';
  const release=!c?'Unverified':c.context==='mixed'?'Estimated':c.quiet<20?
    (fit.ringOut?'Long decay':'At end'):c.fade<15?'Abrupt':'Captured';
  return {pitch,attack,release,cents};
}

function measurements({board,profile}){
  const refs=profile.references;
  const sustains=scanFamilies.includes(board.family);
  const rows=[{steps:0,fit:profile,role:'main'},
    ...Object.entries(refs?.takes??{}).map(([role,t])=>({...t,role})),
    ...refs?.keys??[],...refs?.styles??[]];
  const seen=new Set();
  return rows.map(({fit,role,steps,style})=>{
    const extra=role&&role!=='main'&&!takeRoles[role].direction;
    const midi=board.root+steps;
    const mode=extra?role:style??(sustains?fit.column?.short?'staccato':'held':'normal');
    const key=fit.frames?.data;
    const duplicate=!!key&&seen.has(key);
    if(key)seen.add(key);
    const quality=takeEvidence(fit,detectedNote(profile)+steps);
    const keyName=inRange(midi)?pitchName(midi):'outside keyboard';
    const label=mode==='normal'?keyName:(extra?takeRoles[role].label:styles[mode])+' '+keyName;
    const pair=fit.course?.cents;
    return {...quality,pair,steps,midi,role,mode,label,duplicate,primary:!style&&!extra,
      playable:inRange(midi)&&!extra&&!duplicate&&(!style||sustains&&(style!=='pizzicato'||board.family==='bow')),
      fit};
  });
}

// Leave one interior pitch out of a temporary comparison. Every approach
// to that key (including alternate articulations) must be absent from it.
function candidates(rows){
  const clean=rows.filter(r=>r.playable&&r.fit.frames&&r.pitch==='Clear'&&r.attack==='Clear');
  const choices=[];
  for(const r of clean){
    const neighbours=clean.filter(s=>s.mode===r.mode).sort((a,b)=>a.midi-b.midi);
    const i=neighbours.indexOf(r),below=neighbours[i-1],above=neighbours[i+1];
    if(!below||!above)continue;
    // A duplicate file or a manually remapped copy would leak the answer.
    if(rows.some(s=>s.steps!==r.steps&&(s.fit.frames?.data===r.fit.frames.data||
      detectedNote(s.fit)===detectedNote(r.fit))))continue;
    if(!r.steps&&!rows.some(s=>s.steps&&s.primary&&s.playable))continue;
    if(!r.steps&&rows.some(s=>s.steps&&!inRange(s.midi)))continue;
    choices.push({midi:r.midi,style:r.mode,lower:below.midi,upper:above.midi,label:r.label,
      complete:r.release==='Captured'});
  }
  return choices.sort((a,b)=>Number(b.complete)-Number(a.complete)||
    (b.upper-b.lower)-(a.upper-a.lower)||a.midi-b.midi);
}

function advice(board,rows,keys,sustains,fixed){
  const name=n=>pitchName(n);
  const main=rows[0],primary=sustains?'held':'normal';
  const phrase=n=>sustains?'Hold '+name(n)+' for 1–2 seconds and let it fade into silence.':
    'Record '+name(n)+' on its own and let it ring out.';
  const add=n=>({text:phrase(n),midi:n,role:n<board.root?'low':'high'});
  const clip=rows.find(r=>r.attack==='Clipping risk');
  if(clip)return {text:'Record '+clip.label+' again at a lower input level. The signal reached the recording limit.',role:clip.role};
  if(main.attack==='At start'||main.attack==='Connected')return {
    text:'Leave a short pause before '+main.label+' to capture the very start of the note.',role:'main'};
  if(fixed||!main.fit.pitched&&!sustains&&board.family!=='pluck'){
    if(main.release!=='Captured')return {text:'Record one isolated sound. Leave quiet space before and after it.',role:'main'};
    if(!rows.some(r=>r.role==='repeat'))return {text:'Repeat the same sound at normal strength to vary repeated hits.',role:'repeat'};
    return {text:'Try a softer version of the same sound.',role:'soft'};
  }
  if(sustains&&!keys.length)return {text:phrase(board.root)+' Only short attacks are mapped.',role:'main'};
  // Look at sparse registers separately. Four different staccatos give
  // no evidence for the sustain in those registers.
  if(sustains){
    const missing=rows.filter(r=>r.playable&&r.mode!==primary&&!keys.includes(r.midi))
      .sort((a,b)=>Math.min(...keys.map(k=>Math.abs(k-b.midi)))-Math.min(...keys.map(k=>Math.abs(k-a.midi))))[0];
    if(missing)return add(missing.midi);
  }
  if(main.attack==='From chord')return {text:phrase(board.root)+' A solo note gives the Workshop a clearer attack.',role:'main'};
  if(main.attack==='Overlap')return {text:phrase(board.root)+' The notes overlap in this take.',role:'main'};
  const bad=rows.find(r=>r.duplicate||r.pitch==='Check key'||r.pitch==='Between keys');
  if(bad)return {text:bad.duplicate?'Replace the duplicate '+bad.label+' with a fresh recording.':
    'Check the pitch of '+bad.label+' against the original. Record it again if the key is wrong.',role:bad.role};
  const gap=keys.slice(1).map((hi,i)=>({lo:keys[i],width:hi-keys[i]})).sort((a,b)=>b.width-a.width)[0];
  if(gap?.width>=7)return add(gap.lo+Math.floor(gap.width/2));
  const issue=rows.find(r=>r.playable&&r.mode===primary&&['At end','Abrupt','Long decay'].includes(r.release));
  if(issue)return {text:phrase(issue.midi)+' Keep the fade inside the trim.',role:issue.role,
    replace:!issue.role,midi:issue.midi};
  if(keys.length<=2||keys.at(-1)-keys[0]<12){
    const target=[board.root-7,board.root+7,board.root-12,board.root+12].filter(n=>inRange(n)&&!keys.includes(n));
    const outside=target.find(n=>n<keys[0]&&!rows.some(r=>r.role==='low')||
      n>keys.at(-1)&&!rows.some(r=>r.role==='high'));
    if(target.length)return add(outside??target[0]);
  }
  if(sustains&&!rows.some(r=>r.mode==='staccato'))
    return {text:'Include a short '+name(board.root)+' alongside the held notes in the next scan.'};
  if(!rows.some(r=>r.role==='soft'))return {text:'Play '+name(board.root)+' softly to capture the quieter attack.',role:'soft'};
  if(!rows.some(r=>r.role==='hard'))return {text:'Play '+name(board.root)+' firmly to capture a louder attack.',role:'hard'};
  return {text:'Check a separate performance near '+name(board.root)+' at the same microphone distance.'};
}

export function comparisonTake(data,choice){
  const rows=measurements(data);
  if(data.board.unpitched||!candidates(rows).some(c=>c.midi===choice.midi&&c.style===choice.style))
    throw Error('Choose an interior note with clear recordings on each side.');
  const {references,...fit}=rows.find(r=>r.midi===choice.midi&&r.mode===choice.style).fit;
  return fit;
}

export function recordingGuide(data,drum=false){
  const {board}=data;
  const rows=measurements(data);
  const fixed=board.unpitched||drum;
  const sustains=scanFamilies.includes(board.family);
  const group=mode=>rows.filter(r=>r.playable&&r.mode===mode).map(r=>r.midi).sort((a,b)=>a-b);
  const keys=group(sustains?'held':'normal');
  const ranges=(sustains?['held','staccato','pizzicato']:['normal']).map(mode=>({mode,keys:group(mode)}))
    .filter(r=>r.keys.length);
  const summary=(field,ok)=>{
    const count=rows.filter(r=>r[field]===ok).length;
    if(rows.every(r=>r[field]==='Unverified'))return 'Unverified';
    return rows.length===1?rows[0][field]:count===0&&rows.every(r=>r[field]===rows[0][field])?
      rows[0][field]:count+' / '+rows.length+' '+ok.toLowerCase();
  };
  const uncertain=rows.filter(r=>r.playable&&r.mode===(sustains?'held':'normal')&&r.pitch!=='Clear');
  const widest=Math.max(0,...keys.slice(1).map((key,i)=>key-keys[i]));
  const coverage=fixed?'One sound':!keys.length?'No held notes':
    keys.length===1?(sustains?'Held ':'Only ')+span(keys):
    uncertain.length===keys.length?'Check '+span(keys):
    widest>=7?'Sparse '+span(keys):
    keys.at(-1)-keys[0]<12?'Narrow '+span(keys):span(keys);
  const detail=fixed?'All keys trigger the same sound.':!keys.length?'Sustain is estimated from short notes.':
    keys.length===1?'Other registers are estimated from one '+(sustains?'held ':'')+'note.':
    'Largest gap between '+(sustains?'held ':'')+'notes is '+widest+' semitone'+(widest===1?'':'s')+
    '. Notes beyond this range are estimated.';
  const stats=[
    ['Pitch',fixed?'Fixed':summary('pitch','Clear')],
    ['Attack',summary('attack','Clear')],
    ['Natural release',summary('release','Captured')],
    ['Register coverage',coverage]
  ];
  const next=advice(board,rows,keys,sustains,fixed);
  const occupied=next.role&&rows.some(r=>r.role===next.role&&r.primary);
  if(!fixed&&(sustains||board.family==='pluck')&&next.midi!=null&&
    (next.replace||occupied&&!keys.includes(next.midi)&&rows.filter(r=>r.primary||r.mode==='pizzicato'||r.mode==='staccato').length<maxPitchNotes&&
    (data.profile.references?.keys?.length??0)<maxPitchNotes-3))next.map=true;
  const tests=fixed?[]:candidates(rows);
  return {stats,ranges,detail,tests,next,rows:rows.map(({fit,...r})=>r)};
}
