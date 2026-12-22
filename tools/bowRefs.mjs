// Local analysis only. Use the cached catalogs from the ensemble calibration.
import {existsSync,readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {promisify} from 'node:util';
import {execFile} from 'node:child_process';
const dir='output/bow/';
mkdirSync(dir,{recursive:true});
const queue=[];
function select(catalog,repo,include){
  const {tree,sha}=JSON.parse(readFileSync('output/ensemble/'+catalog+'.json'));
  for(const {path} of tree){
    if(!include(path))continue;
    const url='https://raw.githubusercontent.com/'+repo+'/'+sha+'/'+path.split('/').map(encodeURIComponent).join('/');
    queue.push({url,name:path.split('/').pop()});
  }
}
select('vsco-tree','sgossner/VSCO-2-CE',p=>p.startsWith('Strings/Solo Violin/')&&
  /LLVln_(ArcoVib|Pizz)_(G3|A3|C4|E4|G4|A4|C5|E5|G5|C6)_f(_RR1)?\.wav$/.test(p));
select('philharmonia-samples','skratchdot/philharmonia-samples',p=>p.startsWith('audio/cello/')&&
  (/_((C|E|G|A)[234]|C5)_15_forte_arco-normal.mp3$/.test(p)||p.endsWith('_pizz-normal.mp3')));
for(const n of [30145,30141,30146]){
  queue.push({name:'guitar-'+n+'.mp3',url:'https://cdn.freesound.org/previews/30/'+n+'_24119-lq.mp3'});
}
writeFileSync(dir+'catalog.json',JSON.stringify(queue,null,2));
console.log(queue.length,'bow and pizzicato references');
async function download(){
  while(queue.length){
    const {name,url}=queue.shift();
    if(existsSync(dir+name))continue;
    try{await promisify(execFile)('curl',['-fsSL','--retry','2','--max-time','40',url,'-o',dir+name],{windowsHide:true});}
    catch{console.warn('Unavailable',name);process.exitCode=1;}
  }
}
await Promise.all(Array.from({length:4},download));
