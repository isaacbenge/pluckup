import {readFileSync,writeFileSync} from 'node:fs';
import {inflateRawSync} from 'node:zlib';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';

// The inner ZIP is stored. Read only selected performances, with explicit
// byte and size guards so a server cannot accidentally send the entire set.
const url='https://zenodo.org/records/10159492/files/aGPTset_z.zip';
const fetchRange=async(a,b)=>(await promisify(execFile)('curl.exe',['-fsSL','--max-time','60','--range',a+'-'+b,'--max-filesize',String(b-a+1),url],{encoding:'buffer',maxBuffer:b-a+1,windowsHide:true})).stdout;
const b=readFileSync('output/ag-index.bin');
const files=[];
const origin=5251+30+'aGPTset/data/audio.zip'.length+20;
for(let i=b.indexOf(Buffer.from('504b0102','hex'));i>=0&&b.readUInt32LE(i)===0x02014b50;){
 const n=b.readUInt16LE(i+28),x=b.readUInt16LE(i+30),c=b.readUInt16LE(i+32);
 const name=b.toString('utf8',i+46,i+46+n);
 const size=b.readUInt32LE(i+20),raw=b.readUInt32LE(i+24);
 let start=b.readUInt32LE(i+42);
 for(let j=i+46+n;j<i+46+n+x;j+=4+b.readUInt16LE(j+2)){
   if(b.readUInt16LE(j)===1&&start===0xffffffff)start=Number(b.readBigUInt64LE(j+4));
 }
 const match=name.match(/class\d_(palmmute|bridgepick|soundholepick)_string([34])_\w+_8notes_luctur/);
 if(match)files.push({name,start:start+origin,size,raw,id:match[1],n:match[2]-3});
 i+=46+n+x+c;
}
if(files.length!==6)throw Error('Unexpected acoustic directory '+files.length);
writeFileSync('output/articulation/acoustic.json',JSON.stringify(files,null,2));
const get=async()=>{
  while(files.length){
    const {name,start,size,raw,id,n}=files.shift();
    const data=await fetchRange(start-128,start+size+256);
    const j=data.indexOf(Buffer.from(name))-30;
    if(j<0||data.readUInt32LE(j)!==0x04034b50)throw Error(name+' bad local header');
    const offset=j+30+data.readUInt16LE(j+26)+data.readUInt16LE(j+28);
    const w=inflateRawSync(data.subarray(offset,offset+size));
    if(w.length!==raw||w.toString('ascii',0,4)!=='RIFF')throw Error('Invalid WAV');
    writeFileSync('output/articulation/'+id+'-'+n+'.wav',w);
    console.log(name,w.length);
  }
};
await Promise.all([get(),get()]);
