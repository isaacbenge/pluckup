// Development inputs only. Run from the project root after npm ci.
import {existsSync,writeFileSync,readFileSync,mkdirSync} from 'node:fs';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {pitchName} from '../src/music/definitions.js';
const dir='output/ensemble/';
mkdirSync(dir,{recursive:true});
const run=promisify(execFile);
const curl=async(...args)=>(await run('curl',['-sSfL','--max-time','35','--retry','1',...args],{maxBuffer:8e6,windowsHide:true})).stdout;
const index=dir+'philharmonia-samples.json';
if(!existsSync(index))await curl('https://api.github.com/repos/skratchdot/philharmonia-samples/git/trees/HEAD?recursive=1','-o',index);
const files=JSON.parse(readFileSync(index)).tree.map(t=>t.path);
const queue=[];
for(const [id,folder,start,end] of [['flute','flute',60,96],['clarinet','clarinet',50,90],['horn','french horn',35,77],['trombone','trombone',34,73]]){
  const all=files.filter(f=>f.startsWith('audio/'+folder+'/'));
  const add=(path,midi,style)=>queue.push({id,midi,style,key:id+'-'+midi+'-'+style,url:'https://raw.githubusercontent.com/skratchdot/philharmonia-samples/HEAD/'+encodeURI(path)});
  for(let midi=start;midi<=end;midi+=4){
    const name=pitchName(midi).replace('♯','s');
    const available=all.filter(p=>p.includes('_'+name+'_')&&p.endsWith('_normal.mp3')&&/_(?:15|1|long|very-long)_/.test(p));
    for(const [style,levels] of [['p',['piano','pianissimo','mezzo-piano']],['f',['forte','mezzo-forte','fortissimo']],['ff',['fortissimo']]]){
      const path=levels.map(s=>available.find(p=>p.endsWith('_'+s+'_normal.mp3'))).find(Boolean);
      if(path&&!queue.some(q=>q.url.endsWith(encodeURI(path))))add(path,midi,style);
    }
  }
  for(const style of ['fluttertonguing','major-trill','staccato','double-tonguing','glissando','mute','vibrato']){
    const choices=all.filter(p=>p.endsWith('_'+style+'.mp3'));
    if(choices.length>1)for(const i of [0,1])add(choices[Math.floor(choices.length*(i+1)/3)],i,style);
  }
}
for(const kit of ['acoustic-kit','CR78','LINN'])for(const part of ['kick','snare','hihat','tom1','tom2','tom3'])
 queue.push({id:'kit',key:kit+'-'+part,url:'https://raw.githubusercontent.com/Tonejs/audio/HEAD/drum-samples/'+kit+'/'+part+'.mp3'});
for(const name of ['crash_cymbal1','crash_cymbal2','cowbell1_big','cowbell2_small','ritz_tambourine_1','ritz_tambourine_2'])
 queue.push({id:'kit',key:name,url:'https://raw.githubusercontent.com/Tonejs/audio/HEAD/berklee/'+name+'.mp3'});
for(const [key,artist,no] of [['muteDown','SpeedY',8594],['muteUp','SpeedY',8595],['muteG','guitarmaster',56128],['muteCs','guitarmaster',56114],['pickSlide','sleep',1405],['slideUp','sleep',1406],['prepared','Escarielle',394059],['mutedPiano','tur.kis',680318],['mutedKey','CAT-FOX_ALEX',868357],['prepared2','clemza',412327]])queue.push({id:'extra',key,url:'https://freesound.org/people/'+artist+'/sounds/'+no+'/'});
for(const n of [1,2,3])queue.push({id:'sweep',key:'sweep'+n,
  url:`https://www.fundamental-changes.com/wp-content/uploads/2018/05/1-Sweeping-Ex-${n}.mp3`});
writeFileSync(dir+'catalog.json',JSON.stringify(queue,null,2));
console.log(queue.length,'references');
async function worker(){
  while(queue.length){
    const {id,key,url}=queue.shift(),out=dir+key+'.mp3';
    if(existsSync(out))continue;
    try{
      const source=id==='extra'?(await curl(url)).match(/https:\/\/cdn\.freesound\.org\/previews\/[^"'<>\s]+?-hq\.mp3/)?.[0]:url;
      if(!source)throw Error('No MP3 preview');
      await curl('--max-filesize','7500000',source,'-o',out);
    }catch(e){console.log(key,e.stderr?.slice(-60)??e.message)}
  }
}
await Promise.all(Array.from({length:5},worker));
