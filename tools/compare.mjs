import {decode} from './decode.mjs';
import {Fourier} from '../src/audio/Fourier.js';
import {Renderer,RATE} from '../src/audio/synthesis.js';
import {makePatch} from '../src/music/definitions.js';
import {catalog} from './catalog.mjs';

// Cosine similarity of square-root FFT magnitudes. This compares spectral
// shapes at matching times and ignores the absolute recording gain.
const fft=new Fourier(4096);
function fingerprint(signal,rate,center) {
  const start=Math.round(center*rate)-fft.size/2;
  fft.analyze(signal,start);
  return Float32Array.from({length:850},(_,i)=>Math.sqrt(fft.magnitude(i)));
}
function compare(a,b) {
  let ab=0,aa=0,bb=0;
  for(let i=0;i<a.length;i++) { ab+=a[i]*b[i];aa+=a[i]**2;bb+=b[i]**2; }
  return ab/Math.sqrt(aa*bb);
}
for(const [instrument,[,notes]] of Object.entries(catalog)) {
  const scores=[];
  for(const midi of notes) {
    const {rate,signal}=await decode(instrument,midi);
    const track={instrument,patch:makePatch(instrument)};
    const note={midi,start:0,gate:1.1,end:1.6,velocity:.85};
    const [left]=new Renderer({track,notes:[note]}).render(0,Math.round(RATE*1.1));
    const synth=Float32Array.from({length:rate},(_,i)=>{
      const j=i*RATE/rate,k=Math.floor(j);
      return left[k]+(left[k+1]-left[k])*(j-k);
    });
    for(const time of [.06,.14,.35,.85]) {
      if((time+.05)*rate>signal.length) continue;
      scores.push(compare(fingerprint(signal,rate,time),fingerprint(synth,rate,time)));
      if(scores.at(-1)<.6) console.log('Review',instrument,midi,time,scores.at(-1));
    }
  }
  scores.sort((a,b)=>a-b);
  console.log(instrument,'frames',scores.length,'median',scores[Math.floor(scores.length/2)],'min',scores[0]);
}
