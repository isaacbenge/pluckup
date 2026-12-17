// Local development check. Requires the normal guitar and nylon references.
import {decode} from './decode.mjs';
import {Fourier} from '../src/audio/Fourier.js';
import {fitSound} from '../src/audio/fitSound.js';
import {Renderer,RATE} from '../src/audio/synthesis.js';
import {audition} from '../src/audio/performance.js';
import {defaultBoard} from '../src/music/workshop.js';
import {makePatch} from '../src/music/definitions.js';
import {withTake} from '../src/music/references.js';

const fft=new Fourier(4096);
const mean=xs=>xs.reduce((sum,v)=>sum+v,0)/xs.length;
function spectrum(x,t){
  fft.analyze(x,Math.round(t*RATE)-fft.size/2);
  return Array.from({length:850},(_,i)=>Math.sqrt(fft.magnitude(i)));
}
function similarity(a,b){
  const dot=(x,y)=>x.reduce((sum,v,i)=>sum+v*y[i],0);
  return dot(a,b)/Math.sqrt(dot(a,a)*dot(b,b));
}
const extra=[42,57],between=[44,45,47,49,52,54,55];
for(const instrument of ['guitar','nylon']){
  const sounds={};
  for(const midi of [50,...extra,...between]){
    const {signal,rate}=await decode(instrument,midi);
    sounds[midi]=Float32Array.from({length:RATE*1.5},(_,i)=>signal[Math.floor(i*rate/RATE)]??0);
  }
  const fit=key=>fitSound(sounds[key]).profile;
  const first=fit(50);
  const multi=withTake(withTake(first,'low',fit(42),-8),'high',fit(57),7);
  const measure=(profile,midi)=>{
    const track={profile,board:defaultBoard('Study','pluck',50),patch:makePatch('workshop-pluck'),
      instrument:'workshop-pluck',take:0,humanize:0};
    const [y]=new Renderer(audition(track,[midi],undefined,1.1)).render(0,RATE);
    return mean([.06,.14,.35,.65].map(t=>similarity(spectrum(sounds[midi],t),spectrum(y,t))));
  };
  for(const [group,keys] of Object.entries({extra,between})){
    const rows=keys.map(midi=>({midi,main:measure(first,midi),withTakes:measure(multi,midi)}));
    console.log(instrument,group,'mean',mean(rows.map(r=>r.main)),mean(rows.map(r=>r.withTakes)));
    console.table(rows);
  }
}
