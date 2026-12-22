// Development comparisons. Run after the wind and bow calibrations.
import {readFileSync} from 'node:fs';
import {scanSustains} from '../src/audio/scanSustains.js';
import {wavSource,decodedSource,excerpt} from '../src/audio/clip.js';
import {MPEGDecoder} from 'mpg123-decoder';

import Studio from '../src/core/StudioInterface.js';
import {Renderer,RATE} from '../src/audio/synthesis.js';
import {audition} from '../src/audio/performance.js';

const mp3=new MPEGDecoder();await mp3.ready;
const api=new Studio();
api.newProject();
let tested=0;
function play(id,d){
  const t=api.inspectBoard(d);
  t.humanize=0;
  const {root}=d.board,{low,high}=d.profile.references?.takes??{};
  const keys=[...(d.profile.references?.styles??[]).filter(t=>t.style==='staccato').map(t=>t.steps),
    low?.steps??0,high?.steps??0];
  const min=root+Math.min(...keys),max=root+Math.max(...keys);
  let quiet=1,loud=0;
  for(let key=min;key<=max;key++)for(const short of [false,true]){
    const p=short?(d.board.family==='bow'?{touch:'pizzicato'}:{accent:'staccato'}):{};
    const plan=audition(t,[key],p,short?.25:3.4);
    const x=new Renderer(plan).render(short?0:Math.round(3.1*RATE),short?18000:9600)[0];
    const rms=Math.hypot(...x)/Math.sqrt(x.length);
    if(!Number.isFinite(rms)||rms<.0003)throw Error(id+' failed on '+key);
    quiet=Math.min(quiet,rms);loud=Math.max(loud,rms);tested++;
  }
  console.log(id,min,max,'short and held RMS range',quiet.toFixed(4),loud.toFixed(4));
}
const sets={
  flute:[60,64,68,72,76,80,84,88],
  clarinet:[50,54,58,62,66,70,74,78],
  horn:[35,39,43,47,51,55,59,63,67,71,75],
  oboe:['A#2','D3','A#3','D4','F4'],
  tuba:['A#0','F1','A#1','D2','F2']
};
for(const [id,notes] of Object.entries(sets)){
  const pcm=new Float32Array(notes.length*48000*2);
  for(const [i,k] of notes.entries()){
    const name=id==='oboe'?'Oboe_Sus_'+k+'_v1_Main.wav':id==='tuba'?'Tuba3_sus_'+k+'_v1_rr1_Mid.wav':id+'-'+k+'-f.mp3';
    const b=readFileSync('output/ensemble/'+name);
    let s;
    if(name.endsWith('wav'))s=await wavSource(new Blob([b]));
    else{
      const {channelData:[a],sampleRate}=mp3.decode(b);
      await mp3.reset();
      s={frames:a.length,sampleRate,read:(i,n)=>a.slice(i,i+n)};
    }
    const x=await excerpt(s,0,1.67),peak=x.reduce((m,a)=>Math.max(m,Math.abs(a)),.0001);
    pcm.set(x.map((a,i)=>a/peak*.19*Math.min(1,(x.length-i)/2100)),i*96000+2200);
  }
  const result=await scanSustains(decodedSource([pcm]));
  console.log(id,result.family,result.notes.map(n=>n.midi+' '+n.style).join(', '));
  play(id,api.buildScanned(id,result.notes,result.family));
}
mp3.free();
for(const id of ['violin','cello'])play(id,api.presetBoard(id));
if(process.argv[2]){
  const source=await wavSource(new Blob([readFileSync(process.argv[2])]));
  const result=await scanSustains(source);
  console.table(result.notes.map(({start,midi,style})=>({start,midi,style})));
  play(result.family,api.buildScanned('Exercise',result.notes,result.family));
}
console.log(tested,'renders checked');
