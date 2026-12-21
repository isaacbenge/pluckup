// Local calibration only. Run after tools/ensembleRefs.mjs for both libraries.
import {existsSync,readFileSync,mkdirSync} from 'node:fs';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';

const dir='output/ensemble/';
mkdirSync(dir,{recursive:true});
const repo='sgossner/VSCO-2-CE';
async function fetchFile(url,name){
  if(existsSync(dir+name))return;
  await promisify(execFile)('curl',['-fsSL','--retry','2','--max-time','45',url,'-o',dir+name],{windowsHide:true});
}
await fetchFile('https://api.github.com/repos/'+repo+'/git/trees/HEAD?recursive=1','vsco-tree.json');
const {tree,sha}=JSON.parse(readFileSync(dir+'vsco-tree.json'));
const queue=tree.map(f=>f.path).filter(path=>
  /^(Brass\/(Trumpet|Tuba)|Woodwinds\/(Oboe|Piccolo))\/sus\/[\w#-]+\.wav$/i.test(path)&&!path.includes('_v2_'));
console.log(queue.length,'sustained VSCO recordings',sha);
async function worker(){
  while(queue.length){
    const path=queue.shift();
    const url='https://raw.githubusercontent.com/'+repo+'/'+sha+'/'+path.split('/').map(encodeURIComponent).join('/');
    await fetchFile(url,path.split('/').pop());
  }
}
await Promise.all(Array.from({length:4},worker));
