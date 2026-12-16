// Measure the synthesized kit against the spectral fitting inputs.
// This checks reproduction of attack and decay. It is not a listening score.
import {writeFileSync} from 'node:fs';
import {recording,sources,directory} from './drumReferences.mjs';
import {pieces,makeKit,kits} from '../src/music/ensemble.js';
import {Track} from '../src/music/models.js';
import {audition} from '../src/audio/performance.js';
import {Fourier} from '../src/audio/Fourier.js';
import {Renderer,RATE} from '../src/audio/synthesis.js';

const fft=new Fourier(2048);
function spectrum(x,at){
  const energy=new Float64Array(28);
  // Aggregate a 107 ms stereo window into roughly third-octave bands.
  for(const channel of x){
    for(let j=-1;j<7;j++){
      fft.analyze(channel,at+j*512);
      for(let k=1;k<930;k++){
        const band=Math.min(27,Math.floor(Math.log2(k)*3));
        energy[band]+=fft.magnitude(k)**2;
      }
    }
  }
  return energy.map(Math.sqrt);
}
function similarity(x,y){
  let dot=0;for(let i=0;i<x.length;i++)dot+=x[i]*y[i];
  return dot/(Math.hypot(...x)*Math.hypot(...y)||1);
}
const rows=[],round=n=>Math.round(n*1000)/1000;
for(const bank of Object.keys(kits)){
  const track=new Track({instrument:'drums',kit:makeKit(bank),humanize:0}).getJson();
  for(const {midi,label} of pieces){
    const {mid,side}=recording(sources[bank][midi]);
    const ref=[mid,side]; // summed squared mid/side magnitudes are proportional to stereo energy
    const plan=audition(track,[midi]);
    const render=new Renderer(plan).render(0,mid.length);
    const a=spectrum(ref,0),b=spectrum(render,0);
    const checks=[];
    for(const time of [.12,.35,1,2,4,6]){
      if((time+.11)*RATE>mid.length)break;
      const x=spectrum(ref,Math.floor(time*RATE)),y=spectrum(render,Math.floor(time*RATE));
      const level=20*Math.log10(Math.hypot(...x)/Math.hypot(...a));
      if(level< -50)continue;
      const diff=20*Math.log10(Math.hypot(...y)/Math.hypot(...b))-level;
      checks.push({time,level:round(level),levelError:round(diff),similarity:round(similarity(x,y))});
    }
    rows.push({bank,midi,label,attack:round(similarity(a,b)),decay:checks});
  }
}
const median=arr=>arr.sort((a,b)=>a-b)[Math.floor(arr.length/2)];
for(const bank of Object.keys(kits)){
  const group=rows.filter(r=>r.bank===bank);
  const tails=group.flatMap(r=>r.decay);
  console.log(bank,'median attack similarity',median(group.map(r=>r.attack)),
    'median tail similarity',median(tails.map(r=>r.similarity)),
    'median absolute tail level error',median(tails.map(r=>Math.abs(r.levelError))),'dB');
}
writeFileSync(directory+'comparison.json',JSON.stringify(rows,null,2));
