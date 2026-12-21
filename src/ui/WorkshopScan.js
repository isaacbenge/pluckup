import {pitchName} from '../music/definitions.js';
import {maxPitchNotes} from '../music/references.js';
import {safeText as esc} from '../music/workshop.js';
import {icon} from './icons.js';

export async function findPlucks(view){
  const token=++view.serial;
  clearTimeout(view.timer);
  const {api,file,cleanup,channel}=view;
  api.stopPreview();
  view.view(`<div class="wsBusy" role="status">Finding string attacks and measuring each note…</div>
    <button class="outlined" id="wsAbort">Cancel</button>`);
  view.bind('wsAbort',()=>view.open(file,{role:view.role,window:{start:view.start,length:view.length,cleanup,channel}}));
  try{
    const result=await api.analyze({op:'scan',cleanup,channel});
    if(view.serial!==token)return;
    if(!result.notes.length)throw Error('No clear plucks found. Try individual notes with a pause in between, or trim a single sound.');
    review(view,result,token);
  }catch(e){
    if(view.serial===token){view.trim();view.error(e);}
  }
}

function review(view,{notes,limited},token){
  const {api,file,cleanup,channel}=view;
  const keys=Array.from({length:88},(_,i)=>`<option value="${21+i}">${pitchName(21+i)}</option>`).join('');
  const rows=notes.map(({midi,start,mixed,quality,warnings,fit},i)=>`<div class="wsDetected">
    <label><input type="checkbox" id="wsUse${i}">${pitchName(midi)}</label>
    <small>${start.toFixed(2)} s${mixed?' · Estimated tail':fit.ringOut?' · Long ring':fit.duration<.45?' · Short':quality<.5?' · Check pitch':''}${warnings.includes('Possible clipping')?' · Clipping':''}</small>
    <select aria-label="Map ${pitchName(midi)} to key" id="wsMap${i}">${keys}</select>
    <button class="outlined" id="wsHear${i}" aria-label="Original ${pitchName(midi)}">${icon('play',12)}Original</button>
    <button class="outlined" id="wsFit${i}" aria-label="Built ${pitchName(midi)}">${icon('play',12)}Built</button>
    </div>`);
  view.view(`<div class="wsRow"><strong>${esc(view.name)} · ${notes.length} ${notes.length===1?'pitch':'pitches'} found</strong>
    <button class="outlined" id="wsTrim">Trim one sound</button></div>
    <small>Pick up to ${maxPitchNotes} notes. Two are enough to play a scale. More notes capture differences between strings.${limited?' Scan stopped at 3 minutes or 120 attacks.':''}
    ${notes.some(n=>n.mixed)?'Short gaps leave less decay to measure. Compare the estimated tails before keeping them.':''}</small>
    <div class="wsRow"><button class="outlined" id="wsAuto">Auto select</button>
    ${notes.length>2?'<button class="outlined" id="wsPair">Lowest + highest</button>':''}
    <button class="outlined" id="wsNone">Clear</button></div>
    <div class="wsMatches">${rows.join('')}</div>
    <div class="wsFooter"><small id="wsChosen" role="status"></small>
    <button id="wsBuild" class="accent">Build instrument ${icon('right',14)}</button></div>`);
  const at=(id,i)=>view.el('ws'+id+i);
  const selected=()=>notes.filter((_,i)=>at('Use',i).checked).sort((a,b)=>a.midi-b.midi);
  function update(){
    const chosen=selected(),count=chosen.length;
    const duplicate=chosen.some((n,i)=>i&&n.midi===chosen[i-1].midi);
    const error=duplicate?'Each note needs its own key.':count>maxPitchNotes?'Choose up to '+maxPitchNotes+' notes.':'';
    view.el('wsBuild').disabled=!count||!!error;
    view.el('wsChosen').textContent=error||(count?count+' selected · Main '+pitchName(chosen[Math.floor((count-1)/2)].midi):'Select at least one note.');
  }
  function choose(count){
    const keep=new Set(Array.from({length:count},(_,i)=>Math.round(i*(notes.length-1)/Math.max(1,count-1))));
    notes.forEach((_,i)=>at('Use',i).checked=keep.has(i));
    update();
  }
  view.bind('wsTrim',()=>{api.stopPreview();view.trim();});
  const auto=()=>choose(Math.min(maxPitchNotes,notes.length));
  view.bind('wsAuto',auto);view.bind('wsNone',()=>choose(0));
  if(notes.length>2)view.bind('wsPair',()=>choose(2));
  notes.forEach((n,i)=>{
    at('Use',i).onchange=update;
    at('Map',i).value=n.midi;
    at('Map',i).onchange=e=>{n.midi=+e.target.value;update();};
    view.bind('wsHear'+i,async()=>{
      const {raw}=await api.analyze({op:'window',start:n.start,length:n.length,channel});
      if(view.serial===token)api.playClip(raw,raw);
    });
    view.bind('wsFit'+i,()=>api.compareBoard(api.buildPlucks(view.name,[n]),false));
  });
  auto();
  view.bind('wsBuild',()=>{
    const chosen=selected();
    const data=api.buildPlucks(view.name,chosen);
    const windowFor=n=>({file,start:n.start,length:n.length,channel,cleanup});
    view.serial++;api.cancelAnalysis();
    view.check=view.fit=view.raw=view.audio=null;
    view.data=data;
    view.main=view.latest=windowFor(chosen.find(n=>n.midi===data.board.root));
    view.windows={};
    if(chosen.length>2)view.windows.low=windowFor(chosen[0]);
    if(chosen.length>1)view.windows.high=windowFor(chosen.at(-1));
    view.inbox=view.inbox.filter(f=>f!==file);
    view.design();
  });
}
