import {fields,atBar,barIndex,barStart,secondsAt,tickAt,meterName,keyInfo,GRID} from '../music/timeline.js';
import {layout,meterValue} from './layout.js';
import {icon} from './icons.js';
import {expressionEditor} from './ExpressionEditor.js';
import {humanAmount,describe,stringed} from '../music/expression.js';
import {pieces,pieceFor} from '../music/ensemble.js';
import {ampEditor} from './AmpEditor.js';
import {supportsAmp,ampActive,heads} from '../music/amplifiers.js';
import {kitEditor} from './KitEditor.js';
import WorkshopView from './WorkshopView.js';
import {padPitch,safeText,labelFor} from '../music/workshop.js';
import StaffList from './StaffList.js';
import {symbol} from '../music/navigation.js';
import {displayTime,parseTime} from './playbackTime.js';
import {noteTicks,rhythmAt,defaultSpace,ratioLabel} from '../music/rhythm.js';
import {zooms} from './Score.js';
import {colors,keyboard,Monitor} from './Monitor.js';
import {Dialogs,download} from './Dialogs.js';
import {DEFAULT_MONITOR} from '../audio/Loudness.js';
import {PPQ,instrumentInfo,builtins as INSTRUMENTS,MACROS,TEMPO,DURATIONS,duration,pitchName,clamp,defaultStaff,previewPitch,tuningFor} from '../music/definitions.js';

const $=id=>document.getElementById(id);
const all=selector=>document.querySelectorAll(selector);
const press=(b,value)=>b.setAttribute('aria-pressed',String(value));
const narrow=matchMedia('(max-width:940px),(max-height:590px)');

export default class StudioView {
  mode={dots:0,tuplet:null,grace:0,graceStep:2,tool:'draw',length:'quarter',tab:false,acc:null,rest:false,fret:0,selected:new Set()};
  transport={tick:0,playing:false,repeat:false,volume:DEFAULT_MONITOR};
  octave=2;
  abort=new AbortController();
  constructor(api,session) {
    this.api=api;
    this.session=session;
    this.el=$('studio');
    this.el.innerHTML=layout();
    this.el.classList.add('closed','folded');
    this.theme=colors();
    this.staffs=new StaffList($('staffList'),this.theme,sc=>this.pointerInput(sc));
    this.monitor=new Monitor($('plot'),this.theme);
    this.dialogs=new Dialogs(api,this.theme);
    this.commands();
    this.events();
    this.unsubscribe=api.subscribe(s=>{
      this.render(s);
      session.schedule();
    });
    this.untransport=api.onTransport(t=>this.transportFrame(t));
    this.render(api.getSnapshot());
    this.volume(DEFAULT_MONITOR);
    this.resize=new ResizeObserver(()=>this.redraw(true));
    this.resize.observe($('staffList'));
    this.resize.observe($('plotBox'));
    this.resize.observe($('keys'));
    document.fonts.load('36px Bravura').then(()=>this.redraw(true));
    document.fonts.ready.then(()=>this.redraw(true));
    $('autosave').textContent=session.status;
  }
  on(el,type,fn) { el.addEventListener(type,fn,{signal:this.abort.signal}); }
  toast(message) {
    clearTimeout(this.toastTimer);
    $('toast').textContent=message;$('toast').hidden=false;
    this.toastTimer=setTimeout(()=>$('toast').hidden=true,3300);
  }
  render(snapshot) {
    const {song,track,tracks,rows,canUndo,canRedo}=snapshot;
    const changed=this.s?.activeId!==snapshot.activeId;
    if(this.s?.song.id!==song.id) this.el.classList.add('closed');
    this.s=snapshot;
    this.score=this.staffs.sync(snapshot,this.score);
    const audible=new Set(tracks.filter(t=>t.audible&&t.patch.volume>0).map(t=>t.id));
    this.notes=snapshot.events.filter(e=>e.midi&&audible.has(e.trackId));
    this.mode.selected=new Set(rows.get(track.id).filter(e=>this.mode.selected.has(e.id)).map(e=>e.id));
    if(this.mode.tool==='select')this.readSelection();
    $('panelTitle').textContent='Staff '+(tracks.findIndex(t=>t.id===track.id)+1)+' · Instrument';
    $('title').textContent=song.title;
    document.title=song.title+' · Pluck Up';
    this.syncTiming(true);
    $('undo').disabled=!canUndo;$('redo').disabled=!canRedo;
    const label=labelFor(track,INSTRUMENTS);
    const select=$('instrument');
    select.querySelector('[data-custom]')?.remove();
    if(track.board){const item=new Option(label,track.instrument);item.dataset.custom='';select.prepend(item);}
    select.value=track.instrument;
    const piano=INSTRUMENTS[track.instrument]?.family==='struck';
    const path='./assets/'+(track.board?'workshop':track.instrument)+'.svg';
    $('kitSettings').hidden=!track.kit;
    const amp=$('ampSettings');
    amp.hidden=!supportsAmp(track.instrument);
    amp.classList.toggle('engaged',ampActive(track));
    amp.querySelector('small').textContent=ampActive(track)?heads[track.amp.head]:track.amp?.enabled?'Dry':'Off';
    $('workshopSettings').textContent=track.board?'Edit instrument & pads':
      instrumentInfo[track.instrument].capture?'Edit a Workshop copy':'Instrument Workshop';
    if(changed||!track.board)this.padsVisible=false;
    this.showPads();
    if ($('illustration').getAttribute('src')!==path) $('illustration').src=path;
    $('instrumentLabel').innerHTML=icon(piano?'keyboard':instrumentInfo[track.instrument].engine?'volume':'guitar')+safeText(label);
    for(const input of all('[data-macro]')) {
      const key=input.dataset.macro,v=track.patch[key];
      if(key==='click'){
        const name=track.patch.resonance&&instrumentInfo[track.instrument].engine==='air'?'Breath & attack':MACROS.click[0];
        input.parentElement.querySelector('span').textContent=name;
        input.setAttribute('aria-label',name);
      }
      input.value=v;
      input.previousElementSibling.textContent=v+MACROS[key][3];
      input.style.setProperty('--fill',(v-input.min)/(input.max-input.min)*100+'%');
    }
    const amount=humanAmount(track);
    $('humanize').value=amount;
    $('humanize').style.setProperty('--fill',amount+'%');
    $('humanize').previousElementSibling.textContent=amount+'%';
    $('humanizeLabel').hidden=$('newTake').hidden=!track.patch.resonance;
    $('newTake').disabled=!amount;
    $('newTake').textContent='New take';
    $('takeSource').textContent='Take '+(track.take+1)+' · '+(track.profile?.references?.takes.repeat?'Your two takes':stringed(track.instrument)?'Measured pluck variation':track.kit||track.board&&!instrumentInfo[track.instrument].engine?'Strike variation':piano?'Key touch variation':'Breath variation');
    this.updateTools();
    this.redraw(false,snapshot.focusOnly);
    if(changed&&!snapshot.focusOnly)this.score.row.scrollIntoView({block:'nearest'});
  }
  showPads(){
    const {board:b,kit}=this.s.track,on=!!(kit||this.padsVisible&&b);
    $('playPads').classList.toggle('drumPads',!!kit);
    $('padSwitch').hidden=!b;$('padSwitch').textContent=on?'Keys':'Pads';
    $('playPads').hidden=!on;
    $('keys').hidden=$('lower').hidden=$('higher').hidden=!!on;
    if(kit)$('playPads').innerHTML=pieces.map(p=>
      `<button data-drum="${p.midi}" title="${safeText(this.s.track.customDrums?.[p.midi]?.board.name??p.label)} · MIDI ${p.midi} · Shift to layer"><span>${p.label}${kit[p.midi].boardId?' •':''}</span></button>`).join('');
    else if(on)$('playPads').innerHTML=b.pads.map((p,i)=>
      `<button data-pad="${i}"><span>${safeText(p.label)}</span><small>${pitchName(padPitch(b,i))}</small></button>`).join('');
    else if($('keys').clientWidth)this.octave=keyboard($('keys'),this.octave);
  }
  workshop(add) {
    if(this.transport.playing)this.api.playPause();
    new WorkshopView(this.dialogs,add,()=>{
      this.el.classList.add('closed');
      this.el.classList.remove('big');press($('enlarge'),false);
      this.padsVisible=false;
      this.showPads();this.updateTools();this.redraw(true);
      this.score.row.scrollIntoView({block:'nearest'});
      this.toast('Instrument ready. Use Keys or Pads below the score.');
    },download);
  }
  currentBar() {
    return Math.min(this.s.song.bars-1,barIndex(this.s.timeline,this.transport.tick));
  }
  syncTiming(force=false) {
    const bar=this.currentBar();
    if(!force&&this.lastBar===bar) return;
    this.lastBar=bar;
    const {key,meter,bpm}=atBar(this.s.timeline,bar);
    if(document.activeElement!==$('tempo')||force) $('tempo').value=bpm;
    $('meter').value=meter;
    $('meterLabel').textContent=meterName(meter);
    $('key').value=key;
    $('keyLabel').textContent=key;
    const suffix=' from bar '+(bar+1);
    $('key').parentElement.title=keyInfo(key).label+suffix;
    $('meter').parentElement.title='Time signature'+suffix;
    $('tempo').parentElement.title='Quarter notes per minute'+suffix;
    for(const b of all('[data-bar]')) b.parentElement.classList.toggle('current',+b.dataset.bar===bar);
  }
  barSettings(bar,expand=false) {
    const current=atBar(this.s.timeline,bar);
    const override=this.s.song.changes.find(c=>c.bar===bar);
    const apply=(data,only,navigation)=>{
      this.api.setBar(bar,data,only,navigation);
      this.api.seek(barStart(this.s.timeline,bar));
      if(this.transport.tick<this.score.first||this.transport.tick>=this.score.last) this.page(this.transport.tick);
    };
    const reset=override?()=>apply(Object.fromEntries(fields.map(k=>[k,null]))):null;
    this.dialogs.settings(bar,current,apply,reset,override?.local,this.s,expand);
  }
  barControls() {
    const sc=this.score;
    const html=sc.bars.map(({bar,start,end,settings},i)=>{
      const x=sc.x(Math.max(sc.first,start)), width=sc.x(Math.min(end,sc.last))-x;
      const {key,meter,bpm}=settings;
      const detail=key+' · '+meterName(meter)+' · '+bpm;
      const changed=settings.bar===bar;
      const show=width>=137||(i===sc.bars.length-1&&width>=104);
      const compact=width>=83?key+' · '+meterName(meter):width>=64?key:'';
      const mark=this.s.song.navigation?.find(item=>item.bar===bar);
      const route=mark?symbol(mark):'';
      const text=show?detail:compact;
      if(i===0&&width<46&&sc.bars.length>1)return '';
      const hint=keyInfo(key).label+', '+meterName(meter)+', '+bpm+' BPM';
      return `<div class="barLabel ${changed?'change':''} ${bar===this.currentBar()?'current':''}" style="left:${x-34}px">
        <button data-bar="${bar}" aria-label="Bar ${bar+1} settings" title="Bar ${bar+1} · ${hint} ${route}">${icon('dots',17)}</button>
        <b>${bar+1}</b>${route?`<em style="max-width:${Math.max(28,width-48)}px">${route}</em>`:''}${text&&(changed||i===0)&&(!route||width>215)?`<span>${text}</span>`:''}</div>`;
    }).join('');
    for(const row of this.staffs.scores.values()) {
      if(row.labels!==html) { row.barControls.innerHTML=html;row.labels=html; }
    }
  }
  selected() { return this.s.rows.get(this.s.activeId).find(e=>this.mode.selected.has(e.id)); }
  select(ids) {
    this.mode.selected=new Set(ids);
    if(this.mode.tool==='select')this.readSelection();
    this.updateTools();
    this.score.draw(this.s,this.mode);
  }
  selectionTools() {
    const count=this.mode.selected.size;
    $('selectionTools').hidden=this.mode.tool!=='select';
    $('selectionCount').textContent=count?count+' selected':'Drag to select';
    $('copy').disabled=!count;
    $('paste').disabled=!this.api.canPaste;
  }
  advanceSelection() {
    let end=0;
    for(const e of this.s.events) if(this.mode.selected.has(e.id)) end=Math.max(e.end,end);
    this.api.seek(end);
  }
  copy() {
    if(!this.mode.selected.size) return this.toast('Select notes or rests to copy.');
    const count=this.api.copy(this.mode.selected);
    this.selectionTools();
    this.advanceSelection();
    this.toast(count+' copied. Click the ruler to set a paste point.');
  }
  paste() {
    if(!this.api.canPaste) return this.toast('Copy notes or rests first.');
    const start=Math.round(this.transport.tick);
    this.mode.tool='select';
    this.select(this.api.paste(start));
    if(start<this.score.first||start>=this.score.last) this.page(start);
    this.advanceSelection();
  }
  editSelection(changes) {
    try { this.api.editSelection(this.mode.selected,changes);return true; }
    catch(error) { this.toast(error.message); }
  }
  readSelection(){
    const e=this.selected();
    if(!e)return;
    const m=this.mode;
    m.length=e.duration;m.dots=e.dots??0;m.tuplet=e.tuplet??null;
    m.grace=e.grace??0;
    if(m.grace)m.graceStep=m.grace;
  }
  rhythm(patch){
    const m=this.mode;
    if(m.tool==='select'&&this.selected()){
      if(!this.editSelection(patch))return;
      if(this.s.track.profile&&m.selected.size===1)this.api.previewNote(this.selected());
    }else m.tool='draw';
    Object.assign(m,patch);
    if(m.grace)m.rest=false;
    this.updateTools();
    this.redraw();
  }
  connect(kind){
    try{
      const prior=this.selected()?.end;
      const next=this.api.connect(this.mode.selected,kind);
      if(next&&prior===this.transport.tick)this.api.seek(next);
    }
    catch(e){this.toast(e.message);}
  }
  showTuplets(show){
    const menu=$('tupletMenu'),b=$('tuplets');
    menu.hidden=!show;b.setAttribute('aria-expanded',show);
    if(show){
      const rect=b.getBoundingClientRect();
      menu.style.left=clamp(rect.left-6,6,innerWidth-menu.offsetWidth-6)+'px';
      menu.style.top=rect.bottom+5+'px';
      menu.style.maxHeight=Math.max(100,innerHeight-rect.bottom-15)+'px';
    }
  }
  setTuplet(count){
    const apply=tuplet=>this.rhythm({tuplet});
    if(count==='custom')this.dialogs.tuplet(this.mode.tuplet,apply);
    else apply(+count?{count:+count,space:defaultSpace[+count]}:null);
  }
  updateTools() {
    const m=this.mode;
    this.selectionTools();
    this.el.classList.toggle('resting',m.rest);
    for(const b of all('[data-tool]')) press(b,m.tool===b.dataset.tool);
    for(const b of all('[data-duration]')) {
      const d=duration(b.dataset.duration);
      press(b,m.length===d.id);
      b.firstElementChild.textContent=m.rest?d.rest:d.note;
    }
    for(const b of all('[data-acc]')) press(b,m.acc===+b.dataset.acc);
    const fretted=this.s.tracks.some(t=>tuningFor(t.instrument).length);
    const useTab=m.tab&&!!tuningFor(this.s.track.instrument).length;
    $('tab').disabled=!fretted;
    $('accidentals').hidden=useTab||!!this.s.track.kit;
    $('frets').hidden=!useTab;
    for(const sc of this.staffs.scores.values())
      press(sc.row.querySelector('[data-action=settings]'),sc===this.score&&!this.el.classList.contains('closed'));
    press($('rest'),m.rest);
    press($('dot'),!!m.dots);
    $('dot').classList.toggle('doubleDot',m.dots===2);
    press($('grace'),!!m.grace);
    $('graceStep').value=m.graceStep;
    $('graceChoice').querySelector('span').textContent=(m.graceStep>0?'+':'')+m.graceStep;
    for(const id of ['tie','slur'])press($(id),this.selected()?.link===id);
    press($('tuplets'),!!m.tuplet);
    $('tuplets').querySelector('b').textContent=m.tuplet?ratioLabel(m.tuplet):'3';
    const count=m.tuplet?.count??0;
    const custom=count&&m.tuplet.space!==defaultSpace[count];
    for(const item of all('[data-tuplet]'))press(item,item.dataset.tuplet===(custom?'custom':String(count)));
    press($('score'),!m.tab||!fretted);press($('tab'),m.tab&&fretted);
    for (const id of ['spectrum','wave','fft']) press($(id),this.monitor.mode===id);
    $('staffList').style.setProperty('--cursor',m.tool==='draw'?'crosshair':m.tool==='erase'?'cell':'default');
  }
  redraw(resize=false,focusOnly=false) {
    const {s,score}=this;
    if (!s) return;
    this.staffs.layout(score.zoom);
    score.draw(s,this.mode);
    if (!score.span) return;
    for(const sc of this.staffs.scores.values()) {
      if(sc===score) continue;
      sc.first=score.first;
      sc.zoom=score.zoom;
      sc.draw(s,this.mode);
    }
    this.barControls();
    const from=score.bars[0].bar+1,to=score.bars.at(-1).bar+1;
    $('pages').textContent=(from===to?'Bar '+from:'Bars '+from+'–'+to)+' of '+s.song.bars;
    $('previous').disabled=score.first===0;
    $('next').disabled=score.last>=s.totalTicks;
    $('scroll').max=Math.max(0,s.totalTicks-score.capacity)/PPQ;
    $('scroll').disabled=score.span>=s.totalTicks;
    $('scroll').value=score.first/PPQ;
    $('scroll').style.setProperty('--thumb',clamp(100*score.span/s.totalTicks,4,100)+'%');
    $('zoom').textContent=score.zoom*100+'%';
    $('out').disabled=score.zoom===zooms[0];$('in').disabled=score.zoom===zooms.at(-1);
    if(!focusOnly&&!this.el.classList.contains('folded')) this.monitor.draw(s,score.first,score.last);
    if(resize&&!$('keys').hidden) this.octave=keyboard($('keys'),this.octave);
    this.heads();
  }
  heads() {
    const {tick}=this.transport,{score,monitor}=this;
    this.syncTiming();
    const time=t=>secondsAt(this.s.timeline,t);
    const x=(time(tick)-time(score.first))/(time(score.last)-time(score.first));
    const left=score.x(tick)+'px';
    for(const sc of this.staffs.scores.values()) {
      sc.head.hidden=x<0||x>1;
      sc.head.style.left=left;
    }
    if(monitor.left!==undefined) {
      $('plotHead').hidden=x<0||x>1;
      $('plotHead').style.left=(monitor.left+x*(monitor.right-monitor.left))+'px';
    }
    if(!this.editingTime)$('time').value=displayTime(this.transport.elapsed??time(tick));
  }
  timeInput(){
    const input=$('time'),tip=$('timeTip');
    let changed=false,firstClick=false;
    const hint=()=>{
      input.removeAttribute('aria-invalid');
      tip.textContent='Type 0:15 or 15 seconds · Enter to jump';
    };
    this.on(input,'focus',()=>{
      this.editingTime=true;changed=false;firstClick=true;
      $('timeRange').textContent='Playback time · End '+displayTime(this.api.playbackDuration());
      hint();input.select();
    });
    this.on(input,'click',()=>{if(firstClick)input.select();firstClick=false;});
    this.on(input,'input',()=>{changed=true;firstClick=false;hint();});
    const apply=()=>{
      if(!changed)return true;
      const seconds=parseTime(input.value);
      const end=this.api.playbackDuration();
      if(seconds===null||seconds>end){
        input.setAttribute('aria-invalid','true');
        tip.textContent=seconds===null?'Use minutes:seconds or total seconds.':'Enter a time up to '+displayTime(end)+'.';
        return false;
      }
      this.holdView=0;
      this.api.seekTime(seconds);
      const tick=this.transport.tick,sc=this.score;
      if(tick<sc.first||tick>=sc.last)this.page(tick-.18*sc.span);
      changed=false;
      return true;
    };
    this.on(input,'keydown',e=>{
      e.stopPropagation();
      if(e.isComposing)return;
      if(e.key==='Escape'){e.preventDefault();changed=false;input.blur();}
      if(e.key==='Enter'){e.preventDefault();if(apply())input.blur();else input.select();}
    });
    this.on(input,'blur',()=>{
      if(!apply())this.toast(tip.textContent);
      this.editingTime=false;this.heads();
    });
  }
  volume(value) {
    $('master').value=value;
    $('master').style.setProperty('--fill',value+'%');
    $('level').textContent=value+'%';
    press($('mute'),value===0);
    $('mute').title=value?'Mute playback':'Unmute playback';
    $('mute').setAttribute('aria-label',$('mute').title);
  }
  transportFrame(t) {
    if(!this.s) return;
    const previous=this.transport;
    this.transport=t;
    if(t.volume!==previous.volume) this.volume(t.volume);
    if(t.playing!==previous.playing) {
      this.holdView=0;
      $('play').innerHTML=icon(t.playing?'pause':'play');
      $('play').title=t.playing?'Pause (Space)':'Play (Space)';
      $('play').setAttribute('aria-label',$('play').title);
    }
    press($('loop'),t.repeat);
    if(t.playing&&t.tick<this.s.totalTicks&&performance.now()>(this.holdView??0)){
      const sc=this.score;
      const jumped=t.tick<sc.first||t.tick>=sc.last;
      const follow=t.tick>sc.first+.72*sc.span&&sc.last<this.s.totalTicks;
      if(jumped||follow){
        // Follow continuously with room to see the next attack. With the
        // analysis pane open, advance by spans so its worker can finish.
        const smooth=this.el.classList.contains('folded');
        if(jumped||smooth||t.tick>sc.first+.95*sc.span){
          sc.first=Math.max(0,t.tick-sc.span*(jumped||!smooth ? .18 : .72));
          this.redraw();
        }
      }
    }
    if (previous.playing || t.playing) {
      const active=new Set();
      if (t.playing) {
        let lo=0,hi=this.notes.length;
        while(lo<hi) {
          const mid=(lo+hi)>>>1;
          if(this.notes[mid].start<=t.tick) lo=mid+1;
          else hi=mid;
        }
        for(let i=lo-1;i>=0&&this.notes[i].start>t.tick-DURATIONS[0].ticks*14;i--) {
          if(this.notes[i].end>t.tick) active.add(this.notes[i].midi);
        }
      }
      for(const b of all('[data-midi]')) b.classList.toggle('active',active.has(+b.dataset.midi));
      if(!t.playing&&t.tick===0&&this.score.first>0) this.page(0);
    }
    this.heads();
  }
  page(tick,seek=false) {
    if(this.transport.playing)this.holdView=performance.now()+1500;
    this.score.first=clamp(tick,0,this.s.totalTicks-1);
    this.redraw();
    if(seek) this.api.seek(Math.round(tick/GRID)*GRID);
  }
  previous() {
    this.page(Math.max(0,this.score.first-this.score.capacity),true);
  }
  prepare() {
    if(!this.el.classList.contains('folded')) this.actions.toggleField();
    this.mode.selected.clear();
    Object.assign(this.mode,{tool:'draw',acc:null,rest:false,dots:0,tuplet:null,grace:0});
    this.score.first=0;
    this.score.zoom=1;
    this.api.stop();
  }
  chooseLength(length) {
    const m=this.mode;
    m.length=length;
    if(m.tool==='select' && this.selected()){
      if(this.editSelection({length})&&this.s.track.profile&&m.selected.size===1)this.api.previewNote(this.selected());
    }
    else m.tool='draw';
    this.updateTools();
  }
  zoom(steps) {
    const sc=this.score,list=this.staffs.container;
    if(this.transport.playing)this.holdView=performance.now()+1500;
    const height=sc.row.getBoundingClientRect().height;
    const middle=list.clientHeight/2;
    // Keep a visible, selected staff intact when it still fits. If the
    // user scrolled away from it, use the staff nearest the viewport center.
    const active=Array.from(list.children).indexOf(sc.row);
    const visible=(active+.5)*height-list.scrollTop;
    const row=visible>=0&&visible<=middle*2?active:Math.floor((list.scrollTop+middle)/height);
    const offset=(row+.5)*height-list.scrollTop;
    if(sc.first>0)sc.centerTick=(sc.first+sc.last)/2;
    sc.zoom=steps ? zooms[clamp(zooms.indexOf(sc.zoom)+steps,0,zooms.length-1)] : 1;
    this.redraw();
    const size=sc.row.getBoundingClientRect().height;
    const center=size>=middle*2?middle:clamp(offset,size/2,2*middle-size/2);
    list.scrollTop=(row+.5)*size-center;
  }
  commands() {
    const {api,mode:m,dialogs}=this;
    const seekStart=()=>{api.seek(0);this.page(0);};
    const save=()=>download(this.s.song.title+'.pluck.json',new Blob([JSON.stringify(api.save())],{type:'application/json'}));
    const setTab=tab=>{
      m.tab=tab;this.updateTools();this.redraw();
      if(tab&&this.s.tracks.some(t=>tuningFor(t.instrument).length&&this.s.rows.get(t.id).some(e=>e.type==='note'&&!e.tab))) this.toast('× marks pitches outside the available strings on a staff.');
    };
    const closePanel=()=>{this.el.classList.add('closed');this.updateTools();};
    const appended=()=>this.page(barStart(this.s.timeline,this.s.song.bars-1),true);
    this.actions={
      expression:()=>{
        const selected=this.s.rows.get(this.s.activeId).find(e=>e.midi&&m.selected.has(e.id));
        const tick=selected?.start??Math.min(this.s.totalTicks-GRID,Math.round(this.transport.tick/GRID)*GRID);
        expressionEditor(dialogs,this.s,m.selected,tick,selected);
      },
      dot:()=>this.rhythm({dots:m.dots?0:1}),
      tuplets:()=>this.showTuplets($('tupletMenu').hidden),
      tie:()=>this.connect('tie'),slur:()=>this.connect('slur'),
      grace:()=>this.rhythm({grace:m.grace?0:m.graceStep}),
      repeats:()=>this.barSettings(this.currentBar(),true),
      newTake:()=>{api.setTone('newTake');this.toast('New performance saved for this staff. Undo restores the previous take.');},
      mute:()=>{
        if(this.transport.volume) {this.beforeMute=this.transport.volume;api.setVolume(0);}
        else api.setVolume(this.beforeMute||DEFAULT_MONITOR);
      },
      start:seekStart, stop:()=>{api.stop();this.page(0);}, play:()=>api.playPause(),loop:()=>api.loop(),
      undo:()=>api.undo(),redo:()=>api.redo(),save,quickSave:save,
      project:()=>{$('files').hidden=!$('files').hidden;$('autosave').textContent=this.session.status;},
      more:()=>{$('barMenu').hidden=!$('barMenu').hidden;},
      full:()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen(),
      help:()=>dialogs.guide(),guide:()=>dialogs.guide(),
      rename:()=>dialogs.prompt('Project name',this.s.song.title,title=>api.configure({title})),
      new:()=>dialogs.settings(null,undefined,options=>{this.prepare();api.newProject(false,options);}),
      copy:()=>this.copy(),paste:()=>this.paste(),
      demo:()=>{this.prepare();api.newProject(true);},
      open:()=>$('file').click(),export:()=>dialogs.formats(),
      previous:()=>this.previous(),next:()=>this.page(this.score.last,true),
      addBar:()=>{api.configure({bars:this.s.song.bars+1});appended();},
      trim:()=>{if(this.s.song.bars===1) return this.toast('Keep at least one bar.');api.configure({bars:this.s.song.bars-1});},
      jump:()=>dialogs.prompt('Go to bar',1+barIndex(this.s.timeline,this.score.first),bar=>this.page(barStart(this.s.timeline,+bar-1),true),this.s.song.bars),
      duplicate:()=>{const bar=this.s.song.bars;api.duplicateBar(this.currentBar());this.page(barStart(this.s.timeline,bar),true);},
      addStaff:()=>dialogs.addStaff(instrument=>{
        closePanel();
        this.el.classList.remove('big');
        press($('enlarge'),false);
        $('enlarge').title='Expand tone field';
        api.addTrack(instrument);
        this.score.row.scrollIntoView({block:'nearest'});
        this.score.canvas.focus({preventScroll:true});
      },()=>this.workshop(true)),
      ampSettings:()=>ampEditor(dialogs,this.s.track),
      kitSettings:()=>kitEditor(dialogs,this.s.track),
      workshopSettings:()=>this.workshop(false),
      padSwitch:()=>{this.padsVisible=!this.padsVisible;this.showPads();},
      hidePanel:closePanel,score:()=>setTab(false),tab:()=>setTab(true),
      in:()=>this.zoom(1),out:()=>this.zoom(-1),zoom:()=>this.zoom(0),
      audition:()=>api.preview(this.selected()?.midi??previewPitch(this.s.track)),reset:()=>api.setTone('reset'),
      layers:()=>dialogs.toneEditor(),rest:()=>{m.rest=!m.rest;if(m.rest)m.grace=0;m.tool='draw';this.updateTools();},
      spectrum:()=>this.setDisplay('spectrum'),wave:()=>this.setDisplay('wave'),fft:()=>this.setDisplay('fft'),
      toggleField:()=>{
        const folded=this.el.classList.toggle('folded');
        this.el.classList.remove('big');
        press($('enlarge'),false);
        $('enlarge').title='Expand tone field';
        $('toggleField').setAttribute('aria-expanded',String(!folded));
        $('toggleField').title=folded?'Show tone field':'Minimize tone field';
        if(folded) this.monitor.dispose();
        this.redraw(true);
      },
      enlarge:()=>{const big=this.el.classList.toggle('big');press($('enlarge'),big);$('enlarge').title=big?'Collapse tone field':'Expand tone field';},
      lower:()=>{this.octave=keyboard($('keys'),this.octave-1);},
      higher:()=>{this.octave=keyboard($('keys'),this.octave+1);},
    };
  }
  setDisplay(mode) {
    this.monitor.mode=mode;
    this.updateTools();
    this.monitor.draw(this.s,this.score.first,this.score.last);
  }
  rowAction(row,action) {
    const id=row.dataset.track;
    if(action==='remove') return this.dialogs.removeStaff(id);
    if(action==='solo'||action==='muted') return this.api.mixTrack(id,action);
    const toggle=action==='settings'&&this.s.activeId===id&&!this.el.classList.contains('closed');
    this.api.selectTrack(id);
    if(action==='settings') {
      this.el.classList.toggle('closed',toggle);
      this.updateTools();
    } else this.score.canvas.focus({preventScroll:true});
  }
  assignInstrument(instrument,id) {
    this.api.selectTrack(id);
    if(this.s.track.instrument!==instrument) this.api.setTone('instrument',instrument);
    this.api.preview(previewPitch(instrument));
  }
  events() {
    const {api,mode:m}=this;
    this.timeInput();
    this.on($('staffList'),'change',e=>{
      if(e.target.matches('.staffChoice select')) this.assignInstrument(e.target.value,e.target.closest('.staffRow').dataset.track);
    });
    this.on($('staffList'),'click',e=>{
      if(e.target.closest('select')) return;
      const header=e.target.closest('.staffHeader');
      if(header) this.rowAction(header.closest('.staffRow'),e.target.closest('button')?.dataset.action);
    });
    this.on(document,'click',async e=>{
      const b=e.target.closest('button');
      if(b?.id!=='tuplets'&&!$('tupletMenu').hidden)this.showTuplets(false);
      if(b?.id!=='project') $('files').hidden=true;
      if(b?.id!=='more') $('barMenu').hidden=true;
      if(!b) return;
      try {
        if(b.dataset.tuplet!==undefined)this.setTuplet(b.dataset.tuplet);
        if(b.id==='dot'&&e.shiftKey)this.rhythm({dots:m.dots===2?0:2});
        else if(Object.hasOwn(this.actions,b.id)) await this.actions[b.id]();
        if(b.dataset.bar!==undefined) this.barSettings(+b.dataset.bar);
        if(b.dataset.tool) {m.tool=b.dataset.tool;if(m.tool==='select')this.readSelection();this.updateTools();}
        if(b.dataset.duration) this.chooseLength(b.dataset.duration);
        if(b.dataset.acc) {
          m.acc=m.acc===+b.dataset.acc?null:+b.dataset.acc;
          if(m.tool==='select'&&m.selected.size&&m.acc!==null) {
            this.editSelection({accidental:m.acc});
            const note=this.selected();
            api.previewNote(note);
          }
          this.updateTools();
        }
        if(b.dataset.drum)this.piano(+b.dataset.drum,e.shiftKey);
        if(b.dataset.pad!==undefined&&this.s.track.board) {
          const index=+b.dataset.pad;
          this.piano(padPitch(this.s.track.board,index),e.shiftKey,index);
        }
        if(b.dataset.midi && e.detail===0) this.piano(+b.dataset.midi,e.shiftKey);
      } catch(err) {this.toast(err.message);}
    });
    this.on($('file'),'change',async e=>{
      const file=e.target.files[0];
      if(!file) return;
      try {
        const data=JSON.parse(await file.text());
        api.open(data);this.prepare();this.redraw();this.toast('Opened '+this.s.song.title);
      } catch(err){this.toast('Could not open file. '+err.message);}
      e.target.value='';
    });
    const timing=(field,value,bar=this.currentBar())=>{
      if(atBar(this.s.timeline,bar)[field]!==value) api.setBar(bar,{[field]:value});
      this.syncTiming(true);
    };
    let tempoBar;
    this.on($('tempo'),'focus',()=>{tempoBar=this.currentBar();});
    this.on($('tempo'),'change',e=>timing('bpm',clamp(Math.round(+e.target.value)||atBar(this.s.timeline,tempoBar).bpm,...TEMPO),tempoBar));
    this.on($('tempo'),'blur',()=>this.syncTiming(true));
    this.on($('master'),'input',e=>api.setVolume(+e.target.value));
    this.on($('tempo'),'keydown',e=>{if(e.key==='Enter') e.target.blur();});
    this.on($('meter'),'change',e=>timing('meter',meterValue(e.target.value)));
    this.on($('key'),'change',e=>timing('key',e.target.value));
    this.on($('instrument'),'change',e=>this.assignInstrument(e.target.value,this.s.activeId));
    let takeGroup;
    this.on($('humanize'),'input',e=>api.setTone('humanize',+e.target.value,takeGroup??=Symbol()));
    this.on($('humanize'),'change',()=>{takeGroup=null;});
    this.on($('graceStep'),'change',e=>{
      m.graceStep=+e.target.value;this.rhythm({grace:m.graceStep});
    });
    this.on($('fret'),'change',e=>{m.fret=+e.target.value;});
    this.on($('scroll'),'input',e=>this.page(+e.target.value*PPQ));
    for(const input of all('[data-macro]')) {
      let group;
      this.on(input,'input',()=>api.setTone(input.dataset.macro,+input.value,group??=Symbol()));
      this.on(input,'change',()=>{group=null;});
    }
    this.on(narrow,'change',()=>{if(narrow.matches) this.actions.hidePanel();});
    this.on(document,'keydown',e=>this.key(e));
    this.on($('keys'),'pointerdown',e=>{
      const key=e.target.closest('[data-midi]');
      if(!key) return;
      e.preventDefault();
      key.classList.add('active');
      setTimeout(()=>key.classList.remove('active'),220);
      this.piano(+key.dataset.midi,e.shiftKey);
    });
    this.on($('plot'),'pointerdown',e=>{
      const {left,right}=this.monitor;
      const x=clamp((e.offsetX-left)/(right-left),0,1);
      const map=this.s.timeline,from=secondsAt(map,this.score.first),to=secondsAt(map,this.score.last);
      api.seek(Math.round(tickAt(map,from+x*(to-from))/GRID)*GRID);
    });
  }
  piano(midi,hold,pad) {
    const {mode:m,api}=this;
    if(m.tool!=='draw'||this.transport.playing) {api.preview(midi,undefined,pad);return;}
    const start=Math.round(this.transport.tick);
    const origin=barStart(this.s.timeline,barIndex(this.s.timeline,start));
    const timing={start,...rhythmAt({duration:m.length,dots:m.dots,tuplet:m.tuplet},start,origin),staff:this.s.track.kit?0:defaultStaff(midi)};
    m.selected=new Set([api.place(m.rest?{...timing,type:'rest'}:{...timing,type:'note',midi,grace:m.grace,...(pad==null?{}:{pad})})]);
    if(!m.rest) api.previewNote(this.selected());
    const next=start+(hold?0:noteTicks(timing));
    api.seek(next);
    if(next>=this.score.last && next<this.s.totalTicks) this.page(next);
    else if(start<this.score.first||start>=this.score.last) this.page(start);
    this.score.draw(this.s,m);
  }
  pointerInput(sc) {
    const {mode:m,api}=this;
    const listen=(type,fn)=>sc.canvas.addEventListener(type,fn,{signal:sc.abort.signal});
    const marquee=sc.row.querySelector('.marquee'),hint=sc.row.querySelector('.pitchHint');
    listen('focus',()=>api.selectTrack(sc.trackId));
    let drag,pan;
    const sheet=sc.canvas.parentElement;
    sheet.addEventListener('wheel',e=>{
      if(!e.shiftKey&&Math.abs(e.deltaX)<=Math.abs(e.deltaY))return;
      e.preventDefault();
      const delta=e.deltaMode===1?18:e.deltaMode===2?sc.canvas.clientWidth:1;
      this.page(this.score.first+(e.deltaX||e.deltaY)*delta*PPQ/sc.beatWidth);
    },{passive:false,signal:sc.abort.signal});
    sheet.addEventListener('pointerdown',e=>{
      if(e.button!==1)return;
      e.preventDefault();hint.hidden=true;
      sc.canvas.setPointerCapture(e.pointerId);
      pan={x:e.clientX,y:e.clientY,first:sc.first,top:$('staffList').scrollTop};
      sc.canvas.classList.add('panning');
    },{signal:sc.abort.signal});
    const endPan=()=>{pan=null;sc.canvas.classList.remove('panning');};
    listen('lostpointercapture',endPan);
    listen('auxclick',e=>{if(e.button===1)e.preventDefault();});
    const ghost=(x,y)=>{
      const hit=drag?.hit;
      return sc.target(x,y,hit?{...m,length:hit.duration,dots:hit.dots??0,tuplet:hit.tuplet??null,grace:hit.grace??0,rest:hit.type==='rest',fret:hit.tab?.fret??m.fret}:m);
    };
    const highlight=(x,y)=>{
      const left=Math.min(x,drag.x),top=Math.min(y,drag.y),w=Math.abs(x-drag.x),h=Math.abs(y-drag.y);
      Object.assign(marquee.style,{left:left+'px',top:top+'px',width:w+'px',height:h+'px'});
      marquee.hidden=false;
      const ids=new Set(drag.base);
      for(const hit of sc.hits) if(hit.x>=left-4&&hit.x<=left+w+4&&hit.y>=top-4&&hit.y<=top+h+4) ids.add(hit.e.id);
      m.selected=ids;
      this.selectionTools();
      sc.draw(this.s,m);
    };
    listen('pointermove',e=>{
      if(pan){
        $('staffList').scrollTop=pan.top+pan.y-e.clientY;
        this.page(pan.first+(pan.x-e.clientX)*PPQ/sc.beatWidth);
        return;
      }
      const {x,y}=sc.position(e);
      if(drag&&Math.hypot(drag.x-x,drag.y-y)>5) drag.moved=true;
      if(drag?.box) {if(drag.moved) highlight(x,y);return;}
      const label=sc.markAt(x,y);
      if(!drag&&label) {
        hint.hidden=false;
        hint.textContent=label.title;
        hint.style.left=clamp(x,110,sc.canvas.clientWidth-110)+'px';hint.style.top=(y-10)+'px';
        return;
      }
      const hover=sc.hit(x,y,m.tool==='draw');
      const preview=drag?.moved||(!drag&&m.tool==='draw'&&!hover&&y>33&&x>sc.left-15&&x<=sc.right);
      const target=preview?ghost(x,y):null;
      sc.draw(this.s,m,target);
      hint.hidden=!target&&!hover;
      const item=target||hover;
      if(item) {
        hint.textContent=(item.midi?sc.instrument==='drums'?pieceFor(item.midi).label:pitchName(item.midi):'Rest')+' · '+(item.dots===2?'Double dotted ':item.dots?'Dotted ':'')+item.duration+(item.tuplet?' · '+ratioLabel(item.tuplet):'')+(item.link?' · '+item.link:'')+(item.pad!=null?' · '+this.s.tracks.find(t=>t.id===sc.trackId).board.pads[item.pad].label:'')+(item.playing&&describe(item.playing)!=='ord.'?' · '+describe(item.playing):'');
        hint.style.left=clamp(x,60,sc.canvas.clientWidth-60)+'px';hint.style.top=Math.max(25,y-24)+'px';
      }
    });
    listen('pointerleave',()=>{hint.hidden=true;sc.draw(this.s,m);});
    const edit=(x,y,label)=>{
      hint.hidden=true;
      api.selectTrack(sc.trackId);
      const hit=label?label.note:sc.hit(x,y);
      const tick=label?.tick??hit?.start??sc.time(x,Math.min(PPQ,duration(m.length).ticks));
      if(hit?.midi&&!m.selected.has(hit.id))this.select([hit.id]);
      expressionEditor(this.dialogs,this.s,m.selected,tick,hit);
    };
    listen('contextmenu',e=>{
      e.preventDefault();
      if(drag)return;
      const {x,y}=sc.position(e);
      if(y<=33)return this.barSettings(barIndex(sc.map,sc.time(x,1)),true);
      edit(x,y,sc.markAt(x,y));
    });
    sc.barControls.addEventListener('contextmenu',e=>{
      const b=e.target.closest('[data-bar]');
      if(b){e.preventDefault();this.barSettings(+b.dataset.bar,true);}
    },{signal:sc.abort.signal});
    listen('pointerdown',e=>{
      if(!e.isPrimary||e.button!==0||(e.ctrlKey&&/Mac/.test(navigator.platform)))return;
      api.selectTrack(sc.trackId);
      sc.canvas.focus({preventScroll:true});
      const {x,y}=sc.position(e);
      const label=sc.markAt(x,y);
      if(label)return edit(x,y,label);
      const hit=sc.hit(x,y,m.tool==='draw');
      hint.hidden=true;
      if(y<=33) {api.seek(sc.time(x,m.tuplet?{...m,duration:m.length}:GRID));return;}
      if(x>sc.right+6){if(m.tool==='draw')this.toast('Use Add bar to extend the score.');return;}
      if(m.tool==='erase') {if(hit)api.remove(hit.id);return;}
      const multi=e.shiftKey||e.metaKey||e.ctrlKey;
      if(m.tool==='select'&&hit&&multi) {
        if(m.selected.has(hit.id)) m.selected.delete(hit.id);else m.selected.add(hit.id);
        this.readSelection();
      } else if(hit&&!(m.tool==='draw'&&e.shiftKey)) {
        if(m.tool!=='select'||!m.selected.has(hit.id)) m.selected=new Set([hit.id]);
        if(m.tool==='select')this.readSelection();
        api.previewNote(hit);
        drag={x,y,hit};
      } else if(m.tool==='select') {
        drag={box:true,x,y,base:multi?new Set(m.selected):new Set()};
      } else if(m.tool==='draw'&&x>sc.left-16) {
        const item=sc.target(x,y,m);
        m.selected=new Set([api.place(item)]);
        if(item.midi) api.previewNote(this.selected());
      } else { m.selected.clear();api.seek(sc.time(x)); }
      if(drag) sc.canvas.setPointerCapture(e.pointerId);
      this.updateTools();
      sc.draw(this.s,m);
    });
    const finish=()=>{drag=null;hint.hidden=marquee.hidden=true;this.updateTools();sc.draw(this.s,m);};
    listen('pointerup',e=>{
      if(pan){endPan();return;}
      if(!drag||!e.isPrimary) return;
      const {x,y}=sc.position(e);
      if(drag.box) {
        if(drag.moved) highlight(x,y);
        else {m.selected=drag.base;api.seek(sc.time(x,Math.min(PPQ,duration(m.length).ticks)));}
      } else if(drag.moved) {
        const target=ghost(x,y),hit=drag.hit;
        if(m.selected.size>1) this.editSelection({ticks:target.start-hit.start,semitones:!hit.midi?0:this.s.track.kit?pieceFor(target.midi).line-pieceFor(hit.midi).line:target.midi-hit.midi});
        else api.place(target,hit.id);
        if(target.midi) api.previewNote({...target,playing:this.selected()?.playing,pad:hit.pad});
      } else if(m.tool==='select') m.selected=new Set([drag.hit.id]);
      if(m.tool==='select')this.readSelection();
      finish();
    });
    listen('pointercancel',finish);
  }
  key(e) {
    if($('dialog').open||e.target.closest('input,select,textarea,[contenteditable]')) return;
    const {api,mode:m,actions}=this;
    const item=this.selected(),k=e.key.toLowerCase();
    if(e.altKey&&/^[2-9]$/.test(k))this.setTuplet(k);
    else if(e.ctrlKey||e.metaKey) {
      if(/^[2-9]$/.test(k))this.setTuplet(k);
      else if(k==='s') actions.save();
      else if(k==='a') {m.tool='select';this.select(this.s.rows.get(this.s.activeId).map(e=>e.id));}
      else if(k==='c') this.copy();
      else if(k==='v') this.paste();
      else if(k==='z') e.shiftKey?api.redo():api.undo();
      else if(k==='y') api.redo();
      else return;
    } else if(k===' ') actions.play();
    else if(k==='home') actions.start();
    else if(k==='.'||k==='>')e.shiftKey?this.rhythm({dots:m.dots===2?0:2}):actions.dot();
    else if(k==='g')actions.grace();
    else if(k==='t')actions.tie();
    else if(k==='s')actions.slur();
    else if(k==='r') actions.rest();
    else if(k==='x') actions.expression();
    else if(this.padsVisible&&/^[1-8]$/.test(k)){
      this.piano(padPitch(this.s.track.board,+k-1),e.shiftKey,+k-1);
    }
    else if(['v','d','e'].includes(k)) {m.tool=({v:'select',d:'draw',e:'erase'})[k];this.updateTools();}
    else if(/^[1-8]$/.test(k)) this.chooseLength(DURATIONS[+k-1].id);
    else if(k==='escape') {
      if(!$('tupletMenu').hidden){this.showTuplets(false);return;}
      m.selected.clear();this.actions.hidePanel();this.el.classList.remove('big');press($('enlarge'),false);$('files').hidden=true;$('barMenu').hidden=true;this.redraw();
    } else if(!item) return;
    else if(k==='delete'||k==='backspace') api.remove(m.selected);
    else if(k==='arrowup'||k==='arrowdown') this.editSelection({semitones:k==='arrowup'?1:-1});
    else if(k==='arrowleft'||k==='arrowright') {
      const step=Math.min(PPQ,noteTicks(item));
      this.editSelection({ticks:k==='arrowright'?step:-Math.min(step,item.start)});
    } else return;
    e.preventDefault();
  }
  dispose() {
    this.abort.abort();this.unsubscribe();this.untransport();
    this.staffs.dispose();this.resize.disconnect();this.monitor.dispose();clearTimeout(this.toastTimer);
    this.api.dispose();
  }
}
