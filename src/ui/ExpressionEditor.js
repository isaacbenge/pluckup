import {controls,fields,baseline,stringed,atPosition,expressionPatch,levels,chordStrokes,pitchedMotions,describe} from '../music/expression.js';
import {previewPitch,INSTRUMENTS,pitchName} from '../music/definitions.js';
import {barIndex,barStart,atTick} from '../music/timeline.js';
import {safeText,labelFor} from '../music/workshop.js';
import {icon} from './icons.js';

const hints={
  double:'A single note gains a fifth. Write two simultaneous notes for a specific interval.',
  alternate:'The first attack goes down. Following attacks switch direction together on this staff.',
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
    scopes.set('note',['This note · '+pitchName(hit.midi),[hit]]);
  }
  if(chord.length>1)scopes.set('chord',['Whole chord · '+chord.length+' notes',chord]);
  scopes.set('staff',['From here on this staff',null]);
  const visible=fields.filter(k=>!controls[k].string||stringed(track.instrument));
  const bar=barIndex(timeline,tick);
  const beat=1+(tick-barStart(timeline,bar))/atTick(timeline,tick).beatTicks;
  dialogs.show('Dynamics & technique',`<form id="expressionForm" class="settings">
    <div class="exprOrigin">${safeText(labelFor(track,INSTRUMENTS))} · Bar ${bar+1} · Beat ${+beat.toFixed(3)}</div>
    <label>Apply to<select name="scope">${[...scopes].map(([key,[label]])=>`<option value="${key}">${label}</option>`).join('')}</select></label>
    <p id="scopeHint"></p>
    <div id="quickDynamics" aria-label="Dynamic shortcuts">${Object.keys(levels).map(k=>`<button type="button" data-intensity="${k}">${k}</button>`).join('')}</div>
    <div class="expressionGrid">${visible.map(k=>`<label>${controls[k].label}<select name="${k}"></select></label>`).join('')}</div>
    <p id="soundHint" aria-live="polite"></p>
    <div class="exprActions">
      <button type="button" id="removeExpression">Clear</button>
      <button type="button" id="resetExpression">End here</button>
      <button type="button" class="outlined" id="hearExpression">${icon('play',14)}Preview</button>
      <button class="accent" id="applyExpression">Apply</button>
    </div></form>`);
  const $=q=>body.querySelector(q);
  const form=$('form'),inputs=form.elements;
  if(!hit?.midi)inputs.scope.value='staff';
  let targets,patch,inherited,original;
  const values=()=>({...inherited,...expressionPatch(original,patch)});
  function sync(){
    const v=values();
    for(const b of body.querySelectorAll('[data-intensity]')) {
      const chosen=v.dynamic===b.dataset.intensity&&inputs.dynamic.value!=='mixed';
      b.setAttribute('aria-pressed',String(chosen));
    }
    if(inputs.interval)inputs.interval.disabled=!pitchedMotions.includes(v.motion);
    const needsChord=chordStrokes.includes(v.stroke)&&v.stroke!=='double';
    const msg=needsChord?'Use simultaneous notes for this stroke. Down goes low to high, up goes high to low.':
      hints[v.motion]||hints[v.stroke]||hints[v.touch]||'';
    $('#soundHint').textContent=msg||('Preview · '+describe(v,true));
    $('#applyExpression').disabled=!Object.keys(patch).length;
  }
  function load(){
    targets=scopes.get(inputs.scope.value)[1];
    inherited=atPosition(marks,(targets?targets[0].start:tick-1));
    original=targets?targets[0].expression:mark?.values??{};
    patch={};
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
    if(value==='mixed')delete patch[k];else patch[k]=value||null;
    if(k==='stroke'&&chordStrokes.includes(value)&&inputs.scope.value==='note'&&chord.length>1){
      const saved=patch;
      inputs.scope.value='chord';load();patch=saved;
      for(const [key,v] of Object.entries(patch))inputs[key].value=v??'';
    }
    sync();
  };
  for(const b of body.querySelectorAll('[data-intensity]'))b.onclick=()=>{
    inputs.dynamic.value=b.dataset.intensity;inputs.dynamic.onchange();
  };
  const apply=changes=>{
    api.express(tick,targets?new Set(targets.map(e=>e.id)):null,changes);
    dialog.close();
  };
  $('#removeExpression').onclick=()=>apply(null);
  $('#resetExpression').onclick=()=>apply(baseline);
  $('#hearExpression').onclick=()=>{
    const v=values();
    const pitch=hit?.midi??chord[0]?.midi??previewPitch(track);
    const group=targets?targets.filter(e=>e.start===targets[0].start):chord;
    const pitches=group.length?group.map(e=>e.midi):[pitch];
    if(!group.length&&chordStrokes.includes(v.stroke)&&v.stroke!=='double')pitches.push(pitch+4,pitch+7);
    api.preview(pitches,v,hit?.pad);
  };
  form.onsubmit=e=>{e.preventDefault();if(!$('#applyExpression').disabled)apply(patch);};
  load();
}
