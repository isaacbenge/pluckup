import {endings,signs,jumps,routeFor,editNavigation,checkNavigation} from '../music/navigation.js';
import {icon} from './icons.js';

const options=obj=>Object.entries(obj).map(([id,name])=>`<option value="${id}">${name}</option>`).join('');
export const navigationFields=`<details id="playbackOrder">
  <summary>${icon('loop',17)} Repeats &amp; jumps</summary>
  <div class="routeBody">
    <div class="ampPair">
      <button type="button" class="outlined" id="repeatLeft">|: Start repeat</button>
      <button type="button" class="outlined" id="repeatRight">End repeat :|</button>
    </div>
    <label>Ending<select name="ending">${options(endings)}</select></label>
    <div class="ampPair">
      <label>At start of bar<select name="sign">${options(signs)}</select></label>
      <label>After bar<select name="jump">${options(jumps)}</select></label>
    </div>
    <output id="orderPreview" aria-live="polite"></output>
    <p>Mark the first bar of each ending. D.C. returns to the beginning. D.S. returns to Segno. On the return, Fine stops playback and To Coda skips to Coda.</p>
    <button type="button" id="clearOrder">Clear repeats and jumps on this bar</button>
  </div>
</details>`;

export function navigationEditor(form,score,bar,expand){
  const m=score.song.navigation?.find(v=>v.bar===bar);
  const panel=form.querySelector('#playbackOrder'),inputs=form.elements;
  const left=inputs.repeatLeft,right=inputs.repeatRight,preview=inputs.orderPreview;
  panel.open=expand||!!m;
  let navigation;
  const load=data=>{
    for(const k of ['sign','jump','ending'])inputs[k].value=data?.[k]??(k==='ending'?0:'none');
    left.setAttribute('aria-pressed',!!data?.left);
    right.setAttribute('aria-pressed',!!data?.right);
  };
  const refresh=()=>{
    navigation={left:left.getAttribute('aria-pressed')==='true',right:right.getAttribute('aria-pressed')==='true',
      ending:+inputs.ending.value,sign:inputs.sign.value,jump:inputs.jump.value};
    const apply=form.querySelector('[data-apply]');
    try{
      const song={...score.song,navigation:editNavigation(score.song,bar,navigation)};
      checkNavigation(song);
      const parts=routeFor(song,score.timeline).map(r=>r.start+1===r.end?r.end:(r.start+1)+'–'+r.end);
      const missing=[];
      const has=key=>song.navigation.some(v=>v.sign===key||v.jump===key);
      if(song.navigation.some(v=>v.jump?.startsWith('ds'))&&!has('segno'))missing.push('Segno');
      if(song.navigation.some(v=>v.jump?.endsWith('Coda'))&&!has('coda'))missing.push('Coda');
      if(song.navigation.some(v=>v.jump?.endsWith('Coda')&&v.jump!=='toCoda')&&!has('toCoda'))missing.push('To Coda');
      if(song.navigation.some(v=>v.jump?.endsWith('Fine'))&&!has('fine'))missing.push('Fine');
      preview.value='Play bars  '+parts.slice(0,12).join(' → ')+(parts.length>12?' …':'')+
        (missing.length?' · Add '+missing.join(' and '):'');
      apply.disabled=false;
    }catch(e){preview.value=e.message;apply.disabled=true;}
  };
  for(const b of [left,right])b.onclick=()=>{b.setAttribute('aria-pressed',b.getAttribute('aria-pressed')!=='true');refresh();};
  panel.onchange=refresh;
  inputs.clearOrder.onclick=()=>{load();refresh();};
  load(m);refresh();
  return ()=>navigation;
}
