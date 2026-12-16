import {heads,cabinets,knobs,ampPresets,defaultAmp} from '../music/amplifiers.js';
import {previewPitch,builtins} from '../music/definitions.js';
import {labelFor,safeText} from '../music/workshop.js';
import {icon} from './icons.js';

const options=items=>Object.entries(items).map(([k,v])=>`<option value="${k}">${v.label??v}</option>`).join('');
export function ampEditor(dialogs,track){
  const {api,dialog,body}=dialogs;
  const guitar=track.instrument==='electric';
  const keys=['cp80','wurli'].includes(track.instrument);
  const pitches=guitar?[47,54,59]:keys?[50,57,60,65]:[track.board?previewPitch(track):33];
  const playing=guitar?{stroke:'strumDown'}:keys?{keyAction:'rollUp'}:{};
  let draft={...(track.amp??defaultAmp(track.instrument))};
  dialogs.show('Amp & effects',`<form id="ampForm" class="settings">
    <div class="ampRoute"><span>${safeText(labelFor(track,builtins))}</span>
      <button id="ampPower" role="switch" type="button" class="outlined" aria-label="Enable effects"></button></div>
    <label>Preset<select name="preset"><option value="" disabled>Custom</option>${options(ampPresets)}</select></label>
    <div class="ampPair">
      <label>Amp head<select name="head">${options(heads)}</select></label>
      <label>Cabinet<select name="cab">${options(cabinets)}</select></label>
    </div>
    <div class="ampPair ampDials">${Object.entries(knobs).map(([k,[label,min,max]])=>`
      <label class="macro">${label}<output for="amp-${k}"></output>
        <input type="range" name="${k}" id="amp-${k}" aria-label="${label}" min="${min}" max="${max}"></label>`).join('')}
    </div>
    <p id="ampHint"></p>
    <div class="ampPair">
      <button type="button" id="hearDry" class="outlined">${icon('play',14)} Dry</button>
      <button type="button" id="hearAmp" class="outlined">${icon('play',14)} With effects</button>
    </div>
    <div class="formActions"><button type="button" id="cancelAmp">Cancel</button>
      <button type="button" data-apply class="accent">Apply to staff</button></div>
  </form>`);
  const form=body.querySelector('form'),power=form.querySelector('#ampPower');
  function update(){
    const preset=Object.entries(ampPresets).find(([,p])=>
      Object.keys(p.settings).every(k=>k==='enabled'||draft[k]===p.settings[k]));
    form.elements.preset.value=preset?.[0]??'';
    power.setAttribute('aria-checked',draft.enabled);
    power.textContent=draft.enabled?'On':'Bypassed';
    for(const [k,v] of Object.entries(draft)){
      if(k==='enabled')continue;
      const el=form.elements[k];
      el.value=v;
      if(!knobs[k])continue;
      el.previousElementSibling.value=(k==='output'&&v>0?'+':'')+v+knobs[k][3];
      el.style.setProperty('--fill',(v-el.min)/(el.max-el.min)*100+'%');
    }
    form.elements.drive.disabled=draft.head==='direct';
    form.querySelector('#ampHint').textContent=!draft.enabled?'Bypass keeps your settings and plays this staff dry.':
      !draft.mix?'Raise Wet mix to hear the effects.':draft.head==='direct'?'Direct skips distortion. Compression, tone and room stay available.':
      'Drive adds grit. Use Output to balance the level against the dry sound.';
  }
  form.oninput=e=>{
    const el=e.target;
    if(el.name==='preset')draft={...ampPresets[el.value].settings};
    else if(el.name)draft[el.name]=el.type==='range'?+el.value:el.value;
    update();
  };
  power.onclick=()=>{draft.enabled=!draft.enabled;update();};
  const play=enabled=>api.previewAmp({...draft,enabled},pitches,playing);
  form.querySelector('#hearDry').onclick=()=>play(false);
  form.querySelector('#hearAmp').onclick=()=>play(true);
  form.querySelector('#cancelAmp').onclick=()=>dialog.close();
  dialog.addEventListener('close',()=>api.stopPreview(),{once:true});
  dialogs.bindForm(form,()=>{api.setTone('amp',draft);dialog.close();});
  update();
}
