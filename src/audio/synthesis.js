import {usesBow} from '../music/expression.js';
import {stringSpectrum,bowGain} from './bow.js';
import {playableString} from '../music/captures.js';
import {performed} from '../music/navigation.js';
import {phraseEvents} from '../music/rhythm.js';
import {Amp} from './Amp.js';
import {ampActive} from '../music/amplifiers.js';
import {AirSpace,boreRoom,effectTail} from './Room.js';
import {rakeContacts} from './strings.js';
import {borePoint} from './boreMotion.js';
import {airSpectrum,airGain} from './air.js';
import {drumWave} from './drumResonance.js';
import {drumSpectrum} from './drums.js';
import {pianoVoice} from './piano.js';
import {INSTRUMENTS,instrumentInfo,frequency,clamp} from '../music/definitions.js';
import {playChord,shapeVoice,pitchCurve,STRIDE} from './performance.js';
import {detailSignal} from './sourceDetail.js';
import {workshopSpectrum} from './workshopSpectrum.js';
import {alignedPhase,ringGain} from './workshopDuration.js';
import {bodyGain} from './stringVibrato.js';
import {profiles,times,units} from './profiles.js';
import {secondsAt} from '../music/timeline.js';

export const RATE = 48000;
const TAU = 2*Math.PI;
const knots = times.map(ms=>ms*RATE/1000);
// Some banks use irregularly spaced pitches. Choose the closest measured
// carrier, including for pitches outside the instrument's usual register.
const anchors=Object.fromEntries(Object.entries(profiles).map(([id,bank])=>[
  id,Object.keys(bank).map(Number)
]));

// Each measured band supplies a carrier frequency and sparse, time-varying
// sine/cosine weights. No audio buffers, samples or recorded loops are loaded.
export function spectrum(track, midi, velocity = .86,voice) {
  track=playableString(track);
  const engine=instrumentInfo[track.instrument].engine;
  if(engine&&track.patch.resonance)return engine==='air'?airSpectrum(track,midi,velocity,voice):drumSpectrum(track,midi,velocity,voice);
  const bow=voice?.bowed??usesBow(track,voice?.playing);
  if(track.patch.resonance&&(bow||track.board?.family==='bow')){
    const id=track.instrument;
    const source=track.profile?null:profiles[id][anchors[id].reduce((a,b)=>Math.abs(a-midi)<Math.abs(b-midi)?a:b)].bands;
    return stringSpectrum(track,midi,velocity,voice,source);
  }
  if(track.profile&&track.patch.resonance)return workshopSpectrum(track,midi,velocity,voice?.pad,voice?.seed,voice);
  const bankId=track.profile||engine?'guitar':track.instrument;
  const profile = INSTRUMENTS[bankId];
  const p = track.patch;
  const root = frequency(midi);
  const anchor = anchors[bankId].reduce((a,b)=>Math.abs(b-midi)<Math.abs(a-midi)?b:a);
  const shape = profiles[bankId][anchor];
  const shift = root/frequency(anchor);
  const strength = velocity * (p.volume / 100) ** 1.35;
  const pan = clamp((midi-60)/58,-.7,.7) * profile.spread;
  const partials = [];
  const common = {pan,attack:Math.max(.0001,p.attack/1000),release:p.release/1000};
  for (const l of p.layers) {
    if (l.mute) continue;
    const band = p.resonance && shape.bands[l.band-1];
    const source = band ? band[0]*shift/l.band : root;
    const hz = source * l.ratio * 2**(l.cents/1200);
    if (hz >= RATE*.48) continue;
    const tone = Math.max(1,l.ratio)**((p.brightness/100-.5)*1.55);
    const touch = p.resonance ? Math.max(1,l.band)**((velocity-.85)*.45) : 1;
    const gain = strength * touch * 10**(l.db/20) * tone * (l.invert ? -1 : 1);
    // Very weak upper modes outside the measured range have a smooth roll-off.
    const scale = band ? 1 : p.resonance ? .05/l.band**1.42 : .4;
    partials.push({...common,hz,band,mode:l.band,gain:gain*scale,decay:p.resonance?2+l.band*.4:0,
      phase:l.phase*Math.PI/180,offset:l.delay/1000});
  }
  if (!p.click) return partials;
  if (!p.resonance) {
    partials.push({...common,hz:Math.min(9500,root*4+1370),gain:strength*p.click*.0032,
      decay:310,phase:Math.PI/2,offset:0,attack:0,click:true});
    return partials;
  }
  // The click excites a short bank of windowed body and impact modes.
  // Preserve the body's frequencies when transposing the sustained strings.
  const span = 1024/shape.rate;
  const excitation = strength*p.click/profile.defaults.click;
  for(const band of shape.ringing) {
    partials.push({...common,band,hz:band[0],phase:0,offset:0,gain:excitation,click:true});
  }
  for (let k=0;k<shape.impulses.length;k++) {
    const lines=shape.impulses[k];
    for(let i=0;i<lines.length;i+=3) {
      const a=lines[i+1], b=lines[i+2];
      partials.push({...common,hz:lines[i]/span,gain:excitation*Math.hypot(a,b)/units,
        phase:Math.atan2(b,a),offset:(k-1)*span/2,span,click:true});
    }
  }
  return partials;
}

function segment(band,frame,hold) {
  if(hold&&frame>=hold*RATE){
    const s=segment(band,hold*RATE);
    return s?{a:s.a,b:s.b,da:0,db:0,end:Infinity}:null;
  }
  let i=0;
  while (i+1<knots.length && knots[i+1]<=frame) i++;
  if (2*i+4>=band.length) return null;
  const duration=knots[i+1]-knots[i],offset=frame-knots[i];
  const a=band[2*i+1], b=band[2*i+2];
  const da=(band[2*i+3]-a)/duration,db=(band[2*i+4]-b)/duration;
  return {a:a+da*offset,b:b+db*offset,da,db,end:knots[i+1]};
}

// Bound the change in string balance, including on very long ties.
function pluckGain(p,t){
  const upper=p.upper?1.6*Math.exp(-Math.max(0,t-.1)/.35)-1.12:0;
  return (1+p.attack*Math.exp(-t/.046))*Math.exp(p.upper*upper-p.loss*t/(1+t*.8));
}
// The first 24 ms belong to a single pick. Crossfade smoothly to the
// complete set of resonances by 100 ms, including when seeking mid-note.
function contactGain(initial,t){
  const x=clamp((t-.024)/.076,0,1);
  return initial+(1-initial)*x*x*(3-2*x);
}
// The detached brass measurement already includes the dying lip pulse.
// A second immediate exponential fade would erase it.
function releaseGain(tone,time,gate,release){
  if(time<=gate)return 1;
  const x=(time-gate)/release;
  return tone.bore?.detached?1-x**5:(1-x)**3;
}
export function component(tone,age,gate,signal=false) {
  gate-=tone.gateTrim??0;
  const t = age-tone.offset;
  if (t < 0 || age<0 || t >= gate+tone.release || age>=gate+tone.release+Math.max(0,tone.offset)) return 0;
  const local=tone.span?age:t;
  const rise = tone.attack ? Math.min(1,local/Math.min(tone.attack,gate)) : 1;
  const fade = releaseGain(tone,local,gate,tone.release);
  if(signal&&tone.ring?.levels)alignedPhase(tone);
  const gain = tone.gain * rise * fade * (tone.draw?bowGain(tone.draw,t):1)* (tone.damp?Math.exp(-tone.damp*t):1)*dropGain(tone,local*RATE)*
    (tone.contactGain===undefined?1:contactGain(tone.contactGain,t))*
    (tone.ring?ringGain(tone.ring,t):1)*(tone.pluck?pluckGain(tone.pluck,t):1)*
    (tone.vibrato?bodyGain(tone.vibrato,tone.hz,tone.fixed,t):1);
  if(tone.drum){
    const index=Math.floor(t*RATE*tone.drum.step);
    if(index>=tone.drum.samples)return 0;
    if(!signal)return gain;
    const [left,right]=drumWave(tone.drum);
    return gain*(left[index]+right[index])*.5;
  }
  if(tone.detail) {
    const index=t*RATE+(tone.detail.skip??0);
    if(index>=tone.detail.frames.samples)return 0;
    if(!signal)return gain;
    return gain*(detailSignal(tone.detail)[Math.round(index)]??0);
  }
  const phase = (signal?alignedPhase(tone):tone.phase)+TAU*tone.hz*t;
  if (tone.band) {
    const s=segment(tone.band,t*RATE,tone.hold);
    if(!s) return 0;
    return gain*(signal ? s.a*Math.sin(phase)+s.b*Math.cos(phase) : Math.hypot(s.a,s.b))/units;
  }
  const weight=tone.span ? (t>=tone.span?0:Math.sin(Math.PI*t/tone.span)) : Math.exp(-tone.decay*t);
  if(signal&&tone.grain)return gain*weight*tone.grain[(tone.from+Math.round(t*RATE))&8191];
  let wave=signal?Math.sin(phase):1;
  if(tone.bore){
    const {a,b}=borePoint(tone.bore,t);
    wave=signal?a*wave+b*Math.cos(phase):Math.hypot(a,b);
  }
  return gain*weight*(tone.contour?airGain(tone,t,gate):1)*wave;
}
export const envelope = (tone,age,gate) => component(tone,age,gate);
export function mixTracks(snapshot) {
  return new Map(snapshot.tracks.filter(t=>t.audible&&t.patch.volume>0).map(t=>[t.id,t]));
}

export function sequence(snapshot,written=false) {
  const {events,timeline,seconds,markings}=written?snapshot:performed(snapshot);
  const tracks=mixTracks(snapshot),notes=[],chords=new Map();
  const previous=new Map();
  function prepare(e) {
    const track=tracks.get(e.trackId);
    if(instrumentInfo[track.instrument].family!=='struck')return e;
    const list=previous.get(e.trackId)??[];
    while(list.length&&list[0].end<=e.start)list.shift();
    const sympathy=list.filter(n=>n.end>e.start&&n.playing?.keyAction==='silent').slice(-8).map(n=>n.midi);
    list.push(e);previous.set(e.trackId,list);
    const marks=markings?.get(e.trackId)??[];
    const next=marks.find(m=>m.start>e.start&&m.values.pedal);
    if(!e.expression?.pedal&&next?.start<e.end&&['sustain','sostenuto','half','flutter','resonant'].includes(next.values.pedal))
      e={...e,playing:{...e.playing,pedal:next.values.pedal}};
    const release=next?.start<e.end?marks.find(m=>m.start>next.start&&m.values.pedal):next;
    const pedalLeft=release?Math.max(0,secondsAt(timeline,release.start)-secondsAt(timeline,e.end)):undefined;
    return {...e,sympathy,pedalLeft};
  }
  let length=seconds,level=0,tick=-1;
  function flush(){
    const when=secondsAt(timeline,tick);
    for(const [id,chord] of chords)
      playChord(notes,tracks.get(id),chord,when,e=>secondsAt(timeline,e.end)-when);
    chords.clear();
  }
  for(const e of phraseEvents(events)){
    if(e.type!=='note'||!tracks.has(e.trackId))continue;
    if(e.start!==tick){if(chords.size)flush();tick=e.start;}
    if(!chords.has(e.trackId))chords.set(e.trackId,[]);
    chords.get(e.trackId).push(prepare(e));
  }
  if(chords.size)flush();
  notes.sort((a,b)=>a.start-b.start);
  const groups=new Map();
  for(const n of notes) {
    if(n.choke){
      const key=n.track.id+'-'+n.choke;
      const previous=groups.get(key);
      if(previous&&previous.start<n.start&&previous.end>n.start){
        previous.cut=n.start;
        previous.end=Math.min(previous.end,n.start+.012);
      }
      groups.set(key,n);
    }
  }
  for(const n of notes) {
    length=Math.max(length,n.end+effectTail(n.track,n));
    level=Math.max(level,n.track.patch.volume);
  }
  return {notes,level,length,frames:Math.ceil(length*RATE)};
}
// Fixed per-instrument calibration preserves the internal balance when
// other tracks enter or leave. The safety meter operates on the resulting mix.
export function channelTrim(track) {
  if(!track.patch.resonance||track.profile&&!instrumentInfo[track.instrument].engine)return 1;
  const engine=instrumentInfo[track.instrument].engine;
  return engine==='air'?.54:engine==='drums'?.39:.17;
}
export function voiceSpectrum(v) {
  const partials=spectrum(v.track,v.midi,v.velocity,v);
  const tones=shapeVoice(partials,v);
  if(v.rake&&v.rank===0&&instrumentInfo[v.track.instrument].family==='plucked')
    tones.push(...rakeContacts(v,voiceSpectrum));
  return instrumentInfo[v.track.instrument].family==='struck'&&v.track.patch.resonance?pianoVoice(tones,v):tones;
}
export function rampGain({ramp},age) {
  return ramp?ramp.from*(ramp.to/ramp.from)**clamp(age/ramp.span,0,1):1;
}
function dropGain(tone,frame) {
  return tone.drop?1-(1-tone.drop)*clamp((frame/RATE-.042)/.092,0,1):1;
}

// One rotation per sample, sin/cos only at block boundaries. Reconstruct phase from
// the absolute frame so random seeks and the offline and live paths agree.
function mixTone(left,right,frame,voice,tone) {
  // Lift tone properties out of the sample loop. Partial layouts differ
  // between banks, but each block uses one fixed shape and carrier.
  const {span,band,grain,from,hold,drop,hz,pickFilter}=tone;
  const skip=tone.detail?.skip??0;
  const windowRate=span?Math.PI/(span*RATE):0;
  const origin = Math.round(voice.start*RATE);
  const start = origin + Math.round(tone.offset*RATE);
  const first = Math.max(0,origin-frame,start-frame);
  const gate = Math.round((voice.gate-(tone.gateTrim??0))*RATE);
  const release = tone.release*RATE;
  const base = tone.span ? origin : start;
  const cut=voice.cut===undefined?Infinity:Math.round(voice.cut*RATE)-frame;
  const last = Math.min(left.length,cut+576,Math.ceil(base+gate+release-frame),
    tone.detail ? start+tone.detail.frames.samples-skip-frame : tone.span ? Math.ceil(start+tone.span*RATE-frame) : Infinity);
  if (first >= last) return;
  if(tone.drum){
    const {drum}=tone,[a,b]=drumWave(drum);
    const step=drum.step*2**(voice.detune/1200);
    const l=Math.sqrt(1-tone.pan)*tone.gain,r=Math.sqrt(1+tone.pan)*tone.gain;
    const stop=Math.min(last,Math.ceil((drum.samples-1)/step)+start-frame);
    const rise=Math.min(tone.attack*RATE,gate);
    const fall=Math.exp(-tone.damp/RATE);
    let decay=Math.exp(-tone.damp*(first+frame-start)/RATE);
    const read=(data,k,t)=>{
      const v=data[k]+(data[k+1]-data[k])*t;
      return v+drum.softness*((data[Math.max(0,k-2)]+data[Math.min(data.length-1,k+2)])*.5-v);
    };
    for(let i=first;i<stop;i++){
      const age=i+frame-start,pos=age*step,k=Math.floor(pos);
      const impact=1+(drum.click-1)*clamp(1-age/1920,0,1);
      const fade=age<=gate?1:(1-(age-gate)/release)**3;
      const gain=impact*fade*decay*(age<rise?age/rise:1)*Math.min(1,(drum.samples-pos)/1800)*
        (i>cut?1-(i-cut)/576:1)*dropGain(tone,age)*rampGain(voice,age/RATE);
      left[i]+=l*read(a,k,pos-k)*gain;
      right[i]+=r*read(b,k,pos-k)*gain;
      decay*=fall;
    }
    return;
  }
  const detail=tone.detail?detailSignal(tone.detail):null;
  const phase=alignedPhase(tone);
  const omega = TAU*tone.hz/RATE;
  const curve=tone.click||tone.fixed?null:voice.curve;
  let cos = Math.cos(omega), sin = Math.sin(omega);
  let j = first+frame-start;
  let x = Math.cos(phase+omega*j), y = Math.sin(phase+omega*j);
  const attack = Math.min(tone.attack*RATE,gate);
  const l = Math.sqrt(1-tone.pan)*tone.gain, r = Math.sqrt(1+tone.pan)*tone.gain;
  const decay=(tone.damp??0)+(tone.band||tone.span?0:tone.decay);
  const damping=decay?Math.exp(-decay/RATE):1;
  let amp=decay?Math.exp(-decay*j/RATE):1;
  let knot=0,aliased=false;
  const shape=tone.contour;
  // Interpolate complex harmonic motion at the same knots as the
  // pitch curve. Every render block derives its phase from absolute time.
  const bore=tone.bore;
  let real=0,imag=0,dr=0,di=0;
  let mod=1,slope=0;
  const modulation=at=>{
    const t=at/RATE;
    let a=shape?airGain(tone,t,voice.gate):1;
    if(tone.draw)a*=bowGain(tone.draw,t);
    if(tone.ring)a*=ringGain(tone.ring,t);
    if(tone.pluck)a*=pluckGain(tone.pluck,t);
    if(tone.contactGain!==undefined)a*=contactGain(tone.contactGain,t);
    if(tone.vibrato)a*=bodyGain(tone.vibrato,hz,tone.fixed,t);
    if(tone.repedal)a*=1-.55*Math.exp(-(((t-.161)/.034)**2));
    if(tone.flutterPedal)a*=.67+.33*Math.cos(38*t);
    if(voice.ramp)a*=rampGain(voice,t+tone.offset);
    return a;
  };
  const animated=tone.contactGain!==undefined||shape||bore||tone.draw||tone.ring||tone.pluck||tone.vibrato||tone.repedal||tone.flutterPedal||voice.ramp;
  let part;
  for (let i=first;i<last;i++,j++) {
    if(curve&&j>=knot){
      const k=Math.floor(j/STRIDE),step=curve.steps[k];
      knot=(k+1)*STRIDE;
      const angle=phase+omega*(curve.sums[k]+(j%STRIDE)*step);
      x=Math.cos(angle);y=Math.sin(angle);
      cos=Math.cos(omega*step);sin=Math.sin(omega*step);
      aliased=hz*step>RATE*.485;
    }
    if(animated&&(i===first||j%STRIDE===0)){
      const offset=j%STRIDE;
      if(bore){
        const a=borePoint(bore,(j-offset)/RATE),b=borePoint(bore,(j-offset+STRIDE)/RATE);
        dr=(b.a-a.a)/STRIDE;di=(b.b-a.b)/STRIDE;
        real=a.a+offset*dr;imag=a.b+offset*di;
      }
      mod=modulation(j-offset);
      slope=(modulation(j-offset+STRIDE)-mod)/STRIDE;mod+=offset*slope;
    }
    const local=i+frame-base;
    const fade=releaseGain(tone,local,gate,release);
    const gateLevel=mod*(i>cut?1-(i-cut)/576:1)*(aliased?0:amp)*(local<attack?local/attack:fade)*(drop?dropGain(tone,local):1);
    mod+=slope; amp*=damping;
    if(amp<1e-8)break;
    let sample;
    if(detail){
      const sampleNow=detail[j+skip];
      const edge=pickFilter?(sampleNow-(detail[Math.max(0,j+skip-3)]??0))*.77*pickFilter:0;
      sample=(sampleNow-edge)*gateLevel;
    }
    else if(bore){
      sample=(y*real+x*imag)*gateLevel;
      real+=dr;imag+=di;
    }
    else if(band) {
      if(!part || j>=part.end) {
        part=segment(band,j,hold);
        if(!part) break;
      }
      sample=(y*part.a+x*part.b)*gateLevel/units;
      part.a+=part.da; part.b+=part.db;
    } else if(span) {
      const carrier=grain?grain[(from+j)&8191]:y;
      sample=carrier*gateLevel*Math.sin(windowRate*j);
    } else {
      sample=y*gateLevel;
    }
    left[i]+=sample*l;
    right[i]+=sample*r;
    const nextX=x*cos-y*sin;
    y=y*cos+x*sin;
    x=nextX;
  }
}

export function limit(v) {
  const magnitude = Math.abs(v);
  return magnitude <= .78 ? v : Math.sign(v)*(.78+.21*Math.tanh((magnitude-.78)/.21));
}

// Sequential block renderer with a bounded set of sounding voices.
// Keep compressor memory through rests even when the room is bypassed.
const historyFrames=track=>Math.ceil(Math.max(1.65,effectTail(track)+.85)*RATE);
export class Renderer {
  constructor(plan) {
    this.plan = plan;
    this.next = 0;
    this.active = [];
    this.position = -1;
    this.buses=new Map();
    this.history=0;
    for(const n of plan.notes){
      const track=n.track??plan.track;
      if(ampActive(track)||boreRoom(track,n))this.history=Math.max(this.history,historyFrames(track));
    }
  }
  render(frame,count) {
    if (frame !== this.position) {
      this.next = 0;
      this.active.length = 0;
      this.buses.clear();
      // Reconstruct filter, compressor and room history on a random seek.
      // Only render affected staves during the bounded pre-roll.
      const warm=Math.min(frame,this.history);
      if(warm){
        this.block(frame-warm,warm,true);
        this.next=0;
        this.active.length=0;
      }
    }
    return this.block(frame,count,false);
  }
  block(frame,count,warming){
    const {notes,track} = this.plan;
    const time = frame/RATE;
    this.active = this.active.filter(n => n.end > time);
    while (this.next < notes.length && notes[this.next].start < (frame+count)/RATE) {
      const n = notes[this.next++];
      if (n.end > time) {
        const v={...n,track:n.track??track};
        if(warming&&!ampActive(v.track)&&!boreRoom(v.track,v))continue;
        const partials=voiceSpectrum(v),trim=channelTrim(v.track);
        for(const tone of partials)tone.gain*=trim;
        // A measured partial's phase already contains the player's pitch drift.
        // Apply written bends and vibrato once, without doubling that drift.
        const measured=!!v.air&&partials.some(t=>t.bore);
        this.active.push({...v,partials,curve:pitchCurve(measured?{...v,measured}:v,RATE)});
      }
    }
    const left = new Float32Array(count), right = new Float32Array(count);
    // Sum chords and overlapping releases on each staff before clipping.
    // Bypassed tracks go straight to the master as in older projects.
    for(const [id,bus] of this.buses){
      if(frame>=bus.until)this.buses.delete(id);
      else {bus.left=new Float32Array(count);bus.right=new Float32Array(count);}
    }
    for(const voice of this.active){
      const t=voice.track;
      let l=left,r=right;
      if(ampActive(t)||boreRoom(t,voice)){
        let bus=this.buses.get(t);
        if(!bus){
          bus={effect:ampActive(t)?new Amp(t,RATE):new AirSpace(t,RATE),until:0,left:new Float32Array(count),right:new Float32Array(count)};
          this.buses.set(t,bus);
        }
        // Keep the same filter history through rests for any block size.
        // The nominal decay is still audible at the lowest playback levels.
        bus.until=Math.max(bus.until,Math.ceil(voice.end*RATE)+historyFrames(t));
        l=bus.left;r=bus.right;
      }
      for(const tone of voice.partials)mixTone(l,r,frame,voice,tone);
    }
    for(const bus of this.buses.values()){
      bus.effect.process(bus.left,bus.right);
      const remaining=Math.ceil((this.plan.length??Infinity)*RATE)-frame;
      if(!warming)for(let i=0;i<Math.min(count,remaining);i++){
        left[i]+=bus.left[i];
        right[i]+=bus.right[i];
      }
    }
    this.position = frame+count;
    return [left,right];
  }
}
