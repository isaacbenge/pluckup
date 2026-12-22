import {clamp,frequency} from '../music/definitions.js';
import {detectedNote} from '../music/references.js';
import {fitSound} from './fitSound.js';
import {reconstruct} from './sourceDetail.js';
import {audition} from './performance.js';
import {Renderer,RATE} from './synthesis.js';
import {Loudness} from './Loudness.js';
import {Fourier} from './Fourier.js';

const block=RATE/200;
const rms=signal=>Math.sqrt(signal.reduce((s,x)=>s+x*x,0)/Math.max(1,signal.length));

// Align by the first audible 5 ms block. Use the same time origin for
// level, attack, tail and spectral comparisons, regardless of mic pre-roll.
function aligned(samples){
  const env=[];
  for(let i=0;i<samples.length;i+=block)env.push(rms(samples.subarray(i,i+block)));
  const peak=Math.max(...env);
  if(!(peak>1e-8))throw Error('A comparison sound is silent. Check instrument level and tuning.');
  const start=env.findIndex(x=>x>=peak*.1);
  return {env,peak,start,signal:samples.slice(start*block)};
}
function measure(samples,fit){
  const {env,peak,start,signal}=aligned(samples);
  const rise=5*(env.findIndex(x=>x>=peak*.8)-start);
  const last=env.findLastIndex(x=>x>=peak*.05);
  const end=last>=env.length-4?null:5*(last-start+1);
  const tail=signal.length<44*block?null:
    Math.max(-80,20*Math.log10(rms(signal.subarray(36*block,44*block))/peak));
  const {level,truePeak}=loudness(signal);
  let profile=fit;
  if(!profile&&signal.length>=.015*RATE){
    // An unresolved pitch is still a useful listening comparison.
    try{profile=fitSound(signal,0).profile;}catch{}
  }
  return {signal,rise,tail,end,level,truePeak,hz:profile?.pitched?profile.rootHz:null};
}

function loudness(signal){
  const meter=new Loudness();
  meter.add([signal,signal]);
  const {integrated,momentary,truePeak}=meter.result();
  return {level:Number.isFinite(integrated)?integrated:momentary,truePeak};
}

// Cosine distance between magnitude spectra, at four positions through
// the test note. Silence on one side counts as a mismatch.
function difference(a,b){
  const fft=new Fourier(4096);
  const snapshot=(x,center)=>{
    fft.analyze(x,center-fft.size/2);
    return Float64Array.from({length:1500},(_,k)=>fft.magnitude(k+1));
  };
  let total=0,count=0;
  for(const part of [.03,.15,.38,.72]){
    const center=Math.floor(a.length*part);
    const x=snapshot(a,center),y=snapshot(b,center);
    let xy=0,xx=0,yy=0;
    for(let i=0;i<x.length;i++){xy+=x[i]*y[i];xx+=x[i]**2;yy+=y[i]**2;}
    if(xx<1e-12&&yy<1e-12)continue;
    total+=xx*yy?1-clamp(xy/Math.sqrt(xx*yy),0,1):1;
    count++;
  }
  return count?total/count:null;
}

// Deliberately simple playback-speed baseline. No body model, time stretch
// or interaction between takes. Use the main take alone for this control.
function resample(signal,ratio){
  return Float32Array.from({length:Math.min(3*RATE,Math.ceil(signal.length/ratio))},(_,i)=>{
    const x=i*ratio,j=Math.floor(x);
    return signal[j]*(1-x+j)+(signal[j+1]??0)*(x-j);
  });
}

export function soundCheck({track,reference,midi,main}){
  const {board,profile}=track;
  const test=measure(reference.clean??reconstruct(reference.profile.frames),reference.profile);
  const gate=reference.profile.duration;
  const playing=reference.style==='staccato'?{accent:'staccato'}:
    reference.style==='pizzicato'?{touch:'pizzicato'}:{};
  const plan=audition({...track,humanize:0},[midi],playing,gate);
  const [left,right]=new Renderer(plan).render(0,Math.min(3*RATE,Math.ceil(plan.length*RATE)));
  const model=measure(left.map((v,i)=>(v+right[i])/2));
  const clips={test,model};
  if(main||profile.frames){
    const tune=board.keepTuning?1:frequency(detectedNote(profile))/profile.rootHz;
    const ratio=board.unpitched?1:tune*2**((midi-board.root)/12);
    // Trim lead-in before slowing a late attack so it cannot fall outside
    // the three-second preview at low pitches.
    const source=aligned(main??reconstruct(profile.frames)).signal;
    clips.shift=measure(resample(source,ratio));
  }
  // Equal integrated loudness, with one conservative true-peak ceiling for
  // all clips. Player.clip receives the same reference level for every row.
  const target=Math.min(-25,...Object.values(clips).map(c=>-20+c.level-c.truePeak));
  const result={};
  for(const [id,c] of Object.entries(clips)){
    const gain=10**((target-c.level)/20);
    const cents=c.hz&&test.hz?1200*Math.log2(c.hz/test.hz):null;
    const distance=id==='test'?0:difference(test.signal.subarray(0,Math.round(gate*RATE)),c.signal);
    const signal=c.signal.map(x=>x*gain);
    // Soften the cut at both ends without changing the measurements.
    for(let i=0;i<Math.min(signal.length/2,240);i++){
      signal[i]*=Math.min(1,i/24);signal[signal.length-i-1]*=i/240;
    }
    result[id]={signal,cents,distance,rise:c.rise,tail:c.tail,end:c.end,hz:c.hz};
    if(id==='test'&&!reference.clean||id==='shift'&&!main)result[id].restored=true;
  }
  // A large gain change can move a quiet tail across the absolute LUFS
  // gate. Re-meter the faded previews together, keeping the peak ceiling.
  const checked=Object.values(result).map(c=>({...loudness(c.signal),clip:c}));
  const common=Math.min(target,...checked.map(c=>-20+c.level-c.truePeak));
  for(const {level,clip} of checked){
    const gain=10**((common-level)/20);
    if(Number.isFinite(gain))clip.signal=clip.signal.map(x=>x*gain);
  }
  return result;
}
