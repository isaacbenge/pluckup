import {pitchName} from '../music/definitions.js';
import {takeRoles} from '../music/references.js';
import {safeText as esc} from '../music/workshop.js';
import {showReferences} from './WorkshopReferences.js';
import {icon} from './icons.js';

export function showNext(view,drum){
  const {next,tests}=view.api.recordingGuide(view.data,drum);
  const {role}=next;
  const taken=role==='main'||view.data.profile.references?.takes?.[role];
  const add=role&&!taken;
  const check=view.el('wsCheck');
  check.innerHTML=icon('wave',16)+'Sound check'+(tests.length&&!view.check?' · '+pitchName(tests[0].midi):'');
  const guide=view.el('wsNext');
  const label=next.map?(next.replace?'Replace ':'Add ')+pitchName(next.midi):
    add?icon('plus',14)+'Add '+takeRoles[role].label.toLowerCase():'Review takes';
  guide.innerHTML=`<div><b>Next recording</b> ${esc(next.text)}</div>
    <button id="wsFollow" class="outlined">${label}</button>
    ${next.map?'<input id="wsPitchFile" type="file" accept="audio/*,video/*,.wav,.mp3,.flac,.m4a,.webm" hidden>':''}`;
  if(next.map){
    const file=view.el('wsPitchFile');
    file.onchange=()=>{
      view.pitchRequest=next;
      view.open(file.files[0],{role:'pitch'});
    };
    view.bind('wsFollow',()=>file.click());
    return;
  }
  view.bind('wsFollow',()=>{
    showReferences(view,role);
    if(!role){
      const mapped=view.root.querySelector('.wsMapped');
      if(mapped){mapped.open=true;mapped.scrollIntoView({block:'nearest'});}
    }
  });
}

export function recordingReport({stats,ranges,detail,rows,next},fixed){
  const list=rows.slice().sort((a,b)=>a.midi-b.midi);
  const labels={normal:'Notes',held:'Held',staccato:'Staccato',pizzicato:'Pizzicato'};
  return `<section class="wsReport" aria-label="Recording quality">
    <div class="wsStats">${stats.map(([name,value])=>`<div><small>${name}</small><b>${value}</b></div>`).join('')}</div>
    <details><summary>Check individual takes · ${rows.length}</summary>
      ${fixed?'':ranges.map(({mode,keys})=>`<small><b>${labels[mode]}</b> · ${keys.map(pitchName).join(', ')}</small>`).join('')}
      <small>${detail}</small>
      <div class="wsEvidence" tabindex="0" aria-label="Recording details">
        <table><thead><tr><th>Take</th><th>Pitch</th><th>Attack</th><th>Release</th></tr></thead>
        <tbody>${list.map(r=>`<tr><th>${r.label}${r.pair?' · Paired '+r.pair.toFixed(1)+' ¢':''}${r.duplicate?' · Duplicate':''}</th>
          <td>${r.pitch}${r.pitch==='Between keys'?' ('+r.cents+' ¢)':''}</td>
          <td>${r.attack}</td><td>${r.release}</td></tr>`).join('')}</tbody></table>
      </div>
      <small>Clear pitch means the tone stayed near one key. A clear attack has a quiet lead-in. Separated means an earlier ringing string was reduced. From chord means the pitch shared its attack with other notes. A captured release fades into quiet before the trim ends. Estimated tails come from overlapping notes. Older takes may be unverified.</small>
    </details>
    <div class="wsAdvice"><b>Next recording</b> ${esc(next.text)}</div>
  </section>`;
}
