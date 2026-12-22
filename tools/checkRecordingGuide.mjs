// Use a local solo WAV. No reference recordings are part of the build.
// node tools/checkRecordingGuide.mjs sustain|pluck path/to/file.wav [more.wav]
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {basename,extname} from 'node:path';
import Studio from '../src/core/StudioInterface.js';
import {wavSource,excerpt} from '../src/audio/clip.js';
import {scanPlucks} from '../src/audio/scanPlucks.js';
import {scanSustains} from '../src/audio/scanSustains.js';
import {fitSound} from '../src/audio/fitSound.js';
import {soundCheck} from '../src/audio/soundCheck.js';
import {maxPitchNotes} from '../src/music/references.js';
import {Loudness} from '../src/audio/Loudness.js';
import {wavHeader,pcm24} from '../src/export/audioFiles.js';

const [, ,mode,...paths]=process.argv;
if(!['pluck','sustain'].includes(mode)||!paths.length)
  throw Error('Choose pluck or sustain, then supply at least one solo WAV file.');
const scan=mode==='pluck'?scanPlucks:scanSustains;
const folder='output/quality/';
await mkdir(folder,{recursive:true});

for(const path of paths){
  const name=basename(path,extname(path));
  const source=await wavSource(new Blob([await readFile(path)]));
  const api=new Studio({workshop:{async analyze(request){
    if(request.op==='check')return soundCheck(request);
    const {start,length,channel,cleanup,strings}=request;
    return fitSound(await excerpt(source,start,length,channel),cleanup,strings);
  }}});
  api.newProject();
  const {family='pluck',notes}=await scan(source,{cleanup:55});
  if(!notes.length){console.log(name,'No notes detected');continue;}
  const data=api.buildScanned(name.slice(0,48),notes.slice(0,maxPitchNotes),family);
  const {next,stats,tests}=api.recordingGuide(data);
  console.log(name,family,Object.fromEntries(stats),next.text,tests.length,'eligible tests');
  if(!tests.length)continue;
  const retained=await api.keepTestTake(data,notes,'mix',55);
  const clips=await api.checkOmitted(data,tests[0],retained);
  const parts=[],rows=[];
  for(const key of ['test','model','shift']){
    const {signal,cents,rise,end,distance}=clips[key];
    const meter=new Loudness();
    meter.add([signal,signal]);
    const {integrated,truePeak}=meter.result();
    rows.push({key,cents:cents?.toFixed(1),rise,end,distance:distance?.toFixed(3),integrated,truePeak});
    parts.push(signal,new Float32Array(18000));
  }
  console.log(tests[0].label);
  console.table(rows);
  // One shared gain on the listening copy. Preserve relative levels.
  const gain=10**(Math.min(...rows.flatMap(r=>[-28-r.integrated,-10-r.truePeak]))/20);
  const x=new Float32Array(parts.reduce((size,p)=>size+p.length,0));
  let at=0;
  for(const part of parts){x.set(part,at);at+=part.length;}
  const output=x.map(v=>v*gain);
  await writeFile(folder+name+'-check.wav',Buffer.concat([Buffer.from(wavHeader(x.length).buffer),pcm24([output,output])]));
}
