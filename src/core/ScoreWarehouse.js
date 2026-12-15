import {resolveRow,expressionPatch} from '../music/expression.js';
import {Composition, Track, ScoreEvent,ExpressionMark} from '../music/models.js';
import {duration, tabPositions, defaultStaff, stepMidi, tuningFor, canFret} from '../music/definitions.js';
import {autumnLight} from '../music/demo.js';
import {barIndex,barStart,secondsAt,editSettings,atBar,fields,spell,atTick} from '../music/timeline.js';

const records = map => Array.from(map.values(), item => item.getJson());
const HISTORY = 80;

// Published models are never mutated. History shares unchanged records across edits.
export default class ScoreWarehouse {
  #state;
  #past = [];
  #future = [];
  #group;
  constructor(factory, observer) {
    this.factory = factory;
    this.observer = observer;
    this.#state = this.#create(true);
  }
  #create(demo,options={}) {
    const {events, ...settings} = demo ? autumnLight() : { ...options,events:[] };
    const song = this.factory.create('composition',settings);
    const track = this.factory.create('track',{instrument:'piano'});
    const activeId = track.json.id;
    const sequence = new Map();
    for (const e of events) {
      const item = this.factory.create(e.type,{...e,trackId:activeId});
      sequence.set(item.json.id,item);
    }
    return {song,tracks:new Map([[activeId,track]]),sequence,activeId,marks:new Map()};
  }
  exportSave() {
    const {song,tracks,sequence,activeId} = this.#state;
    return { schemaVersion:1, song:song.getJson(), tracks:records(tracks), events:records(sequence), marks:records(this.#state.marks), activeId };
  }
  restore(save) {
    if (save?.schemaVersion !== 1 || !Array.isArray(save.tracks) || !Array.isArray(save.events))
      throw new Error('Unsupported Pluck Up file');
    const ids = new Set();
    const hydrate = (record, Class) => {
      if (!record?.id || ids.has(record.id) || record.schemaVersion !== 1) throw new Error('Invalid or duplicate ID');
      const model = this.factory.create(record.type,record);
      if (!(model instanceof Class)) throw new Error('Unexpected record type');
      ids.add(record.id);
      return model;
    };
    const song = hydrate(save.song,Composition);
    const tracks = new Map(save.tracks.map(t => [t.id,hydrate(t,Track)]));
    const activeId = save.activeId;
    if (!tracks.has(activeId)) throw new Error('Missing active track');
    const sequence = new Map();
    const end=song.end;
    for (const e of save.events) {
      const item = hydrate(e,ScoreEvent);
      if (!tracks.has(e.trackId) || item.end > end) throw new Error('Event outside score');
      if(e.string!=null&&!canFret(e.midi,e.string,tuningFor(tracks.get(e.trackId).json.instrument))) throw new Error('Invalid fingering for staff');
      sequence.set(e.id,item);
    }
    const marks=new Map(),positions=new Set();
    if(save.marks!==undefined&&!Array.isArray(save.marks)) throw new Error('Invalid expression list');
    for(const raw of save.marks??[]) {
      const mark=hydrate(raw,ExpressionMark);
      const key=raw.trackId+'@'+raw.start;
      if(!tracks.has(raw.trackId)||raw.start>=end||positions.has(key)) throw new Error('Invalid expression position');
      positions.add(key);
      marks.set(raw.id,mark);
    }
    this.#commit({song,tracks,sequence,activeId,marks});
  }
  getTrack() { return this.#state.tracks.get(this.#state.activeId).getJson(); }
  selectTrack(id) {
    if(!this.#state.tracks.has(id)) throw new Error('Unknown staff');
    if(id===this.#state.activeId) return;
    this.#state={...this.#state,activeId:id};
    this.#group=null;
    this.#notify(true);
  }
  addTrack(instrument='piano') {
    const track=this.factory.create('track',{instrument});
    const id=track.json.id;
    this.#commit({tracks:new Map(this.#state.tracks).set(id,track),activeId:id});
    return id;
  }
  removeTrack(id) {
    const {tracks,sequence,activeId}=this.#state;
    if(!tracks.has(id)) throw new Error('Unknown staff');
    if(tracks.size===1) throw new Error('Keep at least one staff');
    const order=[...tracks.keys()],i=order.indexOf(id);
    const next=new Map(tracks);
    next.delete(id);
    this.#commit({tracks:next,activeId:activeId===id?(order[i+1]??order[i-1]):activeId,
      marks:new Map([...this.#state.marks].filter(([,m])=>m.json.trackId!==id)),
      sequence:new Map([...sequence].filter(([,e])=>e.json.trackId!==id))});
  }
  mixTrack(id,key) {
    const {tracks}=this.#state;
    if(!tracks.has(id)||!['solo','muted'].includes(key)) throw new Error('Unknown mixer control');
    const data=tracks.get(id).getJson();
    data[key]=!data[key];
    if(data[key]) data[key==='solo'?'muted':'solo']=false;
    this.#commit({tracks:new Map(tracks).set(id,this.factory.create('track',data))});
  }
  getSnapshot() {
    const {song,activeId}=this.#state;
    const tracks=records(this.#state.tracks);
    const solo=tracks.some(t=>t.solo);
    const rows=new Map();
    for(const t of tracks) {
      t.audible=!t.muted&&(!solo||t.solo);
      rows.set(t.id,[]);
    }
    const markings=new Map(tracks.map(t=>[t.id,[]]));
    for(const m of records(this.#state.marks)) markings.get(m.trackId).push(m);
    const events=records(this.#state.sequence);
    events.sort((a,b)=>a.start-b.start||a.staff-b.staff);
    for(const e of events) {
      e.end=e.start+duration(e.duration).ticks;
      rows.get(e.trackId).push(e);
    }
    for(const track of tracks) {
      const list=rows.get(track.id);
      const marks=markings.get(track.id).sort((a,b)=>a.start-b.start);
      resolveRow(track,list,marks);
      const tab=tabPositions(list,tuningFor(track.instrument));
      for(const e of list) e.tab=tab.get(e.id);
    }
    const timeline=song.timeline,totalTicks=barStart(timeline,song.json.bars);
    return {song:song.getJson(),tracks,activeId,track:tracks.find(t=>t.id===activeId),rows,events,markings,
      timeline,totalTicks,seconds:secondsAt(timeline,totalTicks),
      canUndo:!!this.#past.length,canRedo:!!this.#future.length};
  }
  #notify(focusOnly=false) { this.observer.notify({...this.getSnapshot(),focusOnly}); }
  #commit(patch, group) {
    if (!group || group !== this.#group) {
      this.#past.push(this.#state);
      if (this.#past.length > HISTORY) this.#past.shift();
    }
    this.#group = group;
    this.#future = [];
    this.#state = {...this.#state,...patch};
    this.#notify();
  }
  history(redo = false) {
    const [from,to] = redo ? [this.#future,this.#past] : [this.#past,this.#future];
    if (!from.length) return;
    this.#group = null;
    to.push(this.#state);
    this.#state = from.pop();
    this.#notify();
  }
  newProject(demo,options) { this.#commit(this.#create(demo,options)); }
  // Null ids target a staff position. A nonempty set targets only those
  // notes. A null patch removes the target's overrides and restores inheritance.
  express(start,ids,patch) {
    const {sequence,activeId,marks,song}=this.#state;
    const values=previous=>patch===null?{}:expressionPatch(previous,patch);
    if(ids!==null) {
      const next=new Map(sequence);
      let count=0;
      for(const id of ids) {
        const event=sequence.get(id)?.getJson();
        if(event?.type!=='note'||event.trackId!==activeId) throw new Error('Select notes on the active staff');
        next.set(id,this.factory.create('note',{...event,expression:values(event.expression)}));
        count++;
      }
      if(count) this.#commit({sequence:next});
    } else {
      if(start>=song.end) throw new Error('Place the marking inside the score');
      const next=new Map(marks);
      const old=[...marks.values()].find(m=>m.json.trackId===activeId&&m.json.start===start);
      const result=values(old?.json.values);
      if(!Object.keys(result).length) {
        if(!old) return;
        next.delete(old.json.id);
      } else {
        const item=this.factory.create('expression',{...old?.getJson(),trackId:activeId,start,values:result});
        next.set(item.json.id,item);
      }
      this.#commit({marks:next});
    }
  }
  setBar(bar,patch,only) {
    const settings=editSettings(this.#state.song.getJson(),bar,patch,only);
    this.configure(settings);
  }
  configure(patch) {
    const {song,sequence} = this.#state;
    const data={...song.getJson(),...patch};
    if (data.bars<song.json.bars) data.changes=data.changes.filter(c=>c.bar<data.bars);
    const next = this.factory.create('composition',data);
    let end = 0;
    for (const item of sequence.values()) end = Math.max(end,item.end);
    for(const m of this.#state.marks.values()) end=Math.max(end,m.json.start+1);
    if((patch.meter||patch.changes)&&end>next.end) next.updateJson({bars:barIndex(next.timeline,end-1)+1});
    if (next.end < end) throw new Error('Clear the last bar before removing it');
    this.#commit({song:next});
  }
  tone(key,value,group) {
    const {tracks,activeId} = this.#state;
    const track = tracks.get(activeId);
    const next = this.factory.create('track',{...track.getJson(),...track.change(key,value)});
    const patch={tracks:new Map(tracks).set(activeId,next)};
    if(tuningFor(track.json.instrument)!==tuningFor(next.json.instrument)) {
      patch.sequence=new Map(this.#state.sequence);
      for(const [id,event] of patch.sequence) {
        if(event.json.trackId!==activeId||event.json.string==null) continue;
        patch.sequence.set(id,this.factory.create('note',{...event.getJson(),string:null}));
      }
    }
    this.#commit(patch,group);
  }
  editLayer(index,action,patch) {
    const {tracks,activeId} = this.#state;
    const {patch:{layers}} = tracks.get(activeId).getJson();
    if (!layers[index]) throw new Error('Unknown layer');
    if (action === 'remove') layers.splice(index,1);
    else if (action === 'duplicate') layers.splice(index+1,0,{...layers[index]});
    else Object.assign(layers[index],patch);
    this.tone('layers',layers);
  }
  place(data,id) {
    const {sequence,activeId} = this.#state;
    const previous = id ? sequence.get(id) : null;
    if (id && previous?.json.trackId!==activeId) throw new Error('Missing event on this staff');
    const record = {...previous?.getJson(), ...data, trackId:activeId};
    if(record.string!=null&&!canFret(record.midi,record.string,tuningFor(this.#state.tracks.get(activeId).json.instrument)))
      throw new Error('Invalid fingering for staff');
    const item = this.factory.create(record.type,record);
    if (!(item instanceof ScoreEvent)) throw new Error('Unknown event');
    this.#insert([item]);
    return item.json.id;
  }
  // A single selection edit is one history entry. Build every model before
  // publishing a new sequence, so a failed edit cannot partially apply.
  #insert(items,replace=[]) {
    if(!items.length) return;
    const {song,sequence}=this.#state;
    const next=new Map(sequence);
    for(const id of replace) next.delete(id);
    let end=song.end;
    if(items.length===1) {
      for(const [key,other] of next) if(items[0].clashes(other)) next.delete(key);
    } else {
      // Scan only overlapping time spans when a large phrase is pasted.
      const incoming=new Set(items);
      const ordered=[...next.values(),...items].sort((a,b)=>a.json.start-b.json.start);
      let active=[];
      for(const item of ordered) {
        active=active.filter(other=>other.end>item.json.start);
        for(const other of active) {
          if(!incoming.has(item)&&!incoming.has(other)) continue;
          if(!item.clashes(other)) continue;
          if(incoming.has(item)&&incoming.has(other)) throw new Error('This edit would overlap notes or rests in the selection.');
          next.delete((incoming.has(item)?other:item).json.id);
        }
        active.push(item);
      }
    }
    for(const item of items) {
      next.set(item.json.id,item);
      end=Math.max(end,item.end);
    }
    const bars=barIndex(song.timeline,end-1)+1;
    this.#commit({sequence:next,song:bars===song.json.bars?song:
      this.factory.create('composition',{...song.getJson(),bars})});
  }
  copy(ids) {
    const items=[...ids].map(id=>this.#state.sequence.get(id)?.getJson()).filter(e=>e?.trackId===this.#state.activeId);
    if(!items.length) return [];
    const first=items.reduce((v,e)=>Math.min(e.start,v),Infinity);
    return items.map(({id,trackId,...event})=>({...event,start:event.start-first}));
  }
  paste(clipboard,start) {
    const {tracks,activeId}=this.#state;
    const tuning=tuningFor(tracks.get(activeId).json.instrument);
    const items=clipboard.map(e=>{
      const data={...e,start:start+e.start,trackId:activeId};
      if(data.string!=null&&!canFret(data.midi,data.string,tuning)) data.string=null;
      return this.factory.create(e.type,data);
    });
    this.#insert(items);
    return items.map(item=>item.json.id);
  }
  editSelection(ids,{ticks=0,semitones=0,length,accidental}={}) {
    const map=this.#state.song.timeline;
    const items=[...ids].map(id=>{
      const event=this.#state.sequence.get(id)?.getJson();
      if(event?.trackId!==this.#state.activeId) throw new Error('Select notes on the active staff');
      event.start+=ticks;
      if(length) event.duration=length;
      if(event.type==='note'&&(semitones||accidental!=null)) {
        if(accidental!=null) {
          const spelling=spell(event.midi,atTick(map,event.start).key,event.flat);
          event.midi=stepMidi(spelling.step)+accidental;
          event.flat=accidental<0;
        } else {
          event.midi+=semitones;
          event.flat=semitones<0;
          event.staff=defaultStaff(event.midi);
        }
        event.string=null;
      }
      return this.factory.create(event.type,event);
    });
    this.#insert(items,ids);
  }
  remove(ids) {
    const sequence = new Map(this.#state.sequence);
    for(const id of typeof ids==='string'?[ids]:ids) {
      if(sequence.get(id)?.json.trackId===this.#state.activeId) sequence.delete(id);
    }
    if (sequence.size!==this.#state.sequence.size) this.#commit({sequence});
  }
  duplicateBar(index) {
    const {song,sequence} = this.#state;
    if (!Number.isInteger(index) || index < 0 || index >= song.json.bars) throw new Error('Invalid bar');
    const map=song.timeline,start=barStart(map,index),stop=barStart(map,index+1);
    const last=song.json.bars;
    const dest=barStart(map,last);
    const settings=atBar(map,index);
    const remote=editSettings({...song.getJson(),bars:last+1},last,
      Object.fromEntries(fields.map(k=>[k,settings[k]])),true);
    const copyMap=this.factory.create('composition',remote).timeline;
    const next = new Map(sequence);
    for (const item of sequence.values()) {
      const e = item.getJson();
      if (e.start < start || e.start >= stop) continue;
      delete e.id;
      e.start += dest-start;
      const copy = this.factory.create(e.type,e);
      next.set(copy.json.id,copy);
      remote.bars=Math.max(remote.bars,barIndex(copyMap,copy.end-1)+1);
    }
    const marks=new Map(this.#state.marks);
    for(const m of this.#state.marks.values()) {
      const data=m.getJson();
      if(data.start<start||data.start>=stop) continue;
      delete data.id;
      const copy=this.factory.create('expression',{...data,start:data.start+dest-start});
      marks.set(copy.json.id,copy);
    }
    this.#commit({song:this.factory.create('composition',remote),sequence:next,marks});
  }
}
