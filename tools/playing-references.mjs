import fs from 'node:fs';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {inflateRawSync} from 'node:zlib';
const b=fs.readFileSync('output/eg-index.bin');
const files=[];
for(let i=0;i+46<b.length&&b.readUInt32LE(i)===0x02014b50;){
 const n=b.readUInt16LE(i+28),x=b.readUInt16LE(i+30),c=b.readUInt16LE(i+32);
 if(i+46+n+x+c>b.length)break;
 const name=b.toString('utf8',i+46,i+46+n);
 const size=b.readUInt32LE(i+20),raw=b.readUInt32LE(i+24);
 let start=b.readUInt32LE(i+42);
 for(let j=i+46+n;j<i+46+n+x;j+=4+b.readUInt16LE(j+2)){
   if(b.readUInt16LE(j)===1&&start===0xffffffff)start=Number(b.readBigUInt64LE(j+4));
 }
 if(name.endsWith('.wav')&&!name.includes('._'))files.push({name,start,size,raw});
 i+=46+n+x+c;
}
const groups={};
for(const f of files){
 const [,pickup,mic,tech]=f.name.split('/');
 const group=pickup+'/'+mic;
 groups[group]??={};(groups[group][tech]??=[]).push(f);
}
if(!process.argv[2]) {
 console.log(files.length,Object.keys(groups));
 for(const [g,v] of Object.entries(groups).slice(0,1)){
   console.log(g,Object.keys(v));console.log(files.slice(0,2));
 }
} else {
 const group=groups[process.argv[2]];
 fs.mkdirSync('output/articulation',{recursive:true});
 const queue=[];
 for(const extra of ['art-harmonic','bend-up-wholetone','vibrato-fast','slide-halftone','arco','palmstrike-strings','bottleneck-slow','scratch-card']) {
   const matches=files.filter(f=>f.name.includes('/'+process.argv[2]+'/')&&f.name.includes('HB-couple_'+extra+'_'));
   if(matches.length>=2)group[extra==='arco'?'arco-clean':extra]=matches;
 }
 for(const [id,records] of Object.entries(group)) {
   const picks=[records[Math.floor(records.length*.33)],records[Math.floor(records.length*.67)]];
   for(const [n,file] of picks.entries())queue.push({...file,id,n});
 }
 fs.writeFileSync('output/articulation/index.json',JSON.stringify(queue,null,2));
 const worker=async()=>{
   while(queue.length){
     const {id,name,start,size,raw,n}=queue.shift();
     const path='output/articulation/'+id+'-'+n+'.wav';
     if(fs.existsSync(path))continue;
     try{
       const {stdout:data}=await promisify(execFile)('curl.exe',['-fsSL','--max-time','55','--range',start+'-'+(start+size+512),'--max-filesize','7500000','https://zenodo.org/records/15205644/files/EG-IPT.zip'],{encoding:'buffer',maxBuffer:7500000,windowsHide:true});
       const p=data.readUInt16LE(26)+30;
       if(data.toString('utf8',30,p)!==name) throw Error('File mismatch');
       const offset=p+data.readUInt16LE(28);
       const w=inflateRawSync(data.subarray(offset,offset+size));
       if(w.length!==raw||w.toString('ascii',0,4)!=='RIFF')throw Error('Invalid WAV');
       fs.writeFileSync(path,w);
       console.log(id,n,raw);
     }catch(err){console.log('failed',id,n,err.message.slice(-100))}
   }
 };
 await Promise.all(Array.from({length:4},worker));
}
