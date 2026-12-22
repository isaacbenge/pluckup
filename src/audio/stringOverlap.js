import {Fourier} from './Fourier.js';
import {excerpt} from './clip.js';

const rate=48000,size=4096,hop=size/4;
const power=(fft,k)=>fft.re[k]**2+fft.im[k]**2;

// Extrapolate only stable peaks. A shared harmonic can otherwise vanish
// under the mask along with the older string. Lock the flanking bins to
// the same phase advance to avoid detuning the recovered partial.
function predict(fft,early,re,im,lag,total){
  const peaks=[];
  for(let k=3;k<fft.size/2-1;k++){
    const p=power(fft,k);
    if(p<total*.001||p<power(fft,k-1)||p<power(fft,k+1)||p<.33*early[k]||p>1.12*early[k])continue;
    const bin=2*Math.PI*k/size;
    const delta=Math.atan2(fft.im[k],fft.re[k])-Math.atan2(im[k],re[k])-bin*lag;
    const speed=bin+Math.atan2(Math.sin(delta),Math.cos(delta))/lag;
    if(Math.abs(speed-bin)*size>3.8)continue;
    const loss=Math.max(0,.5*Math.log(early[k]/p)/lag);
    peaks.push({k,speed,loss});
  }
  return peaks;
}

// Destructive interference can hide the incoming fundamental altogether.
// Require two fresh upper partials before restoring a cancelled peak.
function hasOvertones(fft,gains,speed,initial){
  let found=0;
  for(let n=2;n<=6;n++){
    const k=Math.round(speed*n*size/(2*Math.PI));
    if(k>=size/2)break;
    if(gains[k]>.65&&power(fft,k)>.003*initial&&++found===2)return true;
  }
  return false;
}

// A strong, slowly fading partial may still be louder than the next
// fundamental. Measure it *before* the pick so the new note cannot become
// part of its own background. Two windows distinguish ringing from a tap.
export async function separateStrings(source,start,at,raw,channel){
  const lead=Math.round((at-start)*rate);
  if(at<.14||lead<960)return;
  const level=(from,to)=>{
    let sum=0;
    for(let i=from;i<to;i++)sum+=raw[i]**2;
    return sum/(to-from);
  };
  const prior=level(0,lead-480);
  if(prior<1e-9||prior<.0025*level(lead,Math.min(raw.length,lead+3600)))return;
  // A brief stop between fast notes leaves an older string in the
  // look-back window, but there is nothing left to subtract at contact.
  for(let j=lead-960;j+240<=lead;j+=240)if(level(j,j+240)<prior*.001)return;
  const pre=await excerpt(source,at-.14,.13,channel);
  const fft=new Fourier(size);
  const half=size/2;
  fft.analyze(pre,0);
  const early=Float64Array.from({length:half+1},(_,k)=>power(fft,k));
  const lag=pre.length-size;
  const earlyRe=fft.re.slice(),earlyIm=fft.im.slice();
  fft.analyze(pre,lag);
  const old=new Float64Array(half+1);
  let total=0,steady=0;
  for(let k=2;k<=half;k++){
    const current=power(fft,k);
    total+=current;
    // Preserve new energy in a bin shared by the two strings.
    old[k]=Math.min(current,early[k]*1.35);
    steady+=old[k];
  }
  if(steady<.18*total||!steady)return;
  const peaks=predict(fft,early,earlyRe,earlyIm,lag,total);
  const refRe=fft.re.slice(),refIm=fft.im.slice();
  const out=new Float32Array(raw.length);
  const gains=new Float64Array(half);
  const offset=(Math.floor(start*source.sampleRate)-Math.floor((at-.14)*source.sampleRate))*rate/source.sampleRate-lag;
  for(let i=hop-size;i<raw.length;i+=hop){
    fft.analyze(raw,i);
    const time=Math.max(0,(i+half-lead)/rate);
    const decay=Math.exp(-time*1.2);
    for(let k=1;k<half;k++){
      // A soft mask keeps the incoming phase, including the beating of
      // closely tuned courses. Suppress stationary peaks most strongly.
      const ratio=old[k]*decay/(power(fft,k)+1e-16);
      gains[k]=.004+.996/(1+(ratio*2.2)**6);
    }
    // Where a new strike lands on a ringing partial, subtract a complex
    // prediction. Fall back to the mask if the older note stopped, the
    // phase has drifted too far, or we run out of supporting samples.
    if(time<.42&&i>=0&&i+size<=raw.length){
      const dt=i+offset;
      for(const {k,speed,loss} of peaks){
        const a=Math.cos(speed*dt)*Math.exp(-loss*dt),b=Math.sin(speed*dt)*Math.exp(-loss*dt);
        const re=refRe[k]*a-refIm[k]*b,im=refRe[k]*b+refIm[k]*a;
        const initial=re*re+im*im;
        const actual=power(fft,k);
        const added=(fft.re[k]-re)**2+(fft.im[k]-im)**2;
        if(added<.012*initial)continue;
        if((actual<.55*initial||added>1.3*actual)&&!hasOvertones(fft,gains,speed,initial))continue;
        const mix=Math.min(1,(.42-time)/.2,(added/initial-.012)*12);
        for(let j=k-1;j<=k+1;j++){
          const wet=mix*(1-gains[j]);
          fft.re[j]=gains[j]*fft.re[j]+wet*(fft.re[j]-refRe[j]*a+refIm[j]*b);
          fft.im[j]=gains[j]*fft.im[j]+wet*(fft.im[j]-refRe[j]*b-refIm[j]*a);
          gains[j]=1;
        }
      }
    }
    for(let k=1;k<half;k++){
      const gain=gains[k];
      fft.re[k]*=gain;fft.im[k]*=gain;
      fft.re[size-k]=fft.re[k];fft.im[size-k]=-fft.im[k];
    }
    const frame=fft.inverse();
    for(let j=Math.max(0,-i);j<Math.min(size,raw.length-i);j++){
      out[i+j]+=frame[j]*fft.window[j]/1.5;
    }
  }
  // Suppress padding artefacts on the leading edge, never the actual pick.
  for(let j=0;j<lead;j++)out[j]*=Math.min(1,Math.max(0,(j-lead+1200)/600));
  return out;
}
