import {pitchName} from '../music/definitions.js';
import {maxPitchNotes,scanFamilies} from '../music/references.js';
import {families,safeText as esc} from '../music/workshop.js';
import {icon} from './icons.js';

export async function findNotes(view,op){
  view.autoScan=false;
  const sustained=op==='sustain';
  const token=++view.serial;
  clearTimeout(view.timer);
  const {api,file,cleanup,channel}=view;
  api.stopPreview();
  view.view(`<div class="wsBusy" role="status">${sustained?'Finding held notes and short attacks…':'Finding string attacks and measuring each note…'}</div>
    <button class="outlined" id="wsAbort">Cancel</button>`);
  view.bind('wsAbort',()=>view.open(file,{role:view.role,window:{start:view.start,length:view.length,cleanup,channel}}));
  try{
    const result=await api.analyze({op,cleanup,channel});
    if(view.serial!==token)return;
    if(!result.notes.length)throw Error('No clear notes found. Try individual notes with a pause in between, or trim a single sound.');
    review(view,result,token);
  }catch(e){
    if(view.serial===token){view.trim();view.error(e);}
  }
}

function scanLabels({midi,fit,mixed,quality,warnings,checkPitch},sustained){
  const labels=[];
  if(sustained){
    if(Math.abs(69+12*Math.log2(fit.rootHz/440)-midi)>.35)labels.push('Check pitch');
  }else{
    if(fit.course)labels.push('Paired · '+fit.course.cents.toFixed(1)+' ¢');
    if(fit.capture?.chord)labels.push('From chord');
    if(fit.capture?.separated)labels.push('Separated');
    if(checkPitch)labels.push('Check pitch');
    if(mixed)labels.push('Estimated tail');
    else if(fit.ringOut)labels.push('Long ring');
    else if(fit.duration<.45)labels.push('Short');
    else if(quality<.5)labels.push('Check pitch');
  }
  if(warnings.includes('Possible clipping'))labels.push('Clipping');
  return labels.map(label=>' · '+label).join('');
}

function review(view,{notes,limited,family},token){
  const sustained=!!family;
  const chosenFamily=()=>view.el('wsScanFamily')?.value??'pluck';
  const {api,file,cleanup,channel}=view;
  const keys=Array.from({length:88},(_,i)=>`<option value="${21+i}">${pitchName(21+i)}</option>`).join('');
  const rows=notes.map(({midi,start,style},i)=>`<div class="wsDetected">
    <label><input type="checkbox" id="wsUse${i}">${pitchName(midi)}</label>
    <small>${start.toFixed(2)} s${sustained?` <select id="wsStyle${i}" aria-label="Articulation for ${pitchName(midi)}"><option value="held">Held</option><option value="staccato" ${style==='staccato'?'selected':''}>Staccato</option><option value="pizzicato" hidden>Pizzicato</option></select>`:''}${scanLabels(notes[i],sustained)}</small>
    <select aria-label="Map ${pitchName(midi)} to key" id="wsMap${i}">${keys}</select>
    <button class="outlined" id="wsHear${i}" aria-label="Original ${pitchName(midi)}">${icon('play',12)}Original</button>
    <button class="outlined" id="wsFit${i}" aria-label="Built ${pitchName(midi)}">${icon('play',12)}Built</button>
    </div>`);
  view.view(`<div class="wsRow"><strong>${esc(view.name)} · ${notes.length} ${notes.length===1?'take':'takes'} found</strong>
    <button class="outlined" id="wsTrim">Trim one sound</button></div>
    ${sustained?`<label class="wsScanFamily">Sound family <select id="wsScanFamily">${scanFamilies.map(id=>`<option value="${id}" ${id===family?'selected':''}>${families[id].label}${id===family?' · suggested':''}</option>`).join('')}</select></label>`:''}
    <small>${sustained?'Keep a held note and a staccato at the same pitch. Short notes use nearby detached takes. Change the family or any pitch before building.':'Pick up to '+maxPitchNotes+' notes. Two are enough to play a scale. More notes capture differences between strings.'}${limited?' Scan stopped at 3 minutes or 120 attacks.':''}
    ${notes.some(n=>n.fit.course)?'Paired strings share one key. The difference in tuning is shown in cents. ':''}
    ${notes.some(n=>n.fit.capture?.chord)?'For chord notes, Original plays the whole chord and Built plays the selected pitch. ':''}
    ${notes.some(n=>n.fit.capture?.separated)?'Separated means a previous string was still ringing and has been reduced. ':''}
    ${notes.some(n=>n.mixed)?'Short gaps leave less decay to measure. Compare the estimated tails before keeping them.':''}</small>
    <div class="wsRow"><button class="outlined" id="wsAuto">Auto select</button>
    ${!sustained&&notes.length>2?'<button class="outlined" id="wsPair">Lowest + highest</button>':''}
    <button class="outlined" id="wsNone">Clear</button></div>
    <div class="wsMatches">${rows.join('')}</div>
    <div class="wsFooter"><small id="wsChosen" role="status"></small>
    <button id="wsBuild" class="accent">Build instrument ${icon('right',14)}</button></div>`);
  const at=(id,i)=>view.el('ws'+id+i);
  const selected=()=>notes.filter((_,i)=>at('Use',i).checked).sort((a,b)=>a.midi-b.midi);
  function update(){
    const chosen=selected(),count=chosen.length;
    const duplicate=new Set(chosen.map(n=>n.midi+'-'+n.style)).size<count;
    const held=chosen.filter(n=>n.style==='held');
    const primary=held.length?held:chosen.filter(n=>n.style!=='pizzicato');
    const error=count&&!primary.length?'Keep one bowed note.':duplicate?'Choose one take per key and articulation.':count>maxPitchNotes?'Choose up to '+maxPitchNotes+' notes.':'';
    view.el('wsBuild').disabled=!count||!!error;
    view.el('wsChosen').textContent=error||(count?count+' selected · Main '+pitchName(primary[Math.floor((primary.length-1)/2)].midi):'Select at least one note.');
  }
  function choose(count,pool=notes){
    const keep=new Set(Array.from({length:count},(_,i)=>pool[Math.round(i*(pool.length-1)/Math.max(1,count-1))]));
    notes.forEach((n,i)=>at('Use',i).checked=keep.has(n));
    update();
  }
  view.bind('wsTrim',()=>{api.stopPreview();view.trim();});
  const recommended=notes.filter(n=>!n.checkPitch);
  const auto=()=>choose(Math.min(maxPitchNotes,recommended.length),recommended);
  view.bind('wsAuto',auto);view.bind('wsNone',()=>choose(0));
  if(!sustained&&notes.length>2)view.bind('wsPair',()=>choose(2));
  notes.forEach((n,i)=>{
    at('Use',i).onchange=update;
    if(sustained)at('Style',i).onchange=e=>{n.style=e.target.value;update();};
    at('Map',i).value=n.midi;
    at('Map',i).onchange=e=>{n.midi=+e.target.value;update();};
    view.bind('wsHear'+i,async()=>{
      const {raw}=await api.analyze({op:'window',start:n.start,length:n.length,channel});
      if(view.serial===token)api.playClip(raw,raw);
    });
    view.bind('wsFit'+i,()=>{
      const data=api.buildScanned(view.name,[n],n.style==='pizzicato'?'pluck':chosenFamily());
      if(sustained&&n.style!=='pizzicato')api.previewStyle(data,n.midi,n.style);
      else api.compareBoard(data,false);
    });
  });
  if(sustained){
    const familyChange=()=>{
      for(const [i,n] of notes.entries()){
        const select=at('Style',i),bow=chosenFamily()==='bow';
        select.querySelector('[value="pizzicato"]').hidden=!bow;
        if(!bow&&n.style==='pizzicato')select.value=n.style='staccato';
      }
      update();
    };
    view.el('wsScanFamily').onchange=familyChange;
    familyChange();
  }
  auto();
  view.bind('wsBuild',async()=>{
    const chosen=selected();
    const data=api.buildScanned(view.name,chosen,chosenFamily());
    const held=chosen.filter(n=>n.style==='held');
    const primary=held.length?held:chosen.filter(n=>n.style!=='pizzicato');
    const windowFor=n=>({file,start:n.start,length:n.length,channel,cleanup});
    // Keep just one clean example for this dialog. All selected notes
    // still go into the player's instrument. Saved fits can be tested too.
    view.view('<div class="wsBusy" role="status">Preparing instrument…</div>');
    try{view.retained=await api.keepTestTake(data,chosen,channel,cleanup);}
    catch(e){
      if(view.serial!==token)return;
      view.retained=null;
    }
    if(view.serial!==token)return;
    view.serial++;api.cancelAnalysis();
    view.check=view.fit=view.raw=view.audio=null;
    view.data=data;
    view.main=view.latest=windowFor(primary.find(n=>n.midi===data.board.root));
    view.windows={};
    for(const n of chosen)view.scanWindows.set(n.fit.frames,windowFor(n));
    if(primary.length>2)view.windows.low=windowFor(primary[0]);
    if(primary.length>1)view.windows.high=windowFor(primary.at(-1));
    view.inbox=view.inbox.filter(f=>f!==file);
    view.design();
  });
}
