// Development-only listening and measurement harness. No recordings in the build.
import {readFileSync,readdirSync,writeFileSync} from 'node:fs';
import {MPEGDecoder} from 'mpg123-decoder';
import {excerpt,wavSource} from '../src/audio/clip.js';
import {fitSound} from '../src/audio/fitSound.js';
import {detectedNote,withTake} from '../src/music/references.js';
import {defaultBoard} from '../src/music/workshop.js';
import StudioInterface from '../src/core/StudioInterface.js';
import {audition} from '../src/audio/performance.js';
import {Renderer,RATE} from '../src/audio/synthesis.js';
import {Fourier} from '../src/audio/Fourier.js';

const root='output/ensemble/',decoder=new MPEGDecoder();
await decoder.ready;
async function audio(name){
  const data=readFileSync(root+name);
  if(name.endsWith('.wav'))return excerpt(await wavSource(new Blob([data])),0,2.5);
  const {channelData,sampleRate}=decoder.decode(data);
  await decoder.reset();
  const [a,b]=channelData;
  return excerpt({frames:a.length,sampleRate,read:(i,n)=>a.slice(i,i+n).map((v,k)=>b?(v+b[i+k])/2:v)},0,2.5);
}
const groups={piccolo:'wind',flute:'wind',clarinet:'reed',oboe:'reed',trumpet:'brass',horn:'brass',trombone:'brass',tuba:'brass'};
const fft=new Fourier(8192);
function harmonics(signal,rootHz){
  const rows=Array(18).fill(0);
  for(const center of [.23,.35,.48,.62]){
    fft.analyze(signal,Math.round(center*RATE)-4096);
    for(let k=4;k<3700;k++){
      const hz=k*RATE/8192,n=Math.round(hz/rootHz);
      if(n>=1&&n<=rows.length&&Math.abs(hz-n*rootHz)<Math.min(rootHz*.4,12+.025*hz))rows[n-1]+=fft.magnitude(k)**2;
    }
  }
  return rows.map(Math.sqrt);
}
// Cross-check octave disagreements with the periodicity of raw PCM.
// Compare the measured and catalog periods without using the fitted peaks.
function correlation(x,hz){
  const lag=Math.round(RATE/hz);
  let a=0,b=0,c=0;
  for(let i=9600;i<Math.min(x.length-lag,28800);i++){
    a+=x[i]**2;b+=x[i+lag]**2;c+=x[i]*x[i+lag];
  }
  return c/Math.sqrt(a*b+1e-12);
}
function similarity(x,y){
  const dot=x.reduce((s,v,i)=>s+v*y[i],0);
  return dot/(Math.hypot(...x)*Math.hypot(...y)||1);
}
const files=readdirSync(root),api=new StudioInterface();
api.newProject();
let total=0,matched=0,correct=0,scaleKeys=0,validations=0;
const study=[];
for(const [id,family] of Object.entries(groups)){
  const samples=[];
  for(const file of files){
    const mp3=file.match(/^(\w+)-(\d+)-(p|f|ff)\.mp3$/);
    const wav=file.match(/(Oboe|Tuba|Trumpet|piccolo).*?_([A-G])(#?)(\d)_(v1|v3|sustain1)/);
    if((mp3??wav)?.[1].toLowerCase()!==id)continue;
    // The VSCO instrument labels use C3 for middle C.
    const midi=mp3?+mp3[2]:24+12*+wav[4]+('C D EF G A B'.indexOf(wav[2]))+Number(!!wav[3]);
    const signal=await audio(file);
    const {profile,metrics}=fitSound(signal);
    if(process.argv.includes('--detail'))study.push({file,id,midi,hz:profile.rootHz,bore:profile.bore,suggestion:profile.suggestion});
    samples.push({file,midi,level:mp3?mp3[3]:wav[5],profile,signal,metrics});
  }
  if(!samples.length)continue;
  const wrong=samples.filter(s=>s.midi!==detectedNote(s.profile));
  console.log(id,samples.length,'pitch errors',wrong.map(s=>s.midi+'>'+detectedNote(s.profile)).join(','),'suggested',samples.reduce((a,s)=>{const f=s.profile.suggestion;a[f]=(a[f]||0)+1;return a},{}));
  for(const s of wrong){
    if(Math.abs(detectedNote(s.profile)-s.midi)!==12)continue;
    const actual=correlation(s.signal,s.profile.rootHz);
    const labeled=correlation(s.signal,s.profile.rootHz*2**((s.midi-detectedNote(s.profile))/12));
    console.log('  periodicity',s.file,actual.toFixed(2),labeled.toFixed(2));
  }
  total+=samples.length;matched+=samples.length-wrong.length;
  correct+=samples.filter(s=>s.profile.suggestion===family).length;
  const data=samples.filter(s=>['sustain1','v1','f'].includes(s.level)).sort((a,b)=>detectedNote(a.profile)-detectedNote(b.profile));
  if(data.length>=5){
    const anchors=[data[0],data[Math.floor(data.length/2)],data.at(-1)];
    const [low,main,high]=anchors;
    const profile=withTake(withTake(main.profile,'low',low.profile),'high',high.profile);
    const board=defaultBoard(id,family,detectedNote(main.profile));
    const instrument={format:'pluck-board-1',board,profile};
    if(process.argv.includes('--examples'))writeFileSync(root+id+'.instrument.json',JSON.stringify(instrument));
    const compare=fit=>{
      const track=api.inspectBoard({...instrument,profile:fit});track.humanize=0;
      const heldOut=data.filter(s=>!anchors.includes(s));
      return heldOut.map(s=>{
        const midi=detectedNote(s.profile),plan=audition(track,[midi],{},1);
        const y=new Renderer(plan).render(0,RATE*.75)[0];
        if(!y.every(Number.isFinite)||Math.max(...y)<.0001)throw Error('Unplayable '+s.file);
        return similarity(harmonics(s.signal,s.profile.rootHz),harmonics(y,440*2**((midi-69)/12)));
      });
    };
    const one=compare(main.profile),three=compare(profile);
    validations+=three.length;
    const testTrack=api.inspectBoard(instrument);
    testTrack.humanize=0;
    for(let midi=detectedNote(low.profile);midi<=detectedNote(high.profile);midi++){
      const plan=audition(testTrack,[midi],{},.52);
      const y=new Renderer(plan).render(0,Math.floor(.46*RATE))[0];
      const body=y.subarray(.31*RATE);
      const rms=Math.hypot(...body)/Math.sqrt(body.length);
      if(!y.every(Number.isFinite)||rms<.0001||Math.max(...y)>.9)throw Error('Check '+id+' key '+midi+' RMS '+rms);
      scaleKeys++;
    }
    const avg=xs=>(xs.reduce((s,v)=>s+v,0)/xs.length).toFixed(3);
    console.log('  held out',one.length,'harmonic cosine similarity, one vs three recordings',avg(one),avg(three));
  }
  if(process.argv.includes('--detail'))for(const s of samples)console.log(s.file,s.midi,s.profile.rootHz,s.profile.attack,s.metrics.corr,s.metrics.ratio,s.profile.suggestion);
}
if(study.length)writeFileSync(root+'workshop-study.json',JSON.stringify(study));
decoder.free();
console.log({total,matched,correct,validations,scaleKeys});
if(!total)throw Error('No local reference files in '+root);
