import {forFamily,controls,fields,baseline,atPosition,expressionPatch,levels,chordStrokes,pitchedMotions,describe} from '../music/expression.js';
import {playableControl,pieceFor} from '../music/ensemble.js';
import {instrumentInfo,previewPitch,builtins as INSTRUMENTS,pitchName} from '../music/definitions.js';
import {barIndex,barStart,atTick} from '../music/timeline.js';
import {safeText,labelFor} from '../music/workshop.js';
import {icon} from './icons.js';

const hints={
  double:'A single note gains a fifth. Write two simultaneous notes for a specific interval.',
  alternate:'The first attack goes down. Following attacks switch direction together on this staff.',
  reverseRake:'Three muted contacts from higher strings lead down into the written pitch.',
  rake:'Three muted contacts lead into the written pitch.',
  tremolo:'Repeats the pick about ten times per second.',
  hammer:'A softer note sounds above the written pitch inside its duration.',
  pull:'A softer note sounds below the written pitch inside its duration.',
  trill:'Alternates the written pitch with the upper interval.',
  bottle:'Starts below the written pitch and glides into it.',
  bendDown:'Starts at the written pitch and releases downward.',
  chunk:'A short, percussive chop with very little pitched sustain.',
  choke:'The chord speaks first, then all the strings stop.',
  harmonic:'Emphasizes the second partial and its multiples.',
  grazed:'A faint, short harmonic mixed with the fundamental.',
  pinch:'The fourth partial rings above a faint trace of the string.',
};
export function expressionEditor(dialogs,s,selected,tick,hit) {
  const {dialog,body,api}=dialogs;
  const {track,timeline}=s;
  const marks=s.markings.get(track.id);
  const mark=marks.find(m=>m.start===tick);
  const row=s.rows.get(track.id).filter(e=>e.type==='note');
  const chord=row.filter(e=>e.start===tick);
  const selection=row.filter(e=>selected.has(e.id));
  const scopes=new Map();
  if(hit?.midi){
    if(selection.length>1&&selected.has(hit.id))scopes.set('selection',['Selection · '+selection.length+' notes',selection]);
    scopes.set('note',['This note · '+(track.kit?pieceFor(hit.midi).label:pitchName(hit.midi)),[hit]]);
  }
  if(chord.length>1)scopes.set('chord',['Whole chord · '+chord.length+' notes',chord]);
  scopes.set('staff',['From here on this staff',null]);
  const family=instrumentInfo[track.instrument].family;
  const visible=fields.filter(k=>playableControl(controls[k],family));
  const choices=Object.keys(levels).map(k=>`<option>${k}</option>`).join('');
  const bar=barIndex(timeline,tick);
  const beat=1+(tick-barStart(timeline,bar))/atTick(timeline,tick).beatTicks;
  dialogs.show('Dynamics & technique',`<form id="expressionForm" class="settings">
    <div class="exprOrigin">${safeText(labelFor(track,INSTRUMENTS))} · Bar ${bar+1} · Beat ${+beat.toFixed(3)}</div>
    <label>Apply to<select name="scope">${[...scopes].map(([key,[label]])=>`<option value="${key}">${label}</option>`).join('')}</select></label>
    <p id="scopeHint"></p>
    <div id="quickDynamics" aria-label="Dynamic shortcuts">${Object.keys(levels).map(k=>`<button type="button" data-intensity="${k}">${k}</button>`).join('')}</div>
    <div id="hairpin">
      <button type="button" data-ramp="up" title="Crescendo" aria-label="Crescendo">&lt;</button>
      <button type="button" data-ramp="down" title="Diminuendo" aria-label="Diminuendo">&gt;</button>
      <select name="rise" aria-label="Starting dynamic">${choices}</select>
      <span>to</span><select name="finish" aria-label="Ending dynamic">${choices}</select>
      <button type="button" id="noRamp" title="Remove hairpin">Remove</button>
    </div>
    <div class="expressionGrid">${visible.map(k=>`<label>${controls[k].label}<select name="${k}"></select></label>`).join('')}</div>
    <p id="soundHint" aria-live="polite"></p>
    <div class="exprActions">
      <button type="button" id="removeExpression">Clear</button>
      <button type="button" id="resetExpression">End here</button>
      <button type="button" class="outlined" id="hearExpression">${icon('play',14)}Preview</button>
      <button type="button" data-apply class="accent" id="applyExpression">Apply</button>
    </div></form>`);
  const $=q=>body.querySelector(q);
  const form=$('form'),inputs=form.elements;
  if(!hit?.midi)inputs.scope.value='staff';
  let targets,patch,inherited,original,ramp;
  const direction=()=>levels[inputs.rise.value]<levels[inputs.finish.value]?'up':'down';
  const range=()=>ramp?{from:inputs.rise.value,to:inputs.finish.value}:ramp;
  const grouped=v=>chordStrokes.includes(v.stroke)&&v.stroke!=='double'||['rollUp','rollDown'].includes(v.keyAction);
  const values=()=>forFamily({...inherited,...expressionPatch(original,patch)},family);
  function sync(){
    const v=values();
    for(const b of body.querySelectorAll('[data-intensity]')) {
      const chosen=!(ramp||ramp===undefined&&original.curve)&&v.dynamic===b.dataset.intensity&&inputs.dynamic.value!=='mixed';
      b.setAttribute('aria-pressed',String(chosen));
    }
    if(inputs.interval)inputs.interval.disabled=!pitchedMotions.includes(v.motion);
    const example=grouped(v)&&(targets??chord).filter(e=>e.start===(targets?.[0]?.start??tick)).length<2;
    const hint=v.stroke.startsWith('sweep')?'Sweep releases each string before the next.':
      v.stroke.startsWith('strum')?'Strum lets all the strings ring together.':'Roll spreads the chord in pitch order.';
    const guidance=v.keyAction==='silent'?'Hold this key silently and play a second note while it is held to hear the resonance.':
      v.pedal==='sostenuto'?'On a staff, catches the chord sounding here and lets later notes release normally.':
      v.tonguing==='key'?'A short key or valve tap lets the tube ring briefly.':
      v.fluteTone==='jet'?'Try a low flute note. The jet rises and falls in one short burst, even on a held note.':
      v.fluteTone==='whistle'?'A soft, high whistle with a slight pitch drift. Hold the note to hear it settle.':
      v.fluteTone==='slap'?'A tongue ram closes the tube and sounds a major seventh below the written pitch.':
      v.fluteTone==='bisbigliando'||v.reedTone==='bisbigliando'?'Alternate fingerings change tone color around one pitch. Choose a trill under Ornament to alternate pitches.':
      v.reedTone==='air'?'Listen for the faint pitched resonance inside the air sound.':
      v.tonguing==='breath'?'Adjust Breath & attack in Instrument Settings to change the amount of air.':
      v.kitStroke==='choke'?'Stops the sound after a short attack. Closing the hi-hat also cuts off an open hat.':'';
    const msg=grouped(v)?hint+(example?' Preview uses a sample chord. Write simultaneous notes to hear this in the score.':''):
      guidance||hints[v.motion]||hints[v.stroke]||hints[v.touch]||'';
    const equal=ramp&&inputs.rise.value===inputs.finish.value;
    $('#hairpin').hidden=!targets;
    for(const b of body.querySelectorAll('[data-ramp]'))b.setAttribute('aria-pressed',String(!!(ramp||ramp===undefined&&original.curve)&&!equal&&direction()===b.dataset.ramp));
    $('#noRamp').disabled=!ramp&&!targets?.some(e=>e.expression.curve);
    $('#soundHint').textContent=equal?'Choose different start and end dynamics.':msg||(ramp?'Change the level across the selected notes. The next note follows its staff marking.':'Preview · '+describe(v,true));
    $('#applyExpression').disabled=!!equal||(!Object.keys(patch).length&&ramp===undefined);
  }
  function load(){
    targets=scopes.get(inputs.scope.value)[1];
    inherited=atPosition(marks,(targets?targets[0].start:tick-1));
    original=targets?targets[0].expression:mark?.values??{};
    patch={};
    ramp=undefined;
    const active=original.curve;
    inputs.rise.value=active?.from??'p';inputs.finish.value=active?.to??'f';
    // Preserve the original placement within a longer hairpin on unrelated edits.
    for(const k of visible){
      const {items}=controls[k];
      const mixed=targets?.some(e=>e.expression[k]!==original[k]);
      const different=targets?.some(e=>atPosition(marks,e.start)[k]!==inherited[k]);
      const from=different?'varies':items[inherited[k]][0];
      const el=inputs[k];
      el.innerHTML=(mixed?'<option value="mixed">Mixed · keep</option>':'')+
        `<option value="">Follow · ${from}</option>`+
        Object.entries(items).map(([key,[name]])=>`<option value="${key}">${name}</option>`).join('');
      el.value=mixed?'mixed':original[k]??'';
    }
    $('#scopeHint').textContent=targets?'Follow uses the staff marking at each note. Clear removes note overrides.':
      'Each setting lasts until changed. End here returns the staff to normal.';
    $('#removeExpression').hidden=targets?!targets.some(e=>Object.keys(e.expression).length):!mark;
    $('#removeExpression').textContent=targets?'Clear':'Remove mark';
    $('#resetExpression').hidden=!!targets;
    sync();
  }
  inputs.scope.onchange=load;
  for(const k of visible)inputs[k].onchange=()=>{
    const value=inputs[k].value;
    if(k==='dynamic')ramp=null;
    if(value==='mixed')delete patch[k];else patch[k]=value||null;
    if(((k==='stroke'&&chordStrokes.includes(value))||(k==='keyAction'&&value.startsWith('roll'))||(k==='touch'&&value==='choke'))&&inputs.scope.value==='note'&&chord.length>1){
      const saved=patch,prior=range();
      inputs.scope.value='chord';load();patch=saved;ramp=prior;
      if(prior){inputs.rise.value=prior.from;inputs.finish.value=prior.to;}
      for(const [key,v] of Object.entries(patch))inputs[key].value=v??'';
    }
    sync();
  };
  for(const b of body.querySelectorAll('[data-intensity]'))b.onclick=()=>{
    inputs.dynamic.value=b.dataset.intensity;inputs.dynamic.onchange();
  };
  for(const b of body.querySelectorAll('[data-ramp]'))b.onclick=()=>{
    if(inputs.rise.value===inputs.finish.value){inputs.rise.value='p';inputs.finish.value='f';}
    if(direction()!==b.dataset.ramp)[inputs.rise.value,inputs.finish.value]=[inputs.finish.value,inputs.rise.value];
    ramp=true;sync();
  };
  inputs.rise.onchange=inputs.finish.onchange=()=>{ramp=true;sync();};
  $('#noRamp').onclick=()=>{ramp=null;sync();};
  const apply=changes=>{
    api.express(tick,targets?new Set(targets.map(e=>e.id)):null,changes,targets&&changes?range():undefined);
    dialog.close();
  };
  $('#removeExpression').onclick=()=>apply(null);
  $('#resetExpression').onclick=()=>apply(Object.fromEntries(visible.map(k=>[k,baseline[k]])));
  $('#hearExpression').onclick=()=>{
    const v=values();
    const pitch=hit?.midi??chord[0]?.midi??previewPitch(track);
    const group=targets?targets.filter(e=>e.start===targets[0].start):chord;
    const pitches=group.length?group.map(e=>e.midi):[pitch];
    if(group.length<2&&grouped(v)){
      const base=Math.min(pitch,90);
      pitches.splice(0,1,base,base+4,base+7,base+12);
    }
    if(ramp)v.curve={...range(),a:0,b:1};
    if(ramp===null)delete v.curve;
    api.preview(pitches,v,hit?.pad);
  };
  dialogs.bindForm(form,()=>apply(patch));
  load();
}
