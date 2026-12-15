import {PPQ} from './definitions.js';

// Original eight bars. Each voice is a sequence of [MIDI pitch, quarter beats].
export function autumnLight() {
  const melody = [
    [[64,1],[67,.5],[69,.5],[71,1],[67,1]],
    [[72,1],[71,.5],[69,.5],[67,1],[64,1]],
    [[65,.5],[69,.5],[72,1],[76,1],[74,.5],[72,.5]],
    [[71,2],[67,1],[null,1]],
    [[69,1],[72,.5],[76,.5],[79,1],[76,1]],
    [[74,.5],[72,.5],[69,1],[65,1],[69,1]],
    [[67,.5],[71,.5],[74,.5],[76,.5],[74,1],[71,1]],
    [[72,4]],
  ];
  const bass = [[48,55,52],[45,52,57],[41,48,53],[43,50,55],[45,52,57],[41,48,53],[43,50,55],[48,55]];
  const events = [];
  const add = (beat, midi, duration, staff, velocity) => {
    const timing = {start:beat*PPQ, staff, duration};
    events.push(midi === null ? {...timing, type:'rest'} : {...timing,type:'note',midi,velocity});
  };
  melody.forEach((bar,i) => {
    let beat = i*4;
    for (const [pitch,beats] of bar) {
      add(beat,pitch,({.5:'eighth',1:'quarter',2:'half',4:'whole'})[beats],0,beat%2 ? .74 : .91);
      beat += beats;
    }
    const [root,fifth,third] = bass[i];
    add(i*4,root,third ? 'half':'whole',1,.72);
    add(i*4+(third ? 2:0),fifth,third ? 'quarter':'whole',1,.63);
    if (third) add(i*4+3,third,'quarter',1,.62);
  });
  return {title:'Autumn Light',bpm:104,bars:8,events};
}
