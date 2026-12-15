import {mkdir,writeFile,stat} from 'node:fs/promises';
import {catalog,reference} from './catalog.mjs';

const queue=[];
for(const [instrument,[,notes]] of Object.entries(catalog)) {
  await mkdir(new URL('../output/references/'+instrument+'/',import.meta.url),{recursive:true});
  for(const midi of notes) queue.push(reference(instrument,midi));
}
console.log(queue.length,'reference pitches');
async function download(){
  while(queue.length) {
    const {url,file}=queue.shift();
    if(await stat(file).catch(()=>null)) continue;
    for(let i=0;i<3;i++) {
      try {
        const response=await fetch(url,{signal:AbortSignal.timeout(25000)});
        if(!response.ok) throw new Error(response.status+' '+url);
        const data=new Uint8Array(await response.arrayBuffer());
        if(data.length<2000||data.length>4000000) throw new Error('Unexpected size '+url);
        await writeFile(file,data);break;
      } catch(err) {
        if(i===2) { console.error(url,err.message); process.exitCode=1; }
      }
    }
  }
}
await Promise.all(Array.from({length:5},download));
