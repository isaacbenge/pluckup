import {validateExpression} from './expression.js';
import BaseModel from '../core/BaseModel.js';
import { MACROS, LAYER, INSTRUMENTS, MIDI, PPQ, canFret, TUNING, BASS_TUNING,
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
    timeline(this.json);
  }
  get timeline() { return timeline(this.json); }
  get end() { return barStart(this.timeline,this.json.bars); }
}

export class Track extends Record {
  static modelType = 'track';
  constructor(json) {
    const instrument = json.instrument ?? 'piano';
    check(Object.hasOwn(INSTRUMENTS,instrument), 'Unknown instrument');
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
    if(key==='humanize') return {humanize:value};
    if(key==='newTake') return {take:this.json.take+1};
    const {patch, instrument} = this.getJson();
    if (key === 'instrument') {
      check(Object.hasOwn(INSTRUMENTS,value),'Unknown instrument');
      return {instrument: value, patch: makePatch(value)};
    }
    if (key === 'reset') return {patch: makePatch(instrument)};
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

export class ExpressionMark extends Record {
  static modelType='expression';
  constructor(json) {
    super(json,{});
    const {start,trackId,values}=this.json;
    check(typeof trackId==='string'&&trackId&&integer(start,0,Number.MAX_SAFE_INTEGER)&&start%GRID===0,'Invalid expression position');
    validateExpression(values);
    check(Object.keys(values).length,'Empty marking');
  }
}

export class ScoreEvent extends Record {
  constructor(json, defaults) {
    super(json, {staff: 0, ...defaults});
    const {start, duration: length, trackId, staff} = this.json;
    check(typeof trackId === 'string' && trackId && integer(staff,0,1), 'Invalid staff or track');
    check(integer(start,0,Number.MAX_SAFE_INTEGER) && start % GRID === 0 && duration(length), 'Invalid event timing');
  }
  get end() { return this.json.start + duration(this.json.duration).ticks; }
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
