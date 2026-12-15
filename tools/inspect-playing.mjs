// Two electric guitar takes per category. Local research only, never packaged.
import {readFileSync,writeFileSync} from 'node:fs';
import {Fourier} from '../src/audio/Fourier.js';
const folder=new URL('../output/articulation/',import.meta.url);
const fft=new Fourier(4096);
export function wave(file){
  const b=readFileSync(new URL(file,folder));
  let rate,depth,channels;
  for(let i=12;i+8<b.length;){
    const n=b.readUInt32LE(i+4),key=b.toString('ascii',i,i+4);
    if(key==='fmt ') {rate=b.readUInt32LE(i+12);depth=b.readUInt16LE(i+22)/8;channels=b.readUInt16LE(i+10)}
    if(key==='data') {
      if(depth!==3||channels!==1)throw Error([file,depth,channels]);
      const audio=new Float32Array(n/depth);
      for(let j=0;j<audio.length;j++)audio[j]=b.readIntLE(i+8+j*depth,depth)/8388608;
      return {audio,rate};
    }
    i+=8+n+n%2;
  }
  throw Error(file);
}
export function stats(audio,rate){
  const step=Math.round(rate*.01),levels=[],peaks=[];
  for(let j=0;j<audio.length;j+=step){
    let energy=0;
    for(let i=j;i<Math.min(j+step,audio.length);i++)energy+=audio[i]**2;
    levels.push(Math.sqrt(energy/step));
  }
  const max=Math.max(...levels),offset=levels.findIndex(v=>v>max*.1);
  const rel=levels.slice(offset).map(v=>20*Math.log10(v/max+1e-5));
  for(let k=3;k<rel.length-3;k++)if(rel[k]>-19&&rel[k]>=rel[k+1]&&rel[k]>rel[k-1]&&
    rel[k]-Math.min(...rel.slice(k-4<0?0:k-4,k))>5&&k-(peaks.at(-1)??0)>5)peaks.push(k);
  const cents=[],pitch=[];
  for(let t=offset;t<Math.min(levels.length,offset+100);t+=4){
    if(levels[t]<max*.035)continue;
    fft.analyze(audio,t*step);
    let all=0,sum=0,kmax=1;
    for(let k=1;k*rate/fft.size<12500;k++){
      const amp=fft.magnitude(k)**2;
      all+=amp;sum+=amp*k;
      if(amp>fft.magnitude(kmax)**2)kmax=k;
    }
    if(all>0){cents.push(Math.round(sum*rate/fft.size/all));pitch.push(Math.round(kmax*rate/fft.size))}
  }
  return {span:(rel.findLastIndex(v=>v>-20)+1)*10,drop:Math.round(rel[15]??-100),
    centroid:cents[0],peakHz:pitch.slice(0,10),pulses:peaks.slice(0,10).map(k=>k*10)};
}
export function measure(){
const queue=JSON.parse(readFileSync(new URL('index.json',folder)));
const scores=queue.map(({name,id,n})=>{
 const {audio,rate}=wave(id+'-'+n+'.wav');
 const s=stats(audio,rate);
 console.log(id,n,s.span,s.drop,s.centroid,s.peakHz.join(','),s.pulses.join(','));
 return {name,id,n,...s};
});
writeFileSync(new URL('measured.json',folder),JSON.stringify(scores,null,2));
return scores;
}
if(process.argv[1]?.endsWith('inspect-playing.mjs'))measure();
