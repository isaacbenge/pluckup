import {captures} from './captures.js';
import {workshopTypes} from './workshop.js';

// Shared by the staff, patch editor, validation and synthesizers. Pitches are
// concert pitches. Percussion slots use General MIDI note numbers.
const wind=(label,family,preview,low,high)=>({label,family,preview,low,high,spread:.18,engine:'air',
  defaults:{volume:90,harmonics:36,attack:4,release:220,brightness:50,click:45}});
// Keep fitted instruments in the catalog. Scores only store their IDs.
function captured(id,label){
  const {board:{root,family},profile:{references:{takes}}}=captures[id];
  const {engine,defaults,spread,family:group}=workshopTypes['workshop-'+family];
  return {family:group,engine,defaults,spread,label,capture:true,preview:root,tuning:[],bowed:family==='bow',
    low:root+takes.low.steps,high:root+takes.high.steps};
}
export const ensemble={
  violin:captured('violin','Violin'),
  cello:captured('cello','Cello'),
  kayagum:captured('kayagum','Kayagum Zither'),
  koto:captured('koto','Koto'),
  oud:captured('oud','Oud'),
  irishHarp:captured('irishHarp','Irish Harp'),
  flute:wind('Concert Flute','wind',74,60,96),
  piccolo:captured('piccolo','Piccolo'),
  clarinet:wind('Clarinet','reed',62,50,90),
  oboe:captured('oboe','Oboe'),
  trumpet:captured('trumpet','Trumpet'),
  horn:wind('French Horn','brass',53,35,75),
  trombone:wind('Trombone','brass',50,40,70),
  tuba:captured('tuba','Tuba'),
  drums:{label:'Drum Kit',family:'kit',preview:38,engine:'drums',spread:.4,
    defaults:{volume:90,harmonics:24,attack:0,release:180,brightness:50,click:50}},
};
export const kits={'acoustic-kit':'Studio acoustic',CR78:'Vintage rhythm',LINN:'Digital punch'};
export const beaters={stick:'Wood stick',brush:'Wire brush',mallet:'Felt mallet',rod:'Bundle rods',hand:'Hand',hard:'Hard tip'};
export const dampers={open:'Open',gel:'Gel pad',cloth:'Cloth mute',tape:'Tape',ring:'Damping ring'};
export const pieces=[
  [36,'Kick',0,-.06],[38,'Snare',4,-.15],[42,'Closed hat',9,-.4],
  [46,'Open hat',10,-.4],[44,'Pedal hat',-1,-.4],[37,'Side stick',3,-.15],
  [50,'High tom',7,-.35],[47,'Mid tom',5,.18],[43,'Floor tom',2,.5],
  [49,'Crash',11,-.55],[51,'Ride',8,.48],[53,'Ride bell',6,.48],
  [56,'Cowbell',1,.25],[54,'Tambourine',12,.38],
].map(([midi,label,line,pan])=>({midi,label,line,pan,cross:line>=8||[37,44,53,56].includes(midi)}));
export const pieceFor=midi=>pieces.find(p=>p.midi===midi)??pieces.reduce((p,q)=>Math.abs(p.midi-midi)<=Math.abs(q.midi-midi)?p:q);
export const drumOnLine=line=>pieces.reduce((a,b)=>Math.abs(a.line-line)<=Math.abs(b.line-line)?a:b);
export function makeKit(bank='acoustic-kit'){
  return Object.fromEntries(pieces.map(p=>[p.midi,{bank,beater:p.midi===36?'mallet':'stick',mute:'open',level:85,tune:0,pan:Math.round(p.pan*100)}]));
}
export function validateKit(kit){
  const between=(n,a,b)=>Number.isInteger(n)&&n>=a&&n<=b;
  if(!kit||typeof kit!=='object'||Array.isArray(kit)||Object.keys(kit).length!==pieces.length||pieces.some(({midi})=>{
    const p=kit[midi];
    return !p||typeof p!=='object'||Object.keys(p).length!==(Object.hasOwn(p,'boardId')?7:6)||
      Object.hasOwn(p,'boardId')&&(typeof p.boardId!=='string'||!p.boardId)||
      ![[p.bank,kits],[p.beater,beaters],[p.mute,dampers]].every(([v,set])=>typeof v==='string'&&Object.hasOwn(set,v))||
      !between(p.level,0,100)||!between(p.tune,-12,12)||!between(p.pan,-100,100);
  }))throw Error('Invalid drum equipment');
}

const opts=(label,families,items)=>({label,families:families.split(' '),items:{normal:['Normal','ord.'],...items}});
const air='wind reed brass';
export const ensembleControls={
  pedal:opts('Pedal','struck',{
    sustain:['Sustain','Ped.'],half:['Half pedal','½ Ped.'],flutter:['Flutter pedal','fl. Ped.'],sostenuto:['Sostenuto · catch chord','Sost.'],repedal:['Repedal','re-Ped.'],soft:['Una corda','u.c.'],practice:['Practice rail','felt'],resonant:['Open dampers · resonance','res.'],release:['Damper lift & return','lift']}),
  keyAction:opts('Keyboard gesture','struck',{
    rollUp:['Roll upward','roll ↑'],rollDown:['Roll downward','roll ↓'],octave:['Octave tremolo','8va trem.'],repeat:['Repeated keys','rep.'],cluster:['Palm cluster','cluster'],forearm:['Forearm cluster','arm'],knuckle:['Knuckle glissando','knuck.'],nail:['Nail glissando','nail gl.'],finger:['Finger legato','leg.'],wash:['Pedal wash','wash'],fifth:['Open fifth','5th'],silent:['Silent key · sympathetic','sil.'],white:['White-key glissando','gliss. ♮'],black:['Black-key glissando','gliss. ♯'],chromatic:['Chromatic glissando','gliss.'],descending:['Descending glissando','gliss. ↓'],trill:['Trill','tr'],mordent:['Mordent','mord.'],turn:['Turn','turn']}),
  pianoTouch:opts('Inside piano','struck',{
    pluck:['Finger pluck','pizz.'],nail:['Nail pluck','nail'],pick:['Plectrum','pick'],twist:['Twisted string','twist'],sweep:['String sweep','swp.'],stop:['Finger stop','stop'],stopped:['Muted string pluck','mut. pizz.'],node:['Touch harmonic','harm.'],rub:['Rubbed string','rub'],bow:['Bowed string','arco'],magnet:['Magnetic sustain','mag.'],scrape:['Winding scrape','scr.'],bassTap:['Bass string tap','tap'],board:['Soundboard knock','board'],lid:['Lid tap','lid'],rim:['Rim knock','rim'],bridge:['Bridge strike','bridge'],keybed:['Key bed knock','keys'],hard:['Hard hammer','hard'],gentle:['Soft hammer','soft']}),
  preparation:opts('Preparation','struck',Object.fromEntries(['Felt','Cloth','Rubber','Eraser','Paper','Card','Leather','Tape','Cork','Wood','Plastic','Foil','Screw','Bolt','Nut','Washer','Coin','Chain','Clip','Beads','Tack','Honky-tonk','Water','Glass','Bowl','Ping-pong ball','Toy rods'].map(name=>[name.toLowerCase().replaceAll(' ',''),[name,name.toLowerCase()]]))),
  tonguing:opts('Air & tonguing',air,{
    legato:['Slur · connected','slur'],tongued:['Tongued slur','t.sl.'],portato:['Portato','port.'],doodle:['Doodle tongue','doo-dle'],cut:['Tongue stop','stop'],separate:['Detached','dét.'],hard:['Hard tongue','ta'],soft:['Soft tongue','da'],double:['Double tongue','T K'],triple:['Triple tongue','T T K'],flutter:['Flutter tongue','flz.'],breath:['Breathy tone','air'],swell:['Breath swell','swell'],pulse:['Pulsed air','pulse'],key:['Key / valve clicks','click']}),
  ornament:opts('Ornament & pitch',air,{
    semitrill:['Half-step trill','tr ♭'],trill:['Whole-step trill','tr'],shake:['Wide shake','shake'],vibrato:['Vibrato','vib.'],fast:['Fast vibrato','vib.+'],scoop:['Scoop','scoop'],fall:['Fall off','fall'],doit:['Doit','doit'],bend:['Lip bend','bend'],gliss:['Glissando','gliss.'],turn:['Turn','turn'],grace:['Upper grace note','gr.'],mordent:['Mordent','mord.'],slow:['Slow trill','slow tr'],slideDown:['Downward glissando','gliss. ↓']}),
  fluteTone:opts('Flute fingering','wind',{harmonic:['Overblown octave','harm. 2'],third:['Third partial','harm. 3'],whistle:['Whistle tone','whistle'],jet:['Jet whistle','jet'],bamboo:['Bamboo tone','bamb.'],covered:['Covered embouchure','cov.'],slap:['Tongue ram','ram'],bisbigliando:['Alternate fingering trill','bisb.'],multi:['Split tone','split']}),
  reedTone:opts('Reed & register','reed',{chalumeau:['Dark chalumeau','chal.'],clarion:['Register key · twelfth','12th'],altissimo:['Altissimo color','alt.'],slap:['Slap tongue','slap'],air:['Air through reed','air'],growl:['Growl','growl'],bisbigliando:['Alternate fingering trill','bisb.'],half:['Half-hole shading','½ hole'],multi:['Multiphonic','multi'],squeak:['Reed squeak','sq.']}),
  brassTone:opts('Bell & mute','brass',{straight:['Straight mute','str.'],cup:['Cup mute','cup'],harmon:['Harmon mute','Harm.'],wah:['Plunger wah','wah'],stopped:['Hand-stopped bell','+'],half:['Half valve / covered bell','½'],growl:['Growl','growl'],rip:['Lip rip','rip'],pedal:['Pedal tone','ped.'],brassy:['Cuivré · brassy','cuiv.'],lip:['Lip trill','lip tr'],bells:['Bells up','bells ↑'],bucket:['Bucket mute','bucket'],practice:['Practice mute','prac.'],solo:['Solotone mute','solo'],glide:['Hand glissando','hand gl.'],echo:['Echo horn','echo']}),
  kitStroke:opts('Drum stroke','kit',{ghost:['Ghost note','ghost'],rim:['Rimshot','rim'],flam:['Flam','flam'],drag:['Drag','drag'],roll:['Open roll','roll'],buzz:['Buzz roll','buzz'],choke:['Hand choke','choke'],brush:['Brush sweep','brush'],double:['Double stroke','2×']})
};
export const playableControl=(control,family)=>control.string?family==='plucked':!control.families||control.families.includes(family);
