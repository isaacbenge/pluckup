import {moveCourse} from './stringCourse.js';
import {pressureGain,stringShift} from './stringResponse.js';
import {vibrateDetail,vibratoShift} from './stringVibrato.js';
import {Fourier} from './Fourier.js';
import {levelStep,frameCount,frameSize as N,frameStep as H,frameLines,frameRate as rate} from '../music/spectralFrames.js';
import {clamp} from '../music/definitions.js';

const tau=2*Math.PI,binHz=rate/N;

function energyAt(signal,offset) {
  let power=0;
  const end=Math.min(signal.length,offset+levelStep);
  for(let i=offset;i<end;i++)power+=signal[i]**2;
  return Math.sqrt(power/(end-offset));
}

// Keep quiet consonants and changing timbre on the same clock as the attack.
// Each frame has its own line selection, including a reserve for high noise.
export function captureFrames(sound) {
  const samples=sound.length,fft=new Fourier(N);
  const lines=[],power=new Float64Array(921);
  let peak=0;
  for(const v of sound)peak=Math.max(peak,Math.abs(v));
  if(!peak)throw Error('No sound to capture.');
  const scale=4/(N*peak);
  for(let frame=0;frame<frameCount(samples);frame++){
    fft.analyze(sound,frame*H-N/2);
    const active=[];
    let energy=0;
    for(let k=1;k<power.length;k++){
      const a=fft.re[k]*scale,b=fft.im[k]*scale;
      const value=power[k]=a*a+b*b;
      if(value>1e-10){active.push(k);energy+=value;}
    }
    active.sort((a,b)=>power[b]-power[a]);
    const select=active.slice(0,frameLines-8);
    const rest=active.slice(select.length);
    for(const k of rest)if(k*binHz>=2300&&select.length<frameLines)select.push(k);
    for(const k of rest){
      if(select.length===frameLines)break;
      if(k*binHz<2300)select.push(k);
    }
    const retained=select.reduce((sum,k)=>sum+power[k],0);
    // Compensate some of the discarded diffuse energy without raising silence.
    const boost=Math.min(2.8,Math.sqrt(energy/(retained||1)));
    lines.push(select.length);
    for(const k of select.sort((a,b)=>a-b)){
      const magnitude=clamp(Math.round(900+160*Math.log10(Math.sqrt(power[k])*boost)),0,1023);
      const phase=Math.round(Math.atan2(fft.im[k],fft.re[k])*4096/tau)&4095;
      lines.push(k>>2,((k&3)<<6)|(magnitude>>4),((magnitude&15)<<4)|(phase>>8),phase&255);
    }
  }
  let binary='';
  for(let i=0;i<lines.length;i+=8192)binary+=String.fromCharCode(...lines.slice(i,i+8192));
  // One log energy per 2.67 ms. This preserves short silences and the
  // timing of quiet noise even when most broadband bins are discarded.
  let levels='';
  for(let i=0;i<samples;i+=levelStep){
    const value=energyAt(sound,i)/peak;
    levels+=String.fromCharCode(clamp(Math.round(255+48*Math.log10(value)),0,255));
  }
  return {version:1,samples,data:btoa(binary),levels:btoa(levels)};
}

// A short view into a fitted recording, shared by attacks at different
// pitches. Avoid rebuilding several seconds of audio for each tongued note.
const attacks=new WeakMap();
export function attackFrames(frames){
  const samples=Math.min(frames.samples,Math.round(rate*.16));
  if(samples===frames.samples)return frames;
  if(!attacks.has(frames)){
    const data=atob(frames.data);
    let end=0;
    for(let i=0;i<frameCount(samples);i++)end+=1+data.charCodeAt(end)*4;
    attacks.set(frames,{...frames,samples,data:btoa(data.slice(0,end)),
      levels:btoa(atob(frames.levels).slice(0,Math.ceil(samples/levelStep)))});
  }
  return attacks.get(frames);
}

// Keep a picked transient on its own time axis. Estimate the strongest
// leading edge from the stored 2.67 ms energy trace, including old fits.
const contacts=new WeakMap();
export function contactSample(frames){
  if(contacts.has(frames))return contacts.get(frames);
  const env=atob(frames.levels);
  let max=0,contact=0,previous=0;
  for(let i=0;i<Math.min(env.length,16);i++){
    const x=10**((env.charCodeAt(i)-255)/48);
    const rise=x-previous;
    if(rise>max){max=rise;contact=Math.round((i+.5)*levelStep);}
    previous=x;
  }
  contacts.set(frames,contact);
  return contact;
}

// For pitched families, translate neighbouring bins together around each
// local peak. Carry phase between overlapping windows, retaining the timing
// of the strike. For drums, leave treble noise and upper formants in place.
function shiftFrame(peaks,ratio,previous,drum,pins,moving=false,root=0,anchor) {
  const next=new Map();
  const bins=new Map(peaks.map(p=>[p.bin,p]));
  for(const p of peaks) {
    let center=p;
    for(let i=p.bin-2;i<=p.bin+2;i++){
      const other=bins.get(i);
      if(other&&other.amp>center.amp)center=other;
    }
    let group=next.get(center.bin);
    if(!group){
      const prior=previous.get(center.bin)??previous.get(center.bin-1)??previous.get(center.bin+1);
      const k=center.bin;
      const low=bins.get(k-1),high=bins.get(k+1);
      let delta=0;
      if(low&&high){
        const a=Math.log(low.amp/center.amp),b=Math.log(high.amp/center.amp);
        if(a+b<-.001)delta=clamp(.5*(a-b)/(a+b),-.5,.5);
      }
      const position=center.midpoint??(k+delta);
      const stationary=pins?.some(hz=>Math.abs(hz-position*binHz)<Math.max(binHz*.65,hz*.014));
      const follow=stationary?0:drum?clamp((1450-position*binHz)/650,0,1):1;
      const step=(ratio-1)*position*follow;
      const change=Math.round(step);
      const advance=moving&&prior?(step+prior.step)*.5:step;
      // Rotate the initial Fourier groups around the pick, rather than
      // around the trim boundary. Their peaks then coincide at contact.
      const rotation=prior?prior.rotation+tau*advance*H/N:
        anchor===undefined?0:tau*step*anchor/N;
      group={change,rotation:rotation%tau,step};
      if(root){
        // Keep neighbouring bins of one peak together. Off-harmonic
        // energy and the body peaks found across takes stay stationary.
        const hz=position*binHz;
        const distance=Math.abs(hz-Math.max(1,Math.round(hz/root))*root);
        const width=Math.max(binHz*.7,hz*.015);
        group.string=stationary?0:clamp(2-distance/width,0,1);
      }
      next.set(center.bin,group);
    }
    p.target=p.bin+group.change;
    if(root)p.string=group.string;
    p.phase+=group.rotation-group.change*Math.PI;
  }
  return next;
}

// Transfer a broad body envelope between string registers. Sharper
// peaks still move with the string. A distant harmonic loses energy
// when its new frequency leaves the strongest part of the soundboard.
function voiceFrame(peaks,voicing,age=1){
  if(!voicing)return;
  const {root,gains}=voicing;
  const body=clamp((age-.012)/.088,0,1);
  for(const p of peaks){
    const order=Math.round(p.bin*binHz/root);
    if(order>0&&order<=gains.length&&p.bin!==p.target)p.amp*=1+body*(gains[order-1]-1);
  }
}

function* spectra(frames,stride=1) {
  const bytes=atob(frames.data);
  let cursor=0;
  for(let frame=0;frame<frameCount(frames.samples);frame++){
    const count=bytes.charCodeAt(cursor++),peaks=[];
    if(frame%stride){cursor+=4*count;continue;}
    for(let j=0;j<count;j++){
      const a=bytes.charCodeAt(cursor++),b=bytes.charCodeAt(cursor++);
      const c=bytes.charCodeAt(cursor++),d=bytes.charCodeAt(cursor++);
      const bin=a*4+(b>>6);
      const amp=10**((((b&63)*16+(c>>4))-900)/160)*N/4;
      const phase=((c&15)*256+d)*tau/4096;
      peaks.push({bin,amp,phase,target:bin});
    }
    yield {peaks,frame};
  }
}

function atFrame(ratio,frame,bend){
  if(!bend)return ratio;
  const seconds=Math.max(0,(frame*H-bend.skip)/rate);
  return ratio*2**(stringShift(bend,seconds,bend.gate)/12);
}

// The tone field shows a subset of the same Fourier lines the worker uses.
// Skip frames closer than two pixels when zoomed out.
export function sourceDots(detail,scale,draw) {
  const stride=Math.max(1,Math.ceil(2*rate/(scale*H)));
  const pair=detail.course&&!detail.pressure&&!detail.bend;
  const rows=pair?moveCourse(spectra(detail.frames),detail.course,detail.shift,detail.contactAt,detail.pins):spectra(detail.frames,stride);
  for(const {peaks,frame} of rows){
    if(frame%stride)continue;
    const ratio=atFrame(detail.shift,frame,detail.bend);
    if(ratio!==1||detail.vibrato)shiftFrame(peaks,ratio,new Map(),detail.centers.length>0,detail.pins,false,detail.vibrato?detail.root:0);
    voiceFrame(peaks,detail.voicing,(frame*H-(detail.contactAt??0))/rate);
    const time=(frame*H-(detail.skip??0))/rate;
    const shift=detail.vibrato?vibratoShift(detail.vibrato,time):0;
    for(const p of peaks){
      const strength=p.amp*4/N*(detail.pressure?pressureGain(detail.pressure,p.target*binHz,frame*H*1000/rate):1);
      if(strength>.002&&p.target>0&&p.target<=920)
        draw(time,p.target*binHz*(shift?2**(shift*p.string/12):1),strength);
    }
  }
}

function overlap(fft,result,offset){
  const signal=fft.inverse();
  for(let j=Math.max(0,-offset);j<Math.min(N,result.length-offset);j++){
    result[offset+j]+=signal[j]*fft.window[j]/1.5;
  }
}

export function reconstruct(frames,ratio=1,drum=false,pressure,pins,bend,split,voicing,contactAt,course){
  const {samples}=frames;
  const fft=new Fourier(N),result=new Float32Array(samples);
  const strings=split?new Fourier(N):null;
  let previous=new Map();
  const pair=course&&!pressure&&!bend;
  const rows=pair?moveCourse(spectra(frames),course,ratio,contactAt,pins):spectra(frames);
  for(const {peaks,frame} of rows){
    const ms=frame*H*1000/rate;
    if(pressure&&ms*pressure.speed>490)break;
    const age=(frame*H-(contactAt??0))/rate;
    const anchor=contactAt!==undefined&&age<.10?frame*H-contactAt:undefined;
    if(ratio!==1||bend||split)previous=shiftFrame(peaks,atFrame(ratio,frame,bend),previous,drum,pins,!!bend,split?.root,anchor);
    voiceFrame(peaks,voicing,age);
    fft.re.fill(0);fft.im.fill(0);
    if(strings){strings.re.fill(0);strings.im.fill(0);}
    for(const {target:k,amp,phase,string} of peaks){
      if(k<=0||k>920)continue;
      const weight=pressure?amp*pressureGain(pressure,k*binHz,ms):amp;
      const a=weight*Math.cos(phase),b=weight*Math.sin(phase);
      fft.re[k]+=a;fft.im[k]+=b;
      fft.re[N-k]+=a;fft.im[N-k]-=b;
      if(strings&&string){
        strings.re[k]+=a*string;strings.im[k]+=b*string;
        strings.re[N-k]+=a*string;strings.im[N-k]-=b*string;
      }
    }
    const offset=frame*H-N/2;
    overlap(fft,result,offset);
    if(strings)overlap(strings,split.signal,offset);
  }
  const levels=atob(frames.levels),gains=[];
  for(let i=0;i<levels.length;i++){
    const value=levels.charCodeAt(i),goal=value?10**((value-255)/48):0;
    // Preserve the source's syllables without restoring the open-string
    // level after damping the Fourier bins.
    const contour=pressure?pressureGain(pressure,pressure.root,i*levelStep*1000/rate):1;
    const gain=Math.min(2.4,goal*contour/(energyAt(result,i*levelStep)+1e-7));
    // A stored short-term level includes the old beat pattern. Reapplying
    // it after moving the pair would bring back the untransposed rhythm.
    const keep=pair?clamp(((i*levelStep-contactAt)/rate-.04)/.09,0,1):0;
    gains.push(gain+(1-gain)*keep);
  }
  for(let i=0;i<result.length;i++){
    const pos=i/levelStep-.5,j=Math.floor(pos),fraction=pos-j;
    const gain=(gains[j]??gains[0])*(1-fraction)+(gains[j+1]??gains.at(-1))*fraction;
    result[i]*=gain;
    if(split)split.signal[i]*=gain;
  }
  // Taper only the selection boundaries. A long fade would erase the attack.
  const fade=Math.min(90,samples>>2);
  for(let i=0;i<fade;i++){
    result[i]*=i/fade;
    result[samples-1-i]*=i/fade;
    if(split){split.signal[i]*=i/fade;split.signal[samples-1-i]*=i/fade;}
  }
  return result;
}

// Parallel, constant-peak bandpass filters. Each strike, vowel or scrape
// excites the shell throughout its lifetime. Changing size changes its
// resonant frequencies, independently of the clock of the excitation.
function drive(source,settings){
  const {centers,body,damping,hardness}=settings;
  const out=source.slice();
  const q=3+(1-damping)*13;
  let total=0;
  for(const [freq,weight] of centers) {
    if(freq<30||freq>16000)continue;
    const w=tau*freq/rate,alpha=Math.sin(w)/(2*q);
    const b=alpha/(1+alpha),a1=2*Math.cos(w)/(1+alpha),a2=(1-alpha)/(1+alpha);
    const gain=weight*body*2.3*(1+(hardness-.5)*clamp(freq/1700,0,1));
    let y1=0,y2=0;
    for(let i=0;i<source.length;i++) {
      const y=b*(source[i]-(source[i-2]??0))+a1*y1-a2*y2;
      out[i]+=gain*y;
      y2=y1;y1=y;
    }
    total+=weight;
    if(total>2.8)break;
  }
  return out;
}

// Synthesis stays in the playback/export worker. Cache a bounded number of
// generated signals, never source PCM or per-note audio in the project.
const cache=new WeakMap(),gestures=new WeakMap();
function layers(detail) {
  const {frames,shift,centers,body,damping,hardness,pressure,bend,speed=1}=detail;
  let bank=cache.get(frames);
  if(!bank){bank=new Map();cache.set(frames,bank);}
  const root=detail.vibrato?detail.root:0;
  const key=JSON.stringify([shift,centers,body,damping,hardness,pressure,detail.pins,bend,root,speed,detail.voicing,detail.contactAt,detail.course]);
  if(bank.has(key))return bank.get(key);
  const split=root?{root,signal:new Float32Array(frames.samples)}:null;
  let source;
  if(shift===1&&!pressure&&!bend&&!split){
    if(!bank.has('excitation'))bank.set('excitation',reconstruct(frames));
    source=bank.get('excitation');
  }else source=reconstruct(frames,shift,centers.length>0,pressure,detail.pins,bend,split,detail.voicing,detail.contactAt,detail.course);
  const result=centers.length?drive(source,detail):source.slice();
  if(speed!==1){
    // Move contact accents through the reconstructed scrape at a different
    // speed without resampling the surface resonances or shortening the note.
    const levels=atob(frames.levels);
    const read=x=>{
      const i=Math.floor(x),a=levels.charCodeAt(i);
      return a+((levels.charCodeAt(i+1)||a)-a)*(x-i);
    };
    for(let j=0;j<result.length;j++){
      const x=j/levelStep;
      if(x<6||x>=levels.length-1)continue;
      const pos=x/(levels.length-1);
      const moved=(levels.length-1)*pos/(pos+(1-pos)/speed);
      const offset=clamp((read(moved)-read(x))/48,-.35,.14);
      result[j]*=10**(offset*(.45+damping*.55));
    }
  }
  let peak=.001,power=0,maxPower=0;
  for(let i=0;i<result.length;i++){
    peak=Math.max(peak,Math.abs(result[i]));
    power+=result[i]**2;
    if(i>=960)power-=result[i-960]**2;
    maxPower=Math.max(maxPower,power);
  }
  const gain=Math.min(2.5/peak,.77/Math.sqrt(maxPower/960+1e-12));
  for(let i=0;i<result.length;i++)result[i]*=gain;
  if(split)for(let i=0;i<split.signal.length;i++)split.signal[i]*=gain;
  if(bank.size>=7)bank.delete([...bank.keys()].find(k=>k!=='excitation'));
  const parts={dry:result,string:split?.signal};
  bank.set(key,parts);
  return parts;
}

export const unmodulatedSignal=detail=>layers(detail).dry;

export function detailSignal(detail){
  if(!detail.vibrato)return unmodulatedSignal(detail);
  // Velocity and timing may differ by note. Share the static decomposition
  // and release the moving signal with this voice, outside the profile cache.
  if(!gestures.has(detail)){
    const {dry,string}=layers(detail);
    gestures.set(detail,vibrateDetail(dry,string,detail.vibrato,detail.skip??0));
  }
  return gestures.get(detail);
}
