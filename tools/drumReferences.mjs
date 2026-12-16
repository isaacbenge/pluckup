// Development sources only. The CC0 credits are in licenses/instruments.txt.
import {existsSync,mkdirSync,readdirSync,readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {resolve,basename} from 'node:path';
import {fileURLToPath} from 'node:url';

export const directory=fileURLToPath(new URL('../output/drums/',import.meta.url));
const packs=['big-rusty','virtuosity-jazz','gogodze-seventies','unruly-snares','swirly-brushes','virtuosity-percussion'];
const names=['Big Rusty','Virtuosity Jazz','Gogodze Seventies','Unruly','Swirly Brushes','Virtuosity Percussion'];
export function download(){
  mkdirSync(directory,{recursive:true});
  for(const pack of packs){
    const file=directory+pack+'.zip';
    if(!existsSync(file))execFileSync('curl',['-fsSL','--max-time','180','--max-filesize','68000000',
      'https://audizer.com/sample-packs/'+pack+'-wav.zip','-o',file],{windowsHide:true});
    const paths=execFileSync('tar',['-tf',file],{encoding:'utf8',windowsHide:true}).split(/\r?\n/);
    if(paths.some(p=>/^[\\/]|\.\.|:/.test(p)))throw Error('Unexpected path in '+pack);
    execFileSync('tar',['-xf',file,'-C',directory,'--no-same-owner','--no-same-permissions','*.wav'],{windowsHide:true});
  }
}

let files;
export function recording(spec){
  files??=new Map(readdirSync(directory,{recursive:true}).filter(f=>f.endsWith('.wav')).map(f=>[basename(f),f]));
  const [pack,part,level='medium']=spec.split('/');
  const name=names[Number(pack)]+' - '+part+(level?' ('+level+')':'')+'.wav';
  if(!files.has(name))throw Error('Missing '+name+'. Run node tools/drumReferences.mjs first.');
  const b=readFileSync(directory+files.get(name));
  if(b.readUInt16LE(20)!==1||b.readUInt32LE(24)!==48000||b.readUInt16LE(22)!==2||b.readUInt16LE(34)!==24)
    throw Error('Expected stereo 48 kHz PCM24 for '+name);
  let off=12;
  while(off+8<b.length&&b.toString('ascii',off,off+4)!=='data')off+=8+b.readUInt32LE(off+4);
  const n=b.readUInt32LE(off+4)/6;
  const mid=new Float32Array(n),side=new Float32Array(n);
  let peak=0;
  for(let i=0;i<n;i++){
    const left=b.readIntLE(off+8+i*6,3)/8388608,right=b.readIntLE(off+11+i*6,3)/8388608;
    mid[i]=(left+right)*.5;side[i]=(left-right)*.5;
    peak=Math.max(peak,Math.abs(left),Math.abs(right));
  }
  if(!peak)throw Error('Empty recording '+name);
  const start=Math.max(0,mid.findIndex((v,i)=>Math.abs(v)+Math.abs(side[i])>peak*.034)-72);
  let end=n-1;
  while(end>start&&Math.abs(mid[end])+Math.abs(side[end])<peak*.003)end--;
  end=Math.min(n,end+2400);
  return {mid:mid.slice(start,end),side:side.slice(start,end),peak};
}

// Each entry specifies the body and its strike. The last keys select
// different playing actions without adding pitches to the score.
export const sources={
  'acoustic-kit':{
    36:'0/Kick',37:'0/Side Stick',38:'0/Snare',42:'0/Closed Hat',44:'0/Pedal Hat',46:'0/Open Hat',
    50:'0/Tom 14',47:'0/Tom 18',43:'0/Floor Tom 22',49:'0/Crash/hard',51:'0/Ride',53:'0/Ride Bell',
    54:'5/Tambourine/',56:'5/Cowbell',rim:'0/Rimshot',ghost:'0/Snare/soft'
  },
  CR78:{
    36:'2/Kick',37:'2/Side Stick',38:'2/Snare',42:'2/Closed Hat',44:'2/Pedal Hat',46:'2/Open Hat',
    50:'2/High Tom',47:'2/Mid Tom',43:'2/Low Tom',49:'1/Crash',51:'1/Ride',53:'1/Ride Bell',
    54:'5/Tambourine/',56:'5/Cowbell/soft',rim:'1/Rimshot',ghost:'2/Snare/soft'
  },
  LINN:{
    36:'3/Kick',37:'3/Side Stick',38:'3/Snare 14/hard',42:'3/Closed Hat',44:'3/Pedal Hat',46:'3/Open Hat',
    50:'3/High Tom 13',47:'3/Mid Tom 14',43:'3/Low Tom 22',49:'3/Crash',51:'3/Ride',53:'3/Ride Bell',
    54:'5/Tambourine/',56:'5/Cowbell/hard',rim:'3/Rimshot 14',ghost:'3/Snare 14/soft'
  },
  brush:{38:'4/Snare',42:'4/Closed Hat',44:'4/Pedal Hat',46:'4/Open Hat',49:'4/Crash',51:'4/Ride',
    50:'4/Tom 10',47:'4/Tom 13',43:'4/Tom 16',56:'4/Cowbell'}
};
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))download();
