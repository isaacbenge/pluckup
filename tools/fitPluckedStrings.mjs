// Local calibration only. Pass four authorized WAVs in catalog order.
// No filenames, sample buffers or source recordings enter the build.
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {wavSource} from '../src/audio/clip.js';
import {scanPlucks} from '../src/audio/scanPlucks.js';
import {pluckedBoard} from '../src/music/references.js';

const dir='output/kayagum';
const presets={};
await mkdir(dir,{recursive:true});
const list=[['kayagum','Kayagum Zither','actual'],['koto','Koto','koto'],
  ['oud','Oud','real_oud'],['irishHarp','Irish Harp','irish_harp']];
for(const [i,[id,name,file]] of list.entries()){
  if(!process.argv[2+i])throw Error('Supply the kayagum, koto, oud and harp reference WAVs.');
  const source=await wavSource(new Blob([await readFile(process.argv[2+i])]));
  const result=await scanPlucks(source);
  await writeFile(dir+'/'+file+'-scan.json',JSON.stringify(result.notes));
  console.log(name,result.notes.map(n=>[n.midi,n.start.toFixed(2),n.quality.toFixed(2)].join(' @ ')));
  if(result.notes.length<3)throw Error('Review the detected pitches before rebuilding.');
  presets[id]=pluckedBoard(name,result.notes);
}
if(process.argv.includes('--write')){
  const header='// Derived by tools/fitPluckedStrings.mjs from four supplied performances.\n';
  await writeFile('src/music/capturedStringData.js',header+'export const capturedStrings='+JSON.stringify(presets)+';\n');
}
