// Local diagnostic only. Uses the same VSCO and guitar files as the other
// Workshop comparisons. None of the test pitches contribute to the fit.
import {readFile} from 'node:fs/promises';
import {decode} from './decode.mjs';
import {excerpt,wavSource} from '../src/audio/clip.js';
import {fitSound} from '../src/audio/fitSound.js';
import {soundCheck} from '../src/audio/soundCheck.js';
import {withTake,detectedNote,pluckDetail} from '../src/music/references.js';
import {defaultBoard} from '../src/music/workshop.js';
import StudioInterface from '../src/core/StudioInterface.js';
import {RATE} from '../src/audio/synthesis.js';

const api=new StudioInterface();api.newProject();
const checks={
  piccolo:['piccolo_G5_sustain1','piccolo_C5_sustain1','piccolo_C6_sustain1'],
  oboe:['Oboe_Sus_D4_v1_Main','Oboe_Sus_D3_v1_Main','Oboe_Sus_F4_v1_Main'],
  trumpet:['Sum_SHTrumpet_sus_A#3_v3_rr1','Sum_SHTrumpet_sus_C3_v3_rr1','Sum_SHTrumpet_sus_F4_v3_rr1'],
  tuba:['Tuba3_sus_A#1_v1_rr1_Mid','Tuba3_sus_F1_v1_rr1_Mid','Tuba3_sus_D2_v1_rr1_Mid']
};
const rows=[];
function compare(id,track,reference,midi,main){
  const {test,model,shift}=soundCheck({track,reference,midi,main});
  const metrics=c=>[c.cents,Math.abs(c.rise-test.rise),c.tail==null||test.tail==null?null:Math.abs(c.tail-test.tail),c.distance]
    .map(x=>x==null?'—':+x.toFixed(3));
  const [cents,rise,tail,distance]=metrics(model),[shiftCents,shiftRise,shiftTail,shiftDistance]=metrics(shift);
  rows.push({id,midi,cents,rise,tail,distance,shiftCents,shiftRise,shiftTail,shiftDistance});
}
for(const [id,names] of Object.entries(checks)){
  const track=api.inspectBoard(api.presetBoard(id));
  const read=async name=>{
    const wav=await wavSource(new Blob([await readFile('output/ensemble/'+name+'.wav')]));
    return fitSound(await excerpt(wav,0,2.5));
  };
  const main=await read(names[0]);
  if(main.profile.frames.data!==track.profile.frames.data)throw Error('Check main take for '+id);
  for(const name of names.slice(1)){
    const reference=await read(name);
    compare(id,track,reference,detectedNote(reference.profile),main.clean);
  }
}
for(const id of ['guitar','nylon']){
  async function note(midi){
    const {signal,rate}=await decode(id,midi);
    return fitSound(Float32Array.from({length:RATE*1.5},(_,i)=>signal[Math.floor(i*rate/RATE)]??0));
  }
  const main=await note(50);
  const profile=withTake(withTake(main.profile,'low',(await note(42)).profile,-8),'high',(await note(57)).profile,7);
  const board=defaultBoard(id,'pluck',50);
  if(!process.argv.includes('--legacy'))board.detail=pluckDetail;
  const track=api.inspectBoard({format:'pluck-board-1',profile,board});
  for(const midi of [44,45,47,49,52,54,55])compare(id,track,await note(midi),midi,main.clean);
}
console.table(rows);
for(const field of ['cents','rise','tail','distance']){
  const other='shift'+field[0].toUpperCase()+field.slice(1);
  const valid=rows.filter(r=>Number.isFinite(r[field])&&Number.isFinite(r[other]));
  const mean=key=>valid.reduce((s,r)=>s+Math.abs(r[key]),0)/valid.length;
  console.log(field,valid.length,'tests, mean absolute error, modeled',mean(field),'shifted',mean(other));
}
