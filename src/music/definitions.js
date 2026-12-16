import {ensemble} from './ensemble.js';
import {workshopTypes} from './workshop.js';
export const PPQ = 960;
export const DURATIONS = [
  ['breve', 8, 0xe1d0, 0xe4e2], ['whole', 4, 0xe1d2, 0xe4e3],
  ['half', 2, 0xe1d3, 0xe4e4], ['quarter', 1, 0xe1d5, 0xe4e5],
  ['eighth', 1/2, 0xe1d7, 0xe4e6], ['16th', 1/4, 0xe1d9, 0xe4e7],
  ['32nd', 1/8, 0xe1db, 0xe4e8], ['64th', 1/16, 0xe1dd, 0xe4e9],
].map(([id, beats, note, rest], index) => ({
  id, ticks: beats * PPQ, note: String.fromCodePoint(note), rest: String.fromCodePoint(rest),
  flags: Math.max(0, index - 3),
}));
export const duration = id => DURATIONS.find(d => d.id === id);
export const METERS = [4,3,2,5,6,7,'2/2','3/8','5/8','6/8','7/8','9/8','12/8'];
export const TEMPO = [30, 300];
export const TUNING = [64, 59, 55, 50, 45, 40];
export const BASS_TUNING=[43,38,33,28];
export const MAX_FRET = 24;
export const MIDI = [21, 108];
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const frequency = midi => 440 * 2 ** ((midi - 69) / 12);
export const pitchName = midi => ['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B'][midi%12] + (Math.floor(midi/12)-1);
export const stepMidi = step => 12 * Math.floor(step / 7) + [0,2,4,5,7,9,11][step%7];
export const staffStep = (midi, flat = false) => {
  let step = Math.floor(midi/12) * 7 + [0,0,1,1,2,3,3,4,4,5,5,6][midi%12];
  return step + Number(flat && stepMidi(step) !== midi);
};
export const defaultStaff = midi => midi < 60 ? 1 : 0;

export const INSTRUMENTS = {
  piano: {
    label: 'Grand Piano', family: 'struck',
    defaults: { volume: 100, attack: 3, release: 1280, brightness: 50, click: 45, harmonics: 40 },
    spread: .84,
  },
  upright: {
    label:'Upright Piano', family:'struck', spread:.65,
    defaults:{volume:100,attack:3,release:375,brightness:50,click:45,harmonics:40},
  },
  cp80: {
    label:'CP80 Electric Grand', family:'struck', spread:.56,
    defaults:{volume:100,attack:2,release:455,brightness:50,click:44,harmonics:36},
  },
  wurli: {
    label:'Wurlitzer EP200', family:'struck', spread:.42,
    defaults:{volume:100,attack:2,release:275,brightness:50,click:40,harmonics:32},
  },
  guitar: {
    label: 'Acoustic Guitar', family: 'plucked',
    defaults: { volume: 100, attack: 1, release: 340, brightness: 50, click: 55, harmonics: 48 },
    spread: .5,
  },
  nylon: {
    label:'Nylon Guitar', family:'plucked', spread:.45,
    defaults:{volume:100,attack:2,release:320,brightness:50,click:46,harmonics:48},
  },
  electric: {
    label:'Electric Guitar', family:'plucked', spread:.38,
    defaults:{volume:100,attack:1,release:380,brightness:50,click:48,harmonics:48},
  },
  acousticBass: {
    label:'Acoustic Bass', tuning:BASS_TUNING, family:'plucked', spread:.21, preview:40,
    defaults:{volume:100,attack:2,release:260,brightness:50,click:48,harmonics:56},
  },
  electricBass: {
    label:'Electric Bass', tuning:BASS_TUNING, family:'plucked', spread:.18, preview:40,
    defaults:{volume:100,attack:1,release:240,brightness:50,click:46,harmonics:56},
  },
  doubleBass: {
    label:'Upright Bass', tuning:BASS_TUNING, family:'plucked', spread:.22, preview:40,
    defaults:{volume:100,attack:2,release:385,brightness:50,click:50,harmonics:56},
  },
  mandolin: {
    label:'Mandolin', family:'plucked', spread:.4,
    defaults:{volume:100,attack:1,release:220,brightness:50,click:56,harmonics:42},
  },
  ukulele: {
    label:'Tenor Ukulele', family:'plucked', spread:.38,
    defaults:{volume:100,attack:1,release:350,brightness:50,click:52,harmonics:36},
  },
};
export const builtins={...INSTRUMENTS,...ensemble};
export const instrumentInfo={...builtins,...workshopTypes};
export const tuningFor=instrument=>instrumentInfo[instrument].engine||instrumentInfo[instrument].family==='percussion'?[]:instrumentInfo[instrument].tuning??TUNING;
export const canFret=(midi,string,tuning)=>Number.isInteger(string)&&string>=0&&string<tuning.length&&
  midi>=tuning[string]&&midi<=tuning[string]+MAX_FRET;
export const previewPitch=instrument=>typeof instrument==='object'?instrument.board?.root??previewPitch(instrument.instrument):instrumentInfo[instrument].preview??60;

export const MACROS = {
  volume: ['Instrument level', 0, 100, '%'],
  harmonics: ['Harmonics', 1, 128, ''],
  brightness: ['Brightness', 0, 100, '%'],
  attack: ['Attack', 0, 500, ' ms'],
  release: ['Release', 5, 3000, ' ms'],
  click: ['Click', 0, 100, '%'],
};
export const LAYER = {
  ratio: ['Ratio', .01, 256, .01], cents: ['Pitch (¢)', -1200, 1200, 1],
  db: ['Level (dB)', -90, 6, .1], phase: ['Phase (°)', -360, 360, 1],
  delay: ['Offset (ms)', 0, 500, .1],
};
export function makeLayer(n, measured = true) {
  return { band:n, ratio:n, cents:0, db:measured?0:Math.round(-200*Math.log10(n))/10,
    phase:0, delay:0, invert:false, mute:false };
}
export function makePatch(instrument) {
  const settings = instrumentInfo[instrument].defaults;
  return { ...settings, resonance:true, layers: Array.from({length: settings.harmonics}, (_, i) => makeLayer(i+1)) };
}

// Assign separate strings to simultaneous pitches, keeping explicit fingerings first.
export function tabPositions(events,tuning=TUNING) {
  const positions = new Map();
  let start, used;
  const notes = events.filter(e => e.type === 'note').sort((a,b) =>
    a.start-b.start || Number(b.string != null)-Number(a.string != null) || b.midi-a.midi);
  for (const e of notes) {
    if (e.start !== start) { start = e.start; used = new Set(); }
    const fits = s => !used.has(s) && canFret(e.midi,s,tuning);
    const string = e.string != null && fits(e.string) ? e.string : tuning.findIndex((_,i) => fits(i));
    if (string < 0) continue;
    used.add(string);
    positions.set(e.id, { string, fret: e.midi - tuning[string] });
  }
  return positions;
}
