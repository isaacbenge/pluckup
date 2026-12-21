import Observer from '../core/Observer.js';
import {clamp} from '../music/definitions.js';
import {RATE, sequence} from './synthesis.js';
import {DEFAULT_MONITOR} from './Loudness.js';
import {monitorBus} from './MonitorBus.js';
import {runTime,writtenTick,playbackLength,passAt} from '../music/navigation.js';

const BLOCK = RATE / 4;
export default class Player {
  #observer = new Observer();
  #sources = new Set();
  #worker;
  #context;
  #output;
  #previews=new Set();
  #previewGains=new WeakMap();
  #hats=new Map();
  #volume=DEFAULT_MONITOR;
  #snapshot;
  #generation = 0;
  #tick = 0;
  #elapsed;
  #playing = false;
  #repeat = false;
  #clock;
  #cursor;
  #end;
  #renderFrames;
  #raf;
  constructor() {
    this.#worker = new Worker(new URL('./playback.worker.js',import.meta.url),{type:'module'});
    this.#worker.onmessage = e => this.#receive(e.data);
    document.addEventListener('visibilitychange',this.#visibility);
  }
  subscribe(fn) { return this.#observer.subscribe(fn); }
  #visibility = () => { if (document.hidden && this.#playing) this.#pause(); };
  async #unlock() {
    if (!this.#context) {
      const ctx=this.#context=new AudioContext({sampleRate:RATE});
      this.#output=monitorBus(ctx,this.#volume);
    }
    if (this.#context.state !== 'running') await this.#context.resume();
  }
  setVolume(percent) {
    this.#volume=clamp(percent,0,100);
    this.#output?.setVolume(this.#volume);
    this.#notify();
  }
  #audition=0;
  #previewId=0;
  stopPreview() {
    this.#previewId++;
    for(const source of this.#previews){
      const gate=this.#previewGains.get(source);
      if(!gate)continue;
      this.#previewGains.delete(source);
      const now=this.#context.currentTime;
      gate.gain.cancelScheduledValues(now);
      gate.gain.setValueAtTime(gate.gain.value,now);
      gate.gain.linearRampToValueAtTime(0,now+.009);
      source.stop(now+.009);
    }
  }
  async clip(samples,reference=samples) {
    this.stopPreview();
    const previewId=this.#previewId;
    await this.#unlock();
    if(previewId!==this.#previewId)return;
    let peak=0;
    for(const v of reference)peak=Math.max(peak,Math.abs(v));
    for(const v of samples)peak=Math.max(peak,Math.abs(v));
    const gain=Math.min(6,.105/(peak||1));
    const mono=samples.map(x=>x*gain);
    this.#receive({op:'preview',id:this.#generation,previewId,channels:[mono,mono]});
  }
  async preview(midi,track,playing,pad,take=this.#audition++,seconds,scale=false) {
    const previewId=this.#previewId;
    await this.#unlock();
    if(previewId!==this.#previewId)return;
    this.#worker.postMessage({op:'preview',previewId,midi,track,playing,pad,take,seconds,scale,id:this.#generation});
  }
  #receive({op,id,previewId,hat,frame,channels}) {
    if (id !== this.#generation || op==='preview'&&previewId!==this.#previewId) return;
    const ctx = this.#context;
    const source = ctx.createBufferSource();
    const buffer = ctx.createBuffer(2,channels[0].length,RATE);
    channels.forEach((ch,i) => buffer.copyToChannel(ch,i));
    source.buffer = buffer;
    let gate;
    if(hat){
      // Auditions arrive as separate Web Audio buffers, outside the score's
      // choke groups. Release the previous hat on this staff in 12 ms.
      const prior=this.#hats.get(hat);
      if(prior){
        const end=ctx.currentTime+.012;
        prior.gate.gain.setValueAtTime(1,ctx.currentTime);
        prior.gate.gain.linearRampToValueAtTime(0,end);
        prior.source.stop(end);
      }
    }
    if(op==='preview'){
      gate=ctx.createGain();
      source.connect(gate).connect(this.#output.previews);
      this.#previewGains.set(source,gate);
      if(hat)this.#hats.set(hat,{source,gate});
    }else source.connect(this.#output.input);
    source.onended = () => {
      this.#sources.delete(source);
      if(this.#previews.delete(source)) this.#output.setPreviewCount(this.#previews.size);
      if(hat&&this.#hats.get(hat)?.source===source)this.#hats.delete(hat);
      gate?.disconnect();
      source.disconnect();
    };
    this.#sources.add(source);
    if (op === 'preview') {
      this.#previews.add(source);
      this.#output.setPreviewCount(this.#previews.size);
      source.start();
      return;
    }
    if (this.#clock == null) this.#clock = ctx.currentTime + .04 - frame/RATE;
    const when = this.#clock + frame/RATE;
    source.start(Math.max(ctx.currentTime,when), Math.min(buffer.duration,Math.max(0,ctx.currentTime-when)));
  }
  #schedule = () => {
    if (!this.#playing) return;
    const {totalTicks} = this.#snapshot;
    const now = this.#clock == null ? this.#elapsed : Math.max(0,this.#context.currentTime - this.#clock);
    if (now*RATE >= this.#end) {
      if (this.#repeat) this.seek(0,this.#snapshot);
      else this.stop();
      return;
    }
    this.#elapsed=now;
    this.#tick = clamp(writtenTick(this.#snapshot,now),0,totalTicks);
    while (this.#cursor < this.#end && this.#cursor < (now+.85)*RATE) {
      const count = Math.min(BLOCK,this.#end-this.#cursor);
      this.#worker.postMessage({op:'block',frame:this.#cursor,count,id:this.#generation});
      this.#cursor += count;
    }
    this.#notify();
    this.#raf = requestAnimationFrame(this.#schedule);
  };
  #notify() { this.#observer.notify({tick:this.#tick,playing:this.#playing,repeat:this.#repeat,volume:this.#volume,elapsed:this.#elapsed}); }
  #clear() {
    cancelAnimationFrame(this.#raf);
    this.#generation++;
    for (const source of this.#sources) source.stop();
    this.#sources.clear();
    this.#previews.clear();
    this.#hats.clear();
    this.#output?.setPreviewCount(0);
  }
  // Include ringing releases in ordinary playback. A loop turns around
  // at the written boundary. Cache only the count until the next edit.
  duration(snapshot) {
    if(this.#repeat)return playbackLength(snapshot);
    this.#renderFrames??=sequence(snapshot).frames;
    return this.#renderFrames/RATE;
  }
  #start() {
    this.#clear();
    const s = this.#snapshot;
    const length=this.duration(s);
    this.#elapsed??=runTime(s,this.#tick);
    if(this.#elapsed>=length){this.#tick=0;this.#elapsed=0;}
    this.#end = this.#repeat ? Math.ceil(length*RATE) : this.#renderFrames;
    this.#clock = null;
    this.#cursor = Math.floor(this.#elapsed*RATE);
    this.#playing = true;
    this.#worker.postMessage({op:'load',snapshot:s});
    this.#schedule();
  }
  #pause() {
    this.#clear();
    this.#playing = false;
    this.#notify();
  }
  async toggle(snapshot) {
    if (this.#playing) return this.#pause();
    this.#snapshot = snapshot;
    await this.#unlock();
    this.#start();
  }
  update(snapshot) {
    const pass=passAt(this.#snapshot,this.#elapsed,this.#tick);
    this.#renderFrames=undefined;
    this.#snapshot = snapshot;
    this.#tick = Math.min(this.#tick,snapshot.totalTicks);
    this.#elapsed=runTime(snapshot,this.#tick,pass);
    if (this.#playing) this.#start();
    else this.#notify();
  }
  stop() { this.#elapsed=0;this.#tick = 0; this.#pause(); }
  seek(tick,snapshot) {
    this.#snapshot = snapshot;
    this.#tick = clamp(tick,0,snapshot.totalTicks);
    this.#elapsed=runTime(snapshot,this.#tick);
    if (this.#playing) this.#start(); else this.#notify();
  }
  seekTime(seconds,snapshot) {
    const length=this.duration(snapshot);
    if(!Number.isFinite(seconds)||seconds<0||seconds>length)throw RangeError('Time outside song');
    this.#snapshot=snapshot;
    // Going back through seek(tick) here would jump to the first repeat.
    this.#elapsed=seconds;
    this.#tick=clamp(writtenTick(snapshot,seconds),0,snapshot.totalTicks);
    if(this.#playing&&seconds===length)this.#pause();
    else if(this.#playing)this.#start();
    else this.#notify();
  }
  loop() {
    this.#repeat = !this.#repeat;
    if (this.#playing) this.#start(); else this.#notify();
  }
  dispose() {
    this.#clear();
    this.#worker.terminate();
    this.#context?.close();
    document.removeEventListener('visibilitychange',this.#visibility);
  }
}
