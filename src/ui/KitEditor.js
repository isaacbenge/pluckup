import {kits,pieces,makeKit,beaters,dampers} from '../music/ensemble.js';
import {maxInstrumentBytes} from '../music/references.js';
import {icon} from './icons.js';

const options=items=>Object.entries(items).map(([key,label])=>`<option value="${key}">${label}</option>`).join('');
export function kitEditor(dialogs,track){
  const {body,dialog,api}=dialogs;
  let draft=structuredClone(track.kit),current=38;
  const selectors={bank:['Sound',kits],beater:['Beater',beaters],mute:['Damping',dampers]};
  const sliders={tune:['Tune',-12,12,' st'],level:['Level',0,100,'%'],pan:['Pan',-100,100,'']};
  dialogs.show('Drum kit',`<form class="settings" id="kitForm">
    <div class="banks">${Object.entries(kits).map(([id,name])=>`<button type="button" data-bank="${id}">${name}</button>`).join('')}</div>
    <p>Choose a starting kit above or edit just one piece below. Selecting a kit resets all pieces.</p>
    <div class="kitBody">
      <div class="pieces">${pieces.map(p=>`<button type="button" data-piece="${p.midi}"><small>${p.midi}</small> ${p.label}</button>`).join('')}</div>
      <div class="gear"><div class="sectionLabel"><h3></h3><button type="button" id="tryDrum" class="outlined">${icon('play',14)} Preview</button></div>
        ${Object.entries(selectors).map(([k,[label,choices]])=>`<label>${label}<select name="${k}">${options(choices)}</select></label>`).join('')}
        <button type="button" class="outlined" id="importDrum">Load drum file</button>
        <input id="drumFile" type="file" accept=".json" hidden>
        <small role="alert" hidden></small>
        ${Object.entries(sliders).map(([k,[label,min,max]])=>`<label>${label}<output for="gear-${k}"></output>
          <input type="range" name="${k}" id="gear-${k}" min="${min}" max="${max}"></label>`).join('')}
      </div>
    </div>
    <p>Draw on the staff or tap the pads. Shift + tap adds another piece at the same beat. Right-click a note for strokes and rolls.</p>
    <div class="kitActions"><button type="button" id="cancelKit">Cancel</button><button type="button" data-apply class="accent">Apply kit</button></div>
  </form>`,true);
  const form=body.querySelector('form');
  const sounds=new Map(),bank=form.elements.bank,alert=form.querySelector('[role=alert]');
  const error=e=>{alert.hidden=false;alert.textContent=e.message;};
  const addOption=(id,label)=>{
    if(!Array.from(bank.options).some(o=>o.value===id))bank.add(new Option(label,id));
  };
  const addSound=(data,source)=>{
    if(data.board?.family!=='skin')throw Error('Choose a Drums instrument file from the Workshop.');
    const id='draft-'+sounds.size;
    sounds.set(id,data);
    addOption(id,source+' · '+data.board.name);
    return id;
  };
  for(const staff of api.getSnapshot().tracks){
    for(const {board} of Object.values(staff.customDrums??{}))
      addOption(board.id,(staff.id===track.id?'This kit':'Song')+' · '+board.name);
  }
  api.listBoards().then(rows=>{
    for(const {data} of rows)if(data?.board?.family==='skin')addSound(data,'Library');
  }).catch(()=>{ /* File import is still available without local storage. */ });
  const preview=()=>Promise.resolve().then(()=>api.previewKit(draft,current,sounds)).catch(error);
  const file=form.querySelector('#drumFile');
  file.onchange=async e=>{
    e.stopPropagation();
    const input=file.files[0];file.value='';
    if(!input)return;
    try{
      if(input.size>maxInstrumentBytes)throw Error('Instrument file is too large.');
      const data=JSON.parse(await input.text());
      api.inspectBoard(data);
      draft[current].boardId=addSound(data,'File');
      update();preview();
    }catch(e){error(e);}
  };
  const update=()=>{
    alert.hidden=true;
    for(const b of form.querySelectorAll('[data-piece]')){
      const id=draft[b.dataset.piece].boardId;
      b.classList.toggle('assigned',!!id);
      b.title=id?Array.from(bank.options).find(o=>o.value===id)?.text??'':'';
    }
    form.querySelector('h3').textContent=pieces.find(p=>p.midi===current).label;
    for(const b of form.querySelectorAll('[data-piece]'))b.setAttribute('aria-pressed',+b.dataset.piece===current);
    for(const b of form.querySelectorAll('[data-bank]'))b.setAttribute('aria-pressed',Object.values(draft).every(p=>!p.boardId&&p.bank===b.dataset.bank));
    for(const [k,v] of Object.entries(draft[current])){
      if(k==='boardId')continue;
      const el=form.elements[k];
      el.value=k==='bank'?draft[current].boardId??v:v;
      if(sliders[k]){
        el.previousElementSibling.value=v+sliders[k][3];
        el.style.setProperty('--fill',(v-el.min)/(el.max-el.min)*100+'%');
      }
    }
  };
  form.oninput=e=>{
    const el=e.target;
    if(el===file)return;
    if(el===bank&&!Object.hasOwn(kits,el.value))draft[current].boardId=el.value;
    else {
      if(el===bank)delete draft[current].boardId;
      draft[current][el.name]=el.type==='range'?+el.value:el.value;
    }
    update();
  };
  form.onchange=preview;
  form.onclick=e=>{
    const b=e.target.closest('button');
    if(!b||b.type==='submit')return;
    if(b.id==='importDrum'){file.click();return;}
    if(b.id==='cancelKit'){dialog.close();return;}
    if(b.dataset.bank)draft=makeKit(b.dataset.bank);
    if(b.dataset.piece)current=+b.dataset.piece;
    update();preview();
  };
  dialogs.bindForm(form,()=>{api.applyKit(draft,sounds);dialog.close();});
  update();
}
