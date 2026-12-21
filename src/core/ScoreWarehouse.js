import {editNavigation,routeFor} from '../music/navigation.js';
import {noteTicks,connections} from '../music/rhythm.js';
import {pieceFor,drumOnLine,validateKit} from '../music/ensemble.js';
import {workshopType} from '../music/workshop.js';
import {makePatch,instrumentInfo} from '../music/definitions.js';
import {resolveRow,expressionPatch} from '../music/expression.js';
import {Composition, Track, ScoreEvent,ExpressionMark,InstrumentProfile,SoundBoard} from '../music/models.js';
import {tabPositions, defaultStaff, stepMidi, tuningFor, canFret} from '../music/definitions.js';
import {autumnLight} from '../music/demo.js';
import {GRID,barIndex,barStart,secondsAt,editSettings,atBar,fields,spell,atTick} from '../music/timeline.js';

const records = map => Array.from(map.values(), item => item.getJson());
const HISTORY = 80;
const drumIds=track=>Object.values(track.kit??{}).map(p=>p.boardId).filter(Boolean);
function checkDrums(track,boards,profiles){
  for(const id of drumIds(track)){
    const b=boards.get(id)?.json;
    if(b?.family!=='skin'||!profiles.has(b.profileId))throw Error('Missing or incompatible drum');
  }
}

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
    return {song,tracks:new Map([[activeId,track]]),sequence,activeId,profiles:new Map(),boards:new Map(),marks:new Map()};
  }
  exportSave() {
    const {song,tracks,sequence,activeId} = this.#state;
    const sounds=this.#state.boards.size?{profiles:records(this.#state.profiles),boards:records(this.#state.boards)}:{};
    return { ...sounds,schemaVersion:1, song:song.getJson(), tracks:records(tracks), events:records(sequence), marks:records(this.#state.marks), activeId };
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
    const {profiles:rawProfiles=[],boards:rawBoards=[]}=save;
    if(!Array.isArray(rawProfiles)||!Array.isArray(rawBoards)||rawBoards.length>save.tracks.reduce((n,t)=>n+(t.kit?drumIds(t).length:1),0)||rawProfiles.length>rawBoards.length)
      throw new Error('Invalid instrument library');
    const profiles=new Map(rawProfiles.map(p=>[p.id,hydrate(p,InstrumentProfile)]));
    const boards=new Map(rawBoards.map(b=>[b.id,hydrate(b,SoundBoard)]));
    for(const b of boards.values())b.checkProfile(profiles.get(b.json.profileId));
    for(const t of tracks.values())checkDrums(t.json,boards,profiles);
    for(const t of tracks.values())if(t.json.boardId){
      const board=boards.get(t.json.boardId)?.json;
      if(!board||!profiles.has(board.profileId)||t.json.instrument!==workshopType(board.family))throw new Error('Missing or incompatible instrument');
    }
    const sequence = new Map();
    const end=song.end;
    for (const e of save.events) {
      const item = hydrate(e,ScoreEvent);
      if (!tracks.has(e.trackId) || item.end > end) throw new Error('Event outside score');
      if(e.pad!=null&&!tracks.get(e.trackId).json.boardId)throw new Error('Missing soundboard');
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
    this.#commit({song,tracks,sequence,activeId,marks,profiles,boards});
  }
  #resolve(track,boards=this.#state.boards,profiles=this.#state.profiles) {
    if(track.kit){
      const customDrums={},fits=new Map();
      for(const [midi,piece] of Object.entries(track.kit)){
        if(!piece.boardId)continue;
        const board=boards.get(piece.boardId).getJson();
        if(!fits.has(board.profileId))fits.set(board.profileId,profiles.get(board.profileId).getJson());
        customDrums[midi]={board,profile:fits.get(board.profileId)};
      }
      return {...track,customDrums};
    }
    if(!track.boardId)return track;
    const board=boards.get(track.boardId).getJson();
    return {...track,board,profile:profiles.get(board.profileId).getJson()};
  }
  getTrack() { return this.#resolve(this.#state.tracks.get(this.#state.activeId).getJson()); }
  noteSeconds(e) {
    const map=this.#state.song.timeline;
    return secondsAt(map,e.start+noteTicks(e))-secondsAt(map,e.start);
  }
  // Preview and commit use exactly the same model validation. A portable board
  // receives a fresh board ID, so editing one staff never changes another.
  workshopSound(data,apply=false,add=false) {
    if(data?.format!=='pluck-board-1'||!data.profile||!data.board)throw new Error('Choose a Pluck Up instrument file');
    const {activeId,tracks}=this.#state;
    const draft=this.factory.create('instrumentProfile',{...data.profile,id:null});
    // Immutable numerical profiles can be shared. Each staff keeps its own
    // pad settings, mix and effects, even when a file is imported twice.
    const profile=apply?[...this.#state.profiles.values()].find(p=>p.matches(draft))??draft:draft;
    const board=this.factory.create('soundBoard',{...data.board,id:null,profileId:profile.json.id});
    board.checkProfile(profile);
    const instrument=workshopType(board.json.family);
    const old=add?null:tracks.get(activeId).getJson();
    const keep=old?.boardId?old.instrument===instrument&&data.board.id===old.boardId:
      old&&instrumentInfo[old.instrument].capture&&instrumentInfo[old.instrument].family===instrumentInfo[instrument].family;
    const track=this.factory.create('track',{...old,instrument,kit:null,amp:keep?old.amp:null,boardId:board.json.id,
      patch:keep?old.patch:makePatch(instrument)});
    const result={...track.getJson(),profile:profile.getJson(),board:board.getJson()};
    if(!apply)return result;
    const next=new Map(tracks).set(track.json.id,track);
    const sequence=new Map(this.#state.sequence);
    if(!add) for(const [key,e] of sequence) {
      if(e.json.trackId!==activeId||e.json.string==null||canFret(e.json.midi,e.json.string,tuningFor(instrument)))continue;
      sequence.set(key,this.factory.create('note',{...e.getJson(),string:null}));
    }
    const boards=new Map(this.#state.boards).set(board.json.id,board);
    const profiles=new Map(this.#state.profiles).set(profile.json.id,profile);
    this.#commit({profiles,boards,sequence,tracks:next,activeId:track.json.id});
    return track.json.id;
  }
  // A kit draft may reference library files that aren't in this song yet.
  // Import only assigned pieces. Preview does not touch history or selection.
  workshopKit(draft,sounds=new Map(),apply=false,add=false){
    validateKit(draft);
    const {tracks,activeId}=this.#state,old=tracks.get(activeId).getJson();
    if(!add&&!old.kit)throw Error('Select a drum kit first');
    const boards=new Map(this.#state.boards),profiles=new Map(this.#state.profiles);
    const kit=structuredClone(draft),assigned=new Map();
    for(const piece of Object.values(kit)){
      const key=piece.boardId;
      if(!key||!sounds.has(key))continue;
      if(!assigned.has(key)){
        const sound=this.workshopSound(sounds.get(key));
        if(sound.board.family!=='skin')throw Error('Choose a Drums instrument');
        const fit=this.factory.create('instrumentProfile',sound.profile);
        const profile=[...profiles.values()].find(p=>p.matches(fit))??fit;
        const board=this.factory.create('soundBoard',{...sound.board,profileId:profile.json.id});
        profiles.set(profile.json.id,profile);
        boards.set(board.json.id,board);
        assigned.set(key,board.json.id);
      }
      piece.boardId=assigned.get(key);
    }
    const track=this.factory.create('track',{...(add?{}:old),instrument:'drums',kit});
    checkDrums(track.json,boards,profiles);
    if(!apply)return this.#resolve(track.getJson(),boards,profiles);
    this.#commit({tracks:new Map(tracks).set(track.json.id,track),activeId:track.json.id,boards,profiles});
    return track.json.id;
  }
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
    const tracks=records(this.#state.tracks).map(track=>this.#resolve(track));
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
      e.end=e.start+noteTicks(e);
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
    const route=song.json.navigation?.length?routeFor(song.json,timeline):null;
    return {route,song:song.getJson(),tracks,activeId,track:tracks.find(t=>t.id===activeId),rows,events,markings,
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
    const next={...this.#state,...patch};
    if(patch.tracks&&next.boards.size) {
      const used=new Set([...next.tracks.values()].flatMap(t=>[t.json.boardId,...drumIds(t.json)]));
      next.boards=new Map([...next.boards].filter(([id])=>used.has(id)));
      const needed=new Set([...next.boards.values()].map(b=>b.json.profileId));
      next.profiles=new Map([...next.profiles].filter(([id])=>needed.has(id)));
    }
    this.#state=next;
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
  express(start,ids,patch,hairpin) {
    const {sequence,activeId,marks,song}=this.#state;
    const values=previous=>patch===null?{}:expressionPatch(previous,patch);
    if(ids!==null) {
      const next=new Map(sequence);
      let count=0,first=Infinity,last=0,end=0;
      if(hairpin)for(const id of ids){
        const note=sequence.get(id);
        if(!note)throw Error('Missing note');
        first=Math.min(first,note.json.start);last=Math.max(last,note.json.start);end=Math.max(end,note.end);
      }
      if(first===last)last=end;
      for(const id of ids) {
        const event=sequence.get(id)?.getJson();
        if(event?.type!=='note'||event.trackId!==activeId) throw new Error('Select notes on the active staff');
        const expression=values(event.expression);
        if(hairpin===null||patch&&Object.hasOwn(patch,'dynamic'))delete expression.curve;
        if(hairpin) {
          const fraction=t=>Math.min(1,(t-first)/(last-first));
          expression.curve={...hairpin,a:fraction(event.start),b:fraction(sequence.get(id).end)};
          delete expression.dynamic;
        }
        next.set(id,this.factory.create('note',{...event,expression}));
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
        const item=this.factory.create('expression',{...old?.getJson(),trackId:activeId,start,...(start%GRID?{grid:1}:{}),values:result});
        next.set(item.json.id,item);
      }
      this.#commit({marks:next});
    }
  }
  setBar(bar,patch,only,navigation) {
    const settings=editSettings(this.#state.song.getJson(),bar,patch,only);
    if(navigation!==undefined)settings.navigation=editNavigation(settings,bar,navigation);
    this.configure(settings);
  }
  configure(patch) {
    const {song,sequence} = this.#state;
    const data={...song.getJson(),...patch};
    if(data.bars<song.json.bars){
      data.changes=data.changes.filter(c=>c.bar<data.bars);
      if(data.navigation)data.navigation=data.navigation.filter(c=>c.bar<data.bars);
    }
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
    if(next.json.kit)checkDrums(next.json,this.#state.boards,this.#state.profiles);
    const patch={tracks:new Map(tracks).set(activeId,next)};
    if((track.json.boardId&&!next.json.boardId)||tuningFor(track.json.instrument)!==tuningFor(next.json.instrument)) {
      patch.sequence=new Map(this.#state.sequence);
      for(const [id,event] of patch.sequence) {
        if(event.json.trackId!==activeId||event.json.type!=='note'||(event.json.string==null&&event.json.pad==null)) continue;
        const data=event.getJson();
        if(!next.json.boardId)delete data.pad;
        patch.sequence.set(id,this.factory.create('note',{...data,string:null}));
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
    if(record.pad!=null&&!this.#state.tracks.get(activeId).json.boardId)throw new Error('Choose a soundboard first');
    if(record.string!=null&&!canFret(record.midi,record.string,tuningFor(this.#state.tracks.get(activeId).json.instrument)))
      throw new Error('Invalid fingering for staff');
    const item = this.factory.create(record.type,record);
    if (!(item instanceof ScoreEvent)) throw new Error('Unknown event');
    this.#insert([item]);
    return item.json.id;
  }
  // A single selection edit is one history entry. Build every model before
  // publishing a new sequence, so a failed edit cannot partially apply.
  #insert(items,replace=[],protect=false) {
    if(!items.length) return;
    const {song,sequence}=this.#state;
    const next=new Map(sequence);
    for(const id of replace) next.delete(id);
    let end=song.end;
    const replaceConflict=id=>{
      if(protect)throw Error('That rhythm would replace another note or rest. Make room first.');
      next.delete(id);
    };
    if(items.length===1) {
      for(const [key,other] of next) if(items[0].clashes(other))replaceConflict(key);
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
          replaceConflict((incoming.has(item)?other:item).json.id);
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
      if(!tracks.get(activeId).json.boardId)delete data.pad;
      if(data.string!=null&&!canFret(data.midi,data.string,tuning)) data.string=null;
      return this.factory.create(e.type,data);
    });
    this.#insert(items);
    return items.map(item=>item.json.id);
  }
  connect(ids,kind){
    if(!['tie','slur'].includes(kind))throw Error('Unknown connection');
    const {activeId}=this.#state;
    const row=this.getSnapshot().rows.get(activeId);
    const chosen=row.filter(e=>ids.has(e.id)&&e.type==='note');
    if(!chosen.length)throw Error('Select a note or phrase first.');
    const single=chosen.length===1;
    const clear=chosen[0].link===kind;
    const candidates=row.map(e=>ids.has(e.id)&&e.midi?{...e,link:kind}:e);
    const links=connections(candidates),items=[],replace=[];
    let extension;
    for(const e of candidates){
      if(!ids.has(e.id)||!e.midi)continue;
      const target=links.get(e);
      const raw=this.#state.sequence.get(e.id).getJson();
      if(clear){
        if(raw.link!==kind)continue;
        delete raw.link;
      }else{
        if(!target&&single&&kind==='tie'){
          const {id,link,grace,...next}=raw;
          const slot=next.tuplet?((next.slot??0)+1)%next.tuplet.count:0;
          extension=this.factory.create('note',{...next,start:e.end,slot});
          items.push(extension);
        }else if(!target||!single&&!ids.has(target.id))continue;
        raw.link=kind;
      }
      items.push(this.factory.create('note',raw));replace.push(e.id);
    }
    if(!items.length)throw Error(kind==='tie'?'Select adjacent notes of the same pitch, or one note to extend it.':'Select adjacent notes to slur.');
    this.#insert(items,replace,true);
    return extension?.end;
  }
  editSelection(ids,{ticks=0,semitones=0,length,accidental,dots,tuplet,grace}={}) {
    const map=this.#state.song.timeline;
    const ordered=[...ids].map(id=>this.#state.sequence.get(id)?.getJson());
    if(ordered.some(e=>!e))throw Error('Missing selection');
    ordered.sort((a,b)=>a.start-b.start);
    let previous=-1,slot=-1,cursor=ordered[0]?.start,next=cursor;
    const items=ordered.map(event=>{
      if(event?.trackId!==this.#state.activeId) throw new Error('Select notes on the active staff');
      event.start+=ticks;
      if(length) event.duration=length;
      if(dots!==undefined)event.dots=dots;
      if(grace!==undefined&&event.type==='note')event.grace=grace;
      if(tuplet!==undefined){
        // Group simultaneous notes into one slot, preserving chords.
        if(event.start!==previous){previous=event.start;cursor=next;slot++;}
        event.start=cursor;
        event.tuplet=tuplet;
        event.slot=tuplet?slot%tuplet.count:0;
        next=Math.max(next,cursor+noteTicks(event));
      }
      if(event.type==='note'&&(semitones||accidental!=null)) {
        if(this.#state.tracks.get(event.trackId).json.kit) {
          event.midi=drumOnLine(pieceFor(event.midi).line+semitones).midi;
          event.staff=0;
        } else if(accidental!=null) {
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
    this.#insert(items,ids,tuplet!==undefined||dots!==undefined);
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
