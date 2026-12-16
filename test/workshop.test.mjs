import assert from 'node:assert/strict';
import test from 'node:test';
import StudioInterface from '../src/core/StudioInterface.js';
import {defaultBoard,families} from '../src/music/workshop.js';
import {wavSource,overview,excerpt} from '../src/audio/clip.js';
import {fitSound} from '../src/audio/fitSound.js';
import {workshopSpectrum} from '../src/audio/workshopSpectrum.js';
import {captureFrames,reconstruct,sourceDots} from '../src/audio/sourceDetail.js';
import {sourceMix} from '../src/music/workshop.js';
import {validFrames} from '../src/music/spectralFrames.js';
import {Fourier} from '../src/audio/Fourier.js';
import {sequence,Renderer,RATE} from '../src/audio/synthesis.js';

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
  const api=apiFor('pluck');const d=data('chime');d.board.pads[3].choke=1;
  api.applyBoard(d);api.place(note);
  assert.equal(api.copy([api.save().events[0].id]),1);api.paste(960);
  const {notes}=sequence(api.getSnapshot());
  assert.equal(notes.length,2);assert.equal(notes[1].pad,3);
  assert.equal(notes[0].cut,notes[1].start);
  assert.ok(notes[1].gate>2);
});
