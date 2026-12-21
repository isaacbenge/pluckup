import assert from 'node:assert/strict';
import test from 'node:test';
import StudioInterface from '../src/core/StudioInterface.js';
import {beatWidthFor,Score} from '../src/ui/Score.js';
import {defaultBoard} from '../src/music/workshop.js';
import {makeKit} from '../src/music/ensemble.js';
import {fitSound} from '../src/audio/fitSound.js';
import {audition} from '../src/audio/performance.js';
import {Renderer,RATE,voiceSpectrum,sequence} from '../src/audio/synthesis.js';
import {detectedNote} from '../src/music/references.js';

const note=(hz,levels)=>Float32Array.from({length:RATE},(_,i)=>{
  const t=i/RATE;
  return .32*Math.min(1,t*17,(1-t)*20)*levels.reduce((s,x,j)=>s+x*Math.sin((j+1)*hz*t*2*Math.PI),0);
});
const example=(family,profile,name=family)=>({format:'pluck-board-1',
  board:defaultBoard(name,family,detectedNote(profile)),profile});
const peak=x=>x.reduce((p,v)=>Math.max(p,Math.abs(v)),0);
const render=(plan,n=30000)=>new Renderer(plan).render(0,n)[0];

test('zoom keeps score input and bar scale synchronized',()=>{
  const sc=new Score();
  sc.first=234;sc.left=80;
  for(const z of [.5,1,1.5,2,4,16]){
    sc.beatWidth=beatWidthFor(z);
    assert.ok(Math.abs(sc.raw(sc.x(3924))-3924)<1e-7);
  }
  assert.equal(beatWidthFor(2),1.5*beatWidthFor(1));
  sc.g=26;sc.hits=[{x:100,y:82,e:'head'}];
  assert.equal(sc.hit(118,82,true),'head');
});

test('sustained body resolves pure high notes and a quiet fundamental below dominant brass overtones',()=>{
  for(const [hz,levels] of [[1568,[1,.03]],[58.27,[.08,.34,1,.41,.23]],[220,[1,.03,.68,.01,.39]]]){
    const {profile}=fitSound(note(hz,levels));
    assert.ok(profile.bore&&Math.abs(1200*Math.log2(profile.rootHz/hz))<5);
    assert.equal(profile.bore.harmonic[4].indexOf(Math.max(...profile.bore.harmonic[4])),levels.indexOf(1));
    if(hz===1568)assert.equal(profile.suggestion,'wind');
  }
});

test('Workshop winds use the recorded harmonics with family controls and deterministic, seekable sustain',()=>{
  const api=new StudioInterface();api.newProject();
  const plain=fitSound(note(440,[1,.07,.02])).profile;
  const bright=fitSound(note(440,[.44,.92,.26,.12])).profile;
  for(const [family,control] of [['wind',{fluteTone:'harmonic'}],['reed',{reedTone:'clarion'}],['brass',{brassTone:'pedal'}]]){
    const track=api.inspectBoard(example(family,bright));track.humanize=0;
    const tones=(t,playing={})=>voiceSpectrum(audition(t,[69],playing,1).notes[0]).filter(t=>!t.cloud&&!t.offset);
    const a=tones(track),b=tones({...track,profile:plain});
    assert.ok(Math.abs(a[0].gain)<Math.abs(a[1].gain));
    assert.ok(Math.abs(b[0].gain)>7*Math.abs(b[1].gain));
    assert.notEqual(a[0].hz,tones(track,control)[0].hz);
    track.board.body=100;
    assert.ok(Math.abs(tones(track)[1].gain/tones(track)[0].gain)<Math.abs(a[1].gain/a[0].gain));
    const plan=audition(track,[69],{},2.5);
    const full=render(plan,110000);
    const part=new Renderer(plan).render(98000,2211)[0];
    assert.ok(peak(part)>.002);
    assert.ok(peak(part.map((v,i)=>v-full[98000+i]))<1e-6);
    const scale=audition(track,[69,71,73,74,76,78,80,81],{},.33,0,undefined,true);
    assert.equal(scale.notes.length,8);
    assert.ok(scale.notes.every((v,i)=>Math.abs(v.start-i*.33)<1e-6));
  }
  api.applyBoard(example('wind',bright));
  const before=api.save(),bad=structuredClone(before);
  bad.profiles[0].bore.pitch.length=1;
  assert.throws(()=>api.open(bad),/breath/);
  assert.deepEqual(api.save(),before);
});

test('scrapes move their accents and extra raindrops use the recorded attack',()=>{
  const api=new StudioInterface();api.newProject();
  const profile=fitSound(note(550,[1,.3,.2]).map((x,i)=>x*Math.exp(-12*i/RATE))).profile;
  const track=api.inspectBoard(example('scratch',profile));
  const tones=(t,n)=>voiceSpectrum(audition(t,[n],{},1).notes[0]);
  const slow=tones(track,track.board.root-7).find(t=>t.detail);
  const fast=tones(track,track.board.root+7).find(t=>t.detail);
  assert.ok(slow.detail.speed<1&&fast.detail.speed>1);
  const drops=api.inspectBoard(example('drops',profile));
  const root=drops.board.root;
  assert.equal(tones(drops,root).filter(t=>t.detail).length,1);
  drops.board.texture=90;
  const impacts=tones(drops,root).filter(t=>t.detail);
  assert.ok(impacts.length>3&&impacts[1].detail.frames.samples<=.16*RATE);
  assert.ok(render(audition(drops,[root],{},1)).every(Number.isFinite));
});

test('custom pad assignments share profiles, survive saves and undo, validate atomically and prune cleanly',()=>{
  const api=new StudioInterface();
  api.newProject();
  const kit=makeKit(),empty=api.save();
  const hit=fitSound(note(130,[1,.3,.12]).map((x,i)=>x*Math.exp(-8*i/RATE))).profile;
  const a=example('skin',hit,'Tin'),b=example('skin',hit,'Box');
  b.board.body=13;
  const sounds=new Map([['a',a],['b',b]]);
  kit[36].boardId='a';kit[43].boardId='a';kit[46].boardId='b';
  api.applyKit(kit,sounds,true);
  const active=api.getSnapshot().track;
  assert.equal(active.instrument,'drums');
  assert.equal(active.customDrums[43].board.name,'Tin');
  assert.equal(active.customDrums[46].board.name,'Box');
  const saved=api.save();
  assert.equal(saved.boards.length,2);
  assert.equal(saved.profiles.length,1);
  assert.equal(saved.tracks[1].customDrums,undefined);
  kit[36].tune=12;a.board.name='Edited';
  assert.deepEqual(api.save(),saved);
  api.undo();assert.deepEqual(api.save(),empty);
  api.redo();api.open(JSON.parse(JSON.stringify(saved)));
  const sound=track=>render(audition(track,[43],{},.3));
  const original=sound(active);
  assert.ok(original.every(Number.isFinite)&&peak(original)>.0001);
  assert.deepEqual(sound(api.getSnapshot().track),original);
  const other=structuredClone(active);
  other.kit[43].mute='cloth';other.kit[43].tune=4;
  assert.notDeepEqual(sound(other),original);
  assert.equal(audition(active,[46],{},.25).notes[0].choke,5);
  for(const update of [
    bad=>bad.boards[0].family='reed',bad=>bad.tracks[1].kit[43].boardId='missing',
    bad=>bad.tracks[1].customDrums={},bad=>bad.tracks[1].kit[36].boardId=23
  ]){
    const bad=structuredClone(saved);update(bad);
    assert.throws(()=>api.open(bad));assert.deepEqual(api.save(),saved);
  }
  assert.throws(()=>api.applyKit(kit,new Map([['a',example('wind',hit)]])));
  assert.throws(()=>api.setTone('kit',kit));
  assert.deepEqual(api.save(),saved);
  api.place({type:'note',duration:'quarter',start:0,midi:43});
  assert.ok(peak(render(sequence(api.getSnapshot())))>.0001);
  api.setTone('kit',makeKit());
  assert.equal(api.save().boards,undefined);
});
