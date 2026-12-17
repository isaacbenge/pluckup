import {pitchName} from '../music/definitions.js';
import {safeText as esc} from '../music/workshop.js';
import {takeRoles} from '../music/references.js';
import {icon} from './icons.js';

const groups=[['Pitch','low','high'],['Touch','soft','hard','mute'],['Variation','repeat']];
const inRange=midi=>midi>=21&&midi<=108;
const noteAt=midi=>inRange(midi)?pitchName(midi):'Outside A0–C8';
export function takeNotes(role,root,selected){
  const direction=takeRoles[role].direction;
  const options=[];
  for(let n=root+direction;inRange(n);n+=direction)
    options.push(`<option value="${n-root}" ${selected===n-root?'selected':''}>${pitchName(n)} (${n>root?'+':''}${n-root})</option>`);
  return `<label class="takeInterval">Note played<select id="wsInterval">
    <option value="">Choose note</option>${options.join('')}</select></label>`;
}

function effect(role,b){
  if(takeRoles[role].direction)return b.unpitched?'Turn off Fixed pitch to play different notes.':
    'Helps distinguish overtones that follow the note from the sound of the body.';
  if(role==='mute')return b.family==='pluck'?'Shapes palm mutes, dead notes and quick stops.':'Use Staccatissimo on the score to play the muted sound.';
  if(role==='repeat')return 'Humanize varies repeated notes between the two performances.';
  return role==='soft'?'Shapes the attack and decay at quieter dynamics.':'Adds the character of a hard strike at louder dynamics.';
}

// Presentation only. Trimming reuses the Workshop worker and records a
// reference only when the user accepts the selection.
export function showReferences(view,selected){
  view.api.stopPreview();
  const {profile,board}=view.data;
  const takes=profile.references?.takes??{};
  const available=key=>inRange(board.root+(takeRoles[key].direction??0));
  const role=selected??Object.keys(takes)[0]??(available('low')?'low':'high');
  const def=takeRoles[role],current=takes[role],root=board.root;
  const item=key=>{
    const t=takes[key];
    return `<button data-take="${key}" aria-pressed="${key===role}">
      ${icon(t?'check':'plus',15)}${takeRoles[key].label}
      ${t?`<small>${t.steps?noteAt(root+t.steps):t.fit.duration.toFixed(2)+' s'}</small>`:''}</button>`;
  };
  const previous=view.windows[role],reuse=previous??view.latest??view.main;
  const fits=current&&inRange(root+current.steps);
  const fixed=def.direction&&board.unpitched;
  const state=current?`<div class="takeSummary">
    <canvas id="wsEnvelope" aria-label="Recorded loudness over time"></canvas>
    <div><strong>${noteAt(root+current.steps)}</strong> · ${current.fit.rootHz.toFixed(1)} Hz · ${current.fit.duration.toFixed(2)} s</div>
    ${def.direction?takeNotes(role,root,current.steps):''}
    <div class="takeListen">
      <button class="outlined" id="wsBefore">${icon('play',14)}Main only</button>
      <button class="outlined" id="wsAfter">${icon('play',14)}With takes</button>
    </div>
    <small>${!fits?'Choose an available note or remap the root.':fixed?'Fixed pitch is on. Turn it off to compare notes.':
      role==='repeat'?'Compare both performances at the same strength.':
      'Compare the same '+(def.dynamic?def.dynamic+' ':role==='mute'?'muted ':'')+'note at '+noteAt(root+current.steps)+'.'}</small>
  </div>`:'';
  view.view(`<div class="wsRow"><button class="outlined" id="wsToDesign">${icon('left',14)}Instrument</button>
      <span class="wsLead">Main · ${pitchName(root)} · ${profile.rootHz.toFixed(1)} Hz</span></div>
    <div class="takeIntro"><strong>Extra recordings</strong>
      <small>One recording is enough. Add any examples of the same instrument to refine how it plays.</small></div>
    <div class="takeLayout"><div class="takeNav">
      ${groups.map(([name,...keys])=>`<div><b>${name}</b>${keys.map(item).join('')}</div>`).join('')}
    </div><section class="takeCard">
      <strong>${def.label}</strong>
      <small>${effect(role,board)}</small>
      ${state}
      ${available(role)?`<div class="takeFiles">
        <input id="wsTakeFile" type="file" accept="audio/*,video/*,.wav,.mp3,.m4a,.flac,.webm,.mp4" hidden>
        <button id="wsTakeDrop" class="${current?'outlined':'empty'}">
          ${current?icon('folder',16):'<img src="./assets/workshop.svg" alt="">'}
          <b>${current?'Replace file':'Choose a recording'}</b>
          ${current?'':'<small>Drop a file here or browse</small>'}
        </button>
        ${reuse?`<button id="wsReuse" class="outlined">${icon('wave',16)}${previous?'Edit trim':'Use another section'}</button>`:''}
      </div>
      ${reuse?`<small class="takeFileName">${previous?'Source':'Last file'} · ${esc(reuse.file.name)}</small>`:''}
      <small class="takeGuide">${def.guide} Keep the same microphone position.</small>`:
      '<small>Change the main root key to make room for this note.</small>'}
      ${current?`<button id="wsRemoveTake">${icon('trash',15)}Remove take</button>`:''}
    </section></div>
    <div class="wsFooter"><small>Local processing · Saved files can contain recognizable audio.</small>
      <button class="accent" id="wsTakesDone">Done</button></div>`);
  const done=()=>{view.api.stopPreview();view.design();view.el('wsTakes').focus();};
  view.bind('wsToDesign',done);view.bind('wsTakesDone',done);
  for(const button of view.root.querySelectorAll('[data-take]'))button.onclick=()=>showReferences(view,button.dataset.take);
  view.root.querySelector('[aria-pressed=true]').focus({preventScroll:true});
  if(available(role)){
    const file=view.el('wsTakeFile'),drop=view.el('wsTakeDrop');
    view.bind('wsTakeDrop',()=>file.click());
    file.onchange=()=>view.open(file.files[0],{role});
    drop.ondragover=e=>{e.preventDefault();drop.classList.add('over');};
    drop.ondragleave=()=>drop.classList.remove('over');
    drop.ondrop=e=>{e.preventDefault();view.open(e.dataTransfer.files[0],{role});};
    if(reuse)view.bind('wsReuse',()=>view.open(reuse.file,{role,window:previous??{...reuse,start:reuse.start+reuse.length}}));
  }
  if(!current)return;
  const levels=atob(current.fit.frames.levels);
  view.draw(view.el('wsEnvelope'),Float32Array.from(levels,c=>10**((c.charCodeAt(0)-255)/80)));
  if(def.direction){
    const interval=view.el('wsInterval');
    interval.onchange=()=>{
      if(!interval.value){interval.value=String(current.steps);return;}
      view.data=view.api.changeReference(view.data,role,current.fit,+interval.value);
      showReferences(view,role);view.el('wsInterval').focus();
    };
  }
  for(const id of ['wsBefore','wsAfter']){
    view.el(id).disabled=!fits||!!fixed;
    view.bind(id,()=>view.api.compareReference(view.data,role,id==='wsBefore'));
  }
  view.bind('wsRemoveTake',()=>{
    const button=view.el('wsRemoveTake');
    if(!button.dataset.confirm){button.dataset.confirm='yes';button.textContent='Remove this take?';return;}
    view.data=view.api.changeReference(view.data,role,null);
    delete view.windows[role];
    showReferences(view,role);
  });
}
