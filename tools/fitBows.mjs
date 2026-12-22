// Analyze the unmodified local references downloaded by bowRefs.mjs.
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {MPEGDecoder} from 'mpg123-decoder';
import {wavSource} from '../src/audio/clip.js';
import {scanSustains} from '../src/audio/scanSustains.js';
import {scanPlucks} from '../src/audio/scanPlucks.js';
import {scannedBoard} from '../src/music/references.js';

const dir='output/bow/';
await mkdir('output/previews',{recursive:true});
const mp3=new MPEGDecoder();
await mp3.ready;
async function source(file){
  const bytes=await readFile(dir+file);
  if(file.endsWith('.wav'))return wavSource(new Blob([bytes]));
  const {channelData:[a,b],sampleRate}=mp3.decode(bytes);
  await mp3.reset();
  return {frames:a.length,sampleRate,read:(i,n)=>a.slice(i,i+n).map((v,k)=>b?(v+b[i+k])/2:v)};
}
const data={},report=[];
const catalog=JSON.parse(await readFile(dir+'catalog.json'));
for(const id of ['violin','cello','guitar']){
  const bow=[],pizz=new Map();
  for(const {name} of catalog){
    if(!name.startsWith(id==='violin'?'LLVln':id))continue;
    const s=await source(name),plucked=/pizz/i.test(name);
    if(!plucked)s.frames=Math.min(s.frames,3*s.sampleRate);
    const {notes,family}=await (plucked?scanPlucks:scanSustains)(s);
    report.push({name,family,notes:notes.map(({midi,style,start,quality})=>({midi,style,start,quality}))});
    if(id==='guitar')continue;
    for(const n of notes){
      if(plucked){
        if(n.quality>(pizz.get(n.midi)?.quality??0))pizz.set(n.midi,{...n,style:'pizzicato'});
      }else if(n.style==='held')bow.push(n);
    }
  }
  if(id==='guitar')continue;
  const keys=id==='violin'?[55,60,64,69,72,76,79,84]:[36,40,45,48,52,57,60,64,69,72];
  const plucks=id==='violin'?[55,57,60,64,67,69,76,79]:[36,39,42,45,48,51,57,67];
  const held=keys.map(k=>bow.find(n=>n.midi===k));
  if(held.some(n=>!n))throw Error('Check the bowed register for '+id);
  const short=plucks.map(k=>pizz.get(k)).filter(n=>n&&n.quality>.29);
  if(short.length<4)throw Error('Check pizzicato detection for '+id);
  const name=id==='violin'?'Violin':'Cello';
  data[id]=scannedBoard(name,[...held,...short],'bow');
  console.log(name,'arco',keys.join(','),'pizzicato',short.map(n=>n.midi).join(','),JSON.stringify(data[id]).length);
  await writeFile('output/previews/'+name+'.instrument.json',JSON.stringify(data[id]));
}
mp3.free();
await writeFile(dir+'report.json',JSON.stringify(report,null,2));
if(process.argv.includes('--write')){
  await writeFile('src/music/capturedBowData.js','// Derived with tools/fitBows.mjs. See licenses/instruments.txt.\nexport const capturedBows='+JSON.stringify(data)+';\n');
}
