// Reuse the overlapping Hann windows from the modal analysis. Estimate
// periodicity from the body of the note, independently of the first transient.
import {clamp} from '../music/definitions.js';
const median=xs=>xs.slice().sort((a,b)=>a-b)[xs.length>>1];
const cents=(a,b)=>1200*Math.log2(a/b);

function harmonics(peaks,root){
  const bins=Array(36).fill(0);
  let sum=0,mass=0;
  for(const {hz,level} of peaks){
    const k=Math.round(hz/root);
    if(k<1||k>36||bins[k-1]||Math.abs(hz-root*k)>Math.min(.23*root,4+hz*.012))continue;
    bins[k-1]=level;
    const weight=level*level;
    sum+=weight*hz/k;
    mass+=weight;
  }
  return {bins,hz:mass?sum/mass:root,mass};
}

export function fundamental(peaks){
  const total=peaks.reduce((a,p)=>a+p.level**2,0);
  let best=0,fit;
  for(const p of peaks.slice(0,5))for(let k=1;k<=14;k++){
    const root=p.hz/k;
    if(root<27||root>4500)continue;
    const h=harmonics(peaks,root);
    // Reward harmonic coverage, but prefer the shortest period that
    // explains the signal. A near-pure piccolo has many submultiples.
    const score=h.bins.reduce((s,v,i)=>s+v**1.35/(1+.043*i),0);
    if(score>best){best=score;fit=h;}
  }
  if(fit&&fit.mass>total*.62)return fit;
}

export function breathFit(windows,env,peak){
  if(windows.length<5)return;
  const levels=windows.map(w=>Math.sqrt(w.peaks.reduce((s,p)=>s+p.level**2,0)));
  const loud=Math.max(...levels);
  const frames=[];
  for(const [i,w] of windows.entries()){
    if(levels[i]<loud*.28)continue;
    const fit=fundamental(w.peaks);
    if(fit)frames.push({...fit,i});
  }
  if(frames.length<4)return;
  const root=median(frames.map(f=>f.hz));
  const stable=frames.filter(f=>Math.abs(cents(f.hz,root))<65);
  if(stable.length<4||stable.length<frames.length*.69)return;
  const even=stable.slice(1);
  const body=median(even.map(f=>Math.sqrt(f.mass)));
  if(body<loud*.44||levels[0]>body*1.46||stable.at(-1).i<3)return;
  const hz=median(even.map(f=>f.hz));
  const mean=(frames,k)=>Math.sqrt(frames.reduce((s,f)=>s+f.bins[k]**2,0)/frames.length);
  const spectrum=Array.from({length:36},(_,i)=>mean(even,i));
  const norm=Math.max(...spectrum);
  const rise=env.findIndex(v=>v>=peak*.64)*5;
  // Late contours settle on averages, so one dip or an ending breath
  // does not become the sustain level of a whole note.
  const harmonic=[0,1,3,5,8].map((n,i)=>{
    const region=i===4?even:stable.filter(f=>Math.abs(f.i-n)<=(i>1?1:0));
    return spectrum.map((v,k)=>Math.round(1000*(region.length?mean(region,k):v)/norm));
  });
  const pitch=[],pressure=[];
  const length=stable.at(-1).i;
  for(let i=0;i<=length*4;i++){
    const j=stable.findIndex(f=>f.i>=i/4);
    const a=stable[Math.max(0,j-1)],b=stable[j];
    const mix=fn=>fn(a)+(fn(b)-fn(a))*clamp((i/4-a.i)/(b.i-a.i||1),0,1);
    pitch.push(Math.round(clamp(mix(f=>cents(f.hz,hz)),-36,36)));
    pressure.push(Math.round(clamp(mix(f=>Math.sqrt(f.mass)/body-1)*78,-21,21)));
  }
  const fringe=spectrum.map((_,k)=>{
    let energy=0;
    for(const f of even)for(const p of windows[f.i].peaks){
      const distance=Math.abs(p.hz-f.hz*(k+1));
      if(distance>Math.max(12,p.hz*.012)&&distance<Math.min(hz*.42,60+.04*p.hz))energy+=p.level**2;
    }
    return Math.round(1000*Math.sqrt(energy/even.length)/norm);
  });
  const odd=spectrum.reduce((s,v,k)=>s+(k%2?0:v*v),0);
  const all=spectrum.reduce((s,v)=>s+v*v,0);
  const upper=Math.sqrt(Math.max(0,1-spectrum[0]**2/all));
  const band=spectrum.reduce((s,v,k)=>s+v*v*(k+1),0)/all;
  // A quick, stable attack and odd-dominant spectrum favor a reed.
  // A softer rise and weak partials above a high fundamental favor a jet.
  // The overlap between families is real. These are editable suggestions.
  const scatter=Math.hypot(...pitch)/Math.sqrt(pitch.length);
  const edge=Math.hypot(...fringe)/Math.hypot(...harmonic[4]);
  const reed=hz>175&&(
    odd/all>.88&&upper>.36||hz>330&&rise<=30&&scatter<3&&upper>.14||
    band*hz>800&&edge<.025&&upper>.17&&scatter<4.1);
  const jet=hz>240&&(upper<.22||hz>700&&upper<.38&&odd/all>.96||rise>=85&&edge>.025&&scatter>3.5||
    upper<.55&&rise>=70||hz>750&&edge<.018&&upper<.42);
  const suggestion=reed?'reed':jet?'wind':'brass';
  return {hz,suggestion,bore:{attack:clamp(rise,8,200),harmonic,pitch,pressure,fringe}};
}
