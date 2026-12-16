// Generate editable listening checks from score commands alone. No downloads.
import {mkdirSync,writeFileSync} from 'node:fs';
import Studio from '../src/core/StudioInterface.js';
import {sequence} from '../src/audio/synthesis.js';
import {normalizedRenderer} from '../src/audio/Loudness.js';
import {audioFile} from '../src/export/audioFiles.js';
import {PPQ} from '../src/music/definitions.js';
import {makeKit} from '../src/music/ensemble.js';

const api=new Studio(),dir='output/previews/';
mkdirSync(dir,{recursive:true});
function create(title,instrument,bars=4,bpm=112){
  api.newProject(false,{title,bars,bpm});
  api.setTone('instrument',instrument);
}
function note(t,midi,expression={},duration='quarter'){
  return api.place({type:'note',midi,expression,duration,start:t*PPQ,...(api.getSnapshot().track.kit?{staff:0}:{})});
}
const chord=(t,pitches,v,d)=>pitches.map(p=>note(t,p,v,d));
async function save(){
  const data=api.save();
  api.open(data);
  const snapshot=api.getSnapshot(),plan=sequence(snapshot),file=dir+snapshot.song.title;
  writeFileSync(file+'.pluck.json',JSON.stringify(data));
  const mp3=await audioFile('mp3',plan,normalizedRenderer(plan),()=>{});
  writeFileSync(file+'.mp3',new Uint8Array(await mp3.arrayBuffer()));
  console.log(snapshot.song.title,plan.notes.length,'voices');
}

create('Crossing Strings','guitar',4,104);
const strings=[45,52,57,60,64];
for(const [i,stroke] of ['strumDown','strumUp','sweepDown','sweepUp'].entries())
  chord(i*2,strings,{stroke},'half');
for(const [i,touch] of ['dead','chunk','chug','choke'].entries())
  chord(8+i,touch==='dead'?[52]:strings,{touch,stroke:'strumDown'});
for(const [i,stroke] of ['down','up','rake','reverseRake'].entries())note(12+i,57,{stroke});
await save();

create('Bell and Breath','flute',4,96);
for(const [i,[id,key,tone,midi]] of [
  ['flute','fluteTone','bisbigliando',74],['clarinet','reedTone','chalumeau',62],
  ['horn','brassTone','bells',55],['trombone','brassTone','cup',50]
].entries()){
  if(i)api.addTrack(id);
  note(i*4,midi,{ornament:'vibrato'},'half');
  note(i*4+2,midi+3,{tonguing:'double'},'eighth');
  note(i*4+2.5,midi+5,{tonguing:'hard'},'eighth');
  note(i*4+3,midi+7,{[key]:tone});
}
await save();

// One percussion staff. Hear the unchoked crash and the open hat closing
// against the pedal, then the ride bow, bell, shell fill and a short groove.
create('Copper Room','drums',6,108);
const drum=(t,midi,dynamic='f',kitStroke='normal',length='eighth')=>
  note(t,midi,{dynamic,kitStroke},length);
drum(0,42);drum(.5,42,'mp');drum(1,46);drum(2.5,44);drum(3,49);
drum(6,51);drum(6.5,51,'mp');drum(7,53);
for(const [i,midi] of [36,38,37,38,50,47,43,38].entries())
  drum(8+i/2,midi,'f',i===3?'flam':i===7?'drag':'normal');
for(let bar=3;bar<6;bar++){
  const start=4*bar;
  for(let i=0;i<8;i++){
    const hat=bar===4?(i===6?53:51):i===7?46:42;
    drum(start+i/2,hat,i%2?'mp':'f');
  }
  drum(start,36);drum(start+1,38);drum(start+1.75,38,'mf','ghost','16th');
  drum(start+2,36);drum(start+2.5,36,'mf');drum(start+3,38,'f',bar===5?'flam':'normal');
  if(bar===3)drum(start,49);
  if(bar===5)drum(start+3.75,44,'mf','normal','16th');
}
await save();

create('Marigold','flute',4,114);
const phrase=[[0,76],[1,79],[1.5,81],[2,83],[3,81],[3.5,79],[4,76],[5,74],[6,72]];
const ids=phrase.map(([t,n],i)=>note(t,n,{ornament:i===3?'vibrato':'normal',tonguing:i%3?'legato':'soft'},
  t===6?'half':phrase[i+1]?.[0]===t+.5?'eighth':'quarter'));
api.express(0,ids,{},{from:'mp',to:'ff'});
note(12,76,{ornament:'turn'});note(13,74);note(14,72,{ornament:'vibrato'},'half');
api.addTrack('clarinet');
for(const [t,m] of [[4,64],[5,67],[6,69],[7,71],[8,72],[9,74],[10,76],[11,72],[12,67],[13,65],[14,64]])
  note(t,m,{tonguing:t%2?'legato':'soft',dynamic:'f'},t===14?'half':'quarter');
api.addTrack('horn');
for(const [i,m] of [55,53,55,57,55,53,52,55].entries())note(2*i,m,{dynamic:'f',tonguing:i%2?'legato':'soft'},'half');
api.addTrack('trombone');
for(const [i,m] of [48,43,45,40,41,43,43,48].entries())note(2*i,m,{dynamic:'f',accent:'tenuto'},'quarter');
api.addTrack('piano');
for(const [i,p] of [[60,64,67],[59,62,67],[57,60,64],[55,60,64],[57,60,65],[59,62,67],[59,65,67],[60,64,67]].entries())
  chord(2*i,p,{keyAction:'rollUp',pedal:'half',dynamic:'mf',preparation:i%2?'felt':'normal'},'quarter');
api.addTrack('drums');
const kit=makeKit();kit[38].mute='gel';kit[42].level=46;
api.setTone('kit',kit);
for(let i=0;i<4;i++){
  note(i*4,36);note(i*4+2.5,36,{},'eighth');
  note(i*4+1,38,{dynamic:'mf'});
  note(i*4+3,38,{kitStroke:i===2?'flam':'normal',dynamic:'mf'});
  for(let j=0;j<8;j++)note(i*4+j/2,j===7&&i===2?46:42,{dynamic:j%2?'mp':'mf'},'eighth');
}
await save();
