import assert from 'node:assert/strict';
import test from 'node:test';
import StudioInterface from '../src/core/StudioInterface.js';
import {defaultBoard,families} from '../src/music/workshop.js';
import {wavSource,overview,excerpt} from '../src/audio/clip.js';
import {fitSound} from '../src/audio/fitSound.js';
import {workshopSpectrum} from '../src/audio/workshopSpectrum.js';
import {workshopResponse} from '../src/audio/workshopResponse.js';
import {withTake,takeRoles,maxInstrumentBytes,fittedSteps,registerFor,replaceMain} from '../src/music/references.js';
import {audition,pitchRatio} from '../src/audio/performance.js';
import {captureFrames,reconstruct,sourceDots,detailSignal} from '../src/audio/sourceDetail.js';
import {sourceMix} from '../src/music/workshop.js';
import {validFrames} from '../src/music/spectralFrames.js';
import {Fourier} from '../src/audio/Fourier.js';
import {sequence,Renderer,RATE,voiceSpectrum} from '../src/audio/synthesis.js';

const sin=(hz,t)=>Math.sin(2*Math.PI*hz*t);
const strike=t=>t<0?0:Math.exp(-4*t)*(.065*sin(108,t)+.33*sin(216,t)+.08*sin(324,t)+.04*sin(432,t)+.062*sin(232,t));
const clip=Float32Array.from({length:RATE*3},(_,i)=>strike(i/RATE-.18)+1.3*strike(i/RATE-2.75)+.002*sin(60,i/RATE)+.02);
const recording=fitSound(clip);
const data=(family='pluck')=>({format:'pluck-board-1',board:defaultBoard('Strings',family,45),profile:structuredClone(recording.profile)});
const apiFor=family=>{const api=new StudioInterface();api.newProject();api.applyBoard(data(family));return api;};
const note={type:'note',start:0,duration:'quarter',midi:45,pad:3};
const peak=signal=>signal.reduce((p,v)=>Math.max(p,Math.abs(v)),0);

// A sustained vowel-like series, then a separate quiet, high-frequency hiss.
// A single exponentially decaying spectrum cannot encode the second event.
function syllable() {
  let state=429;
  return Float32Array.from({length:19200},(_,i)=>{
    const t=i/RATE;
    state=(Math.imul(state,1664525)+1013904223)>>>0;
    if(t>.26&&t<.38)return .038*(state/2147483648-1);
    if(t<.02||t>.23)return 0;
    return .32*sin(163,t)+.22*sin(489,t)+.048*sin(2070,t);
  });
}
const rms=x=>Math.sqrt(x.reduce((s,v)=>s+v*v,0)/x.length);

test('Fourier frames retain a quiet late consonant, its timing and the original pitch',()=>{
  const x=syllable(),frames=captureFrames(x);
  assert.ok(validFrames(frames));
  assert.ok(frames.data.length<15000);
  const y=reconstruct(frames);
  assert.equal(y.length,x.length);
  const vowel=y.subarray(2500,9200),peakValue=peak(x);
  const error=rms(vowel.map((v,i)=>v*peakValue-x[2500+i]));
  assert.ok(error<.01);
  assert.ok(rms(y.subarray(13500,17000))>.008);
  assert.ok(rms(y.subarray(11650,11950))<.005);
  const dots=[];
  sourceDots({frames,shift:1,centers:[]},250,(time,hz)=>dots.push([time,hz]));
  assert.ok(dots.some(([t,hz])=>t>.28&&hz>4000));
  assert.ok(validFrames(recording.profile.frames));
  assert.ok(recording.profile.frames.data.length<80000);
});

test('hollow hits sustain the consonant on different keys while the model-only switch restores old playback',()=>{
  const d=data('hollow');
  d.profile=fitSound(syllable(),0).profile;
  d.board.keepTuning=true;
  assert.equal(sourceMix(d.profile,d.board),78);
  function render(d,midi){
    const api=new StudioInterface();api.newProject();
    api.applyBoard(d);api.setTone('humanize',0);
    api.place({...note,midi});
    const plan=sequence(api.getSnapshot());
    const y=new Renderer(plan).render(0,19200)[0];
    const seek=new Renderer(plan).render(13300,1800)[0];
    assert.ok(peak(seek.map((v,i)=>v-y[i+13300]))<1e-6);
    return y;
  }
  const base=render(d,45),up=render(d,57);
  for(const y of [base,up])assert.ok(rms(y.subarray(13500,16500))>.0005);
  assert.ok(rms(base.subarray(3000,8800).map((v,i)=>v-up[i+3000]))>.01);
  const zero=render({...d,board:{...d.board,detail:0}},45);
  const old=structuredClone(d);delete old.profile.frames;
  assert.deepEqual(render(old,45),zero);
  // A ringing bass mode may still be loud. Compare the broadband tail
  // above 4 kHz, where the noisy consonant is distinct from that decay.
  const treble=y=>{
    const f=new Fourier(2048);f.analyze(y,13800);
    return rms(f.re.subarray(175,920));
  };
  assert.ok(treble(base)>treble(zero)*3);
});

test('reject corrupt, excessive and incomplete spectral data before changing the song',()=>{
  const api=apiFor('hollow'),before=api.save();
  for(const patch of [{data:''},{levels:'AA=='},{samples:144001},{version:2},{data:'//8='},
    {data:before.profiles[0].frames.data.slice(0,-4)},{samples:0},{raw:[]}]) {
    const copy=structuredClone(before);
    Object.assign(copy.profiles[0].frames,patch);
    assert.throws(()=>api.open(copy),/Invalid Fourier/);
    assert.deepEqual(api.save(),before);
  }
  const d=data();d.board.detail=101;
  assert.throws(()=>api.applyBoard(d));assert.deepEqual(api.save(),before);
});

test('inverse FFT reconstructs the window, including a partially padded frame',()=>{
  const f=new Fourier(1024);f.analyze(clip,-20);
  const a=f.inverse();
  assert.ok(a.every((v,i)=>Math.abs(v-(clip[i-20]??0)*f.window[i])<1e-10));
});

test('first pluck sets attack and root despite a louder octave, room noise and a later pluck',()=>{
  const {profile:p,warnings,clean,removed,metrics}=recording;
  assert.equal(p.suggestion,'pluck');
  assert.ok(Math.abs(p.rootHz-108)<1);
  assert.ok(p.attack<.03);
  assert.ok(warnings.includes('Multiple attacks'));
  assert.ok(metrics.learned);
  assert.ok(peak(clean.subarray(1000,6000))<.0017);
  assert.ok(peak(removed)>0&&peak(clean)>.36);
  assert.throws(()=>fitSound(new Float32Array(2000).fill(.2)),/silent/);
  assert.throws(()=>fitSound(new Float32Array(144001)));
  assert.throws(()=>fitSound(new Float32Array(3000).fill(NaN)));
});

test('long stereo PCM uses bounded reads, selectable channels, downmix and resampling',async()=>{
  const rate=8000,frames=185*rate;
  const raw=Buffer.alloc(44+frames*4);
  raw.write('RIFF');raw.writeUInt32LE(raw.length-8,4);raw.write('WAVEfmt ',8);
  raw.writeUInt32LE(16,16);raw.writeUInt16LE(1,20);raw.writeUInt16LE(2,22);
  raw.writeUInt32LE(rate,24);raw.writeUInt32LE(rate*4,28);raw.writeUInt16LE(4,32);
  raw.writeUInt16LE(16,34);raw.write('data',36);raw.writeUInt32LE(frames*4,40);
  for(let i=181*rate;i<frames;i++){
    raw.writeInt16LE(Math.round(15000*sin(440,i/rate)),44+i*4);
    raw.writeInt16LE(Math.round(-15000*sin(440,i/rate)),46+i*4);
  }
  const blob=new Blob([raw]);
  const source=await wavSource({size:blob.size,slice(a,b){assert.ok(b-a<1000000);return blob.slice(a,b);}});
  const info=await overview(source);
  assert.equal(info.channels,2);assert.equal(info.duration,185);assert.ok(info.start>180);
  const left=await excerpt(source,181,3,'left');
  assert.equal(left.length,144000);assert.ok(peak(left)>.42);
  assert.equal(peak(await excerpt(source,181,.07)),0);
  await assert.rejects(excerpt(source,181,3.01));
  await assert.rejects(excerpt(source,999,.3));
  await assert.rejects(wavSource(blob.slice(0,300)));
});

test('an octave changes string modes, preserves body peaks and respects root reassignment',()=>{
  const track=apiFor('pluck').getSnapshot().track;
  const a=workshopSpectrum(track,45,.85),b=workshopSpectrum(track,57,.85);
  const i=a.findIndex(t=>t.fixed),j=a.findIndex(t=>!t.fixed&&!t.click);
  assert.ok(i>=0&&j>=0);
  assert.equal(a[i].hz,b[i].hz);assert.equal(a[j].hz*2,b[j].hz);
  track.board.root=57;
  assert.equal(workshopSpectrum(track,57,.85)[j].hz,a[j].hz);
  track.board.keepTuning=true;
  assert.ok(Math.abs(workshopSpectrum(track,57,.85)[j].hz-track.profile.modes[j][0])<1e-6);
  track.board.unpitched=true;
  assert.equal(workshopSpectrum(track,42,.85)[j].hz,workshopSpectrum(track,66,.85)[j].hz);
});

test('each family renders finite audio and identical seeded notes after reopening',()=>{
  const prints=new Set();
  for(const family of Object.keys(families)){
    const api=apiFor(family);api.place(note);
    const reopened=new StudioInterface();reopened.open(JSON.parse(JSON.stringify(api.save())));
    const play=a=>new Renderer(sequence(a.getSnapshot())).render(0,16000)[0];
    const audio=play(api);
    assert.ok(audio.every(Number.isFinite)&&peak(audio)>.0001&&peak(audio)<=1,family);
    assert.deepEqual(play(reopened),audio);
    prints.add(peak(audio));
  }
  assert.equal(prints.size,Object.keys(families).length);
});

test('validated workshop records are undoable, isolated from drafts and pruned with their staff',()=>{
  const api=new StudioInterface();api.newProject();
  const d=data();const id=api.applyBoard(d,true);
  d.board.name='Edited';assert.equal(api.getSnapshot().track.board.name,'Strings');
  api.undo();assert.equal(api.save().boards,undefined);
  api.redo();api.place(note);
  const stored=api.save();
  assert.equal(stored.profiles.length,1);assert.equal(stored.tracks[1].profile,undefined);
  for(const corrupt of [s=>s.profiles[0].modes[0][1]=9,s=>s.boards[0].pads[2].velocity=-1,
    s=>s.boards[0].profileId='missing',s=>s.profiles[0].schemaVersion=2,
    s=>s.events[0].pad=9,s=>s.profiles[0].raw=[123],s=>s.boards[0].id=s.tracks[0].id]){
    const save=structuredClone(stored);corrupt(save);assert.throws(()=>api.open(save));
    assert.deepEqual(api.save(),stored);
  }
  d.board.family='constructor';assert.throws(()=>api.applyBoard(d));
  assert.deepEqual(api.save(),stored);
  api.removeTrack(id);assert.equal(api.save().profiles,undefined);
});

test('two imports share a fit but retain independent pad labels and settings',()=>{
  const api=apiFor('pluck');
  const second=data();
  second.board.pads[3].label='Alternate';
  api.applyBoard(second,true);
  const save=api.save();
  assert.equal(save.profiles.length,1);
  assert.equal(save.boards.length,2);
  const next=new StudioInterface();next.open(save);
  assert.deepEqual(next.getSnapshot().tracks.map(t=>t.board.pads[3].label),['Root','Alternate']);
  next.setTone('instrument','piano');
  assert.equal(next.save().profiles.length,1);
});

test('pad slots survive copy and paste, one-shots cut the previous voice in their choke group',()=>{
  const api=apiFor('pluck');const d=data('chime');d.board.pads[3].choke=1;d.board.pads[3].gate='hit';
  api.applyBoard(d);api.place(note);
  assert.equal(api.copy([api.save().events[0].id]),1);api.paste(960);
  const {notes}=sequence(api.getSnapshot());
  assert.equal(notes.length,2);assert.equal(notes[1].pad,3);
  assert.equal(notes[0].cut,notes[1].start);
  assert.ok(notes[1].gate>2);
});

function example(hz,brightness,decay){
  const signal=Float32Array.from({length:12480},(_,i)=>{
    const t=i/RATE;
    return .33*(sin(hz,t)+brightness*sin(2*hz,t)+.15*sin(319,t))*Math.exp(-decay*t);
  });
  return {rootHz:hz,attack:.004,duration:.26,suggestion:'pluck',pitched:true,
    modes:[[hz,1,decay,0,1],[hz*2,brightness,decay*2,.3,1],[319,.15,9,.2,0]],
    frames:captureFrames(signal),noise:[.2,.5,.9,1,brightness,.4,.2,0,0,0],pulses:[0]};
}
const main=example(220,.48,6);
const examples={low:example(110,.28,4),high:example(440,.77,8),soft:example(220,.08,5),
  hard:example(220,.98,8),mute:example(220,.19,42),repeat:example(220,.65,4.5)};
const interval=role=>({low:-12,high:12})[role]??0;
function multi(family='pluck'){
  let profile=main;
  for(const [role,fit] of Object.entries(examples))profile=withTake(profile,role,fit,interval(role));
  return {format:'pluck-board-1',board:defaultBoard('More takes',family,57),profile:structuredClone(profile)};
}

test('adding, replacing and removing examples keeps the main performance and is one undoable change',()=>{
  const api=new StudioInterface();api.newProject();
  const old={...multi(),profile:structuredClone(main)};
  api.applyBoard(old);
  const before=api.save();
  let draft=api.changeReference(old,'high',examples.high,12);
  const replacement=api.changeReference(draft,'high',example(330,.63,7),7);
  assert.equal(replacement.profile.references.takes.high.steps,7);
  assert.deepEqual(api.changeReference(replacement,'high',null),old);
  assert.deepEqual(api.save(),before);
  api.applyBoard(draft);
  assert.equal(api.save().profiles[0].references.takes.high.steps,12);
  api.undo();assert.deepEqual(api.save(),before);api.redo();
  api.applyBoard(old,true);
  assert.equal(api.save().profiles.length,2);
  api.applyBoard(draft,true);
  draft.profile.references.takes.high.steps=10;
  assert.equal(api.save().profiles.length,2);
  assert.equal(api.getSnapshot().track.profile.references.takes.high.steps,12);
  const file=multi();
  for(const t of Object.values(file.profile.references.takes))t.fit.frames=recording.profile.frames;
  file.profile.frames=recording.profile.frames;
  assert.ok(JSON.stringify(file).length<maxInstrumentBytes);
  api.inspectBoard(JSON.parse(JSON.stringify(file)));
});

test('malformed extra takes cannot replace an existing project or nest more takes',()=>{
  const api=new StudioInterface();api.newProject();api.applyBoard(multi());
  const before=api.save();
  for(const bad of [r=>r.version=2,r=>r.takes.low.steps=1,r=>r.takes.high.steps=0,
    r=>r.takes.soft.steps=-2,r=>r.takes.hard.fit.noise[2]=2,r=>r.takes.mute.fit.frames.levels='',
    r=>r.takes.repeat.fit.references={version:1,takes:{}},r=>r.takes.other=r.takes.soft,
    r=>delete r.takes.soft.fit.frames,r=>r.takes={},r=>r.takes.low.fit.samples=[]]){
    const save=structuredClone(before);
    bad(save.profiles[0].references);
    assert.throws(()=>api.open(save));assert.deepEqual(api.save(),before);
  }
});

test('pitch examples track body and string separately across keys, including Fourier detail',()=>{
  assert.equal(fittedSteps({rootHz:107.6},{rootHz:74.2}),-7);
  const api=new StudioInterface();api.newProject();
  const track=api.inspectBoard(multi());track.humanize=0;
  const model=midi=>workshopResponse(track,midi,.85).modes;
  assert.ok(model(45)[1][1]<model(51)[1][1]&&model(51)[1][1]<model(57)[1][1]);
  assert.ok(model(57)[1][1]<model(63)[1][1]&&model(63)[1][1]<model(69)[1][1]);
  for(const midi of [45,50,57,64,69]){
    const tones=workshopSpectrum(track,midi,.85);
    const body=tones.find(t=>t.mode===3&&!t.click);
    assert.ok(body.fixed&&Math.abs(body.hz-319)<.01);
    assert.ok(Math.abs(tones[0].hz-220*2**((midi-57)/12))<.01);
    const sources=tones.filter(t=>t.detail);
    assert.ok(sources.every(t=>t.detail.pins.includes(319)));
    if(midi===69)assert.equal(sources[0].detail.shift,1);
  }
  track.board.unpitched=true;
  assert.deepEqual(model(45),model(69));
  track.board.unpitched=false;track.board.root=69;
  assert.ok(Math.abs(model(57)[1][1]-.28)<1e-6);
  // Chime tones move, while the common body stays put.
  track.board.family='chime';
  const chime=workshopSpectrum(track,81,.85);
  assert.ok(chime.some(t=>t.fixed&&Math.abs(t.hz-319)<.01));
  assert.ok(chime.some(t=>!t.fixed&&Math.abs(t.hz-440)<.01));
});

test('velocity, muted technique, ramp starts and Humanize drive separate responses',()=>{
  const api=new StudioInterface();api.newProject();const track=api.inspectBoard(multi());
  track.humanize=0;
  const at=(v,playing={},seed=0,ramp)=>workshopResponse(track,57,v,seed,{playing,ramp});
  const normal=at(.85),quiet=at(.3),loud=at(1.1);
  assert.ok(quiet.modes[1][1]<normal.modes[1][1]&&normal.modes[1][1]<loud.modes[1][1]);
  assert.deepEqual(at(.85,{},0,{from:.3}).modes,quiet.modes);
  assert.ok(at(.85,{touch:'chug'}).modes[0][2]>5*normal.modes[0][2]);
  assert.deepEqual(at(.85,{},1),at(.85,{},-1));
  track.humanize=80;
  assert.notDeepEqual(at(.85,{},1).modes,at(.85,{},-1).modes);
  assert.deepEqual(at(.85,{},.61).modes,at(.85,{},.61).modes);
  const v=audition(track,[57],{touch:'dead'}).notes[0];
  const muted=voiceSpectrum(v).find(t=>t.detail);
  assert.equal(muted.detail.frames,track.profile.references.takes.mute.fit.frames);
  assert.ok(muted.detail.pressure.dead);
});

test('each A/B preview audibly changes the requested example without touching the project',()=>{
  const previews=[];
  const player={update(){},stop(){},stopPreview(){},preview(notes,track,playing,pad,take){
    const plan=audition(track,notes,playing,.36,take,pad);
    previews.push(new Renderer(plan).render(0,9600)[0]);
  }};
  const api=new StudioInterface({player});api.newProject();const before=api.save();
  for(const role of Object.keys(takeRoles)){
    const d=multi();
    api.compareReference(d,role,true);api.compareReference(d,role,false);
    const [a,b]=previews.splice(0);
    assert.ok(a.every(Number.isFinite)&&b.every(Number.isFinite));
    assert.ok(rms(a.map((v,i)=>v-b[i]))>.0001,role);
  }
  assert.deepEqual(api.save(),before);
});

test('new profiles survive saving and random seeks for every existing Workshop family',()=>{
  for(const family of Object.keys(families)){
    const api=new StudioInterface();api.newProject();api.applyBoard(multi(family));
    api.place({...note,midi:62,expression:{dynamic:'mf'}});
    const again=new StudioInterface();again.open(JSON.parse(JSON.stringify(api.save())));
    const full=new Renderer(sequence(api.getSnapshot())).render(0,8200)[0];
    const seek=new Renderer(sequence(again.getSnapshot())).render(6000,2200)[0];
    assert.ok(full.every(Number.isFinite)&&peak(full)>.0001,family);
    assert.ok(peak(seek.map((v,i)=>v-full[6000+i]))<1e-6,family);
  }
});

test('register examples can be close together or uncertain without requiring pitch input',()=>{
  const api=new StudioInterface();api.newProject();
  const base={...multi(),profile:main};
  const low=api.changeReference(base,'low',example(196,.15,5));
  const both=api.changeReference(low,'high',example(247,.85,7));
  const track=api.inspectBoard(both);
  const takes=track.profile.references.takes;
  assert.equal(takes.low.steps,-2);assert.equal(takes.high.steps,2);
  for(const key of [21,45,56,57,58,69,108]){
    const tones=workshopSpectrum(track,key,.85);
    assert.ok(tones.some(t=>!t.fixed&&!t.click&&Math.abs(t.hz-220*2**((key-57)/12))<.1));
  }
  const unclear={...example(220,.14,9),pitched:false};
  assert.equal(registerFor(main,'high',unclear).estimated,true);
  const fallback=api.inspectBoard(api.changeReference(base,'high',unclear));
  assert.ok(fallback.profile.references.takes.high.steps>0);
  assert.ok(Math.abs(workshopSpectrum(fallback,69,.85)[0].hz-440)<.01);
  assert.ok(workshopResponse(fallback,69,.85).modes[1][1]<.2);
  const reversed=api.inspectBoard(api.changeReference(base,'high',example(196,.2,7)));
  assert.ok(Math.abs(workshopSpectrum(reversed,69,.85)[0].hz-440)<.01);
  const remap=replaceMain(withTake(both.profile,'high',examples.high,7),example(233,.48,6));
  assert.equal(remap.references.takes.low.steps,-3);
  assert.equal(remap.references.takes.high.steps,7);
  assert.equal(takes.low.steps,-2);
});

test('a single recording plays held notes with or without Fourier detail, including legacy fits',()=>{
  const api=new StudioInterface();api.newProject();
  for(const mode of ['old','detail','model']){
    const d={...multi(),profile:structuredClone(main)};
    d.board.detail=mode==='model'?0:100;
    if(mode==='old'){delete d.profile.frames;delete d.board.detail;}
    const track=api.inspectBoard(d);track.humanize=0;
    const score=audition(track,[57],{},7);
    const held=new Renderer(score).render(6*RATE,2400)[0];
    assert.ok(held.every(Number.isFinite)&&rms(held)>.0002,mode);
    const natural=audition(track,[57],{sourceLength:true},7);
    assert.ok(!voiceSpectrum(natural.notes[0]).some(t=>t.ring));
    assert.ok(rms(new Renderer(natural).render(6*RATE,2400)[0])<.00001);
    assert.deepEqual(track.profile.modes,main.modes);
  }
});

test('paired custom plucks vary attack and decay by interval only with Humanize enabled',()=>{
  const api=new StudioInterface();api.newProject();
  const track=api.inspectBoard(multi());track.humanize=30;
  const pair=()=>audition(track,[65,57],{},1.8);
  const [low,high]=pair().notes;
  assert.equal(low.pluck.upper,0);assert.ok(high.pluck.upper>0);
  assert.equal(voiceSpectrum(high).find(t=>t.detail).pluck.upper,high.pluck.upper);
  assert.equal(audition(track,[65],{},2).notes[0].pluck.upper,0);
  track.humanize=0;
  assert.ok(pair().notes.every(n=>!n.pluck));
});

test('written custom auditions use the score tempo, rhythm, grace and pad',()=>{
  const calls=[];
  const player={update(){},stop(){},stopPreview(){},preview(...args){calls.push(args);}};
  const api=new StudioInterface({player});api.newProject(false,{bpm:120});api.applyBoard(multi());
  api.place({...note,duration:'16th',grace:2});
  api.place({...note,start:960,duration:'half',dots:1});
  for(const e of api.getSnapshot().events)api.previewNote(e);
  assert.deepEqual(calls.map(c=>c[5]),[.125,1.5]);
  assert.equal(calls[0][3],3);
  assert.equal(calls[0][2].grace,2);
});

test('pitch gestures move the dominant reconstructed string, including at unity tuning',()=>{
  const api=new StudioInterface();api.newProject();
  const d={...multi(),profile:structuredClone(main)};d.board.detail=99;d.board.keepTuning=true;
  const track=api.inspectBoard(d);track.humanize=0;
  const freq=(signal,time)=>{
    const f=new Fourier(4096);f.analyze(signal,Math.round(time*RATE)-2048);
    let j=10;
    for(let i=11;i<28;i++)if(f.magnitude(i)>f.magnitude(j))j=i;
    const [a,b,c]=[j-1,j,j+1].map(k=>Math.log(f.magnitude(k)));
    return (j+.5*(a-c)/(a-2*b+c))*RATE/4096;
  };
  for(const [motion,hz] of [['bendDown',196],['normal',220],['bendUp',247],['slideDown',196],['bendReturn',220]]){
    const gesture=audition(track,[57],{motion,interval:'2'},.23);
    const detail=voiceSpectrum(gesture.notes[0]).find(t=>t.detail).detail;
    const sound=detailSignal(detail);
    assert.ok(Math.abs(freq(sound,.195)-hz)<5,motion+' '+freq(sound,.195));
    if(motion==='bendReturn')assert.ok(freq(sound,.106)>235);
    const full=new Renderer(gesture).render(0,11200)[0];
    assert.ok(Math.abs(freq(full,.195)-hz)<6,motion);
    const seek=new Renderer(gesture).render(8100,1500)[0];
    assert.ok(peak(seek.map((v,i)=>v-full[i+8100]))<1e-6);
  }
});

test('custom vibrato leaves the attack intact and the body in tune while the string moves',()=>{
  const api=new StudioInterface();api.newProject();
  const fit=example(220,.2,1.2);
  fit.duration=1.2;
  const signal=Float32Array.from({length:RATE*fit.duration},(_,i)=>{
    const t=i/RATE;
    return (.32*sin(220,t)+.24*sin(319,t)+.12*sin(880,t))*Math.exp(-1.2*t);
  });
  fit.frames=captureFrames(signal);
  const d={...multi(),profile:fit};d.board.detail=99;d.board.keepTuning=true;
  const track=api.inspectBoard(d);track.humanize=0;
  const listen=motion=>{
    const plan=audition(track,[57],{motion},1.2);
    const tone=voiceSpectrum(plan.notes[0]).find(t=>t.detail);
    return detailSignal(tone.detail);
  };
  const dry=listen('normal'),gentle=listen('vibrato'),wide=listen('wide');
  assert.deepEqual(gentle.subarray(0,3800),dry.subarray(0,3800));
  assert.deepEqual(wide.subarray(0,3000),dry.subarray(0,3000));
  assert.deepEqual(dry,listen('normal'));
  assert.deepEqual(gentle,listen('vibrato'));
  const fft=new Fourier(4096);
  function scan(sound,hz){
    const pitch=[],amp=[];
    for(let j=RATE*.3;j<RATE*.94;j+=960){
      fft.analyze(sound,j-2048);
      let k=Math.round(hz*4096/RATE);
      while(fft.magnitude(k+1)>fft.magnitude(k))k++;
      while(fft.magnitude(k-1)>fft.magnitude(k))k--;
      const [a,b,c]=[k-1,k,k+1].map(x=>Math.log(fft.magnitude(x)));
      const measured=(k+.5*(a-c)/(a-2*b+c))*RATE/4096;
      pitch.push(1200*Math.log2(measured/hz));
      amp.push(Math.exp(b+1.2*j/RATE));
    }
    return {range:Math.max(...pitch)-Math.min(...pitch),swing:Math.max(...amp)/Math.min(...amp)};
  }
  const body=scan(gentle,319),fine=scan(gentle,220),shake=scan(wide,220);
  assert.ok(body.range<1&&body.swing>1.05,JSON.stringify(body));
  assert.ok(fine.range>8&&fine.range<18,JSON.stringify(fine));
  assert.ok(shake.range>fine.range*3&&shake.range<70,JSON.stringify(shake));
});

test('strummed vibrato shares a gesture without bending the entire chord in lockstep',()=>{
  const api=new StudioInterface();api.newProject();const d=multi();
  d.board.detail=99;
  const track=api.inspectBoard(d);track.humanize=0;
  const gesture={motion:'vibrato',stroke:'strumUp'};
  const chord=audition(track,[57,60,62],gesture,3);
  const [high,mid,low]=chord.notes;
  const solo=audition(track,[62],gesture,3).notes[0];
  assert.ok(high.vibrato.depth<solo.vibrato.depth);
  assert.ok(low.vibrato.depth<mid.vibrato.depth&&mid.vibrato.depth<high.vibrato.depth);
  assert.equal(pitchRatio(solo,.06),1);
  assert.equal(pitchRatio(solo,3.2),1);
  const full=new Renderer(chord).render(0,3*RATE)[0];
  assert.ok(full.every(Number.isFinite)&&peak(full)<1);
  for(const at of [4117,8801,17487,115090]){
    const seek=new Renderer(chord).render(at,1009)[0];
    assert.ok(peak(seek.map((x,i)=>x-full[at+i]))<1e-6);
  }
  const off=audition(track,[57],gesture,1,1).notes[0].vibrato;
  assert.deepEqual(off,audition(track,[57],gesture,1,2).notes[0].vibrato);
  track.humanize=40;
  const played=id=>audition(track,[57],gesture,1,id).notes[0].vibrato;
  assert.deepEqual(played(1),played(1));
  assert.notDeepEqual(played(1),played(2));
});

test('a grace note can lead a chord, then hammer or pull without replaying the pick attack',()=>{
  const api=new StudioInterface();api.newProject(false,{bpm:120});
  api.applyBoard(multi());api.setTone('humanize',0);
  for(const [motion,target] of [['hammer',59],['pull',55]]){
    const run=audition(api.getSnapshot().track,[57],{grace:-3,motion,interval:'2'},1);
    assert.deepEqual(run.notes.map(v=>v.midi),[54,57,target]);
    assert.ok(run.notes[0].grace&&run.notes[0].start===0);
    for(const v of run.notes.slice(1)){
      assert.ok(v.linked);
      const parts=voiceSpectrum(v).filter(t=>t.detail);
      assert.ok(parts.length>0&&parts.every(t=>t.detail.skip>0));
    }
    assert.ok(Math.abs(run.notes.at(-1).start+run.notes.at(-1).gate-1)<1e-7);
  }
  api.place({...note,start:960,midi:57,grace:-3});
  api.place({...note,start:960,midi:45});
  const notes=sequence(api.getSnapshot()).notes;
  assert.equal(notes[0].midi,54);
  assert.ok(notes[0].start<.46);
  assert.equal(notes[1].start,.5);
  assert.equal(notes[2].start+notes[2].gate,1);
});

test('new pads follow the written duration. One shot remains an explicit override',()=>{
  const api=new StudioInterface();api.newProject();
  const d=multi();
  assert.ok(d.board.pads.every(p=>p.gate==='hold'));
  d.board.pads[0].gate='hit';
  api.applyBoard(d);api.setTone('humanize',0);
  api.place({...note,pad:1,duration:'64th'});
  api.place({...note,pad:0,duration:'64th',start:960});
  api.place({...note,pad:2,duration:'breve',start:1920});
  const [short,hit,long]=sequence(api.getSnapshot()).notes;
  assert.ok(short.gate<.05&&short.release<.025&&short.follow);
  assert.ok(hit.gate>=main.duration&&!hit.follow);
  assert.ok(long.gate>3&&long.follow);
});

test('short contacts release quickly and long notes ring past the recording on every family',()=>{
  const api=new StudioInterface();api.newProject();
  for(const family of Object.keys(families)){
    const d=multi(family);
    d.board.detail=99;
    const track=api.inspectBoard(d);track.humanize=0;
    const short=audition(track,[57],{},.03);
    const x=new Renderer(short).render(0,6000)[0];
    assert.ok(peak(x)>.001&&peak(x.subarray(2800))===0,family);
    const long=audition(track,[57],{},4.2);
    const tones=voiceSpectrum(long.notes[0]);
    if(families[family].engine==='air')assert.ok(tones.some(t=>t.contour&&t.decay===0),family);
    else if(family==='bow')assert.ok(tones.some(t=>t.draw&&t.decay===0),family);
    else assert.ok(tones.some(t=>t.ring&&!t.ring.fade),family);
    const end=Math.ceil(long.length*RATE);
    const y=new Renderer(long).render(0,end+4800)[0];
    assert.ok(y.every(Number.isFinite)&&peak(y)<1,family);
    assert.ok(rms(y.subarray(4*RATE,4.1*RATE))>.0002,family);
    assert.equal(peak(y.subarray(end+1)),0);
    for(const pos of [2341,181189]){
      const seek=new Renderer(long).render(pos,1731)[0];
      assert.ok(peak(seek.map((v,i)=>v-y[i+pos]))<1e-6,family);
    }
    const held=audition(track,[57],{},120);
    assert.equal(voiceSpectrum(held.notes[0]).length,tones.length);
    assert.ok(rms(new Renderer(held).render(119*RATE,1920)[0])>.0001,family);
  }
});

test('mute stops stay short, and sustained playing keeps a single contact and repeatable variation',()=>{
  const api=new StudioInterface();api.newProject();const d=multi();d.board.detail=99;
  const track=api.inspectBoard(d);
  const pluck=(take,playing={})=>audition(track,[57],playing,5,take);
  const stop=pluck(0,{touch:'chug'});
  assert.ok(stop.notes[0].gate<.2);
  assert.ok(!voiceSpectrum(stop.notes[0]).some(t=>t.ring));
  const one=pluck(0),two=pluck(1);
  const play=p=>new Renderer(p).render(3*RATE,3000)[0];
  assert.deepEqual(play(one),play(pluck(0)));
  assert.notDeepEqual(play(one),play(two));
  track.humanize=0;
  assert.deepEqual(play(pluck(0)),play(pluck(1)));
  const a=voiceSpectrum(pluck(0).notes[0]);
  assert.ok(a.filter(t=>t.click).every(t=>t.offset<.1));
  assert.ok(a.every(t=>!t.detail||t.detail.frames.samples<.3*RATE));
});
