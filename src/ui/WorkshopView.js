import {clamp,pitchName} from '../music/definitions.js';
import {families,sourceMix,defaultBoard,padPitch,safeText as esc} from '../music/workshop.js';
import {showNext} from './WorkshopGuide.js';
import {findNotes} from './WorkshopScan.js';
import {takeRoles,mappedNotes,pluckDetail,maxInstrumentBytes,fittedSteps,detectedNote,registerFor,replaceMain} from '../music/references.js';
import {showCheck,checkTake} from './WorkshopCheck.js';
import {showReferences,mainTake} from './WorkshopReferences.js';
import {pieces,makeKit} from '../music/ensemble.js';
import {surface} from './Score.js';
import {icon} from './icons.js';

const format='pluck-board-1';
const time=s=>Math.floor(s/60)+':'+(s%60).toFixed(3).padStart(6,'0');
const opt=(key,label,selected)=>`<option value="${key}" ${selected?'selected':''}>${esc(label)}</option>`;
const range=(id,label,value,min=0,max=100)=>`<label class="wsRange"><span>${label}</span><output>${value}</output>
  <input id="${id}" type="range" min="${min}" max="${max}" value="${value}" aria-label="${label}"></label>`;
const preview=(id,text)=>`<button class="outlined" id="${id}">${icon('play',13)}${text}</button>`;
const stepName={bow:'Sustained harmonics suggest a bowed string.',pluck:'Related peaks suggest a vibrating string.',hollow:'A short impact excites several resonances.',
  wind:'A stable, clear tone suggests an air jet.',reed:'A sustained harmonic pattern suggests a reed.',brass:'A sustained stack of harmonics suggests brass.',
  skin:'Low modes ring after a strike.',chime:'Narrow peaks carry on after the attack.',
  drops:'Brief high-frequency contacts suggest droplets.',scratch:'A noisy texture changes through the clip.'};

// The draft lives only for the lifetime of the dialog. No mutation of the
// song occurs until the validated profile and board are committed together.
export default class WorkshopView {
  constructor(dialogs,add,done,download) {
    this.dialogs=dialogs;this.api=dialogs.api;this.add=add;this.done=done;this.download=download;
    this.theme=dialogs.theme;this.pad=0;this.serial=0;
    const {track}=this.api.getSnapshot();
    this.existing=!add&&track.board;
    this.drumSlot=38;
    this.pitchedDrum=this.existing?.family==='skin';
    this.name='New instrument';this.main=this.latest=null;this.windows={};this.inbox=[];this.scanWindows=new WeakMap();
    this.cleanup=55;this.channel='mix';
    dialogs.show('Instrument Workshop','<div id="workshop"></div>',true);
    this.root=dialogs.body.querySelector('#workshop');
    dialogs.dialog.addEventListener('close',()=>{
      this.serial++;this.closed=true;clearTimeout(this.timer);this.api.cancelAnalysis();
      this.retained=this.check=this.raw=this.fit=this.audio=this.main=this.latest=this.file=this.prior=null;
      this.windows={};this.inbox=[];
    },{once:true});
    const copy=!add&&!track.board&&this.api.presetBoard(track.instrument);
    if(copy)this.edit(copy);
    else if(this.existing)this.edit({format,board:track.board,profile:track.profile});
    else this.choose();
  }
  el(id){return this.root.querySelector('#'+id);}
  view(html){
    this.root.innerHTML=html+'<div id="wsError" role="alert" hidden></div>';
    this.dialogs.dialog.scrollTop=0;
  }
  error(e) {
    if(this.closed||e?.message==='Cancelled')return;
    const box=this.el('wsError');
    box.hidden=false;box.textContent=e.message||e;
    box.scrollIntoView({block:'nearest'});
  }
  bind(id,fn) {
    this.el(id).onclick=async()=>{try{this.el('wsError').hidden=true;await fn();}catch(e){this.error(e);}};
  }
  choose(){
    if(this.data){
      const {data,main,latest,windows,pad,inbox,retained,check}=this;
      this.prior={data,main,latest,windows,pad,inbox,retained,check};
      this.retained=this.check=null;
      this.data=this.main=this.latest=null;this.windows={};this.pad=0;
    }
    this.linked=null;this.role=null;
    this.inbox=[];
    this.serial++;clearTimeout(this.timer);this.api.cancelAnalysis();this.audio=this.fit=null;
    this.view(`<div class="wsLead">${this.add?'Add a new staff':'Replace this staff’s instrument'} · Processed on this device</div>
      <div class="wsChoices">
      <button id="wsDrop"><img src="./assets/workshop.svg" alt=""><strong>Choose a recording</strong>
        <span>Drop a file here or browse</span>
        <small>Trim one sound or find plucked, bowed and wind notes in one file.</small></button>
      <button id="wsMultiple"><span class="takeStack" aria-hidden="true">${icon('layers',49)}</span>
        <strong>Multiple recordings</strong><span>Start with a main take</span>
        <small>Add different notes, dynamics or mutes from one file or several.</small></button>
      </div>
      <input type="file" id="wsFile" accept="audio/*,video/*,.wav,.mp3,.ogg,.m4a,.flac,.webm,.mp4,.json" hidden>
      <div class="wsRow"><b>My instruments</b><button class="outlined" id="wsImport">Open instrument file</button></div>
      <div id="wsLibrary">Checking local library…</div>
      ${this.prior?'<button class="outlined" id="wsBack">Back to instrument</button>':''}`);
    const file=this.el('wsFile'),drop=this.el('wsDrop');
    file.onchange=()=>this.open(file.files[0]);
    this.bind('wsDrop',()=>file.click());this.bind('wsImport',()=>file.click());
    this.bind('wsMultiple',()=>showReferences(this,'main'));
    const multi=this.el('wsMultiple');
    multi.ondragover=e=>{e.preventDefault();multi.classList.add('over');};
    multi.ondragleave=()=>multi.classList.remove('over');
    multi.ondrop=e=>{e.preventDefault();this.openTakes(e.dataTransfer.files,'main');};
    if(this.prior)this.bind('wsBack',()=>{Object.assign(this,this.prior);this.design();});
    drop.ondragover=e=>{e.preventDefault();drop.classList.add('over');};
    drop.ondragleave=()=>drop.classList.remove('over');
    drop.ondrop=e=>{e.preventDefault();const files=e.dataTransfer.files;
      if(files.length>1)this.openTakes(files,'main');else this.open(files[0]);};
    this.library();
  }
  async library(){
    const target=this.el('wsLibrary');
    try{
      const rows=await this.api.listBoards();
      if(!target.isConnected)return;
      target.textContent=rows.length?'':'Save an instrument here to use it in another song.';
      for(const {key,data} of rows) {
        const row=document.createElement('div');
        row.innerHTML=`<button class="outlined">${esc(key)}</button><button aria-label="Remove saved instrument">${icon('trash',14)}</button>`;
        row.firstChild.onclick=()=>{try{this.edit(data);}catch(e){this.error(e);}};
        row.lastChild.onclick=async()=>{
          if(row.lastChild.textContent!=='Remove?'){row.lastChild.textContent='Remove?';return;}
          try{await this.api.removeBoard(key);this.library();}catch(e){this.error(e);}
        };
        target.append(row);
      }
    }catch{target.textContent='Storage unavailable here. Use portable instrument files.';}
  }
  openTakes(files,role){
    const [first,...rest]=files;
    if(!first)return;
    if(rest.length+this.inbox.length>6){this.error('Choose a main recording and up to six extra files.');return;}
    this.inbox.push(...rest);
    return this.open(first,{role});
  }
  back(){
    this.serial++;clearTimeout(this.timer);this.api.cancelAnalysis();
    this.fit=this.raw=this.audio=null;
    if(this.role==='pitch')this.design();
    else if(this.role==='check')showCheck(this);
    else if(this.role)showReferences(this,this.role);
    else if(this.data)this.design();
    else this.choose();
  }
  async open(file,{linked=null,role=null,window=null}={}){
    if(!file)return;
    this.role=role;
    const token=++this.serial;
    clearTimeout(this.timer);this.api.stopPreview();
    try{
      if(!linked&&!role&&/\.json$/i.test(file.name)){
        if(file.size>maxInstrumentBytes)throw Error('This instrument file is too large.');
        const data=JSON.parse(await file.text());
        if(token===this.serial)this.edit(data);
        return;
      }
      this.file=file;
      this.name=file.name.replace(/\.[^.]+$/,'').trim().slice(0,48)||'New instrument';
      this.view('<div class="wsBusy">Reading the recording…</div><button id="wsAbort" class="outlined">Cancel</button>');
      this.bind('wsAbort',()=>this.back());
      const audio=await this.api.analyze({op:'open',file});
      if(token!==this.serial)return;
      this.audio=audio;
      this.start=window?.start??audio.start;this.length=window?.length??Math.min(3,audio.duration);
      this.channel=window?.channel??'mix';this.cleanup=window?.cleanup??55;
      this.linked=linked;this.retrim=!role&&!!window&&window===this.main;
      this.previousInterval=null;
      if(role&&role!=='main'&&window&&window===this.windows[role]){
        const p=this.data.profile,prev=p.references.takes[role];
        if(registerFor(p,role,prev.fit).steps!==prev.steps)this.previousInterval=prev.steps;
      }
      this.autoScan=!window&&!linked&&!this.data&&!this.inbox.length&&(!role||role==='main')&&audio.duration>3;
      this.fit=null;this.trim();
    }catch(e){if(token===this.serial){this.back();this.error(e);}}
  }
  trim(){
    const {duration,channels,sampleRate}=this.audio;
    const role=this.role,main=role==='main',pitch=role==='pitch'?this.pitchRequest:null;
    const definition=pitch?{label:pitchName(pitch.midi),guide:pitch.text}:main?mainTake:role==='check'?checkTake:takeRoles[role];
    const action=pitch?(pitch.replace?'Replace ':'Add ')+definition.label:role==='check'?'Compare note':main?'Use main take':role?(this.data.profile.references?.takes[role]?'Replace':'Add')+' '+definition.label.toLowerCase():
      this.linked?'Add source detail':'Shape instrument';
    this.view(`<div class="wsRow"><strong>${role?definition.label+' · ':''}${esc(this.name)}</strong><button id="wsAnother" class="outlined">${role||this.retrim||this.linked?'Cancel':'Change file'}</button></div>
      <div class="wsLead">${time(duration)} · ${sampleRate/1000} kHz · ${channels===1?'Mono':'Stereo'} · Drag the window to choose one sound</div>
      ${main?`<small>${definition.guide}</small>`:role?`<small>${definition.guide} Main note · ${pitchName(this.data.board.root)} (${this.data.profile.rootHz.toFixed(1)} Hz)</small>`:''}
      ${this.linked?'<small>Match the original sound. Your tuning, resonances and pads will stay in place.</small>':''}
      ${(!role||main)&&!this.data&&!this.linked&&duration>=.65?`<div class="wsScan">
        <button class="outlined" id="wsSustain">${icon('layers',16)}Find held &amp; short notes</button>
        <small>Wind, reed, brass or bowed strings. Include the start of each note. Leave a brief pause between notes.</small>
        <button class="outlined" id="wsScan">${icon('layers',16)}Find plucked notes</button><small>Pluck normally and let each note ring before the next. Fast runs work too, with estimated tails. Scans up to 3 minutes.</small></div>`:''}
      <canvas id="wsWave" aria-label="Recording overview"></canvas>
      <input type="range" id="wsPosition" aria-label="Selection position" min="0" step="0.001">
      <div class="wsWindow settings">
        <label>Start (seconds)<input id="wsStart" type="number" step="0.001" min="0"></label>
        <label>Length (max 3 s)<input id="wsLength" type="number" min="0.015" max="3" step="0.001"></label>
        <label ${channels===1?'hidden':''}>Channel<select id="wsChannel">${['mix','left','right'].map(v=>opt(v,v,this.channel===v)).join('')}</select></label>
        ${range('wsCleanup','Cleanup',this.cleanup)}
      </div>
      <div class="wsRow"><b>Selected sound</b><output class="wsTime" id="wsTime"></output></div>
      <canvas id="wsDetail" aria-label="Selected waveform"></canvas>
      <div class="wsRow" id="wsCompare">${preview('wsRaw','Original')}${preview('wsClean','Cleaned')}${preview('wsRemoved','Removed noise')}</div>
      <div id="wsAnalysis" role="status">Analyzing…</div>
      <div class="wsFooter">
        <button class="outlined" id="wsIsolate" hidden>Use first scrape</button>
        <button class="accent" id="wsDesign" disabled>${action} ${icon('right',14)}</button></div>`);
    this.bind('wsAnother',()=>role||this.retrim||this.linked?this.back():this.choose());
    if(this.el('wsScan')){
      this.bind('wsScan',()=>findNotes(this,'scan'));
      this.bind('wsSustain',()=>findNotes(this,'sustain'));
    }
    const input=this.el('wsPosition'),wave=this.el('wsWave');
    const change=(start,len)=>{
      this.length=clamp(len||.015,.015,Math.min(3,duration));
      this.start=clamp(start||0,0,duration-this.length);
      this.el('wsStart').value=this.start.toFixed(3);this.el('wsLength').value=this.length.toFixed(3);
      input.max=duration-this.length;input.value=this.start;input.disabled=this.length===duration;
      this.el('wsTime').textContent=time(this.start)+' – '+time(this.start+this.length);
      this.draw(wave,this.audio.peaks,this.start/duration,this.length/duration);
      this.schedule();
    };
    // Once the user starts trimming, stay on the waveform.
    for(const field of [wave,input,this.el('wsStart'),this.el('wsLength'),this.el('wsCleanup'),this.el('wsChannel')]){
      const manual=()=>{this.autoScan=false;};
      field.addEventListener('pointerdown',manual);
      field.addEventListener('keydown',manual);
    }
    input.oninput=()=>change(+input.value,this.length);
    this.el('wsStart').onchange=e=>change(+e.target.value,this.length);
    this.el('wsLength').onchange=e=>change(this.start,+e.target.value);
    this.el('wsCleanup').oninput=e=>{this.cleanup=+e.target.value;e.target.previousElementSibling.value=this.cleanup;this.schedule();};
    this.el('wsChannel').onchange=e=>{this.channel=e.target.value;this.schedule();};
    const move=e=>change(e.offsetX/wave.clientWidth*duration-this.length/2,this.length);
    wave.onpointerdown=e=>{wave.setPointerCapture(e.pointerId);move(e);};
    wave.onpointermove=e=>{if(wave.hasPointerCapture(e.pointerId))move(e);};
    for(const [key,id] of [['raw','wsRaw'],['clean','wsClean'],['removed','wsRemoved']])
      this.bind(id,()=>this.api.playClip(this.fit?.[key]??this.raw,this.raw));
    this.bind('wsIsolate',()=>{
      const {start,length}=this.fit.metrics.stroke;
      const from=this.start+start;
      change(from,Math.min(length,duration-from));
    });
    this.bind('wsDesign',()=>{
      const {profile}=this.fit;
      const selection={file:this.file,start:this.start,length:this.length,cleanup:this.cleanup,channel:this.channel};
      if(role==='check'){
        const {clean,warnings}=this.fit;
        this.check={clean,profile,warnings,name:this.name};
        this.back();return;
      }
      if(pitch){
        this.data=this.api.setMappedPitch(this.data,pitch,profile);
        this.latest=selection;
        this.scanWindows.set(profile.frames,selection);
        this.back();return;
      }
      if(role&&!main){
        this.data=this.api.changeReference(this.data,role,profile,this.previousInterval);
        this.windows[role]=this.latest=selection;
        this.inbox=this.inbox.filter(f=>f!==this.file);
        this.back();return;
      }
      const replacing=this.retrim||main&&this.data;
      const fitted=replacing?replaceMain(this.data.profile,profile):profile;
      selection.clean=this.fit.clean;
      this.retained=this.check=null;
      this.api.cancelAnalysis();this.audio=this.raw=this.fit=null;
      this.main=selection;
      if(!this.retrim&&!main){this.latest=null;this.windows={};}
      if(this.linked){
        this.data={format,profile:{...this.linked.profile,frames:profile.frames},board:this.linked.board};
        this.design();return;
      }
      const root=clamp(detectedNote(profile),21,108);
      if(replacing){
        const {profile:old,board}=this.data;
        delete board.tracking;
        if(board.root===clamp(detectedNote(old),21,108))board.root=root;
        if(!old.references&&board.family===old.suggestion)board.family=profile.suggestion;
        this.data={...this.data,profile:fitted};
      }else this.data={format,profile,board:defaultBoard(this.name,profile.suggestion,root)};
      if(!replacing&&this.data.board.family==='pluck')this.data.board.detail=pluckDetail;
      if(main){
        this.latest=selection;this.inbox=this.inbox.filter(f=>f!==this.file);
        showReferences(this,'main');
      }else this.design();
    });
    change(this.start,this.length);
  }
  draw(canvas,signal,from,width) {
    if(!canvas)return;
    const {c,w,h}=surface(canvas);
    if(!w)return;
    const theme=this.theme;
    c.fillStyle=theme.dark;c.fillRect(0,0,w,h);
    let peak=.0001;
    for(const x of signal)peak=Math.max(peak,Math.abs(x));
    if(width!==undefined){
      c.fillStyle=theme.blue;c.globalAlpha=.52;
      c.fillRect(from*w,0,Math.max(3,width*w),h);c.globalAlpha=1;
    }
    for(let i=0;i<w;i+=2){
      let a=0;
      for(let j=Math.floor(i/w*signal.length);j<Math.min(signal.length,(i+2)/w*signal.length);j++)a=Math.max(a,Math.abs(signal[j]));
      c.fillStyle=width===undefined||i/w>=from&&i/w<=from+width?theme.orange:theme.light;
      const size=Math.max(.7,a/peak*h*.43);
      c.fillRect(i,h/2-size,1.5,2*size);
    }
    if(width!==undefined){
      c.strokeStyle=theme.cream;c.lineWidth=2;
      c.strokeRect(from*w,1,Math.max(3,width*w),h-2);
    }
  }
  schedule(){
    clearTimeout(this.timer);
    const id=++this.serial;
    this.el('wsAnalysis').textContent='Analyzing…';this.fit=null;
    this.el('wsIsolate').hidden=true;
    this.el('wsError').hidden=true;
    for(const el of this.root.querySelectorAll('#wsCompare button,#wsDesign'))el.disabled=true;
    this.timer=setTimeout(async()=>{
      const request={start:this.start,length:this.length,channel:this.channel,cleanup:this.cleanup};
      try{
        const {raw}=await this.api.analyze({op:'window',...request});
        if(id!==this.serial)return;
        this.raw=raw;this.draw(this.el('wsDetail'),raw);this.el('wsRaw').disabled=false;
        const strings=this.data?.board.family==='pluck'&&['low','high','repeat','soft','hard','pitch'].includes(this.role);
        const result=await this.api.analyze({op:'fit',...request,strings});
        if(id!==this.serial)return;
        this.fit=result;const {profile:p,warnings}=result;
        if(this.autoScan&&p.bore&&this.el('wsSustain')){
          this.autoScan=false;
          return findNotes(this,'sustain');
        }
        this.autoScan=false;
        for(const el of this.root.querySelectorAll('#wsCompare button,#wsDesign'))el.disabled=false;
        this.el('wsIsolate').hidden=!(result.metrics.stroke?.count>1);
        const extra=this.role&&this.role!=='main';
        let title=extra?'Check this take':'Suggested · '+families[p.suggestion].label;
        if(extra){
          const {profile}=this.data;
          if(this.role==='check'){
            title=p.pitched?'Test note · '+pitchName(clamp(detectedNote(p),21,108)):'Test note · check the key';
          }else if(this.role==='pitch'){
            const key=this.pitchRequest.midi;
            const guess=this.data.board.root+fittedSteps(profile,p);
            title='Map to '+pitchName(key)+' · '+p.rootHz.toFixed(1)+' Hz';
            if(!p.pitched||guess!==key)warnings.unshift('Check the note before mapping it to '+pitchName(key));
          }else if(takeRoles[this.role].direction){
            const {estimated,relative}=registerFor(profile,this.role,p);
            if(relative&&profile.pitched&&p.pitched)warnings.unshift('No clear change in the chosen direction. Try a different note');
            title=estimated?'Using the '+takeRoles[this.role].label.toLowerCase()+' as a tone reference':'Pitch range detected automatically';
          }else if(this.role!=='mute'&&Math.abs(fittedSteps(profile,p))>1)warnings.unshift('Pitch differs from the main note');
          if(families[this.data.board.family].engine==='air'&&!p.bore)warnings.unshift('No steady tone. Try holding a note for 1–2 seconds');
          const duplicate=Object.entries(profile.references?.takes??{}).find(([role,t])=>role!==this.role&&t.fit.frames.data===p.frames.data);
          const mapped=[...profile.references?.keys??[],...profile.references?.styles??[]];
          const active=mapped.map(t=>this.scanWindows.get(t.fit.frames));
          if(profile.frames?.data===p.frames.data)warnings.unshift('Same audio as the main take');
          else if(duplicate)warnings.unshift('Same audio as '+takeRoles[duplicate[0]].label);
          else if(this.role==='check'&&mapped.some(t=>t.fit.frames.data===p.frames.data))warnings.unshift('Same audio as a mapped note');
          else if(this.role==='check'&&[this.main,...Object.values(this.windows),...active].some(w=>
            w&&w.file.name===this.file.name&&w.file.size===this.file.size&&w.file.lastModified===this.file.lastModified&&
            Math.min(w.start+w.length,this.start+this.length)-Math.max(w.start,this.start)>.01)){
            warnings.unshift('This section overlaps a recording used to build the sound. Try another note');
          }
        }
        const hint=p.ridges?'Rapid taps excite the same resonance, as on a güiro.':stepName[p.suggestion];
        this.el('wsAnalysis').innerHTML=`<strong>${title}</strong> ${extra?'':hint}
          <small>${p.modes.length} modes · ${p.rootHz.toFixed(1)} Hz${p.course?' · Paired strings · '+p.course.cents.toFixed(1)+' ¢':''} ${warnings.length?' · '+warnings.join(' · '):''}</small>`;
      }catch(e){if(id===this.serial){this.el('wsAnalysis').textContent='Choose another region.';this.error(e);}}
    },140);
  }
  edit(data){
    const track=this.api.inspectBoard(data);
    this.retained=this.check=this.linked=this.main=this.latest=this.role=null;
    this.windows={};this.inbox=[];
    this.data={format,board:{...track.board,id:data.board.id},profile:track.profile};
    this.design();
  }
  design(){
    const {board:b,profile:p}=this.data;
    this.role=this.prior=null;
    const count=Object.keys(p.references?.takes??{}).length+(p.references?.keys?.length??0)+(p.references?.styles?.length??0);
    this.view(`<div class="wsRow"><button class="outlined" id="wsReturn">${icon('left',14)}${this.main?'Trim main recording':'Choose another sound'}</button>
      <button class="outlined" id="wsCheck">${icon('wave',16)}Sound check</button>
      <button class="outlined" id="wsTakes">${icon(count?'layers':'plus',16)}${count?'Manage recordings · '+(1+count):'Add recordings'}</button></div>
      <div id="wsNext" class="wsAdvice"></div>
      ${p.frames?`<div class="wsSource">
        ${range('wsMix','Source detail',sourceMix(p,b))}
        <div class="wsRow">${preview('wsModel','Model only')}${preview('wsCombined','My sound')}</div>
        <small id="wsDetailHint">Raise detail to keep words and textures. Saved instruments and songs can contain recognizable speech.</small>
      </div>`:`<div class="wsSource">
        <div><strong>Model only</strong><small>This older file saved the resonances but lost the timing of the sound. Select the original recording to restore its detail and keep your pads.</small></div>
        <input type="file" id="wsSourceFile" accept="audio/*,video/*,.wav,.mp3,.m4a,.flac,.mp4,.webm" hidden>
        <button class="outlined" id="wsRelink">Add original recording</button>
      </div>`}
      <div class="wsSplit settings">
        <section>
          <label>Instrument name<input type="text" id="wsName" maxlength="48" value="${esc(b.name)}"></label>
          <label>Sound family<select id="wsFamily">${Object.entries(families).map(([id,f])=>opt(id,f.label+(p.suggestion===id?' · suggested':''),id===b.family)).join('')}</select></label>
          <div class="wsDesc" id="wsHint"></div>
          <div class="wsRoot"><label>Root key<select id="wsRoot">${Array.from({length:88},(_,i)=>opt(i+21,pitchName(i+21),b.root===i+21)).join('')}</select></label>
            <label><input type="checkbox" id="wsTune" ${b.keepTuning?'checked':''}> Keep tuning</label>
            <label><input type="checkbox" id="wsFixed" ${b.unpitched?'checked':''}> Fixed pitch</label></div>
          ${range('wsBody','Body',b.body)}${range('wsTexture','Texture',b.texture)}
          <div id="wsKeys"></div>
          <small id="wsRangeNote"></small>
          <div class="wsRow wsLengths" id="wsStringPreview" hidden><b>String sound</b>${preview('wsArco','Arco')}${preview('wsPizz','Pizzicato')}</div>
          <div class="wsRow wsLengths"><b>Preview</b>${preview('wsShort','Short')}${preview('wsLong','Long')}${preview('wsScale','Scale')}</div>
        </section>
        <section id="wsDrums" hidden>
          <strong>Choose a drum pad</strong>
          <small id="wsDrumHint"></small>
          <div id="wsDrumPads"></div>
          <small>Save to library to use this sound in any kit under Instrument Settings → Customize drum kit → Sound.</small>
          <label><input id="wsDrumScale" type="checkbox"> Play as a pitched instrument instead</label>
        </section>
        <section id="wsBoard">
          <div class="wsRow"><strong>Soundboard</strong><button id="wsAllHold" class="outlined" hidden>All pads follow score</button></div>
          <small id="wsPadHint">Play a pad to edit its sound</small>
          <div id="wsPads"></div><div id="wsPadEditor"></div>
        </section>
      </div>
      <div class="wsFooter"><button id="wsStore" class="outlined">Save to library</button>
        <button class="outlined" id="wsDownload">Save file</button>
        <button class="accent" id="wsApply">${this.add?'Add staff':this.existing?'Apply changes':'Use on staff'}</button></div>`);
    this.bind('wsReturn',()=>this.main?this.open(this.main.file,{window:this.main}):this.choose());
    this.bind('wsCheck',()=>{this.api.stopPreview();showCheck(this);});
    this.bind('wsTakes',()=>showReferences(this));
    this.bind('wsArco',()=>this.api.previewStyle(this.data,b.root,'arco'));
    this.bind('wsPizz',()=>this.api.previewStyle(this.data,b.root,'pizzicato'));
    this.bind('wsShort',()=>this.api.previewLength(this.data,.125));
    this.bind('wsScale',()=>this.api.previewScale(this.data));
    this.bind('wsLong',()=>this.api.previewLength(this.data,4));
    this.bind('wsAllHold',()=>{
      const next=b.pads.every(p=>p.gate==='hold')?'hit':'hold';
      for(const pad of b.pads)pad.gate=next;
      this.padEditor();
    });
    if(p.frames){
      this.el('wsMix').oninput=e=>{b.detail=+e.target.value;e.target.previousElementSibling.value=b.detail;};
      this.bind('wsModel',()=>this.api.compareBoard(this.data,true));
      this.bind('wsCombined',()=>this.api.compareBoard(this.data,false));
    }else{
      this.bind('wsRelink',()=>this.el('wsSourceFile').click());
      this.el('wsSourceFile').onchange=e=>this.open(e.target.files[0],{linked:this.data});
    }
    this.el('wsName').oninput=e=>{b.name=e.target.value;};
    this.el('wsFamily').onchange=e=>{
      b.family=e.target.value;
      if(b.family==='pluck'&&this.main&&!this.retrim&&b.detail==null)b.detail=pluckDetail;
      if(families[b.family].engine)delete b.tracking;
      refresh();this.padEditor();
    };
    this.el('wsRoot').onchange=e=>{b.root=+e.target.value;refresh();};
    this.el('wsTune').onchange=e=>{b.keepTuning=e.target.checked;};
    this.el('wsFixed').onchange=e=>{b.unpitched=e.target.checked;refresh();this.padEditor();};
    for(const key of ['body','texture'])this.el(key==='body'?'wsBody':'wsTexture').oninput=e=>{
      b[key]=+e.target.value;e.target.previousElementSibling.value=b[key];
    };
    const active=this.api.getSnapshot().track;
    const addKit=this.add||!active.kit;
    const kit=addKit?makeKit():active.kit;
    const drum=()=>b.family==='skin'&&!this.pitchedDrum;
    const draft=()=>({...kit,[this.drumSlot]:{...kit[this.drumSlot],boardId:'recording'}});
    const sounds=new Map([['recording',this.data]]);
    const applyLabel=this.el('wsApply').textContent;
    this.el('wsDrumPads').innerHTML=pieces.map(p=>`<button data-slot="${p.midi}">${p.label}</button>`).join('');
    this.el('wsDrumScale').checked=this.pitchedDrum;
    this.el('wsDrumScale').onchange=e=>{this.pitchedDrum=e.target.checked;refresh();};
    for(const btn of this.root.querySelectorAll('[data-slot]')){
      btn.onclick=async()=>{
        this.drumSlot=+btn.dataset.slot;refresh();
        try{await this.api.previewKit(draft(),this.drumSlot,sounds,addKit);}catch(e){this.error(e);}
      };
    }
    const refresh=()=>{
      showNext(this,drum());
      const slot=pieces.find(p=>p.midi===this.drumSlot).label;
      this.el('wsDrums').hidden=b.family!=='skin';
      this.el('wsDrumPads').hidden=this.pitchedDrum;
      this.el('wsDrumHint').textContent=this.pitchedDrum?'This sound will use a melodic staff.':
        addKit?'Tap a pad to hear the sound in a new acoustic kit.':'Tap a pad to replace just that piece on the current drum staff.';
      for(const btn of this.root.querySelectorAll('[data-slot]'))btn.setAttribute('aria-pressed',+btn.dataset.slot===this.drumSlot);
      for(const el of this.root.querySelectorAll('#wsBoard,.wsRoot,.wsLengths,#wsKeys,#wsRangeNote'))el.hidden=drum();
      this.el('wsApply').textContent=drum()?(addKit?'Add kit · ':'Replace ')+slot:applyLabel;
      if(p.frames){
        this.el('wsMix').value=sourceMix(p,b);
        this.el('wsMix').previousElementSibling.value=sourceMix(p,b);
      }
      this.el('wsStringPreview').hidden=!['pluck','bow'].includes(b.family);
      const {engine,pitchedContact}=families[b.family];
      const air=engine==='air';
      this.el('wsPadHint').textContent=pitchedContact?'Semitones change pitch. One shot keeps the recorded length.':'Play a pad to edit its sound';
      if(p.frames)this.el('wsDetailHint').textContent=b.family==='bow'?
        'Keep the changing harmonics of the bow. Compare Arco and Pizzicato below.':air?
        'Source detail follows the recorded changes in tone, pressure and tuning. Use Scale to check the register.':
        pitchedContact?'At 100, hear the reconstructed recording alone on a natural hit. Longer notes add sustain.':
        'Raise detail to keep words and textures. Saved instruments and songs can contain recognizable speech.';
      this.el('wsHint').textContent=b.unpitched&&pitchedContact?
        'Fixed pitch keeps your original tuning on every key. Turn it off to transpose the whole sound.':
        b.family==='scratch'&&p.ridges?
        'Ridged scrape · '+p.ridges.length+' contacts. Each strike excites the body. Hold the key to continue the stroke.':
        families[b.family].hint+(air&&!p.bore&&!p.column?' No steady tone detected. Try holding one clear note for 1–2 seconds.':'');
      this.el('wsScale').disabled=b.unpitched;
      const axes=families[b.family].axes;
      this.el('wsBody').parentElement.firstChild.textContent=axes[0];
      this.el('wsTexture').parentElement.firstChild.textContent=axes[1];
      this.el('wsBody').setAttribute('aria-label',axes[0]);
      this.el('wsTexture').setAttribute('aria-label',axes[1]);
      const midi=[-12,-5,0,7,12].map(x=>b.root+x).filter(m=>m>=21&&m<=108);
      this.el('wsKeys').innerHTML=midi.map(m=>`<button data-listen="${m}" aria-pressed="${m===b.root}">${pitchName(m)}</button>`).join('');
      const notes=mappedNotes(p).map(n=>n+b.root).filter(n=>n>=21&&n<=108);
      this.el('wsRangeNote').textContent=notes.length>1?'Recorded keys · '+notes.map(pitchName).join(', ')+' · Other notes are estimated.':
        pitchedContact?'Pitch follows keys · '+pitchName(b.root)+' plays the main hit.':
        'A0 to C8 · Best near '+pitchName(b.root)+'. Distant keys are estimates.';
      const styles=p.references?.styles??[];
      const detached=styles.filter(t=>t.style==='staccato').map(t=>t.steps+b.root).filter(n=>n>=21&&n<=108).sort((a,b)=>a-b);
      if(detached.length&&(air||b.family==='bow')){
        this.el('wsRangeNote').textContent='Held · '+notes.map(pitchName).join(', ')+' / Staccato · '+detached.map(pitchName).join(', ')+'. Other notes are estimated.';
      }
      for(const el of this.root.querySelectorAll('[data-listen]'))el.onclick=()=>this.play(+el.dataset.listen);
      this.el('wsTune').disabled=b.unpitched;
      if(b.unpitched){
        this.el('wsRangeNote').textContent='All keys play one pitch. Clear Fixed pitch to play a scale.';
        this.el('wsPadHint').textContent='Fixed pitch is on. Semitone offsets are inactive.';
      }
      this.pads();
    };
    refresh();this.padEditor();
    this.bind('wsStore',async()=>{
      if((await this.api.listBoards()).some(row=>row.key===b.name)&&this.overwrite!==b.name) {
        this.overwrite=b.name;this.el('wsStore').textContent='Replace saved copy?';return;
      }
      await this.api.storeBoard(this.data);
      this.el('wsStore').textContent='Saved locally';this.overwrite=null;
    });
    this.bind('wsDownload',()=>{
      this.api.inspectBoard(this.data);
      this.download(b.name+'.instrument.json',new Blob([JSON.stringify(this.data)],{type:'application/json'}));
    });
    this.bind('wsApply',()=>{
      if(drum())this.api.applyKit(draft(),sounds,addKit);
      else this.api.applyBoard(this.data,this.add);
      this.dialogs.dialog.close();this.done();
    });
  }
  async play(midi,pad){
    try{await this.api.previewBoard(this.data,midi,pad);}catch(e){this.error(e);}
  }
  pads(){
    const b=this.data.board;
    this.el('wsPads').innerHTML=b.pads.map((pad,i)=>`<button data-work-pad="${i}" aria-pressed="${i===this.pad}"><span>${esc(pad.label)}</span><small>${pitchName(padPitch(b,i))}</small></button>`).join('');
    for(const el of this.root.querySelectorAll('[data-work-pad]'))el.onclick=()=>{
      this.pad=+el.dataset.workPad;this.play(padPitch(b,this.pad),this.pad);this.pads();this.padEditor();
    };
  }
  padEditor(){
    const p=this.data.board.pads[this.pad];
    const allHold=this.data.board.pads.every(p=>p.gate==='hold');
    const bulk=this.el('wsAllHold');
    bulk.hidden=allHold&&!families[this.data.board.family].pitchedContact&&!['pluck','bow'].includes(this.data.board.family);
    bulk.textContent=allHold?'Set all to One shot':'All pads follow score';
    this.el('wsPadEditor').innerHTML=`<div class="wsPadLine">
      <label>Pad ${this.pad+1}<input id="wsPadLabel" type="text" maxlength="18" value="${esc(p.label)}"></label>
      <label>Semitones<input id="wsSteps" type="number" min="-48" max="48" value="${p.steps}"></label></div>
      ${range('wsHardness','Hardness',p.hardness)}${range('wsVelocity','Velocity',p.velocity,1)}
      <div class="wsPadLine"><label>Trigger<select id="wsGate">${opt('hold','Follow score',p.gate==='hold')}${opt('hit','One shot',p.gate==='hit')}</select></label>
      <label>Choke group<select id="wsChoke">${[0,1,2,3,4].map(n=>opt(n,n||'None',p.choke===n)).join('')}</select></label></div>`;
    this.el('wsPadLabel').oninput=e=>{p.label=e.target.value;this.pads();};
    this.el('wsSteps').disabled=this.data.board.unpitched;
    this.el('wsSteps').onchange=e=>{p.steps=clamp(Math.round(+e.target.value),-48,48);e.target.value=p.steps;this.pads();};
    this.el('wsGate').onchange=e=>{p.gate=e.target.value;this.padEditor();this.el('wsGate').focus();};
    this.el('wsChoke').onchange=e=>{p.choke=+e.target.value;};
    for(const key of ['hardness','velocity'])this.el(key==='hardness'?'wsHardness':'wsVelocity').oninput=e=>{
      p[key]=+e.target.value;e.target.previousElementSibling.value=p[key];
    };
  }
}
