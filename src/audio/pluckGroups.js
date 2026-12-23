import {Fourier} from './Fourier.js';
import {peaksAt} from './fitSound.js';
import {frameRate as rate} from '../music/spectralFrames.js';

const near=(f,g)=>Math.abs(f-g)<Math.max(1.8,g*.012);
const covers=(f,hz)=>near(f,hz*Math.max(1,Math.round(f/hz)));

// Look for several independent harmonic series that start together.
// A high partial of one note is never sufficient to propose another key.
function groups(early,late){
  if(!early.length||!late.length)return [];
  // The short attack window can merge neighbouring fundamentals. Check
  // for the arrival of their upper harmonics in that window instead.
  const lines=late.filter(p=>p.level>.035*late[0].level).map(p=>({...p,
    present:early.some(q=>q.level>.025*early[0].level&&near(q.hz,p.hz))}));
  const candidates=[];
  for(const root of lines){
    if(root.hz<40||root.hz>2150)continue;
    const hits=[];
    for(let n=1;n<=12;n++){
      const peak=lines.find(p=>near(p.hz,root.hz*n));
      if(peak)hits.push({...peak,n});
    }
    if(root.level<late[0].level*(root.present ? .085 : .18))continue;
    if(hits.length<3||!hits.some(p=>p.n===2||p.n===3)||hits.filter(p=>p.present).length<2)continue;
    if(hits.filter(p=>p.n>1&&p.level>root.level*.095).length<2)continue;
    const energy=hits.reduce((sum,p)=>sum+p.level**2/p.n,0);
    const hz=hits.reduce((sum,p)=>sum+p.hz*p.level**2/p.n**2,0)/energy;
    candidates.push({hz,hits,energy});
  }
  const accepted=[];
  for(const c of candidates.sort((a,b)=>b.energy-a.energy)){
    if(c.energy<candidates[0].energy*.018)break;
    // Strong second or third harmonics can themselves support a complete
    // series. Prefer a lower fundamental with independent intervening lines.
    if(candidates.some(b=>b.hz<c.hz*.6&&covers(c.hz,b.hz)&&
      b.hits.filter(p=>!covers(p.hz,c.hz)).length>=2))continue;
    // Leave nearly coincident strings together. The course fitter can
    // use their relative tuning, even near a MIDI key boundary.
    if(accepted.some(a=>Math.abs(1200*Math.log2(c.hz/a.hz))<65))continue;
    const trial=[...accepted,c];
    const independent=trial.every(a=>{
      const own=a.hits.filter(p=>!trial.some(b=>a!==b&&covers(p.hz,b.hz)));
      return own.length>=2&&own.some(p=>p.n===1)&&own.some(p=>p.n>1&&p.present)&&
        own.reduce((sum,p)=>sum+p.level**2,0)>.02*late[0].level**2;
    });
    if(independent)accepted.push(c);
    if(accepted.length===3)break;
  }
  // A few coincidental lines in a dense strum are not a reliable key.
  // A two- or three-note reading must explain the loud sustained peaks.
  if(accepted.length<2)return [];
  const total=late.reduce((s,p)=>s+p.level**2,0);
  const other=late.filter(p=>!accepted.some(c=>covers(p.hz,c.hz)));
  const remainder=other.reduce((s,p)=>s+p.level**2,0);
  if(remainder>.085*total||accepted.some(c=>c.energy<1.25*(other[0]?.level??0)**2))return [];
  return accepted;
}

// A soft harmonic mask preserves the measured phase. Share coincident
// partials in proportion to the surrounding series. Use longer windows
// for neighbouring keys, where one bin can span two fundamentals.
function isolateGroup(raw,notes,at){
  const spacing=Math.min(...notes.flatMap(a=>notes.filter(b=>b!==a).map(b=>Math.abs(a.hz-b.hz))));
  const size=spacing<10?32768:spacing<24?16384:8192;
  const fft=new Fourier(size),half=size/2,hop=size/4;
  const parts=notes.map(({hz,energy})=>({hz,energy,mask:new Float32Array(half+1),signal:new Float32Array(raw.length)}));
  const total=notes.reduce((sum,c)=>sum+c.energy,0);
  for(let k=0;k<=half;k++){
    const f=k*rate/size;
    let sum=0;
    for(const part of parts){
      const distance=Math.abs(f-part.hz*Math.max(1,Math.round(f/part.hz)));
      const width=Math.min(.22*part.hz,Math.max(1.18*rate/size,f*.008));
      const value=.00008+1/(1+(distance/width)**6);
      part.mask[k]=value*Math.sqrt(part.energy/total);
      sum+=part.mask[k];
    }
    // Leave unrelated room tones and unsupported notes out of the
    // sustain. The non-harmonic pick is added back once below.
    for(const part of parts)part.mask[k]/=Math.max(.025,sum);
  }
  const re=new Float64Array(half+1),im=new Float64Array(half+1);
  for(let i=hop-size;i<raw.length;i+=hop){
    fft.analyze(raw,i);
    re.set(fft.re.subarray(0,half+1));im.set(fft.im.subarray(0,half+1));
    for(const {mask,signal} of parts){
      for(let k=0;k<=half;k++){
        fft.re[k]=re[k]*mask[k];fft.im[k]=im[k]*mask[k];
        if(k>0&&k<half){fft.re[size-k]=fft.re[k];fft.im[size-k]=-fft.im[k];}
      }
      const frame=fft.inverse();
      for(let j=Math.max(0,-i);j<Math.min(size,raw.length-i);j++)signal[i+j]+=frame[j]*fft.window[j]/1.5;
    }
  }
  for(let j=0;j<Math.min(raw.length,at+3360);j++){
    const age=j-at;
    const taper=Math.min(1,Math.max(0,(age+1200)/720),Math.max(0,(3360-age)/2160));
    let pick=raw[j];
    for(const part of parts)pick-=part.signal[j];
    for(const part of parts){
      const fade=age<0?taper:1;
      part.signal[j]=part.signal[j]*fade+taper*pick*part.energy/total;
    }
  }
  return parts;
}

export function simultaneousPlucks(raw,lead){
  const at=Math.round(lead*rate),available=raw.length-at;
  if(available<.215*rate)return [];
  const size=available>=17000?16384:8192;
  const early=peaksAt(raw,at-480,8192).peaks;
  const late=peaksAt(raw,at+Math.min(4200,available-size),size).peaks;
  const notes=groups(early,late);
  return notes.length>1?isolateGroup(raw,notes,at):[];
}
