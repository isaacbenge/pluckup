import {pitchName} from '../music/definitions.js';
import {safeText as esc} from '../music/workshop.js';
import {takeRoles,registerFor} from '../music/references.js';
import {icon} from './icons.js';

export const mainTake={label:'Main take',guide:'Play one clear note at normal strength and let it ring.'};
const roles={main:mainTake,...takeRoles};
const groups=[['Starting sound','main'],['Pitch','low','high'],['Touch','soft','hard','mute'],['Variation','repeat']];
const inRange=midi=>midi>=21&&midi<=108;
const noteAt=midi=>inRange(midi)?pitchName(midi):'Outside A0–C8';
function takeNotes(role,root,selected,automatic){
  const direction=takeRoles[role].direction;
  const options=[];
  for(let n=root+direction;inRange(n);n+=direction)
    options.push(`<option value="${n-root}" ${selected!==automatic&&selected===n-root?'selected':''}>${pitchName(n)} (${n>root?'+':''}${n-root})</option>`);
  if(!options.length)return '';
  return `<details class="takeMapping"><summary>Adjust pitch mapping</summary>
    <label class="takeInterval">Keyboard position<select id="wsInterval">
    <option value="" ${automatic===selected?'selected':''}>Auto · ${noteAt(root+automatic)}</option>${options.join('')}</select></label></details>`;
}

function effect(role,b){
  if(role==='main')return b?'Choose an extra take or continue with this sound.':'Drop one file or a group of recordings here.';
  if(takeRoles[role].direction)return b.unpitched?'Turn off Fixed pitch to play different notes.':
    'Even a small pitch change helps. The instrument still plays across the full keyboard.';
  if(role==='mute')return b.family==='pluck'?'Shapes palm mutes, dead notes and quick stops.':'Use Staccatissimo on the score to play the muted sound.';
  if(role==='repeat')return 'Humanize varies repeated notes between the two performances.';
  return role==='soft'?'Shapes the attack and decay at quieter dynamics.':'Adds the character of a hard strike at louder dynamics.';
}

// Presentation only. Trimming reuses the Workshop worker and records a
// reference only when the user accepts the selection.
export function showReferences(view,selected){
  view.api.stopPreview();
  const {profile,board}=view.data??{};
  const takes=profile?{main:{fit:profile,steps:0},...profile.references?.takes}:{};
  const mapped=profile?.references?.keys??[];
  const keys=[...mapped,...(profile?.references?.styles??[])];
  const role=selected??'main',main=role==='main';
  const def=roles[role],current=takes[role],root=board?.root;
  const item=key=>{
    const t=takes[key];
    return `<button data-take="${key}" aria-pressed="${key===role}" ${!profile&&key!=='main'?'disabled':''}>
      ${icon(t?'check':'plus',15)}${roles[key].label}
      ${t?`<small>${t.fit.duration.toFixed(2)} s</small>`:''}</button>`;
  };
  const previous=main?view.main:view.windows[role],reuse=previous??view.latest??view.main;
  const fits=current&&inRange(root+current.steps);
  const fixed=def.direction&&board?.unpitched;
  const estimate=def.direction&&current?registerFor(profile,role,current.fit):null;
  const queue=view.inbox.length>0&&!(main&&current);
  const state=current?`<div class="takeSummary">
    ${current.fit.frames?'<canvas id="wsEnvelope" aria-label="Recorded loudness over time"></canvas>':''}
    <div>${current.fit.rootHz.toFixed(1)} Hz · ${current.fit.duration.toFixed(2)} s${estimate?' · '+(estimate.estimated?'Estimated range':'Pitch detected'):''}</div>
    ${def.direction?takeNotes(role,root,current.steps,estimate.steps):''}
    ${main?`<div class="takeListen"><button class="outlined" id="wsFirst">${icon('play',14)}Play main take</button></div>`:`<div class="takeListen">
      <button class="outlined" id="wsBefore">${icon('play',14)}Main only</button>
      <button class="outlined" id="wsAfter">${icon('play',14)}With takes</button>
    </div>
    <small>${!fits?'Choose an available note or remap the root.':fixed?'Fixed pitch is on. Turn it off to compare notes.':
      role==='repeat'?'Compare both performances at the same strength.':
      'Compare the same '+(def.dynamic?def.dynamic+' ':role==='mute'?'muted ':'')+'note at '+noteAt(root+current.steps)+'.'}</small>`}
  </div>`:'';
  view.view(`<div class="wsRow"><div class="takeIntro"><strong>Recordings</strong>
      <small>${profile?esc(board.name)+' · '+(Object.keys(takes).length+keys.length)+(Object.keys(takes).length+keys.length===1?' take':' takes'):'Only the main take is required.'}</small></div>
      ${profile?'':'<button id="wsToDesign" class="outlined">'+icon('left',14)+'Back</button>'}</div>
    <div class="takeLayout"><div class="takeNav">
      ${groups.map(([name,...keys])=>`<div><b>${name}</b>${keys.map(item).join('')}</div>`).join('')}
    </div><section class="takeCard">
      <strong>${def.label}</strong>
      <small>${main&&current&&view.inbox.length?'Select a role such as Low note to assign the remaining files.':effect(role,board)}</small>
      ${state}
      ${queue?`<div class="takeInbox"><b>Choose a file ${current?'to replace':'for'} ${def.label.toLowerCase()}</b>
        ${view.inbox.map((file,i)=>`<button class="outlined" id="wsQueued${i}">${icon('wave',15)}<span>${esc(file.name)}</span></button>`).join('')}</div>`:''}
      <div class="takeFiles">
        <input id="wsTakeFile" type="file" multiple accept="audio/*,video/*,.wav,.mp3,.m4a,.flac,.webm,.mp4" hidden>
        <button id="wsTakeDrop" class="${current?'outlined':'empty'}">
          ${current?icon('folder',16):'<img src="./assets/workshop.svg" alt="">'}
          <b>${current?'Replace file':main?'Choose recordings':'Choose a recording'}</b>
          ${current?'':main?'<small>The first file becomes your main take</small>':'<small>Drop a file here or browse</small>'}
        </button>
        ${reuse?`<button id="wsReuse" class="outlined">${icon('wave',16)}${previous?'Edit trim':'Use another section'}</button>`:''}
      </div>
      ${reuse?`<small class="takeFileName">${previous?'Source':'Last file'} · ${esc(reuse.file.name)}</small>`:''}
      <small class="takeGuide">${def.guide} Keep the same microphone position.</small>
      ${current&&!main?`<button id="wsRemoveTake">${icon('trash',15)}Remove take</button>`:''}
    </section></div>
    ${keys.length?`<details class="wsMapped"><summary>Other mapped notes · ${keys.length}</summary>
      ${keys.map(({steps,style},i)=>`<div class="wsRow"><button class="outlined" id="wsKey${i}" ${inRange(root+steps)?'':'disabled'}>${icon('play',12)}${noteAt(root+steps)}${style?' · '+style:''}</button>
        <button class="outlined" id="wsRemoveKey${i}">Remove</button></div>`).join('')}</details>`:''}
    <div class="wsFooter"><small>${view.inbox.length?view.inbox.length+' unassigned · Only accepted takes are saved.':'Local processing · Saved files can contain recognizable audio.'}</small>
      <button class="accent" id="wsTakesDone" ${profile?'':'disabled'}>Shape instrument ${icon('right',14)}</button></div>`);
  keys.forEach(({steps,style},i)=>{
    view.bind('wsKey'+i,()=>style?view.api.previewStyle(view.data,root+steps,style):view.api.previewBoard(view.data,root+steps));
    view.bind('wsRemoveKey'+i,()=>{
      view.data=style?view.api.removeStyle(view.data,i-mapped.length):view.api.removeMappedNote(view.data,steps);
      showReferences(view,role);
      const more=view.root.querySelector('.wsMapped');
      if(more)more.open=true;
    });
  });
  const done=()=>{view.api.stopPreview();view.design();view.el('wsTakes').focus();};
  if(!profile)view.bind('wsToDesign',()=>view.choose());
  view.bind('wsTakesDone',done);
  for(const button of view.root.querySelectorAll('[data-take]'))button.onclick=()=>showReferences(view,button.dataset.take);
  view.root.querySelector('[aria-pressed=true]').focus({preventScroll:true});
  if(queue)view.inbox.forEach((f,i)=>view.bind('wsQueued'+i,()=>view.open(f,{role})));
  {
    const file=view.el('wsTakeFile'),drop=view.el('wsTakeDrop');
    view.bind('wsTakeDrop',()=>file.click());
    file.onchange=()=>view.openTakes(file.files,role);
    drop.ondragover=e=>{e.preventDefault();drop.classList.add('over');};
    drop.ondragleave=()=>drop.classList.remove('over');
    drop.ondrop=e=>{e.preventDefault();view.openTakes(e.dataTransfer.files,role);};
    if(reuse)view.bind('wsReuse',()=>view.open(reuse.file,{role,window:previous??{...reuse,start:reuse.start+reuse.length}}));
  }
  if(!current)return;
  if(current.fit.frames){
    const levels=atob(current.fit.frames.levels);
    view.draw(view.el('wsEnvelope'),Float32Array.from(levels,c=>10**((c.charCodeAt(0)-255)/80)));
  }
  if(main){
    view.bind('wsFirst',()=>view.api.compareReference(view.data,'main',true));
    return;
  }
  if(view.el('wsInterval')){
    const interval=view.el('wsInterval');
    interval.onchange=()=>{
      view.data=view.api.changeReference(view.data,role,current.fit,+interval.value||estimate.steps);
      showReferences(view,role);view.el('wsInterval').closest('details').open=true;view.el('wsInterval').focus();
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
