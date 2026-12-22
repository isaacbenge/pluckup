import {recordingGuide,comparisonTake} from '../music/recordingGuide.js';
import {evidence} from '../music/resonances.js';
import {captures} from '../music/captures.js';
import ModelFactory from './ModelFactory.js';
import Observer from './Observer.js';
import ScoreWarehouse from './ScoreWarehouse.js';
import {validateAmp} from '../music/amplifiers.js';
import {setMappedPitch,withoutPitch,takeExample,withTake,registerFor,mappedNotes,pluckedBoard,scannedBoard,removeStyle,removeKey} from '../music/references.js';
import {Composition,Track,Note,Rest,ExpressionMark,InstrumentProfile,SoundBoard} from '../music/models.js';

export default class StudioInterface {
  #warehouse;
  #observer = new Observer();
  #player;
  #exporter;
  #workshop;
  #library;
  #clipboard=[];
  constructor({player,exporter,workshop,library} = {}) {
    const factory = new ModelFactory();
    for (const model of [Composition,Track,Note,Rest,ExpressionMark,InstrumentProfile,SoundBoard]) factory.register(model.modelType,model);
    this.#warehouse = new ScoreWarehouse(factory,this.#observer);
    this.#player = player;
    this.#workshop=workshop;
    this.#library=library;
    this.#exporter = exporter;
    this.subscribe(snapshot => { if(!snapshot.focusOnly) player?.update(snapshot); });
  }
  subscribe(fn) { return this.#observer.subscribe(fn); }
  getSnapshot() { return this.#warehouse.getSnapshot(); }
  save() { return this.#warehouse.exportSave(); }
  open(save) { this.#warehouse.restore(save); this.stop(); }
  newProject(demo = false,options) { this.#warehouse.newProject(demo,options); this.stop(); }
  addTrack(instrument) { return this.#warehouse.addTrack(instrument); }
  selectTrack(id) { this.#warehouse.selectTrack(id); }
  removeTrack(id) { this.#warehouse.removeTrack(id); }
  mixTrack(id,key) { this.#warehouse.mixTrack(id,key); }
  express(start,ids,patch,hairpin) { this.#warehouse.express(start,ids,patch,hairpin); }
  setBar(bar,settings,only=false,navigation) { this.#warehouse.setBar(bar,settings,only,navigation); }
  connect(ids,kind) { return this.#warehouse.connect(ids,kind); }
  copy(ids) { this.#clipboard=this.#warehouse.copy(ids);return this.#clipboard.length; }
  get canPaste() { return this.#clipboard.length>0; }
  paste(start) { return this.#warehouse.paste(this.#clipboard,start); }
  editSelection(ids,edit) { this.#warehouse.editSelection(ids,edit); }
  undo() { this.#warehouse.history(); }
  redo() { this.#warehouse.history(true); }
  configure(settings) { this.#warehouse.configure(settings); }
  setTone(key,value,group) { this.#warehouse.tone(key,value,group); }
  layer(index,action,patch) { this.#warehouse.editLayer(index,action,patch); }
  place(data,id) { return this.#warehouse.place(data,id); }
  remove(id) { this.#warehouse.remove(id); }
  duplicateBar(index) { this.#warehouse.duplicateBar(index); }

  presetBoard(id) { return Object.hasOwn(captures,id)?structuredClone(captures[id]):null; }
  listBoards() { return this.#library.list(); }
  removeBoard(name) { return this.#library.remove(name); }
  storeBoard(data) { this.inspectBoard(data);return this.#library.save(data); }
  analyze(request) { return this.#workshop.analyze(request); }
  cancelAnalysis() { this.#workshop?.cancel();this.#player?.stopPreview?.(); }
  playClip(samples,reference) { return this.#player.clip(samples,reference); }
  buildPlucks(name,notes){
    const data=pluckedBoard(name,notes);
    this.inspectBoard(data);
    return data;
  }
  buildScanned(name,notes,family){
    const data=scannedBoard(name,notes,family);
    this.inspectBoard(data);
    return data;
  }
  previewStyle(data,midi,style){
    const track=this.inspectBoard(data);
    const short=style==='staccato';
    const playing=short?{accent:'staccato'}:style==='pizzicato'||style==='arco'?{touch:style}:{};
    track.humanize=0;
    this.#player.stopPreview();
    return this.#player.preview([midi],track,playing,undefined,0,short?.2:1.25);
  }
  removeStyle(data,index){
    const draft={...data,profile:removeStyle(data.profile,index)};
    this.inspectBoard(draft);
    return draft;
  }
  setMappedPitch(data,request,fit){
    const {next}=recordingGuide(data);
    if(!next.map||next.midi!==request.midi||next.replace!==request.replace)throw Error('Check the suggested key again.');
    const profile=setMappedPitch(data.profile,next.midi-data.board.root,fit,next.replace);
    const draft={...data,profile};
    this.inspectBoard(draft);
    return draft;
  }
  removeMappedNote(data,steps){
    const draft={...data,profile:removeKey(data.profile,steps)};
    this.inspectBoard(draft);
    return draft;
  }
  recordingGuide(data,drum=false){return recordingGuide(data,drum);}
  async keepTestTake(data,notes,channel,cleanup){
    const [choice]=recordingGuide(data).tests;
    if(!choice)return;
    const fit=comparisonTake(data,choice);
    const note=notes.find(n=>n.fit.frames?.data===fit.frames.data);
    if(!note)return;
    const {start,length}=note;
    const {clean}=await this.analyze({op:'fit',start,length,channel,cleanup,strings:data.board.family==='pluck'});
    return {clean,frames:fit.frames.data};
  }
  checkOmitted(data,choice,retained,main){
    const profile=comparisonTake(data,choice);
    const clean=retained?.frames===profile.frames.data?retained.clean:
      data.profile.frames?.data===profile.frames.data?main:undefined;
    const temporary=withoutPitch(data,choice.midi);
    const source=temporary.board.root===data.board.root?main:undefined;
    return this.checkSound(temporary,{profile,clean,style:choice.style},choice.midi,source);
  }
  checkRange({board,profile},key){
    const steps=key-board.root;
    const side=steps<0?'low':'high';
    const take=profile.references?.takes[side];
    const keys=mappedNotes(profile);
    const edge=board.root+(steps<0?keys[0]:keys.at(-1));
    const auto=take&&registerFor(profile,side,take.fit);
    const estimated=!!(steps&&auto?.estimated&&auto.steps===take.steps);
    const outside=Math.abs(steps)>Math.abs(edge-board.root);
    const range=keys.map(n=>board.root+n);
    const lower=range.filter(n=>n<=key).at(-1),upper=range.find(n=>n>=key);
    return {edge,estimated,side:outside?side:null,exact:keys.includes(steps),lower,upper};
  }
  bandEvidence(data) { return evidence(data.profile,data.board); }
  trackResonance(data,index,mode){
    const tracking={...data.board.tracking};
    if(mode==='auto')delete tracking[index];
    else tracking[index]=mode;
    const board={...data.board,tracking};
    if(!Object.keys(tracking).length)delete board.tracking;
    const result={...data,board};
    this.inspectBoard(result);
    return result;
  }
  checkSound(data,reference,midi,main) {
    if(!Number.isInteger(midi)||midi<21||midi>108)throw Error('Choose a key on the piano.');
    const track=this.inspectBoard(data);
    this.#player?.stopPreview?.();
    return this.analyze({op:'check',track,reference,midi,main});
  }
  compareBoard(data,modelOnly) {
    this.#player.stopPreview();
    const variant=modelOnly?{...data,board:{...data.board,detail:0}}:data;
    return this.previewBoard(variant,data.board.root);
  }
  changeReference(data,role,fit,steps) {
    const profile=withTake(data.profile,role,fit,steps);
    const draft={...data,profile};
    this.inspectBoard(draft);
    return draft;
  }
  compareReference(data,role,mainOnly) {
    const {midi,playing}=role==='main'?{midi:data.board.root,playing:{}}:
      takeExample(data.board,role,data.profile.references.takes[role].steps);
    const track=this.inspectBoard(data);
    if(mainOnly)delete track.profile.references;
    // Match pitch, dynamics and seed between A/B. Compare the endpoints
    // of the variation range without introducing random timing or force.
    track.humanize=0;
    this.#player.stopPreview();
    return this.#player.preview([midi],track,playing,undefined,0);
  }
  previewBoard(data,midi,pad) { return this.#player.preview([midi],this.#warehouse.workshopSound(data),undefined,pad); }
  previewScale(data){
    const track=this.inspectBoard(data);
    const root=track.board.root;
    const start=root>96?root-12:root;
    this.#player.stopPreview();
    return this.#player.preview([0,2,4,5,7,9,11,12].map(n=>start+n),track,undefined,undefined,0,.33,true);
  }
  previewLength(data,seconds){
    if(!Number.isFinite(seconds)||seconds<=0||seconds>8)throw Error('Choose a preview length up to eight seconds.');
    const track=this.inspectBoard(data);
    track.humanize=0;
    this.#player.stopPreview();
    return this.#player.preview([track.board.root],track,undefined,undefined,0,seconds);
  }
  inspectBoard(data) { return this.#warehouse.workshopSound(data); }
  applyBoard(data,add=false) { return this.#warehouse.workshopSound(data,true,add); }
  onTransport(fn) { return this.#player.subscribe(fn); }
  playPause() { return this.#player.toggle(this.getSnapshot()); }
  stop() { this.#player?.stop(); }
  seek(tick) { this.#player.seek(tick,this.getSnapshot()); }
  playbackDuration() { return this.#player.duration(this.getSnapshot()); }
  seekTime(seconds) { this.#player.seekTime(seconds,this.getSnapshot()); }
  loop() { this.#player.loop(); }
  setVolume(percent) { this.#player.setVolume(percent); }
  stopPreview() { this.#player?.stopPreview?.(); }
  previewAmp(amp,pitches,playing) {
    const track=this.#warehouse.getTrack();
    validateAmp(amp,track.instrument);
    this.#player.stopPreview?.();
    return this.#player.preview(pitches,{...track,amp:structuredClone(amp)},playing,undefined,0);
  }
  previewKit(kit,midi,sounds,add=false) {
    const track=this.#warehouse.workshopKit(kit,sounds,false,add);
    this.#player.stopPreview?.();
    return this.#player.preview([midi],track);
  }
  applyKit(kit,sounds,add=false) { return this.#warehouse.workshopKit(kit,sounds,true,add); }
  preview(midi,playing,pad) { return this.#player.preview(midi,this.#warehouse.getTrack(),playing,pad); }
  previewNote(e) {
    if(!e?.midi)return;
    const track=this.#warehouse.getTrack();
    const playing={...e.playing,grace:e.grace};
    if(!track.profile)return this.#player.preview(e.midi,track,playing,e.pad);
    // Editor auditions are buffered in one pass. Whole-score playback
    // and exports stream every beat, including longer notes and ties.
    const seconds=Math.min(8,this.#warehouse.noteSeconds(e));
    this.#player.stopPreview();
    return this.#player.preview(e.midi,track,playing,e.pad,undefined,seconds);
  }
  export(format,theme,onProgress) { return this.#exporter.render(this.getSnapshot(),format,theme,onProgress); }
  cancelExport() { this.#exporter.cancel(); }
  dispose() { this.cancelAnalysis();this.#player.dispose(); this.cancelExport(); }
}
