import {checkNavigation,routeFor} from './navigation.js';
import {checkRhythm,noteTicks} from './rhythm.js';
import {validateExpression} from './expression.js';
import {validateAmp} from './amplifiers.js';
import BaseModel from '../core/BaseModel.js';
import {makeKit,validateKit} from './ensemble.js';
import {validFrames} from './spectralFrames.js';
import {takeRoles,validInterval,maxPitchNotes} from './references.js';
import {families} from './workshop.js';
import { MACROS, LAYER, instrumentInfo, builtins as INSTRUMENTS, MIDI, PPQ, canFret, TUNING, BASS_TUNING,
  duration, makeLayer, makePatch, defaultStaff } from './definitions.js';
import {timeline,barStart,initialSettings,GRID} from './timeline.js';

function check(test, message) {
  if (!test) throw new TypeError(message);
}
const integer = (v, min, max) => Number.isSafeInteger(v) && v >= min && v <= max;

class Record extends BaseModel {
  constructor(json, defaults) {
    super(json, defaults);
    check(typeof this.json.id === 'string' && this.json.id && this.json.schemaVersion === 1, 'Invalid ID or version');
  }
}
export class Composition extends Record {
  static modelType = 'composition';
  constructor(json) {
    super(json, { title:'Untitled', ...initialSettings, bars:4, changes:[] });
    const {title,bars} = this.json;
    check(typeof title === 'string' && title.trim() && title.length <= 80, 'Enter a title of 1–80 characters');
    check(integer(bars,1,Number.MAX_SAFE_INTEGER / (PPQ*7)), 'Invalid song length');
    const map=timeline(this.json);
    checkNavigation(this.json);
    if(this.json.navigation?.length)routeFor(this.json,map);
  }
  get timeline() { return timeline(this.json); }
  get end() { return barStart(this.timeline,this.json.bars); }
}

export class Track extends Record {
  static modelType = 'track';
  constructor(json) {
    const instrument = json.instrument ?? 'piano';
    check(typeof instrument==='string'&&Object.hasOwn(instrumentInfo,instrument),'Unknown instrument');
    check(instrumentInfo[instrument].kind ? typeof json.boardId==='string'&&!!json.boardId : json.boardId==null,'Invalid board reference');
    check(!Object.hasOwn(json,'board')&&!Object.hasOwn(json,'profile')&&!Object.hasOwn(json,'customDrums'),'Unexpected nested sound');
    // Import projects from the initial oscillator-only preview. Preserve
    // hand-edited patches in raw sine mode and upgrade untouched presets.
    if (Array.isArray(json.patch?.layers) && json.patch.layers[0]?.band === undefined) {
      const old=json.patch;
      const preset=old.layers.length === (instrument==='piano'?24:32) &&
        old.layers.every((l,i)=>l.ratio===i+1 && !l.delay && !l.cents && !l.mute);
      const migrated=preset ? {...makePatch(instrument),volume:old.volume} :
        {...old,resonance:false,layers:old.layers.map((l,i)=>({...l,band:i+1}))};
      json={...json,patch:migrated};
    }
    super(json, { instrument, muted:false, solo:false, humanize:null, take:0, patch: makePatch(instrument) });
    check((this.json.humanize===null||integer(this.json.humanize,0,100))&&integer(this.json.take,0,Number.MAX_SAFE_INTEGER),'Invalid take settings');
    check(typeof this.json.muted==='boolean' && typeof this.json.solo==='boolean','Invalid track mix settings');
    if(instrument==='drums'){
      if(!Object.hasOwn(json,'kit'))this.json.kit=makeKit();
      validateKit(this.json.kit);
    }else check(this.json.kit==null,'Unexpected drum settings');
    if(this.json.amp!=null)validateAmp(this.json.amp,instrument);
    const patch = this.json.patch;
    for (const [key,[label,min,max]] of Object.entries(MACROS))
      check(integer(patch[key], min, max), 'Invalid ' + label);
    check(typeof patch.resonance === 'boolean' && Array.isArray(patch.layers) && patch.layers.length === patch.harmonics, 'Missing layers');
    for (const l of patch.layers) {
      check(integer(l.band,1,MACROS.harmonics[2]), 'Invalid harmonic');
      for (const [key,[label,min,max]] of Object.entries(LAYER))
        check(Number.isFinite(l[key]) && l[key] >= min && l[key] <= max, 'Invalid ' + label);
      check(typeof l.invert === 'boolean' && typeof l.mute === 'boolean', 'Invalid tone switch');
    }
  }
  change(key, value) {
    if(key==='amp'){validateAmp(value,this.json.instrument);return {amp:value};}
    if(key==='kit'&&this.json.instrument==='drums'){validateKit(value);return {kit:value};}
    if(key==='humanize') return {humanize:value};
    if(key==='newTake') return {take:this.json.take+1};
    const {patch, instrument} = this.getJson();
    if (key === 'instrument') {
      check(Object.hasOwn(INSTRUMENTS,value),'Unknown instrument');
      return {instrument: value, boardId:null,amp:null,kit:value==='drums'?makeKit():null, patch: makePatch(value)};
    }
    if (key === 'reset') return {amp:null,patch: makePatch(instrument)};
    if (key === 'sine') return {patch: {...patch, harmonics:1, layers:[makeLayer(1,false)], click:0,resonance:false}};
    if (key === 'resonance') return {patch:{...patch,resonance:value,layers:patch.layers.map(l=>({
      ...l,db:Math.max(-90,Math.min(6,Math.round(10*(l.db+(value?1:-1)*20*Math.log10(l.band)))/10))
    }))}};
    if (key === 'layers') return {patch: {...patch, layers:value, harmonics:value.length}};
    if (!Object.hasOwn(MACROS,key)) throw new Error('Unknown control');
    if (key === 'harmonics' && integer(value,1,MACROS.harmonics[2])) {
      patch.layers = Array.from({length:value}, (_,i) => patch.layers[i] ?? makeLayer(i+1,patch.resonance));
    }
    return {patch: {...patch, [key]:value}};
  }
}

const within=(x,a,b)=>Number.isFinite(x)&&x>=a&&x<=b;
const nameOK=(s,limit)=>typeof s==='string'&&s.trim().length&&s.length<=limit;
const only=(obj,...keys)=>Object.keys(obj).every(key=>keys.includes(key));
const header=['schemaVersion','type','id'];
function checkFit(p,main=false) {
    check(p&&only(p,...(main?[...header,'references']:[]),'frames','bore','column','ridges','ringOut','strikeLevel','capture','course','rootHz','duration','attack','modes','noise','pulses','pitched','suggestion')&&
      typeof p.suggestion==='string'&&Object.hasOwn(families,p.suggestion)&&typeof p.pitched==='boolean'&&within(p.rootHz,20,12000)&&
      within(p.duration,.008,3)&&within(p.attack,0,.5),'Invalid fitted profile');
    if(Object.hasOwn(p,'capture')){
      const c=p.capture;
      check(c&&only(c,'lead','quiet','fade','clipped','frames','matches','context','separated','chord')&&
        (!Object.hasOwn(c,'chord')||integer(c.chord,2,3))&&
        (!Object.hasOwn(c,'separated')||typeof c.separated==='boolean')&&
        ['single','mixed','linked'].includes(c.context)&&typeof c.clipped==='boolean'&&
        integer(c.frames,0,64)&&integer(c.matches,0,c.frames)&&
        [c.lead,c.quiet,c.fade].every(t=>integer(t,0,3000)&&t%5===0)&&
        c.lead+c.quiet+c.fade<=3000,'Invalid recording measurements');
    }
    if(Object.hasOwn(p,'course')){
      const c=p.course;
      check(c&&only(c,'cents','balance','orders','centers')&&within(c.cents,1,38)&&within(c.balance,.14,1)&&
        Array.isArray(c.orders)&&integer(c.orders.length,2,16)&&c.orders.every((v,i)=>
          integer(v,1,16)&&(!i||v>c.orders[i-1]))&&Array.isArray(c.centers)&&c.centers.length===c.orders.length&&
        c.centers.every((hz,i)=>within(hz,20,21000)&&Math.abs(hz/(p.rootHz*c.orders[i])-1)<.03),'Invalid paired string measurement');
    }
    if(Object.hasOwn(p,'strikeLevel'))check(integer(p.strikeLevel,500,1000),'Invalid relative strike level');
    if(Object.hasOwn(p,'ringOut')){
      const t=p.ringOut;
      check(t&&only(t,'levels','modes')&&p.duration>=2.8&&p.frames?.samples>=2.7*48000&&
        Array.isArray(t.levels)&&integer(t.levels.length,4,23)&&t.levels[0]===1000&&t.levels.every(x=>integer(x,0,1400))&&
        Array.isArray(t.modes)&&integer(t.modes.length,1,8)&&t.modes.every(f=>within(f,20,21000)),'Invalid pluck decay');
    }
    if(Object.hasOwn(p,'ridges')){
      check(Array.isArray(p.ridges)&&p.ridges.length>=4&&p.ridges.length<=96&&p.ridges.every((hit,i)=>
        Array.isArray(hit)&&hit.length===2&&integer(hit[0],0,3000)&&integer(hit[1],1,1000)&&
        (!i||hit[0]-p.ridges[i-1][0]>=6)),'Invalid scrape contacts');
    }
    if(Object.hasOwn(p,'column')){
      const c=p.column;
      check(c&&only(c,'short','bands','frames','level')&&typeof c.short==='boolean'&&within(c.level,0,.4)&&
        validFrames(c.frames)&&c.frames.samples<=7680&&Array.isArray(c.bands)&&integer(c.bands.length,1,36)&&
        c.bands.some(Boolean),'Invalid sustained tone');
      let length=0;
      for(const band of c.bands){
        if(band===null)continue;
        check(Array.isArray(band)&&band.length===2&&integer(band[0],1,1000)&&typeof band[1]==='string'&&
          band[1].length<=720&&/^[A-Za-z0-9+/]+={0,2}$/.test(band[1]),'Invalid harmonic motion');
        const count=atob(band[1]).length;
        check(count>=32&&count<=540&&count%2===0&&(!length||length===count),'Invalid harmonic length');
        length=count;
      }
    }
    if(Object.hasOwn(p,'bore')){
      const b=p.bore,series=(values,n,min,max)=>Array.isArray(values)&&values.length===n&&values.every(x=>integer(x,min,max));
      check(b&&only(b,'attack','harmonic','pitch','pressure','fringe')&&integer(b.attack,8,200)&&
        Array.isArray(b.harmonic)&&b.harmonic.length===5&&b.harmonic.every(h=>series(h,36,0,10000))&&
        series(b.fringe,36,0,10000)&&integer(b.pitch?.length,13,161)&&series(b.pitch,b.pitch.length,-36,36)&&
        series(b.pressure,b.pitch.length,-21,21),'Invalid breath measurements');
    }
    check(!Object.hasOwn(p,'frames')||validFrames(p.frames),'Invalid Fourier frames');
    check(Array.isArray(p.modes)&&p.modes.length>0&&p.modes.length<=48&&p.modes.every(m=>
      Array.isArray(m)&&m.length===5&&within(m[0],20,21000)&&within(m[1],0,1)&&within(m[2],.1,500)&&
      within(m[3],-3.15,3.15)&&integer(m[4],0,1)),'Invalid resonance');
    check(Array.isArray(p.noise)&&p.noise.length===10&&p.noise.every(v=>within(v,0,1))&&
      Array.isArray(p.pulses)&&p.pulses.length<=48&&p.pulses.every(v=>within(v,0,3)),'Invalid texture');
}
export class InstrumentProfile extends Record {
  static modelType='instrumentProfile';
  matches(other) {
    return Object.keys(this.json).length===Object.keys(other.json).length&&
      Object.keys(this.json).every(key=>key==='id'||JSON.stringify(this.json[key])===JSON.stringify(other.json[key]));
  }
  constructor(json) {
    super(json,{});
    const p=this.json;
    checkFit(p,true);
    if(!Object.hasOwn(p,'references'))return;
    const r=p.references;
    check(r&&only(r,'version','takes','keys','styles')&&r.version===1&&r.takes&&typeof r.takes==='object'&&
      !Array.isArray(r.takes)&&(Object.keys(r.takes).length||r.keys?.length||r.styles?.length),'Invalid reference set');
    for(const [role,take] of Object.entries(r.takes)){
      check(Object.hasOwn(takeRoles,role)&&take&&only(take,'fit','steps')&&
        validInterval(role,take.steps),'Invalid reference take');
      checkFit(take.fit);
      check(take.fit.frames,'Missing reference detail');
    }
    if(Object.hasOwn(r,'styles')){
      check(Array.isArray(r.styles)&&integer(r.styles.length,1,maxPitchNotes-1)&&
        r.styles.length+(r.keys?.length??0)+1+Number(!!r.takes.low)+Number(!!r.takes.high)<=maxPitchNotes,'Invalid technique map');
      const used=new Set();
      for(const t of r.styles){
        check(t&&only(t,'style','steps','fit')&&['pizzicato','staccato'].includes(t.style)&&integer(t.steps,-87,87)&&
          !used.has(t.style+t.steps),'Invalid technique key');
        used.add(t.style+t.steps);
        checkFit(t.fit);
        check(t.fit.frames,'Missing technique detail');
      }
    }
    if(Object.hasOwn(r,'keys')){
      check(Array.isArray(r.keys)&&r.keys.length>0&&r.keys.length<=maxPitchNotes-3,'Invalid mapped keys');
      const used=new Set([0,...Object.values(r.takes).map(t=>t.steps)]);
      for(const t of r.keys){
        check(t&&only(t,'steps','fit')&&integer(t.steps,-87,87)&&!used.has(t.steps),'Invalid mapped key');
        used.add(t.steps);
        checkFit(t.fit);
        check(!!t.fit.frames,'Missing key detail');
      }
    }
  }
}
export class SoundBoard extends Record {
  static modelType='soundBoard';
  constructor(json) {
    super(json,{});
    const b=this.json;
    check(only(b,...header,'tracking','detail','name','profileId','family','root','body','texture','keepTuning','unpitched','pads')&&
      typeof b.profileId==='string'&&!!b.profileId&&nameOK(b.name,48)&&typeof b.family==='string'&&Object.hasOwn(families,b.family)&&
      (!Object.hasOwn(b,'detail')||integer(b.detail,0,100))&&
      integer(b.root,21,108)&&integer(b.body,0,100)&&integer(b.texture,0,100)&&
      typeof b.keepTuning==='boolean'&&typeof b.unpitched==='boolean','Invalid instrument settings');
    if(Object.hasOwn(b,'tracking')){
      const t=b.tracking;
      check(!families[b.family].engine&&t&&typeof t==='object'&&!Array.isArray(t)&&
        Object.entries(t).every(([k,v])=>String(+k)===k&&integer(+k,0,31)&&['fixed','follow'].includes(v)),
        'Invalid resonance tracking');
    }
    check(Array.isArray(b.pads)&&b.pads.length===8&&b.pads.every(p=>p&&only(p,'label','steps','hardness','velocity','gate','choke')&&
      nameOK(p.label,18)&&integer(p.steps,-48,48)&&integer(p.velocity,1,100)&&integer(p.hardness,0,100)&&
      ['hit','hold'].includes(p.gate)&&integer(p.choke,0,4)),'Invalid pad settings');
  }
  checkProfile(profile){
    check(profile&&Object.keys(this.json.tracking??{}).every(i=>i<profile.json.modes.length),
      'Missing instrument or resonance');
  }
}

export class ExpressionMark extends Record {
  static modelType='expression';
  constructor(json) {
    super(json,{});
    const {start,trackId,values}=this.json;
    // Older position marks use the 64th-note grid. A mark placed on a
    // subdivision records its finer grid so it survives deleting the note.
    const grid=this.json.grid??GRID;
    check(typeof trackId==='string'&&trackId&&integer(start,0,Number.MAX_SAFE_INTEGER)&&
      (grid===GRID||grid===1)&&start%grid===0,'Invalid expression position');
    validateExpression(values);
    check(!values.curve,'Hairpins require a note range');
    check(Object.keys(values).length,'Empty marking');
  }
}

export class ScoreEvent extends Record {
  constructor(json, defaults) {
    super(json, {staff: 0, ...defaults});
    const {start, duration: length, trackId, staff} = this.json;
    check(typeof trackId === 'string' && trackId && integer(staff,0,1), 'Invalid staff or track');
    check(integer(start,0,Number.MAX_SAFE_INTEGER) && duration(length), 'Invalid event timing');
    checkRhythm(this.json);
    check(Number.isSafeInteger(this.end),'Invalid event end');
  }
  get end() { return this.json.start + noteTicks(this.json); }
  overlaps(other) {
    return this.json.trackId === other.json.trackId && this.json.staff === other.json.staff &&
      this.json.start < other.end && this.end > other.json.start;
  }
  clashes(other) { return this.overlaps(other); }
}

export class Note extends ScoreEvent {
  static modelType = 'note';
  constructor(json) {
    super(json, {staff:defaultStaff(json.midi), velocity:.85, string:null, flat:false,expression:{}});
    validateExpression(this.json.expression);
    check(this.json.pad==null||integer(this.json.pad,0,7),'Invalid pad');
    const {midi, velocity, string, flat} = this.json;
    check(integer(midi, ...MIDI) && Number.isFinite(velocity) && velocity > 0 && velocity <= 1 && typeof flat === 'boolean', 'Invalid pitch or velocity');
    check(string===null||[TUNING,BASS_TUNING].some(tuning=>canFret(midi,string,tuning)), 'Invalid fingering');
  }
  clashes(other) {
    if (!this.overlaps(other)) return false;
    return other instanceof Rest || this.json.midi === other.json.midi ||
      (this.json.string !== null && this.json.string === other.json.string);
  }
}
export class Rest extends ScoreEvent {
  static modelType = 'rest';
}
