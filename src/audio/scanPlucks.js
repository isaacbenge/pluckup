import {Fourier} from './Fourier.js';
import {excerpt} from './clip.js';
import {pluckPitch} from './pluckFit.js';
import {fitSound,peaksAt} from './fitSound.js';
import {detectedNote} from '../music/references.js';

// Walk the source by range. Keep a 10 ms level trace, never a decoded
// copy of the entire performance. The per-note fitter runs only at attacks.
export async function levelTrace(source,channel,seconds){
  const levels=[],rate=source.sampleRate;
  for(let i=0;i<seconds;i+=4){
    const n=Math.min(source.frames-i*rate,4*rate);
    const a=await source.read(i*rate,n,channel);
    for(let j=0;j<400;j++){
      const start=Math.round(rate*j/100),end=Math.min(n,Math.round(rate*(j+1)/100));
      if(end<=start)break;
      let power=0;
      for(let k=start;k<end;k++)power+=a[k]**2;
      levels.push(Math.sqrt(power/(end-start)));
    }
  }
  return levels;
}

async function attacks(source,channel,seconds){
  const levels=await levelTrace(source,channel,seconds);
  const max=Math.max(...levels),times=[];
  for(let i=0;i<levels.length;i++){
    // A new attack must rise from a trough after the previous pluck.
    // Counting the silence before it again produces phantom repeats.
    const since=times.length?Math.round(times.at(-1)*100)+4:0;
    const before=i<4?0:Math.min(...levels.slice(Math.max(since,i-18),i));
    const after=Math.max(...levels.slice(i,i+4));
    if(after<.0001||after<max*.045||after<before*3||levels[i]<Math.max(max*.01,before*1.5))continue;
    times.push(i/100);
    i+=12;
  }
  return {levels,times};
}

// A second pluck can arrive before a loud string dies away. Look for
// *new* spectral energy relative to the preceding 60 ms of the phrase.
function changes(raw){
  const fft=new Fourier(2048),history=[],flux=[];
  for(let i=0;i<raw.length;i+=480){
    fft.analyze(raw,i-1024);
    const bins=Float32Array.from({length:300},(_,k)=>fft.magnitude(k));
    let value=0;
    for(let k=2;k<bins.length;k++){
      let background=0;
      for(const frame of history)background=Math.max(background,frame[k]);
      value+=Math.max(0,bins[k]-background*1.25)**2;
    }
    flux.push(Math.sqrt(value));
    history.push(bins);
    if(history.length>6)history.shift();
  }
  const peak=Math.max(...flux.slice(0,15)),hits=[];
  for(let i=16;i<flux.length-2;i++)
    if(flux[i]>peak*.28&&flux[i]===Math.max(...flux.slice(i-4,i+5)))hits.push(i/100);
  return hits;
}

// For a short gap between plucks, keep the attack but attenuate other
// strings in the tail. Never apply the comb to a clear isolated take.
function isolate(raw,hz,until){
  const n=4096,fft=new Fourier(n),out=new Float32Array(raw.length);
  for(let i=-3*n/4;i<raw.length;i+=n/4){
    fft.analyze(raw,i);
    const t=(i+n/2)/48000;
    const contact=Math.max(0,1-Math.abs(t-.075)/.065);
    for(let k=0;k<n;k++){
      const f=Math.min(k,n-k)*48000/n;
      const distance=Math.abs(f-hz*Math.max(1,Math.round(f/hz)));
      const mask=Math.exp(-((distance/Math.max(16,.012*f))**4));
      const gain=mask+(1-mask)*contact*(f>1300?.9:.13);
      fft.re[k]*=gain;fft.im[k]*=gain;
    }
    const frame=fft.inverse();
    for(let j=Math.max(0,-i);j<n&&i+j<out.length;j++)out[i+j]+=frame[j]*fft.window[j]/1.5;
  }
  // Continue the last clear oscillations through the release. Reading
  // further into the phrase would import the next pick and its harmonics.
  const center=Math.round(48000*Math.max(.105,Math.min(until-.049,.8)));
  const begin=center-n/2;
  const tail=new Float32Array(60000);
  const {peaks}=peaksAt(out,begin,n);
  const seen=new Set();
  for(const p of peaks){
    const order=Math.round(p.hz/hz);
    if(order<1||order>24||seen.has(order)||Math.abs(p.hz-order*hz)>Math.max(12,p.hz*.018))continue;
    seen.add(order);
    const step=2*Math.PI*p.hz/48000;
    const phase=p.phase+Math.round(p.hz*n/48000)*Math.PI;
    // Estimate faster damping from a falling string, avoiding a long
    // inferred ring after a genuinely short, stopped note.
    const loss=(3+.38*order+Math.max(0,.31-until)*9)/48000;
    for(let i=begin;i<tail.length;i++){
      const age=i-center;
      tail[i]+=p.level*Math.exp(-age*loss)*Math.sin(phase+age*step);
    }
  }
  for(let i=0;i<center+n/2;i++){
    const a=Math.min(1,Math.max(0,(i-begin)/n));
    const onset=Math.min(1,Math.max(0,(i/48000-.048)/.014));
    tail[i]=onset*(a*tail[i]+(1-a)*(out[i]??0));
  }
  for(let i=1;i<=4800;i++)tail[tail.length-i]*=i/4800;
  return tail;
}

// Keep a quarter-second loudness curve after the dense 3 s capture.
// A string can lose most of its higher modes before the bass dies away.
function lateDecay(fit,sound,levels,time,end){
  if(fit.duration<2.8||end-time<3.25)return;
  const trace=[];
  for(let t=time+2.5;t<Math.min(time+8.01,end-.12);t+=.25){
    const at=Math.round(t*100);
    const rms=Math.sqrt(levels.slice(at-12,at+12).reduce((s,x)=>s+x*x,0)/24);
    if(!rms||trace.length&&(rms>trace.at(-1)*1.65||rms<trace[0]*.015))break;
    trace.push(rms);
  }
  if(trace.length<4)return;
  const {peaks}=peaksAt(sound,Math.round(48000*2.5)-8192,16384);
  const top=peaks[0]?.level;
  const modes=peaks.filter(p=>p.level>top*.055&&Math.abs(p.hz-fit.rootHz*Math.max(1,Math.round(p.hz/fit.rootHz)))<Math.max(4,p.hz*.022))
    .slice(0,8).map(p=>Math.round(100*p.hz)/100);
  if(modes.length)fit.ringOut={modes,levels:trace.map(x=>Math.min(1400,Math.round(1000*x/trace[0])))};
}

export async function scanPlucks(source,{cleanup,channel}={}){
  const duration=source.frames/source.sampleRate;
  const seconds=Math.min(180,duration);
  const {times,levels}=await attacks(source,channel,seconds);
  const candidates=[];
  for(let i=0;i<Math.min(times.length,120);i++){
    const time=times[i];
    const start=Math.max(0,time-.06);
    let length=Math.min(3,(times[i+1]??seconds)-.025-start);
    if(length<.145)continue;
    let raw=await excerpt(source,start,length,channel);
    const next=changes(raw)[0];
    // Include the next distinct attack if a ringing string hid it from
    // the level detector. Revisit it as its own candidate on this pass.
    if(next&&next>=.17&&(!times[i+1]||times[i+1]-start-next>.112))
      times.splice(i+1,0,start+next);
    const mixed=!!next||length<.58&&i+1<times.length||time-times[i-1]<.4;
    let clipped=false;
    let confidence=1;
    if(mixed){
      // A shared subharmonic of a chord can masquerade as a low note.
      // Require real energy in the first or second partial at the onset.
      length=next??length;
      clipped=raw.subarray(0,Math.round(48000*length)).some(x=>Math.abs(x)>.998);
      const size=length<.28?4096:8192;
      const end=Math.min(.215,length-size/96000-.006);
      const rows=[0,1,2,3].map(i=>peaksAt(raw,Math.round(48000*(.087+(end-.087)*i/3))-size/2,size));
      const early=pluckPitch([null,...rows]);
      if(!early||early.purity<.32||!rows.some(row=>row.peaks.slice(0,9).some(p=>
        Math.abs(p.hz/early.hz-1)<.033||Math.abs(p.hz/early.hz-2)<.035)))continue;
      confidence=early.purity;
      raw=isolate(raw.subarray(0,Math.round(48000*length)),early.hz,length-.022);
    }
    let result;
    try{result=fitSound(raw,cleanup,true);}
    catch(e){
      if(/silent|No usable frequencies|No sound to capture/.test(e.message))continue;
      throw e;
    }
    const {profile:fit,metrics:{series},warnings}=result;
    if(mixed){
      // The synthesized decay is not evidence of the recorded release.
      fit.capture={context:'mixed',clipped,lead:0,quiet:0,fade:0,frames:0,matches:0};
      if(clipped&&!warnings.includes('Possible clipping'))warnings.push('Possible clipping');
    }
    const midi=detectedNote(fit);
    if(!series||series.frames<2||series.purity<(mixed?.72:.32)||midi<21||midi>108)continue;
    if(series.purity<.6&&!fit.modes.some(([hz,level])=>level>.055&&
      (Math.abs(hz/fit.rootHz-1)<.035||Math.abs(hz/fit.rootHz-2)<.04)))continue;
    const quality=confidence*series.purity*Math.min(1,fit.duration/.8);
    if(mixed&&quality<.5&&!fit.modes.some(([hz,level])=>level>.09&&Math.abs(hz/fit.rootHz-1)<.03))continue;
    if(!mixed)lateDecay(fit,result.clean.subarray(Math.round(result.metrics.onset*48000)),levels,time,times[i+1]??seconds);
    const at=Math.round(time*100);
    const level=Math.max(...levels.slice(at,at+10));
    const row={start,length,midi,fit,quality,warnings,mixed,level};
    const old=candidates.findIndex(item=>item.midi===midi);
    if(old<0)candidates.push(row);
    else if(quality>candidates[old].quality)candidates[old]=row;
  }
  // Keep part of the relative level within one performance. Normalizing
  // each strike independently makes lightly picked treble notes jump out.
  const median=candidates.map(n=>n.level).sort((a,b)=>a-b)[Math.floor(candidates.length/2)];
  for(const row of candidates){
    if(row.mixed&&median>0)row.fit.strikeLevel=Math.round(1000*Math.max(.5,Math.min(1,(row.level/median)**.7)));
    delete row.level;
  }
  return {notes:candidates.sort((a,b)=>a.midi-b.midi),limited:seconds<duration||times.length>120,attacks:times.length};
}
