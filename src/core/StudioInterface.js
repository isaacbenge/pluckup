import ModelFactory from './ModelFactory.js';
import Observer from './Observer.js';
import ScoreWarehouse from './ScoreWarehouse.js';
import {Composition,Track,Note,Rest,ExpressionMark} from '../music/models.js';

export default class StudioInterface {
  #warehouse;
  #observer = new Observer();
  #player;
  #exporter;
  #clipboard=[];
  constructor({player,exporter} = {}) {
    const factory = new ModelFactory();
    for (const model of [Composition,Track,Note,Rest,ExpressionMark]) factory.register(model.modelType,model);
    this.#warehouse = new ScoreWarehouse(factory,this.#observer);
    this.#player = player;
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
  express(start,ids,patch) { this.#warehouse.express(start,ids,patch); }
  setBar(bar,settings,only=false) { this.#warehouse.setBar(bar,settings,only); }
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

  onTransport(fn) { return this.#player.subscribe(fn); }
  playPause() { return this.#player.toggle(this.getSnapshot()); }
  stop() { this.#player?.stop(); }
  seek(tick) { this.#player.seek(tick,this.getSnapshot()); }
  loop() { this.#player.loop(); }
  setVolume(percent) { this.#player.setVolume(percent); }
  preview(midi,playing) { return this.#player.preview(midi,this.#warehouse.getTrack(),playing); }
  export(format,theme,onProgress) { return this.#exporter.render(this.getSnapshot(),format,theme,onProgress); }
  cancelExport() { this.#exporter.cancel(); }
  dispose() { this.#player.dispose(); this.cancelExport(); }
}
