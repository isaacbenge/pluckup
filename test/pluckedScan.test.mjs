import test from 'node:test';
import assert from 'node:assert/strict';
import StudioInterface from '../src/core/StudioInterface.js';
import {builtins,frequency} from '../src/music/definitions.js';
import {detectedNote,mappedNotes,withTake,maxInstrumentBytes} from '../src/music/references.js';
import {defaultBoard} from '../src/music/workshop.js';
import {decodedSource} from '../src/audio/clip.js';
import {fitSound} from '../src/audio/fitSound.js';
import {scanPlucks} from '../src/audio/scanPlucks.js';
import {audition} from '../src/audio/performance.js';
import {workshopResponse} from '../src/audio/workshopResponse.js';
import {voiceSpectrum,Renderer,RATE,component} from '../src/audio/synthesis.js';
import {reconstruct} from '../src/audio/sourceDetail.js';
import {Fourier} from '../src/audio/Fourier.js';

function studio(){
  const api=new StudioInterface();api.newProject();
  return api;
}
const play=(track,midi,gate=.45,playing={})=>audition(track,[midi],playing,gate);
const render=(plan,n=15800,from=0)=>new Renderer(plan).render(from,n)[0];
const sin=(hz,t)=>Math.sin(2*Math.PI*hz*t);
function strike(midi,seconds=.8,loss=4){
  const f=frequency(midi);
  return Float32Array.from({length:Math.round(RATE*seconds)},(_,i)=>{
    const t=i/RATE;
    return Math.exp(-loss*t)*(.042*sin(f,t)+.15*sin(2*f,t)+.09*sin(3*f,t)+.3*sin(5*f,t)+.065*sin(6*f,t));
  });
}
const rms=a=>Math.sqrt(a.reduce((s,x)=>s+x*x,0)/a.length);

test('scan maps a first-frame strike, missing fundamental and two widely spaced inputs without a middle take',async()=>{
  const audio=new Float32Array(4*RATE);
  audio.set(strike(41));audio.set(strike(69),2*RATE);
  const {notes}=await scanPlucks(decodedSource([audio]));
  assert.deepEqual(notes.map(n=>n.midi),[41,69]);
  const api=studio(),data=api.buildPlucks('Two plucks',notes);
  assert.deepEqual(Object.keys(data.profile.references.takes),['high']);
  const track=api.inspectBoard(data);
  const at=midi=>workshopResponse(track,midi,.85).sources;
  assert.equal(at(41).length,1);assert.equal(at(69).length,1);
  assert.deepEqual(at(55).map(s=>s.weight),[.5,.5]);
  const layers=voiceSpectrum(play(track,55).notes[0]).filter(t=>t.detail);
  assert.ok(layers.every(t=>t.detail.voicing?.gains.some(v=>v!==1)));
  assert.throws(()=>api.buildPlucks('Empty',[]));
  assert.throws(()=>api.buildPlucks('Collision',[notes[0],notes[0]]));
  assert.deepEqual((await scanPlucks(decodedSource([new Float32Array(RATE)]))).notes,[]);
});

test('one time-aligned pick crosses into two measured bodies by 100 ms and survives seeking',()=>{
  const api=studio(),track=api.inspectBoard(api.presetBoard('kayagum'));
  track.humanize=0;
  const plan=play(track,61);
  const detail=v=>voiceSpectrum(v).filter(t=>t.detail);
  const layers=detail(plan.notes[0]);
  assert.equal(layers.length,2);
  assert.equal(layers.filter(t=>component(t,.015,.45)>0).length,1);
  for(const t of layers){
    assert.ok(t.detail.contactAt>0&&t.detail.contactAt<.045*RATE);
    assert.ok(component(t,.055,.45)>0);
    assert.equal(component(t,.1,.45),component({...t,contactGain:undefined},.1,.45));
  }
  assert.ok(detail(play(track,59).notes[0]).every(t=>t.contactGain===undefined));
  assert.ok(detail({...plan.notes[0],linked:true}).every(t=>t.contactGain===undefined));
  const all=render(plan,8400);
  assert.ok(render(plan,3100,1801).every((v,i)=>Math.abs(v-all[1801+i])<1e-6));
});

function ringing(notes){
  const x=new Float32Array(2*RATE);
  for(const [key,start,gain] of notes){
    for(let i=Math.round(start*RATE);i<x.length;i++){
      const t=i/RATE-start,f=frequency(key);
      x[i]+=gain*.35*Math.min(1,t*900)*Math.exp(-1.3*t)*(sin(f,t)+.43*sin(f*2,t)+.17*sin(f*3,t));
    }
  }
  return scanPlucks(decodedSource([x]),{cleanup:0});
}

function partial(x,midi){
  let a=0,b=0;
  for(let i=1100;i<8000;i++){
    const phase=i*frequency(midi)*2*Math.PI/RATE;
    a+=x[i]*Math.sin(phase);b+=x[i]*Math.cos(phase);
  }
  return Math.hypot(a,b)/3450;
}

test('a quiet new string is recovered under a louder open string, without inventing extra strikes',async()=>{
  const clean=await ringing([[45,.1,1]]);
  assert.equal(clean.attacks,1);
  assert.ok(!clean.notes[0].fit.capture.separated);
  const {notes,attacks}=await ringing([[45,.1,1],[52,.6,.17]]);
  assert.equal(attacks,2);
  assert.deepEqual(notes.map(n=>n.midi),[45,52]);
  const second=notes[1];
  assert.equal(second.fit.capture.separated,true);
  assert.ok(second.fit.strikeLevel<900);
  const x=reconstruct(second.fit.frames);
  assert.ok(partial(x,52)>.3&&partial(x,45)<.04);
  const api=studio(),data=api.buildPlucks('Overlap',notes);
  api.applyBoard(data);
  const copy=studio();copy.open(api.save());
  assert.equal(copy.getSnapshot().track.profile.references.takes.high.fit.capture.separated,true);
});

test('an octave can recover its shared fundamental, and a file starting at the first pick retains that attack',async()=>{
  const {notes}=await ringing([[52,.1,1],[64,.49,.28]]);
  assert.deepEqual(notes.map(n=>n.midi),[52,64]);
  const api=studio(),draft=api.buildPlucks('Octaves',notes);
  const guide=api.recordingGuide(draft);
  assert.ok(guide.rows.some(r=>r.midi===64&&r.attack==='Separated'&&r.release==='Estimated'));
  const invalid=structuredClone(draft);
  invalid.profile.references.takes.high.fit.capture.separated='true';
  assert.throws(()=>api.applyBoard(invalid),/recording measurements/);
  const x=reconstruct(notes[1].fit.frames);
  assert.ok(partial(x,64)>.3&&partial(x,52)<.05);
  const run=await ringing([[45,0,1],[52,.5,.17]]);
  assert.deepEqual(run.notes.map(n=>n.midi),[45,52]);
  assert.ok(rms(reconstruct(run.notes[0].fit.frames).slice(0,480))>.1);
});

test('recover D2 under a louder transient and a dominant octave',()=>{
  const sound=strike(38,1.7,1);
  for(let i=0;i<sound.length;i++){
    const t=i/RATE;
    sound[i]+=.18*sin(146.8,t)*Math.exp(-t)+.48*Math.exp(-25*t)*(sin(1143,t)+sin(903,t)+sin(1062,t));
  }
  const {profile}=fitSound(sound,0,true);
  assert.equal(detectedNote(profile),38);
  assert.ok(profile.pitched);
});

test('scanning a long decay keeps the measured level after three seconds without storing extra audio frames',async()=>{
  const api=studio();
  const {notes}=await scanPlucks(decodedSource([strike(45,6.25,.45)]));
  const data=api.buildPlucks('Natural decay',notes);
  assert.ok(data.profile.ringOut.levels.length>=10&&data.profile.frames.samples<=3*RATE);
  const track=api.inspectBoard(data);track.humanize=0;
  const plan=play(track,45,6),audio=render(plan,6*RATE);
  assert.ok(audio.every(Number.isFinite));
  const energy=t=>rms(audio.slice(t*RATE,t*RATE+7200));
  assert.ok(Math.abs(20*Math.log10(energy(5)/energy(1))+15.63)<2);
  assert.ok(render(plan,4096,4*RATE).every((x,i)=>Math.abs(x-audio[4*RATE+i])<1e-6));
  const natural=play(track,45,6,{sourceLength:true});
  assert.ok(rms(render(natural,4096,5*RATE))>.0001);
  data.profile.ringOut.levels[0]=-5;
  assert.throws(()=>api.applyBoard(data),/decay/);
});

test('quick plucks can be separated into playable keys with estimated tails',async()=>{
  const audio=new Float32Array(2*RATE);
  for(const [i,n] of [64,67,71,76].entries())audio.set(strike(n,.15,6),Math.round(RATE*(.1+i*.16)));
  const {notes}=await scanPlucks(decodedSource([audio]));
  assert.deepEqual(notes.map(n=>n.midi),[64,67,71,76]);
  assert.ok(notes.some(n=>n.mixed&&n.fit.duration>n.length));
  assert.ok(notes.every(n=>!n.fit.capture.separated),'A gap between stopped strings must bypass subtraction');
});

test('pitch map uses adjacent notes, survives touch edits, and rejects nested or colliding keys before commit',()=>{
  const api=studio(),data=api.presetBoard('kayagum');
  const p=data.profile,track=api.inspectBoard(data);
  assert.equal(api.checkRange(data,59).exact,true);
  assert.equal(api.checkRange(data,60).exact,false);
  assert.deepEqual(workshopResponse(track,60,.85).sources.map(s=>detectedNote(s.fit)).sort(),[59,64]);
  assert.equal(workshopResponse(track,59,.85).sources.length,1);
  const keys=p.references.keys;
  assert.deepEqual(withTake(p,'soft',keys[0].fit).references.keys,keys);
  const fewer=api.removeMappedNote(data,keys[0].steps);
  assert.equal(fewer.profile.references.keys.length,keys.length-1);
  api.applyBoard(data);
  const before=api.save();
  const next=studio();next.open(JSON.parse(JSON.stringify(before)));
  assert.equal(mappedNotes(next.getSnapshot().track.profile).length,13);
  for(const bad of [0,keys[0].steps,88,2.1]){
    const x=structuredClone(data);x.profile.references.keys[1].steps=bad;
    assert.throws(()=>api.applyBoard(x));
  }
  const nested=structuredClone(data);
  nested.profile.references.keys[0].fit.references={version:1,takes:{}};
  assert.throws(()=>api.applyBoard(nested));
  assert.deepEqual(api.save(),before);
});

test('string presets and editable copies agree on low, middle and high keys, save by id and respond to techniques',()=>{
  const api=studio();
  for(const [id,n] of Object.entries({kayagum:13,koto:8,oud:10,irishHarp:22})){
    const {low,high,preview}=builtins[id];api.addTrack(id);
    const track=api.getSnapshot().track;
    assert.ok(!track.profile&&!track.board);
    const data=api.presetBoard(id),copy=api.inspectBoard(data);
    assert.equal(mappedNotes(data.profile).length,n);
    assert.ok(JSON.stringify(data).length<maxInstrumentBytes);
    for(const midi of [low,preview,high]){
      const a=render(play(track,midi)),b=render(play(copy,midi));
      assert.ok(a.every((v,i)=>Number.isFinite(v)&&v===b[i])&&rms(a)>.001,id+' '+midi);
      assert.ok(rms(render(play(track,midi,.45,{touch:'dead'})))<rms(a));
    }
    api.setTone('volume',68);api.applyBoard(data);
    assert.equal(api.getSnapshot().track.patch.volume,68);api.undo();
  }
  assert.ok(!JSON.stringify(api.save()).includes('"frames"'));
  const reopened=studio();reopened.open(api.save());
  assert.equal(reopened.getSnapshot().track.instrument,'irishHarp');
});

test('bright mallet and scratch recordings transpose their actual strike, with explicit fixed pitch opt-in',()=>{
  const api=studio(),fft=new Fourier(4096);
  const samples=Float32Array.from({length:24000},(_,i)=>.5*Math.exp(-24*i/RATE)*sin(1816,i/RATE));
  const {profile}=fitSound(samples);
  const root=detectedNote(profile);
  for(const family of ['hollow','scratch']){
    const board={...defaultBoard('Woodblock',family,root),detail:100,keepTuning:true};
    const track=api.inspectBoard({format:'pluck-board-1',profile,board});
    const measure=step=>{
      const plan=play(track,root+step,.4,{sourceLength:true});
      const layers=voiceSpectrum(plan.notes[0]);
      assert.ok(layers.every(t=>t.detail||t.gain===0));
      fft.analyze(render(plan),0);
      let peak=1;for(let i=2;i<700;i++)if(fft.magnitude(i)>fft.magnitude(peak))peak=i;
      return peak*RATE/fft.size;
    };
    for(const steps of [-12,0,12])assert.ok(Math.abs(measure(steps)-1816*2**(steps/12))<19);
    track.board.unpitched=true;
    assert.equal(measure(-12),measure(12));
  }
});
