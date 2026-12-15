import {pitchName} from '../src/music/definitions.js';

const all=(first,last,step=1)=>Array.from({length:1+(last-first)/step},(_,i)=>first+i*step);
const filename=n=>pitchName(n).replace('♯','s');
const sharp=n=>pitchName(n).replace('♯','#');
const plucked='nbrosowsky/tonejs-instruments/master/samples/';
const flatName=n=>['c','db','d','eb','e','f','gb','g','ab','a','bb','b'][n%12]+(Math.floor(n/12)-1);
const greg='sfzinstruments/GregSullivan.E-Pianos/HEAD/';
const wurli={33:'a1f',36:'c2f',40:'e2mp',41:'f2f',45:'a2mp',47:'b2f',51:'eb3mp',52:'e3f',
  56:'ab3f',61:'db4f',64:'e4ff',66:'gb4mp',67:'g4ff',68:'ab4f',71:'b4mp',73:'db5f',79:'g5f',85:'db6f',92:'ab6f'};
export const catalog={
  piano:['Tonejs/audio/master/salamander/',all(21,108,3),n=>filename(n)+'.mp3'],
  guitar:['nbrosowsky/tonejs-instruments/master/samples/guitar-acoustic/',all(38,74),n=>filename(n)+'.mp3'],
  nylon:[plucked+'guitar-nylon/',[35,38,40,42,44,45,47,49,50,52,54,55,57,59,61,63,64,66,68,69,71,73,75,76,78,79,80,81,82],n=>filename(n)+'.mp3',n=>n===75?74:n],
  electric:[plucked+'guitar-electric/',[37,40,...all(42,84,3)],n=>filename(n)+'.mp3'],
  electricBass:[plucked+'bass-electric/',all(25,73,3),n=>filename(n)+'.mp3'],
  // The bass bank uses written pitch, one octave above sounding pitch.
  acousticBass:['sfzinstruments/karoryfer.big-little-bass/HEAD/Samples/',all(23,66),
    n=>'big_little_pluck_'+flatName(n)+'_f_rr1.wav',n=>n+12],
  doubleBass:['skratchdot/philharmonia-samples/HEAD/audio/double bass/',[28,29,31,33,34,38,43,45,46,49,54,55],
    n=>'double-bass_'+filename(n)+'_025_piano_pizz-normal.mp3'],
  upright:['zz85/midiviz/HEAD/pianist/piano/v1/',all(21,108,3),n=>filename(n)+'.mp3'],
  mandolin:['skratchdot/philharmonia-samples/HEAD/audio/mandolin/',all(55,93),
    n=>'mandolin_'+filename(n)+'_very-long_piano_normal.mp3'],
  ukulele:['freepats/ukulele1/HEAD/samples/',[60,62,64,66,67,69,71,73,75,77,79,81,84],n=>sharp(n)+'.flac'],
  cp80:[greg+'CP80/Samples/',[27,35,42,46,50,53,57,60,63,65,68,72,76,80,82,85,88,91,95,97,102,107],
    n=>String(n).padStart(3,'0')+'-'+sharp(n)+'-F.flac'],
  wurli:[greg+'Wurlitzer EP200/Samples/',Object.keys(wurli).map(Number),n=>wurli[n]+'.flac'],
};

export function reference(instrument,midi) {
  // Keep the downloaded file keyed by its original label. Spectral analysis
  // placed the nylon D5 recording at 622 Hz, so use it as D sharp.
  const [folder,,name,sourcePitch=n=>n]=catalog[instrument];
  const source=sourcePitch(midi);
  const filename=name(source);
  const path=(folder+filename).split('/').map(encodeURIComponent).join('/');
  return {url:'https://raw.githubusercontent.com/'+path,
    file:new URL('../output/references/'+instrument+'/'+source+'.'+filename.split('.').at(-1),import.meta.url)};
}
