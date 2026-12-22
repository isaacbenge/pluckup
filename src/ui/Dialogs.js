import {navigationEditor,navigationFields} from './NavigationEditor.js';
import {initialSettings,fields} from '../music/timeline.js';
import {LAYER,MACROS,TEMPO,builtins as INSTRUMENTS,previewPitch,pitchName} from '../music/definitions.js';
import {spectrum,component,limit} from '../audio/synthesis.js';
import {button,keyOptions,meterOptions,meterValue} from './layout.js';
import {safeText} from '../music/workshop.js';
import {icon} from './icons.js';
import {surface} from './Score.js';

const $ = selector => document.querySelector(selector);
export function download(name,blob) {
  const url = URL.createObjectURL(blob);
  const link=document.createElement('a');
  link.href=url;
  link.download=name.replace(/[<>:"/\\|?*]/g,'-');
  link.click();
  setTimeout(()=>URL.revokeObjectURL(url),60000);
}
export class Dialogs {
  constructor(api,theme) {
    this.api=api;
    this.theme=theme;
    this.dialog=$('#dialog');
    this.body=$('#dialogBody');
    $('.dismiss').onclick=()=>this.dialog.close();
    this.dialog.onclose=()=>this.api.cancelExport();
    this.dialog.onclick=e=>{ if(e.target===this.dialog) {
      const r=this.dialog.getBoundingClientRect();
      if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom) this.dialog.close();
    }};
  }
  show(title,content,wide=false) {
    $('#dialog h2').textContent=title;
    this.dialog.classList.toggle('wide',wide);
    this.body.innerHTML=content;
    if(!this.dialog.open) this.dialog.showModal();
    this.dialog.scrollTop=0;
  }
  // These dialogs issue local commands. An embedded host can disable native
  // form submission before a submit event reaches the application.
  bindForm(form,apply) {
    const button=form.querySelector('[data-apply]');
    button.onclick=()=>{if(form.reportValidity())apply();};
    form.onkeydown=e=>{
      if(e.key==='Enter'&&!e.isComposing&&e.target.tagName==='INPUT'){
        e.preventDefault();
        if(!e.repeat)button.click();
      }
    };
  }
  prompt(title,value,action,max) {
    this.show(title,`<form><input required aria-label="${title}" ${max?`type="number" min="1" max="${max}"`:'maxlength="80"'}><button type="button" data-apply class="accent">${max?'Go to bar':'Rename'}</button></form>`);
    const field=$('#dialogBody input');
    field.value=value;field.focus();field.select();
    this.bindForm(field.form,()=>{
      if(!field.value.trim()) return;
      action(field.value.trim());this.dialog.close();
    });
  }
  tuplet(initial,apply){
    this.show('Custom tuplet',`<form class="settings" id="ratioForm">
      <div class="settingsGrid"><label>Play this many<input type="number" name="count" required min="2" max="16" value="${initial?.count??3}"></label>
      <label>In the time of<input type="number" name="space" required min="1" max="16" value="${initial?.space??2}"></label></div>
      <p>Use the chosen note value. For example, 5 in the time of 4 fits five eighth notes into two beats in 4/4.</p>
      <button type="button" data-apply class="accent">Use tuplet</button>
    </form>`);
    const form=$('#ratioForm');
    this.bindForm(form,()=>{apply({count:+form.elements.count.value,space:+form.elements.space.value});this.dialog.close();});
  }
  settings(bar,current=initialSettings,apply,reset,local,score,expand=false) {
    const fresh=bar===null;
    this.show(fresh?'New project':'Bar '+(bar+1)+' settings',`<form class="settings">
      ${fresh?'<label>Project name<input name="projectName" maxlength="80" placeholder="Untitled"></label>':''}
      <div class="settingsGrid">
        <label>Key signature<select name="key">${keyOptions}</select></label>
        <label>Time signature<select name="meter">${meterOptions}</select></label>
      </div>
      <label>Tempo <small>Quarter notes per minute</small>
        <div class="bpmStepper">
          <button type="button" title="Slower" aria-label="Slower" data-step="-1">${icon('minus')}</button>
          <input required type="number" name="bpm" min="${TEMPO[0]}" max="${TEMPO[1]}" aria-label="Tempo in BPM">
          <button type="button" title="Faster" aria-label="Faster" data-step="1">${icon('plus')}</button>
        </div>
      </label>
      ${fresh?'':`<fieldset><legend>Apply changes</legend>
        <label><input name="scope" type="radio" value="after" checked>From this bar</label>
        <label><input name="scope" type="radio" value="only">This bar only</label>
      </fieldset>
      <p>Each setting lasts until its next change. A new key keeps existing pitches. A new time signature moves bar lines around the notes.</p>`}
      ${fresh?'':navigationFields}
      <div class="formActions">
        ${reset?`<button type="button" id="inherit">${bar?'Inherit previous bar':'Reset this bar'}</button>`:''}
        <button type="button" id="cancelSettings">Cancel</button>
        <button type="button" data-apply class="accent">${fresh?'Create project':'Apply'}</button>
      </div>
    </form>`);
    const form=$('.settings'),inputs=form.elements;
    for(const field of fields) inputs[field].value=current[field];
    if(local) inputs.scope.value='only';
    const navigation=fresh?null:navigationEditor(form,score,bar,expand);
    for(const step of form.querySelectorAll('[data-step]'))
      step.onclick=()=>inputs.bpm.stepUp(+step.dataset.step);
    $('#cancelSettings').onclick=()=>this.dialog.close();
    if(reset) $('#inherit').onclick=()=>{reset();this.dialog.close();};
    (fresh?inputs.projectName:inputs.key).focus();
    this.bindForm(form,()=>{
      const data={key:inputs.key.value,meter:meterValue(inputs.meter.value),bpm:+inputs.bpm.value};
      if(fresh) data.title=inputs.projectName.value.trim()||'Untitled';
      else for(const field of fields) {
        const extend=inputs.scope.value==='after'&&local?.[field]!=null;
        if(!extend&&data[field]===current[field]) delete data[field];
      }
      if(Object.keys(data).length||navigation)apply(data,inputs.scope?.value==='only',navigation?.());
      this.dialog.close();
    });
  }
  addStaff(add,workshop) {
    this.show('Add staff',`<p>Choose an instrument. All staves share one key, time signature and tempo.</p>
      <button id="makeInstrument"><img src="./assets/workshop.svg" alt=""><span><b>Instrument Workshop</b>Make an instrument from a recording</span>${icon('right',18)}</button>
      <div class="instrumentGrid">${Object.entries(INSTRUMENTS).map(([id,info])=>`<button data-add="${id}">
        <img src="./assets/${id}.svg" alt="">${info.label}</button>`).join('')}</div>`,true);
    $('#makeInstrument').onclick=workshop;
    for(const button of this.body.querySelectorAll('[data-add]')) button.onclick=()=>{
      this.dialog.close();
      add(button.dataset.add);
    };
  }
  removeStaff(id) {
    const {tracks,rows}=this.api.getSnapshot();
    const index=tracks.findIndex(t=>t.id===id);
    const label=safeText(tracks[index].board?.name??INSTRUMENTS[tracks[index].instrument].label);
    const remove=()=>this.api.removeTrack(id);
    if(!rows.get(id).length) return remove();
    this.show('Remove staff?',`<p>Remove staff ${index+1} (${label}) and its notes and rests? You can undo this change.</p>
      <div class="formActions"><button id="keepStaff">Cancel</button>
      <button class="accent" id="confirmRemove">Remove staff</button></div>`);
    $('#keepStaff').onclick=()=>this.dialog.close();
    $('#confirmRemove').onclick=()=>{this.dialog.close();remove();};
    $('#keepStaff').focus();
  }
  guide() {
    this.show('Quick guide',`<p><b>Staves.</b> Add staff creates another row in the same song. Click the instrument name to switch sounds or Instrument Settings to shape it. M mutes a row. S solos one or more rows. Both affect playback and exports. Click Tone field to see the mix.</p>
    <p><b>Playback time.</b> Click the timer and type minutes and seconds or total seconds. For example, 1:02.5 and 62.5 reach the same spot. Enter jumps to that point, counting repeats and jumps in playback order. Escape cancels.</p>
    <p><b>Instrument Workshop.</b> Under Add staff or Instrument Settings, select a sound, trim up to 3 seconds and compare the cleanup. Shape the suggested family, listen to the keys or pads, then apply. Pads enter notes in Draw mode. Select mode lets you audition them. Save a portable instrument for other projects.</p>
    <p><b>One performance.</b> Choose Find held &amp; short notes for winds, reeds, brass or a bowed string. Check the family and listen to each take before building. Short notes and Staccato use the detached takes. On a string staff, right-click a note and open String sound to choose Arco or Pizzicato.</p>
    <p><b>Multiple recordings.</b> Start with the main take, then choose a role for each extra file or another section of the same recording. Low and high notes map automatically. Compare Main only and With takes, then choose Shape instrument.</p>
    <p><b>Note length.</b> Listen to Short and Long on the root key. New pads follow the score. One shot keeps the original timing. Use All pads follow score to update an older board.</p>
      <p>Open <b>Amp &amp; effects</b> in Instrument Settings on electric guitar, electric bass, electric keys or a Workshop plucked string. Compare Dry and With effects, then Apply to staff. Switch the amp off and apply to bypass it without losing your settings.</p>
    <p><b>Write.</b> Pick a duration (1–8) and click a line or space. D draws, V selects, E erases and R toggles rests. Add different pitches at the same time for a chord. Rests clear overlapping notes on that staff.</p>
      <p><b>Navigate.</b> Middle-drag the score to pan. Scroll anywhere on the score to move vertically. Use + and − to resize the notes and staves. Shift + wheel or swipe horizontally on a trackpad to move through time.</p>
      <p><b>Rhythm.</b> Use the dotted note (.) or Shift + click for two dots. Open the 3 menu for duplets through nonuplets or a custom ratio. Choose Straight notes to finish. In Select mode this repacks the selected notes and rests in time order.</p>
      <p><b>Connections.</b> Select adjacent notes. T ties matching pitches into one sound. T on one note extends it if necessary. S slurs different pitches. Press the same button again to remove a connection. G adds a grace note. Choose its interval in semitones beside the button.</p>
      <p><b>Repeats &amp; jumps.</b> Right-click the ruler or open ⋯ on a bar. Mark the beginning and end of a repeat, choose endings or set a jump. Check the playback order above Apply. The order controls playback and all exports.</p>
    <p><b>Edit.</b> Drag a note or select it and use ↑ ↓ for semitones, ← → for timing, or Delete. In Select mode a duration changes the selected event. Zoom in for short notes.</p>
    <p><b>Select.</b> Press V and drag a box from an empty area. Shift-click adds or removes notes. Ctrl or ⌘ + A selects the active staff. Copy to another staff by clicking its number before pasting. Copy with Ctrl or ⌘ + C, click the ruler to set the destination and paste with Ctrl or ⌘ + V. Each paste advances the cursor.</p>
    <p><b>Bars.</b> Click ⋯ beside a bar number to set key, time signature and tempo. The top controls change these from the playhead bar. Key signatures apply to staff entry. Choose ♮ to override them.</p>
    <p><b>Expression.</b> Right-click a note or press X with a selection. Right-click empty space to start a staff marking at the current snap grid. Blue labels continue until changed. Use End here to stop them or Remove mark to restore what came before. Rust labels apply to individual notes. Click a label to edit it.</p>
    <p><b>Hairpins.</b> Select a passage or one held note. Choose Expression, click &lt; or &gt;, set both dynamics and apply. Choosing a fixed dynamic removes the hairpin from the selected notes.</p>
    <p><b>Drums.</b> Add a Drum Kit staff. Tap pads in Draw mode and hold Shift to layer hits on a beat. Under Instrument Settings choose Customize drum kit to audition pieces, set their tuning and change equipment. Choose Drums in the Workshop to record a custom piece, then use Sound in the kit editor to assign it.</p>
    <p><b>Sound check.</b> In the Workshop, choose Sound check and load a separate note. Start comparisons blind to compare the model and a simple pitch shift by ear. The test note stays out of your instrument. On piccolo, oboe, trumpet and tuba, open Instrument Settings and choose Edit a Workshop copy to explore the original takes.</p>
    <p><b>Instrument techniques.</b> Try a piano roll with half pedal, a silent key held under another note, a clarinet trill or a muted horn. In the Workshop, choose Wind, Reed or Brass and try Scale before adding the staff. On strings, a strum rings across the chord while a sweep separates the pitches.</p>
    <p><b>Performance.</b> Use simultaneous pitches for strums, sweeps and arpeggios. Hammer-ons, pull-offs and slides fit inside a written note. In Instrument Settings, Humanize varies each attack. New take changes the variations and Undo brings them back.</p>
    <p><b>Keyboard.</b> In Draw mode, the piano enters notes at the playhead and advances it. Hold Shift for chords. In Select mode it auditions. Click the ruler or tone field to seek. Space plays or pauses, Home rewinds.</p>
    <p><b>TAB.</b> Choose a fret and click a string. Bass staves use four strings (E1–A1–D2–G2). Other staves use six-string guitar tuning. An × means there’s no available string. Score and TAB play the same pitches.</p>
    <p><b>Sound.</b> Open Tone editor to change individual sine waves. Try Single sine, duplicate it, then invert one copy to hear cancellation.</p>
    <p>Ctrl+Z undoes. Ctrl+Shift+Z redoes. Ctrl+S downloads an editable project. The title menu also opens files and starts new projects.</p>
    <p><b>Volume.</b> Master controls playback and previews. Instrument level affects exports too. Spectrum shows the input tones. FFT and Waveform show their sum before output leveling.</p>
    <small><a href="./licenses/instruments.txt" target="_blank" rel="noopener">Instrument credits</a> · MP3 uses <a href="https://lame.sourceforge.net/" target="_blank" rel="noopener">LAME</a> via <a href="https://github.com/shijinyu/lamejs" target="_blank" rel="noopener">lamejs</a>. MP4 uses mp4-muxer.</small>`);
  }
  formats() {
    const s=this.api.getSnapshot();
    this.show('Export audio or video',`<p>Render the whole song in stereo, including the last note’s release. Target −23 LUFS with a −4 dBTP ceiling. Master volume only affects playback.</p>
    ${[['WAV','24-bit PCM · 48 kHz'],['MP3','320 kbps · 48 kHz'],['MP4','720p · Animated tone field']].map(([name,desc])=>
      `<button class="format" data-format="${name.toLowerCase()}">${name}<small>${desc}</small>${icon('download',17)}</button>`).join('')}`);
    for(const b of this.body.querySelectorAll('button')) b.onclick=async()=>{
      const format=b.dataset.format;
      this.show('Rendering '+format.toUpperCase(),'<p id="status">Preparing…</p><progress max="100" value="0"></progress><button class="outlined" id="cancel">Cancel</button>');
      $('#cancel').onclick=()=>this.dialog.close();
      try {
        const file=await this.api.export(format,this.theme,n=>{
          $('progress').value=n;$('#status').textContent=n+'% complete';
        });
        download(s.song.title+'.'+format,file);
        this.dialog.close();
      } catch(e) {
        if(e.name==='AbortError') return;
        this.show('Could not export','<p></p>');
        $('#dialogBody p').textContent=e.message;
      }
    };
  }
  toneEditor(offset=0) {
    const {track}=this.api.getSnapshot();
    const {layers}=track.patch;
    const midi=previewPitch(track);
    const max=MACROS.harmonics[2];
    this.show('Tone editor',`<canvas id="tonePreview"></canvas>
    <div class="layerActions">
    ${button('listen','Preview '+pitchName(midi),'volume','Preview '+pitchName(midi),'accent')}
    <button class="outlined" id="sine">Single sine</button>
    <button class="outlined" id="resonance" aria-pressed="${track.patch.resonance}" title="Add detuned string copies and body resonances">Resonance</button>
    <button class="outlined" id="defaults">Reset instrument</button>
    <button class="outlined" id="addTone" ${layers.length>=max?'disabled':''}>+ Add tone</button>
    <span>${layers.length} / ${max} tones</span></div>
    <p>Resonance uses measured string envelopes. Level adjusts each harmonic in dB. Ratio multiplies pitch, offset delays the start and Invert flips polarity. Single sine isolates one pure wave.</p>
    <div class="layerTable"><table><thead><tr><th>#</th>${Object.values(LAYER).map(([label])=>`<th>${label}</th>`).join('')}<th colspan="4">Controls</th></tr></thead>
    <tbody>${layers.map((l,i)=>`<tr data-index="${i}"><td>${i+1}</td>${Object.entries(LAYER).map(([key,[name,min,max,step]])=>`<td><input aria-label="Tone ${i+1} ${name}" type="number" data-key="${key}" step="${step}" min="${min}" max="${max}" value="${l[key]}"></td>`).join('')}
      <td><button data-do="invert" aria-pressed="${l.invert}">Invert</button></td>
      <td><button data-do="mute" aria-pressed="${l.mute}">Mute</button></td>
      <td><button title="Duplicate tone" data-do="duplicate" ${layers.length>=max?'disabled':''}>${icon('copy')}</button></td>
      <td><button title="Delete tone" data-do="remove" ${layers.length===1?'disabled':''}>${icon('close')}</button></td></tr>`).join('')}</tbody></table></div>`,true);
    const table=$('.layerTable');
    table.scrollTop=offset;
    $('#listen').onclick=()=>this.api.preview(midi);
    $('#sine').onclick=()=>{this.api.setTone('sine');this.toneEditor();};
    $('#resonance').onclick=()=>{this.api.setTone('resonance',!track.patch.resonance);this.toneEditor(table.scrollTop);};
    $('#defaults').onclick=()=>{this.api.setTone('reset');this.toneEditor();};
    $('#addTone').onclick=()=>{this.api.setTone('harmonics',layers.length+1);this.toneEditor(100000);};
    table.onchange=e=>{
      const field=e.target;
      if (!field.checkValidity() || field.value==='') {field.value=field.defaultValue;return;}
      field.defaultValue=field.value;
      this.api.layer(+field.closest('tr').dataset.index,'edit',{[field.dataset.key]:Number(field.value)});
      this.drawWaves();
    };
    table.onclick=e=>{
      const b=e.target.closest('button');
      if (!b) return;
      const action=b.dataset.do,index=+b.closest('tr').dataset.index;
      this.api.layer(index,action,{[action]:b.getAttribute('aria-pressed')!=='true'});
      this.toneEditor(table.scrollTop);
    };
    this.drawWaves();
  }
  drawWaves() {
    const {c,w,h}=surface($('#tonePreview'));
    const {track}=this.api.getSnapshot();
    const tones=spectrum(track,previewPitch(track));
    const theme=this.theme;
    c.font='11px Consolas, monospace';
    c.fillStyle=theme.text;
    c.fillText(pitchName(previewPitch(track))+'   /   SUM',15,20);
    for (let n=0;n<Math.min(6,tones.length)+1;n++) {
      c.lineWidth=n===0?2:1;
      c.strokeStyle=n===0?theme.cream:theme.bands[n%4];
      c.globalAlpha=n===0?1:.53;
      c.beginPath();
      for(let x=0;x<w;x++) {
        const t=x/w*.025+track.patch.attack/1000;
        let y=0;
        const sample=l=>component(l,t,1,true);
        if(n>0) y=sample(tones[n-1]);
        else for(const l of tones) y+=sample(l);
        c.lineTo(x,h/2+limit(y)*h*.56);
      }
      c.stroke();
    }
  }
}
