import assert from 'node:assert/strict';
import test from 'node:test';
import StudioInterface from '../src/core/StudioInterface.js';
import {builtins} from '../src/music/definitions.js';
import {defaultBoard} from '../src/music/workshop.js';
import {withTake} from '../src/music/references.js';
import {soundCheck} from '../src/audio/soundCheck.js';
import {workshopSpectrum} from '../src/audio/workshopSpectrum.js';
import {fitSound} from '../src/audio/fitSound.js';
import {Loudness} from '../src/audio/Loudness.js';
import {audition} from '../src/audio/performance.js';
import {Renderer,voiceSpectrum,RATE} from '../src/audio/synthesis.js';

const listen=(track,midi,playing={})=>audition(track,[midi],playing,.42);
const render=plan=>new Renderer(plan).render(0,24500)[0];

test('Four Breaths presets match the portable instruments, keep scores small and allow independent edits',()=>{
  const api=new StudioInterface();api.newProject();
  for(const id of ['oboe','piccolo','trumpet','tuba']){
    const {low,high,preview,family}=builtins[id];
    api.addTrack(id);
    const track=api.getSnapshot().track;
    assert.equal(track.instrument,id);
    const data=api.presetBoard(id),copy=api.inspectBoard(data);
    assert.equal(family,copy.board.family);
    assert.equal(preview,copy.board.root);
    assert.ok(!track.profile&&!track.board);
    for(const midi of [low,preview,high]){
      const playing={dynamic:midi===low?'p':'f',tonguing:'hard'};
      const a=render(listen(track,midi,playing)),b=render(listen(copy,midi,playing));
      assert.ok(a.some(x=>Math.abs(x)>.0001));
      assert.ok(a.every((x,i)=>Number.isFinite(x)&&x===b[i]),id+' portable sound at '+midi);
    }
    const tones=p=>voiceSpectrum(listen(track,preview,p).notes[0]);
    const change={wind:{fluteTone:'harmonic'},reed:{reedTone:'clarion'},brass:{brassTone:'pedal'}}[family];
    assert.notEqual(tones(change)[0].hz,tones({})[0].hz);
    data.board.body=33;
    assert.equal(api.presetBoard(id).board.body,55);
    api.setTone('volume',62);
    api.applyBoard(data);
    assert.equal(api.getSnapshot().track.patch.volume,62);
    api.undo();
    assert.equal(api.getSnapshot().track.instrument,id);
  }
  const save=api.save();
  assert.ok(!save.profiles?.length&&JSON.stringify(save).length<50000);
  const next=new StudioInterface();next.open(save);
  assert.deepEqual(next.save(),save);
});

function take(hz,delay=0){
  return fitSound(Float32Array.from({length:Math.floor(RATE*(delay+.53))},(_,i)=>{
    const t=i/RATE-delay;
    if(t<=0||t>=.52)return 0;
    return .34*Math.min(1,t*100,(.52-t)*100)*Math.exp(-2*t)*(
      Math.sin(hz*2*Math.PI*t)+.38*Math.sin(hz*4*Math.PI*t)+.19*Math.sin(317*2*Math.PI*t));
  }),0);
}
const board=(profile,family='pluck')=>({format:'pluck-board-1',board:defaultBoard('Bench',family,57),profile});

test('resonance support distinguishes repeated, moving, fixed and uncertain examples',()=>{
  const api=new StudioInterface();api.newProject();
  const root=take(220).profile,high=take(330).profile,low=take(165).profile;
  const profile=withTake(withTake(root,'high',high),'low',low);
  const data=board(profile);
  const bands=api.bandEvidence(data);
  const shell=bands.find(b=>Math.abs(b.hz-317)<2),tone=bands.find(b=>Math.abs(b.hz-220)<2);
  assert.deepEqual(shell.fixed.sort(),['high','low']);
  assert.deepEqual(tone.follow.sort(),['high','low']);
  assert.equal(api.checkRange(data,59).edge,64);
  assert.equal(api.checkRange(data,52).exact,true);
  assert.equal(api.checkRange(data,68).side,'high');
  const wrong=board(withTake(root,'low',high));
  assert.ok(api.checkRange(wrong,54).estimated);
  assert.ok(api.bandEvidence(wrong).every(b=>!b.follow.length&&!b.fixed.length));
  assert.ok(api.bandEvidence(board(withTake(root,'repeat',root))).every(b=>!b.also.length));
  assert.ok(api.bandEvidence(api.presetBoard('oboe')).some(b=>b.also.includes('high')));
});

test('per-board tracking moves individual modes, updates the Fourier detail and survives save, undo and validation',()=>{
  const api=new StudioInterface();api.newProject();
  const root=take(220).profile;
  const index=root.modes.findIndex(m=>Math.abs(m[0]-317)<2);
  const tone=root.modes.findIndex(m=>Math.abs(m[0]-220)<2);
  const plain=board(root);
  const fixed=api.trackResonance(plain,tone,'fixed');
  const moving=api.trackResonance(fixed,index,'follow');
  assert.equal(plain.board.tracking,undefined);
  const track=api.inspectBoard(moving);
  const tones=workshopSpectrum(track,69,.85);
  assert.ok(Math.abs(tones.find(t=>t.mode===index+1).hz-634)<3);
  assert.ok(Math.abs(tones.find(t=>t.mode===tone+1).hz-220)<2);
  assert.ok(tones.find(t=>t.detail).detail.pins.some(hz=>Math.abs(hz-220)<2));
  track.board=api.inspectBoard(plain).board;
  assert.ok(Math.abs(workshopSpectrum(track,69,.85).find(t=>t.mode===tone+1).hz-440)<3);
  const multi=board(withTake(root,'high',take(330).profile));
  const atHigh=api.inspectBoard(api.trackResonance(multi,tone,'fixed'));
  assert.ok(Math.abs(workshopSpectrum(atHigh,64,.85).find(t=>t.mode===tone+1).hz-220)<2);
  api.applyBoard(moving);api.applyBoard(plain,true);
  const save=api.save();
  assert.equal(save.profiles.length,1);
  api.undo();assert.deepEqual(api.getSnapshot().track.board.tracking,moving.board.tracking);
  api.redo();api.open(save);assert.deepEqual(api.save(),save);
  for(const bad of [{100:'fixed'},{0:'guess'},{31:'follow'},['fixed'],null]){
    const corrupt=structuredClone(save);corrupt.boards[0].tracking=bad;
    assert.throws(()=>api.open(corrupt),/resonance/);
    assert.deepEqual(api.save(),save);
  }
  assert.throws(()=>api.trackResonance(api.presetBoard('trumpet'),0,'fixed'),/tracking/);
  assert.deepEqual(api.trackResonance(fixed,tone,'auto'),plain);
});

test('sound check compares independent notes, matches levels, leaves the project alone and supports saved fits',async()=>{
  const api=new StudioInterface({workshop:{analyze:soundCheck}});api.newProject();
  const main=take(220,.11),testNote=take(330,.04);
  const data=board(main.profile),before=api.save(),original=structuredClone(data);
  const clips=await api.checkSound(data,testNote,64,main.clean);
  assert.ok(Math.abs(clips.shift.cents)<8);
  assert.ok(Math.abs(clips.model.cents)<12);
  assert.ok(clips.model.distance>=0&&clips.model.distance<=1);
  const levels=Object.values(clips).map(c=>{
    assert.ok(Number.isFinite(c.tail)&&c.rise>=0);
    assert.ok(c.signal.every(x=>Number.isFinite(x)&&Math.abs(x)<=.105));
    const meter=new Loudness();
    meter.add([c.signal,c.signal]);return meter.result().integrated;
  });
  assert.ok(Math.max(...levels)-Math.min(...levels)<.3);
  const imported=await api.checkSound(data,testNote,64);
  assert.ok(Math.abs(imported.shift.cents)<8);
  assert.ok(imported.model.signal.every((v,i)=>v===clips.model.signal[i]));
  assert.throws(()=>api.checkSound(data,testNote,145),/key/);
  assert.deepEqual(data,original);assert.deepEqual(api.save(),before);
  const delayed=take(220,2.1);
  assert.ok((await api.checkSound(board(delayed.profile),testNote,45,delayed.clean)).shift.signal.length>RATE/2);
  const legacy=board({...main.profile});delete legacy.profile.frames;
  assert.deepEqual(Object.keys(await api.checkSound(legacy,testNote,64)),['test','model']);
});

test('ridged scrapes use timed contacts and stay distinct from bells and isolated drops',()=>{
  // Synthetic damped impacts, independent of any user recording.
  const strike=(hz,hits,loss=310,seconds=.65)=>Float32Array.from({length:RATE*seconds},(_,i)=>{
    const t=i/RATE;
    let result=0;
    for(const at of hits){
      const age=t-at/1000;
      if(age>=0)result+=Math.min(1,age*1700)*Math.exp(-age*loss)*.23*Math.sin(2*Math.PI*age*hz);
    }
    return result;
  });
  const hits=[65,86,105,121,136,415,432,448,462];
  const recording=strike(1190,hits);
  const {profile:p,metrics:{stroke}}=fitSound(recording);
  assert.equal(p.suggestion,'scratch');
  assert.equal(stroke.count,2);
  assert.equal(p.ridges.length,hits.length);
  const {profile}=fitSound(recording.slice(Math.round(stroke.start*RATE),Math.round((stroke.start+stroke.length)*RATE)));
  assert.equal(profile.suggestion,'scratch');assert.equal(profile.ridges.length,5);
  const api=new StudioInterface();api.newProject();
  const data=board(profile,'scratch');data.board.detail=0;
  const track=api.inspectBoard(data);
  const plan=audition(track,[57],{},2);
  const tones=voiceSpectrum(plan.notes[0]);
  assert.ok(!tones.some(t=>t.grain));
  assert.ok(tones.some(t=>t.ring?.ridges));
  const whole=new Renderer(plan).render(0,RATE*2)[0];
  assert.ok(whole.every(Number.isFinite));
  assert.ok(whole.subarray(RATE).some(x=>Math.abs(x)>.001));
  const slice=new Renderer(plan).render(51000,2400)[0];
  assert.ok(slice.every((v,i)=>Math.abs(v-whole[i+51000])<1e-6));
  api.applyBoard(data);
  const save=api.save();api.open(save);
  const bad=structuredClone(save);bad.profiles[0].ridges[2][0]=-1;
  assert.throws(()=>api.open(bad),/scrape contacts/);
  assert.deepEqual(api.save(),save);
  for(const tone of [strike(1550,[45],1),strike(970,[52,71,90,109],2),strike(1450,[42,301],230)]){
    const fit=fitSound(tone).profile;
    assert.ok(!fit.ridges);
  }
});
