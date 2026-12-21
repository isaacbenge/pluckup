// No reference audio required. Check the interpolation itself, separately
// from the quality of the initial pitch and source separation.
import StudioInterface from '../src/core/StudioInterface.js';
import {capturedStrings} from '../src/music/capturedStringData.js';
import {reconstruct} from '../src/audio/sourceDetail.js';
import {soundCheck} from '../src/audio/soundCheck.js';

const api=new StudioInterface();api.newProject();
const average=values=>Number((values.reduce((s,x)=>s+x,0)/values.length).toFixed(3));
const rows=[];
for(const {profile,board:{root,name}} of Object.values(capturedStrings)){
  const notes=[{steps:0,fit:profile},...Object.values(profile.references.takes),...profile.references.keys]
    .sort((a,b)=>a.steps-b.steps).map(({steps,fit})=>{
      const {references,...sound}=fit;
      return {midi:root+steps,fit:sound};
    });
  const build=pitches=>api.inspectBoard(api.buildPlucks(name,pitches));
  const pair=build([notes[0],notes.at(-1)]);
  const held=[];
  for(const note of notes.slice(1,-1)){
    const apart=build(notes.filter(n=>n!==note));
    const reference={clean:reconstruct(note.fit.frames),profile:note.fit};
    const check=track=>soundCheck({track,reference,midi:note.midi});
    const {model,shift}=check(pair);
    const point={pair:model.distance,shift:shift.distance,neighbours:check(apart).model.distance};
    held.push(point);
  }
  const mean=key=>average(held.map(h=>h[key]).filter(Number.isFinite));
  rows.push({name,held:held.length,shiftLow:mean('shift'),two:mean('pair'),neighbours:mean('neighbours')});
}
console.table(rows);
