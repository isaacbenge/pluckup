import {Fourier} from './Fourier.js';
import {bins,ranges,stages,region,tau,magnitude,rate} from './drumFrames.js';
import {profiles} from './drumData.js';
import {clamp} from '../music/definitions.js';

// Compact Fourier models generate stereo attacks and tails on demand.
// Both stereo channels share one complex inverse transform per window.
const waves=new Map(),decoded=new Map();
const memoryLimit=24*1024*1024;
let bytes=0;
const sin=Float32Array.from({length:16384},(_,i)=>Math.sin(i*tau/16384));
const amplitudes=Float64Array.from({length:256},(_,i)=>magnitude(i));
const transforms=stages.map(({size,first,last})=>{
  const fft=new Fourier(size);
  const edges=ranges(size);
  for(let i=0;i<size;i++)fft.window[i]=Math.sqrt(fft.window[i]);
  return {fft,edges,first,last,size,high:bins(size)};
});

function frames(id){
  if(decoded.has(id))return decoded.get(id);
  const profile=profiles[id],data=Uint8Array.from(atob(profile.data),c=>c.charCodeAt(0));
  let pos=0;
  const sections=transforms.map(({size,first,last,edges})=>{
    const windows=[];
    for(let at=first;at<=(last??profile.samples+size/2-1);at+=size/2){
      const width=data[pos++]/255,n=data[pos++];
      const lines=data.subarray(pos,pos+4*n);pos+=lines.length;
      const energies=data.subarray(pos,pos+edges.length-1);pos+=energies.length;
      windows.push({width,lines,energies,at});
    }
    return windows;
  });
  decoded.set(id,sections);
  return sections;
}

// Compile the user's spectral edits once per transform size. Regions
// with equal delay, ratio and tuning can share one synthesized voice.
function response(drum,size,high){
  const gains=new Float64Array(high+1),phases=new Int32Array(high+1);
  const {layers,tilt,step}=drum;
  for(let k=1;k<=high;k++){
    const hz=k*rate/size,band=region(hz);
    const l=layers[band];
    if(!l)continue;
    // Roll off the top octave before upward tuning reaches Nyquist.
    const aa=clamp((23200-hz*step)/2100,0,1);
    gains[k]=aa*l.level*clamp(((hz+200)/1700)**tilt,.08,3);
    phases[k]=Math.round(l.phase*16384/360);
  }
  return {gains,phases};
}

function synthesize(drum){
  const {id,variant}=drum;
  const samples=profiles[id].samples;
  const left=new Float32Array(samples),right=new Float32Array(samples);
  const parts=frames(id);
  let seed=0x7abe21+id*3907+variant*130003;
  for(const [stage,{size,fft,edges,high}] of transforms.entries()){
    const {re,im,window}=fft,half=size/2;
    const mag=new Float64Array(high+1),angle=new Int32Array(high+1);
    const {gains,phases}=response(drum,size,high);
    for(const {at,width,lines,energies} of parts[stage]){
      re.fill(0);im.fill(0);mag.fill(0);
      // Phase-coherent lines carry the membrane pitch drop, stick impact
      // and narrow bell resonances. The remaining bins have fresh phases.
      for(let j=0;j<lines.length;j+=4){
        const k=4*lines[j]+(lines[j+1]>>6);
        mag[k]=amplitudes[lines[j+3]];
        angle[k]=((lines[j+1]&63)<<8)|lines[j+2];
      }
      for(let b=0;b<energies.length;b++){
        const amplitude=amplitudes[energies[b]];
        if(!amplitude)continue;
        for(let k=edges[b];k<edges[b+1];k++){
          if(mag[k])continue;
          seed=(Math.imul(seed,1664525)+1013904223)>>>0;
          angle[k]=seed>>>18;
          mag[k]=amplitude*(.55+((seed&65535)/65536)*.84);
        }
      }
      const spread=Math.min(.84,width/Math.sqrt(Math.max(.1,1-width*width)));
      for(let k=1;k<=high;k++){
        const m=mag[k]*gains[k];
        if(!m)continue;
        const p=(angle[k]+phases[k])&16383;
        const a=m*sin[(p+4096)&16383],b=m*sin[p];
        seed=(Math.imul(seed,1664525)+1013904223)>>>0;
        const q=seed>>>18,w=m*spread*Math.min(1,k*rate/size/650);
        const c=w*sin[(q+4096)&16383],d=w*sin[q];
        // Transform (mid + side) + i (mid - side).
        re[k]=a+c-b+d;im[k]=b+d+a-c;
        re[size-k]=a+c+b-d;im[size-k]=a-c-b-d;
      }
      fft.inverse();
      for(let j=Math.max(0,half-at);j<Math.min(size,samples-at+half);j++){
        const i=at-half+j;
        const body=clamp((i-1280)/512,0,1);
        const weight=window[j]*(stage?body:1-body);
        // inverse() normalizes the real vector only. The fitted magnitudes
        // already include the analysis transform's reciprocal size.
        left[i]+=re[j]*size*weight;
        right[i]-=im[j]*weight;
      }
    }
  }
  return [left,right];
}

export function drumWave(drum){
  if(drum.wave)return drum.wave;
  const key=drum.key;
  let result=waves.get(key);
  if(result)waves.delete(key);
  else {
    result=synthesize(drum);
    bytes+=result[0].byteLength*2;
    while(bytes>memoryLimit&&waves.size){
      const oldest=waves.keys().next().value;
      bytes-=waves.get(oldest)[0].byteLength*2;
      waves.delete(oldest);
    }
  }
  waves.set(key,result);
  drum.wave=result;
  return result;
}

// The tone field displays the same changing tonal and diffuse envelopes
// without running audio synthesis on the UI thread.
export function drumDots(drum,scale,draw){
  const sections=frames(drum.id);
  for(const [stage,{size,high,edges}] of transforms.entries()){
    const {gains}=response(drum,size,high);
    const stride=Math.max(1,Math.round(3*rate*drum.step/(size/2*scale)));
    for(let f=0;f<sections[stage].length;f+=stride){
      const {at,lines,energies}=sections[stage][f];
      const t=at/rate/drum.step;
      if(stage&&at<1536||!stage&&at>1536)continue;
      const point=(k,amp)=>draw(t,k*rate/size*drum.step,amp*Math.abs(gains[k]));
      for(let j=0;j<lines.length;j+=8)point(4*lines[j]+(lines[j+1]>>6),amplitudes[lines[j+3]]);
      for(let b=f%3;b<energies.length;b+=3)point(edges[b],amplitudes[energies[b]]*Math.sqrt(edges[b+1]-edges[b]));
    }
  }
}
