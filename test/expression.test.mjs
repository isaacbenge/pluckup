import test from 'node:test';
import assert from 'node:assert/strict';
import StudioInterface from '../src/core/StudioInterface.js';
import {PPQ} from '../src/music/definitions.js';
import {controls,baseline,levels} from '../src/music/expression.js';
import {Renderer,RATE,sequence} from '../src/audio/synthesis.js';
import {pitchRatio,audition} from '../src/audio/performance.js';
import {Loudness,normalizedRenderer,TARGET,PEAK_DB} from '../src/audio/Loudness.js';

function blank(instrument='electric'){
  const api=new StudioInterface();
  api.newProject(false,{bpm:120,bars:2});
  api.setTone('instrument',instrument);
  return api;
}
const place=(api,i,midi=55)=>api.place({type:'note',duration:'quarter',start:PPQ*i,midi});
const energy=a=>a.reduce((sum,x)=>sum+x*x,0);
const play=(plan,frames=22500)=>new Renderer(plan).render(0,frames)[0];

test('latching, reset, local override, copy, history and staff isolation',()=>{
  const api=blank(),original=api.getSnapshot().activeId;
  const ids=[0,1,2,3].map(i=>place(api,i));
  api.express(0,null,{dynamic:'p',touch:'light',stroke:'alternate'});
  api.express(PPQ,null,{dynamic:'f'});
  api.express(0,new Set(ids.slice(1,3)),{motion:'bendUp',interval:'3'});
  api.express(0,[ids[1]],{touch:'normal'});
  api.express(3*PPQ,null,baseline);
  const other=api.addTrack('ukulele');place(api,1);
  const rows=api.getSnapshot().rows,events=rows.get(original);
  assert.deepEqual(events.map(e=>e.playing.dynamic),['p','f','f','normal']);
  assert.deepEqual(events.map(e=>e.playing.touch),['light','normal','light','normal']);
  assert.deepEqual(events.map(e=>e.upstroke),[false,true,false,undefined]);
  assert.deepEqual(rows.get(other)[0].playing,baseline);
  api.selectTrack(original);
  api.copy(new Set(ids.slice(1,3)));api.paste(4*PPQ);
  assert.equal(api.getSnapshot().rows.get(original)[4].expression.motion,'bendUp');
  api.express(PPQ,null,null);assert.equal(api.getSnapshot().rows.get(original)[1].playing.dynamic,'p');
  api.undo();api.duplicateBar(0);
  const saved=api.save();
  assert.equal(saved.marks.length,6);
  api.open(saved);assert.deepEqual(api.save(),saved);
  api.removeTrack(original);assert.equal(api.save().marks.length,0);
  api.undo();api.setTone('instrument','piano');
  assert.equal(api.getSnapshot().rows.get(original)[0].playing.touch,'normal');
  assert.equal(api.getSnapshot().rows.get(original)[0].playing.dynamic,'p');
  api.setTone('instrument','nylon');assert.equal(api.getSnapshot().rows.get(original)[0].playing.touch,'light');
});

test('reject bad controls, orphan and conflicting markers before replacing a project',()=>{
  const api=blank();place(api,0);api.express(0,null,{touch:'chug'});
  const saved=api.save();
  for(const mutate of [
    s=>s.marks.push({...s.marks[0],id:'duplicate'}),
    s=>s.marks[0].values.touch='constructor',s=>s.marks[0].trackId='unknown',
    s=>s.marks[0].start=1,s=>s.marks[0].start=8*PPQ,
    s=>s.events[0].expression={dynamic:'loud'},s=>s.tracks[0].humanize=101,
    s=>s.events[0].expression={interval:'Infinity'},s=>s.tracks[0].take=-1]){
    const bad=structuredClone(saved);mutate(bad);
    assert.throws(()=>api.open(bad));assert.deepEqual(api.save(),saved);
  }
  const old=structuredClone(saved);delete old.marks;delete old.events[0].expression;delete old.tracks[0].take;
  api.open(old);assert.deepEqual(api.getSnapshot().events[0].playing,baseline);
});

test('every string control produces finite audio and changes a passage',()=>{
  const api=blank();api.setTone('humanize',0);
  const {track}=api.getSnapshot();
  const notes=[52,59,64];
  const render=patch=>play(audition(track,notes,{...baseline,...patch},.43));
  const plain=render({});
  for(const field of ['stroke','touch','motion','accent','dynamic']){
    for(const key of Object.keys(controls[field].items)){
      if(key==='normal'||key==='double')continue;
      const samples=render({[field]:key});
      assert.ok(samples.every(Number.isFinite),key);
      assert.equal(energy(samples)>0,key!=='niente',key);
      assert.ok(samples.some((x,i)=>x!==plain[i]),key);
    }
  }
  const dyn=Object.keys(levels).map(dynamic=>energy(render({dynamic})));
  for(let i=1;i<dyn.length;i++)assert.ok(dyn[i]>dyn[i-1]);
  assert.ok(energy(render({touch:'chug'}).slice(12000))<energy(render({touch:'light'}).slice(12000)));
});

test('stroke order, repetitions, hammer, pull and bend travel',()=>{
  const {track}=blank().getSnapshot();
  const chord=(stroke,motion='normal',notes=[55,64,59])=>audition(track,notes,{...baseline,stroke,motion},1).notes;
  assert.deepEqual(chord('strumDown').map(e=>e.midi),[55,59,64]);
  assert.deepEqual(chord('strumUp').map(e=>e.midi),[64,59,55]);
  assert.ok(chord('sweepDown')[0].gate<chord('sweepDown')[1].start);
  assert.equal(chord('tremolo','normal',[55]).length,10);
  assert.deepEqual(chord('alternate','normal',[55]).map(v=>v.pick),[1,-1,1,-1]);
  const combined=chord('tremolo','hammer',[55]);
  assert.ok(combined.every((v,i)=>v.gate>0&&v.start===i/10));
  assert.equal(combined.at(-1).midi,57);
  assert.deepEqual(chord('double','normal',[55]).map(e=>e.midi),[55,62]);
  assert.deepEqual(chord('normal','pull',[55]).map(e=>e.midi),[55,53]);
  assert.deepEqual(chord('normal','hammer',[55]).map(e=>e.midi),[55,57]);
  for(const motion of ['bendUp','bendDown','bendReturn','slideUp','slideDown','bottle']){
    const v=chord('normal',motion)[0];
    const delta=t=>Math.round(12*Math.log2(pitchRatio(v,t)))||0;
    assert.equal(delta(.99),({bendUp:2,bendDown:-2,bendReturn:0,slideUp:2,slideDown:-2,bottle:0})[motion]);
    if(motion==='bendReturn')assert.equal(delta(.45),2);
  }
});

test('humanization is reproducible across blocks, saves and undo, and optional',()=>{
  const api=blank('acousticBass');place(api,0,40);place(api,1,40);
  const run=()=>sequence(api.getSnapshot());
  assert.notEqual(run().notes[0].detune,run().notes[1].detune);
  api.express(0,null,{motion:'wide',touch:'light',dynamic:'sfp'});
  const full=play(run());
  const part=new Renderer(run()).render(4451,12609)[0];
  assert.ok(part.every((x,i)=>Math.abs(x-full[i+4451])<1e-5));
  api.open(api.save());assert.deepEqual(play(run()),full);
  api.setTone('newTake');assert.ok(play(run()).some((x,i)=>x!==full[i]));
  api.undo();assert.deepEqual(play(run()),full);
  api.setTone('humanize',0);const fixed=play(run());
  api.setTone('newTake');assert.deepEqual(play(run()),fixed);
});

test('measured gestures share a bounded chord delay, zero removes variation',()=>{
  const api=blank('ukulele');
  api.setTone('humanize',100);
  for(let i=0;i<8;i++){place(api,i,60);place(api,i,64);}
  const plan=sequence(api.getSnapshot());
  for(let i=0;i<plan.notes.length;i+=2){
    const [a,b]=plan.notes.slice(i,i+2);
    assert.ok(Math.abs(a.detune-b.detune)<1);
    assert.ok(Math.abs(a.jitter-b.jitter)<.024);
    assert.ok(Math.abs(a.velocity-b.velocity)<.05);
  }
  api.setTone('humanize',0);
  api.express(0,null,{touch:'scrape'});
  const fixed=sequence(api.getSnapshot());
  assert.ok(fixed.notes.every(n=>!n.jitter&&!n.detune&&!n.contact&&!n.color));
  // Compare attacks in isolation. A preceding chord's tail is still audible
  // when the next one starts in the full performance.
  const isolated=i=>play({notes:fixed.notes.slice(i,i+2).map(v=>({...v,start:0,end:v.end-v.start}))},11000);
  assert.deepEqual(isolated(0),isolated(2));
});

test('fortissimo rakes and scrapes respect the master targets',()=>{
  const api=blank();api.configure({bars:1,bpm:240});
  for(const pitch of [40,47,52,55,59,64])place(api,0,pitch);
  api.express(0,null,{dynamic:'ffff',accent:'marcato',stroke:'rake',touch:'scrape'});
  const plan=sequence(api.getSnapshot()),meter=new Loudness();
  meter.add(normalizedRenderer(plan).render(0,plan.frames));
  const result=meter.result();
  assert.ok(result.integrated<=TARGET+.01&&result.truePeak<=PEAK_DB+.01);
});
