import {readFileSync,writeFileSync} from 'node:fs';
import {stats,wave} from './inspect-playing.mjs';
import {audition} from '../src/audio/performance.js';
import {baseline,describe} from '../src/music/expression.js';
import {Track} from '../src/music/models.js';
import {Renderer,RATE} from '../src/audio/synthesis.js';

const tests=[
 ['ordinario',{},2],['muted',{touch:'chug'},1],['muted',{touch:'dead'},1],
 ['staccato',{accent:'staccato'},.55],['snap-pizz',{touch:'snap'},1],
 ['harmonics',{touch:'harmonic'},2],['harmonics',{touch:'grazed'},.4,'short catch proxy'],['art-harmonic',{touch:'artificial'},2],
 ['art-harmonic',{touch:'pinch'},2,'partial selection proxy'],
 ['palmstrike-strings',{touch:'chunk'},.4,'impact proxy'],
 ['palmstrike',{touch:'choke'},.6,'stop proxy'],
 ['scratch-card',{touch:'scrape'},.5,'friction proxy'],
 ['behind-nut',{touch:'behind'},.8],['arco-clean',{touch:'swelled'},5],
 ['ebow',{touch:'ebow'},5],['tremolo',{stroke:'tremolo'},2],
 ['trill',{motion:'trill',interval:'1'},2],
 ['hammer-on',{motion:'hammer'},.75],['pull-off',{motion:'pull'},.9],
 ['bend-up-wholetone',{motion:'bendUp'},.85],['bend',{motion:'bendDown',interval:'1'},1.3],
 ['bend-up-wholetone',{motion:'bendReturn'},1,'upward segment only'],
 ['vibrato',{motion:'vibrato'},2],['vibrato-fast',{motion:'wide'},1.25,'modulation proxy'],
 ['slide',{motion:'slideUp'},.8,'interval comparison'],
 ['slide-halftone',{motion:'slideDown',interval:'1'},.8,'interval comparison'],
 ['glissando',{motion:'slideUp',interval:'7'},.4],['bottleneck-slow',{motion:'bottle',interval:'12'},3],
 ['palmmute',{touch:'light'},.9],['palmmute',{touch:'chug'},.9,'duration contrast'],
 ['bridgepick',{touch:'bridge'},1],['soundholepick',{touch:'neck'},1,'contact position proxy']
];
const load=name=>JSON.parse(readFileSync('output/articulation/'+name+'.json'));
const electric=load('measured');
const acoustic=load('acoustic').map(item=>{
  const {audio,rate}=wave(item.id+'-'+item.n+'.wav');
  let peak=0;
  for(const x of audio)peak=Math.max(peak,Math.abs(x));
  const onset=audio.findIndex(x=>Math.abs(x)>.12*peak);
  return {...item,...stats(audio.subarray(Math.max(0,onset-720),onset+Math.floor(rate*.85)),rate)};
});
const out=[];
for(const [source,playing,gate,comment] of tests){
  for(let n=0;n<2;n++){
    const take=[...electric,...acoustic].find(r=>r.id===source&&r.n===n);
    const instrument=acoustic.includes(take)?'guitar':'electric';
    const track=new Track({instrument,humanize:0}).getJson();
    // Choose a comparable register from the most prominent early component.
    const dominant=take.peakHz[1]||take.peakHz[0];
    const octave={harmonic:12,artificial:19,pinch:24,behind:28}[playing.touch]??0;
    const midi=instrument==='guitar'?[55,50][n]:Math.min(82,Math.max(40,Math.round(69+12*Math.log2(dominant/440))-octave));
    const plan=audition(track,[midi],{...baseline,...playing},gate);
    const rendered=stats(new Renderer(plan).render(0,Math.ceil(plan.length*RATE))[0],RATE);
    const name=take.name.split('/').at(-1).replace('HB-couple_','').replace('_DI.wav','').replace('acoustic_guitar_set_','').replace('_8notes_luctur_20211216.wav','');
    const label=describe(playing,true)||'Normal';
    out.push([label,name,comment??'same family',midi,gate,...['span','drop','centroid'].map(k=>take[k]+' / '+rendered[k])]);
  }
}
const path='Technique-comparisons.md';
const content=readFileSync(path,'utf8').split('<!-- measurements -->')[0].trimEnd();
const table=['','<!-- measurements -->','','| Setting | Take | Basis | MIDI | Gate (s) | Duration (ms) | Level at 150 ms (dB) | Early centroid (Hz) |',
 '|---|---|---|---:|---:|---:|---:|---:|',...out.map(row=>'| '+row.join(' | ')+' |'),''];
writeFileSync(path,content+'\n'+table.join('\n'));
console.log(out.length,'comparisons');
