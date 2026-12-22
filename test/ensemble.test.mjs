import test from 'node:test';
import assert from 'node:assert/strict';
import Studio from '../src/core/StudioInterface.js';
import {PPQ,instrumentInfo,previewPitch} from '../src/music/definitions.js';
import {ensembleControls,playableControl,makeKit,kits,pieces} from '../src/music/ensemble.js';
import {baseline} from '../src/music/expression.js';
import {ampPresets,ampTail} from '../src/music/amplifiers.js';
import {Amp} from '../src/audio/Amp.js';
import {defaultBoard} from '../src/music/workshop.js';
import {fitSound} from '../src/audio/fitSound.js';
import {Fourier} from '../src/audio/Fourier.js';
import {sequence,Renderer,RATE,voiceSpectrum,rampGain} from '../src/audio/synthesis.js';
import {audition} from '../src/audio/performance.js';
import {Loudness,LiveLevel,normalizedRenderer,PEAK_DB,TARGET} from '../src/audio/Loudness.js';

function blank(instrument){
  const a=new Studio();
  a.newProject(false,{bars:2,bpm:120});a.setTone('instrument',instrument);a.setTone('humanize',0);
  return a;
}
const place=(a,t,midi,expression={},duration='quarter')=>a.place({type:'note',staff:0,midi,expression,start:t*PPQ,duration});
const power=x=>x.reduce((s,v)=>s+v*v,0);
const render=(plan,n=14500,start=0)=>new Renderer(plan).render(start,n)[0];
const listen=(track,p,notes=[previewPitch(track)])=>audition(track,notes,{...baseline,...p},.47);

test('staff amps round-trip, bypass exactly, reset on reassignment and reject malformed imports atomically',()=>{
  const a=blank('electric');
  place(a,0,47);
  const direct=render(sequence(a.getSnapshot()));
  const lead=ampPresets.lead.settings;
  for(const patch of [{enabled:false},{mix:0}]){
    a.setTone('amp',{...lead,...patch});
    assert.deepEqual(render(sequence(a.getSnapshot())),direct);
  }
  a.setTone('amp',lead);
  const saved=a.save();
  const b=new Studio();b.open(saved);
  assert.deepEqual(b.getSnapshot().track.amp,lead);
  assert.notDeepEqual(render(sequence(b.getSnapshot())),direct);
  for(const bad of [{head:'prototype'},{cab:'constructor'},{drive:101},{room:.8},{enabled:1},{output:-25},{extra:1}]){
    const corrupt=structuredClone(saved);
    Object.assign(corrupt.tracks[0].amp,bad);
    assert.throws(()=>b.open(corrupt),/amplifier/);
    assert.deepEqual(b.save(),saved);
  }
  b.setTone('instrument','piano');
  assert.equal(b.getSnapshot().track.amp,null);
  assert.throws(()=>b.setTone('amp',lead),/amplifier/);
  b.undo();assert.deepEqual(b.getSnapshot().track.amp,lead);
  b.setTone('reset');assert.equal(b.getSnapshot().track.amp,null);
});

test('distort the chord together on one staff, leave the piano alone and keep the fader after the amp',()=>{
  const a=blank('electric');
  const id=a.getSnapshot().track.id;
  a.setTone('amp',ampPresets.heavy.settings);
  place(a,0,47);place(a,0,54);
  const guitar=sequence(a.getSnapshot()),chord=render(guitar);
  const [x,y]=guitar.notes.map(n=>render({...guitar,notes:[n]}));
  assert.ok(power(chord.map((v,i)=>v-x[i]-y[i]))>.02*power(chord));
  a.setTone('volume',40);
  const low=render(sequence(a.getSnapshot()));
  assert.ok(low.every((v,i)=>Math.abs(v-chord[i]*.4**1.35)<1e-6));
  a.setTone('volume',100);
  a.addTrack('piano');place(a,0,57);
  const mix=render(sequence(a.getSnapshot()));
  a.mixTrack(id,'muted');
  const piano=render(sequence(a.getSnapshot()));
  assert.ok(mix.every((v,i)=>Math.abs(v-chord[i]-piano[i])<1e-6));
});

test('amp memory survives uneven blocks, rests and seeks, including export replay and final room tail',()=>{
  for(const key of ['lead','squeeze']){
    const a=blank('electric');
    a.setTone('amp',ampPresets[key].settings);
    for(const beat of [0,1.5,3.5,7.5])place(a,beat,47,{dynamic:'fff'},'eighth');
    const plan=sequence(a.getSnapshot());
    const n=plan.notes.at(-1),stop=Math.ceil(n.end*RATE);
    assert.equal(plan.frames,Math.ceil((n.end+ampTail(n.track))*RATE));
    const continuous=render(plan,plan.frames);
    if(key==='lead')assert.ok(power(continuous.subarray(stop,stop+5000))>1e-6);
    const r=new Renderer(plan);
    const check=(from,size)=>{
      const block=r.render(from,size)[0];
      assert.ok(block.every((x,i)=>Math.abs(x-continuous[from+i])<.00001),key+' at '+from);
    };
    for(let i=0;i<plan.frames;i+=7919)check(i,Math.min(plan.frames-i,7919));
    check(0,16384);check(stop,Math.min(4096,plan.frames-stop));check(87360,3961);
    const out=normalizedRenderer(plan);
    assert.ok(out.render(0,14500)[0].every((x,i)=>Math.abs(x-continuous[i]*out.result.factor)<1e-6));
  }
});

test('all amp presets stay finite, stereo room decays and direct compression reduces the sustained level difference',()=>{
  const track=blank('electric').getSnapshot().track;
  const wave=Float32Array.from({length:RATE},(_,i)=>Math.sin(i*.035)*(i<RATE*.35?.01:.35));
  const contrast=x=>power(x.subarray(36000,48000))/power(x.subarray(4000,16000));
  for(const {settings:p} of Object.values(ampPresets)){
    const x=new Float32Array(RATE*4),y=x.slice();
    x.set(wave);y.set(wave);
    new Amp({...track,amp:p},RATE).process(x,y);
    for(const s of [x,y]){
      assert.ok(s.every(v=>Number.isFinite(v)&&Math.abs(v)<1));
      assert.ok(power(s)>1);
      assert.ok(power(s.subarray(-RATE/4))<1e-6);
    }
    if(p.room)assert.ok(x.some((v,i)=>v!==y[i]));
    if(p.head==='direct')assert.ok(contrast(x)<contrast(wave)*.4);
  }
});

test('electric pianos, electric bass and Workshop plucks can use the same insert in auditions',()=>{
  const {profile}=fitSound(Float32Array.from({length:24000},(_,i)=>Math.sin(220*2*Math.PI*i/RATE)*Math.exp(-i/9000)));
  for(const id of ['cp80','wurli','electricBass','guitar']){
    const a=blank(id);
    if(id==='guitar')a.applyBoard({format:'pluck-board-1',profile,board:defaultBoard('Pluck','pluck',57)});
    const direct=render(listen(a.getSnapshot().track,{}));
    a.setTone('amp',ampPresets.crunch.settings);
    const plan=listen(a.getSnapshot().track,{});
    assert.ok(plan.length>plan.notes[0].end);
    const wet=render(plan);
    assert.ok(power(wet)>0);
    assert.notDeepEqual(wet,direct);
  }
});

test('full output, maximum room and drive stay inside live and exported master limits',()=>{
  const a=blank('electric');
  a.configure({bars:1,bpm:240});
  a.setTone('amp',{...ampPresets.heavy.settings,room:100,drive:100,tone:100,output:6});
  for(let n=40;n<49;n++)place(a,0,n,{dynamic:'ffff'},'whole');
  const plan=sequence(a.getSnapshot()),offline=normalizedRenderer(plan);
  const live=new LiveLevel(),source=new Renderer(plan);
  const meters=[new Loudness(),new Loudness()];
  meters[0].add(offline.render(0,plan.frames));
  for(let start=0;start<plan.frames;start+=12000){
    const count=Math.min(12000,plan.frames-start);
    meters[1].add(live.apply(source.render(start,count),100));
  }
  for(const meter of meters){
    const result=meter.result();
    assert.ok(Number.isFinite(result.integrated)&&result.integrated<=TARGET+.1);
    assert.ok(result.truePeak<=PEAK_DB+.1);
  }
});

test('grand bass carries a softer second harmonic and longer default release, independent of the upright',()=>{
  const a=blank('piano');
  const plan=listen(a.getSnapshot().track,{},[42]);
  const modes=voiceSpectrum(plan.notes[0]).filter(t=>t.band&&!t.click);
  const first=modes.find(t=>t.mode===1),second=modes.find(t=>t.mode===2);
  assert.ok(first.gain>second.gain);
  assert.ok(modes.filter(t=>t.mode===1).some(t=>t.pan>0&&t.offset>.02));
  const early=power(render(plan,4800)),late=power(render(plan,4800,RATE));
  assert.ok(late>0&&late<early);
  a.setTone('release',460);
  const restored=new Studio();restored.open(a.save());
  assert.equal(restored.getSnapshot().track.patch.release,460);
  restored.setTone('instrument','upright');
  assert.equal(restored.getSnapshot().track.patch.release,375);
});

test('instrument-specific articulations render finite audio and remain independent of other families',()=>{
  for(const id of ['piano','flute','clarinet','horn','trombone','drums']){
    const track=blank(id).getSnapshot().track;
    const family=instrumentInfo[id].family;
    const basic=render(listen(track,{}));
    for(const [k,c] of Object.entries(ensembleControls)){
      if(!playableControl(c,family))continue;
      for(const value of Object.keys(c.items)){
        if(value==='normal')continue;
        const chord=value.startsWith('roll')&&k==='keyAction';
        const plan=listen(track,{[k]:value},chord?[60,64,67]:undefined);
        const label=id+' '+k+' '+value;
        assert.ok(plan.notes.length>0,label);
        const x=render(plan,24000);
        assert.ok(x.every(Number.isFinite),label);
        if(value==='silent'){assert.equal(power(x),0);continue;}
        assert.ok(power(x)>1e-8,label);
        const diff=x.subarray(0,basic.length).some((v,i)=>Math.abs(v-basic[i])>1e-7);
        assert.ok(diff||plan.notes.at(-1).gate!==.47,label+' has no effect');
      }
    }
  }
  const a=blank('flute');
  place(a,0,72,{fluteTone:'jet',brassTone:'cup',stroke:'up'});
  a.setTone('instrument','horn');
  assert.deepEqual(a.getSnapshot().events[0].playing,{...baseline,brassTone:'cup'});
});

test('staff pedals catch held keys, sostenuto leaves later attacks dry, silent keys resonate',()=>{
  const a=blank('piano');
  place(a,0,48,{keyAction:'silent'},'whole');
  place(a,.5,60,{},'half');
  place(a,1,64);place(a,2,68);
  a.express(PPQ,null,{pedal:'sostenuto'});a.express(3*PPQ,null,{pedal:'normal'});
  const plan=sequence(a.getSnapshot());
  assert.deepEqual(plan.notes.map(n=>n.gate),[2,1.25,1,.5]);
  assert.deepEqual(plan.notes[1].sympathy,[48]);
  assert.equal(voiceSpectrum(plan.notes[0]).length,0);
  assert.equal(plan.notes[3].playing.pedal,'normal');
});

test('hairpins span actual note positions, interpolate held notes and survive unrelated edits, save and paste',()=>{
  const a=blank('clarinet');
  const ids=new Set([place(a,0,60),place(a,0,64),place(a,1,62),place(a,3,67)]);
  a.express(0,ids,{},{from:'p',to:'fff'});
  a.express(0,ids,{tonguing:'soft'});
  const saved=a.save();a.open(saved);
  const plan=sequence(a.getSnapshot());
  assert.deepEqual(plan.notes.map(n=>n.playing.curve.a),[0,0,1/3,1]);
  assert.equal(plan.notes[0].ramp.from,.36);
  assert.ok(Math.abs(plan.notes[3].ramp.from-1.23)<1e-6);
  a.copy(ids);a.paste(4*PPQ);assert.equal(a.getSnapshot().events.at(-1).playing.curve.to,'fff');
  a.express(0,ids,{dynamic:'pp'});assert.equal(a.getSnapshot().events[0].expression.curve,undefined);
  a.undo();assert.ok(a.getSnapshot().events[0].expression.curve);
  assert.throws(()=>a.express(0,ids,{},{from:'p',to:'p'}));
  const b=blank('flute'),key=place(b,0,72,{},'whole');
  b.express(0,[key],{},{from:'fff',to:'pp'});
  const p=sequence(b.getSnapshot()),v=p.notes[0];
  assert.ok(rampGain(v,0)>rampGain(v,1)&&rampGain(v,1)>rampGain(v,2));
  const x=render(p,90000);
  assert.ok(power(x.slice(9000,18000))>5*power(x.slice(81000)));
  const block=render(p,14400,33771);
  assert.ok(block.every((sample,i)=>Math.abs(sample-x[33771+i])<1e-6));
});

test('each kit piece is audible, configured independently, choked and safely serialized',()=>{
  const a=blank('drums');
  for(const bank of Object.keys(kits)){
    const kit=makeKit(bank);
    a.setTone('kit',kit);
    const track=a.getSnapshot().track;
    for(const piece of pieces){
      const x=render(listen(track,{},[piece.midi]));
      assert.ok(power(x)>1e-8,bank+' '+piece.label);
    }
  }
  place(a,0,36);place(a,0,46);place(a,.5,42);place(a,1,38,{kitStroke:'drag'});
  const plan=sequence(a.getSnapshot());
  assert.equal(plan.notes.find(n=>n.midi===46).cut,.25);
  assert.equal(plan.notes.filter(n=>n.midi===38).length,3);
  const kit=makeKit();Object.assign(kit[38],{mute:'cloth',tune:4,beater:'brush',pan:-46,level:76});
  a.setTone('kit',kit);
  const save=a.save();a.open(save);
  assert.deepEqual(a.getSnapshot().track.kit,kit);
  const bad=structuredClone(save);bad.tracks[0].kit[38].tune=100;
  assert.throws(()=>a.open(bad),/equipment/);assert.deepEqual(a.save(),save);
  a.setTone('instrument','piano');assert.ok(!a.getSnapshot().track.kit);
  a.undo();assert.deepEqual(a.getSnapshot().track.kit,kit);
});

test('kit nudges move between staff positions, and mixing a second staff leaves the first unchanged',()=>{
  const a=blank('drums'),id=place(a,0,38);
  a.editSelection([id],{semitones:1});
  assert.equal(a.getSnapshot().events[0].midi,47);
  a.editSelection([id],{semitones:-1});
  const original=render(sequence(a.getSnapshot()));
  a.addTrack('piano');place(a,3,60);
  assert.deepEqual(render(sequence(a.getSnapshot())),original);
  const bad=a.save();
  bad.events[0].expression.curve={from:'p',to:'f',a:0,b:2};
  assert.throws(()=>a.open(bad),/expression/);
  assert.deepEqual(render(sequence(a.getSnapshot())),original);
});

test('kit metals have independent attacks, sustained tails and non-looping stereo detail',()=>{
  const a=blank('drums');
  for(const bank of Object.keys(kits)){
    a.setTone('kit',makeKit(bank));
    const track=a.getSnapshot().track;
    const note=midi=>listen(track,{},[midi]);
    const ids=[42,44,46,49,51,53,56].map(midi=>voiceSpectrum(note(midi).notes[0])[0].drum.id);
    assert.equal(new Set(ids).size,ids.length);
    for(const midi of [46,49,51,53]){
      const plan=note(midi),at=midi===49?3*RATE:RATE;
      const [left,right]=new Renderer(plan).render(at,12000);
      assert.ok(power(left)>1e-7,bank+' '+midi+' lost its tail');
      assert.ok(left.every(Number.isFinite)&&right.every(Number.isFinite));
      assert.ok(left.some((v,i)=>Math.abs(v-right[i])>.000001));
      assert.ok(left.some((v,i)=>i>=8192&&Math.abs(v-left[i-8192])>1e-6));
      const seek=render(plan,3011,at+3789);
      assert.ok(seek.every((x,i)=>Math.abs(x-left[3789+i])<1e-7));
      assert.equal(power(render(listen(track,{kitStroke:'choke'},[midi]),6000,RATE/4)),0);
    }
    assert.equal(power(render(note(42),3000,RATE)),0);
  }
});

test('studio kick and toms keep their low attack without the old broadband hiss',()=>{
  const track=blank('drums').getSnapshot().track;
  const fft=new Fourier(2048);
  for(const midi of [36,43,47,50]){
    const x=render(listen(track,{},[midi]));
    let high=0,total=0;
    for(let j=0;j<15;j++){
      fft.analyze(x,j*512);
      for(let k=1;k<1024;k++){
        const energy=fft.magnitude(k)**2;
        total+=energy;
        if(k*RATE/2048>5000)high+=energy;
      }
    }
    assert.ok(total>0&&high/total<.001,midi+' treble fraction '+high/total);
  }
});

test('drum edits change the spectrum and damping. Muting and polarity cancellation are silent',()=>{
  const a=blank('drums');
  const kit=makeKit();
  const hit=(at=0)=>render(listen(a.getSnapshot().track,{},[49]),9600,at);
  const open=power(hit(RATE));
  kit[49].mute='cloth';a.setTone('kit',kit);
  assert.ok(power(hit(RATE))<open*.01);
  a.undo();
  const before=hit();
  kit[49].mute='open';kit[49].tune=5;a.setTone('kit',kit);
  assert.ok(hit().some((x,i)=>Math.abs(x-before[i])>.0001));
  const layer=a.getSnapshot().track.patch.layers[15];
  a.setTone('layers',[layer]);
  assert.ok(power(hit())>0);
  a.setTone('layers',[layer,{...layer,invert:true}]);assert.equal(power(hit()),0);
  a.setTone('layers',[{...layer,mute:true}]);assert.equal(power(hit()),0);
});

function windFrame(x,time){
  const fft=new Fourier(2048);
  fft.analyze(x,Math.round(time*RATE)-fft.size/2);
  let total=0,weighted=0,high=0,peak=0,strongest=0;
  for(let k=1;k<fft.size/2;k++){
    const hz=k*RATE/fft.size,energy=fft.magnitude(k)**2;
    total+=energy;weighted+=hz*energy;
    if(hz>6000)high+=energy;
    if(energy>peak){peak=energy;strongest=hz;}
  }
  return {centroid:weighted/total,high:high/total,strongest};
}

test('wind pressure follows the register and breath keeps a pitched core without a looping noise bed',()=>{
  for(const [id,midi] of Object.entries({flute:72,clarinet:58,trombone:50,horn:53})){
    const track=blank(id).getSnapshot().track;
    const plan=listen(track,{tonguing:'breath'},[midi]);
    const partials=voiceSpectrum(plan.notes[0]);
    assert.ok(partials.length&&partials.every(t=>!t.grain),id);
    assert.ok(partials.some(t=>t.cloud)&&partials.some(t=>t.pressure));
    const bright=render(plan,22000),plain=render(listen(track,{},[midi]),22000);
    assert.ok(power(bright)>power(plain)*.075&&power(bright)<power(plain)*1.55,id);
    assert.ok([.11,.25,.41].every(t=>windFrame(bright,t).high<.035),id);
    const muted={...track,patch:{...track.patch,click:0}};
    const dry=voiceSpectrum(listen(muted,{tonguing:'breath'},[midi]).notes[0]);
    assert.ok(dry.every(t=>!t.cloud));
    assert.ok(power(render(listen(muted,{tonguing:'breath'},[midi])))>1e-5);
  }
});

test('trombone detached notes develop across four registers and decay after the tongue stops',()=>{
  const track=blank('trombone').getSnapshot().track;
  // Time to 78% of peak 10 ms RMS from the 7.5% onset in the four recorded attacks.
  for(const [midi,target] of [[36,90],[48,50],[60,40],[72,50]]){
    const plan=audition(track,[midi],{...baseline,accent:'staccato'},.2);
    const [l,r]=new Renderer(plan).render(0,Math.ceil(plan.length*RATE)+100);
    const mono=l.map((v,i)=>(v+r[i])*.5);
    const levels=Array.from({length:90},(_,i)=>Math.sqrt(power(mono.subarray(i*480,(i+1)*480))/480));
    const peak=Math.max(...levels);
    const first=f=>levels.findIndex(x=>x>peak*f);
    assert.ok(peak>.001&&Math.abs(10*(first(.78)-first(.075))-target)<=20,'attack '+midi);
    assert.ok(levels.slice(30,48).some(x=>x>peak*.065),'body '+midi);
    assert.ok(levels[89]<peak*.025,'release '+midi);
    assert.equal(power(l.slice(-98)),0);
  }
});

test('measured brass and double reed motion sustains through ties, seeks and room tails',()=>{
  for(const [id,midi] of Object.entries({trombone:72,horn:53,tuba:46,oboe:74})){
    const track=blank(id).getSnapshot().track;
    const plan=audition(track,[midi],baseline,3.05);
    const partials=voiceSpectrum(plan.notes[0]);
    assert.ok(partials.filter(t=>t.bore&&!t.reflection).length>=3,id);
    assert.ok(partials.every(t=>!t.cloud||!t.bore));
    const [l,r]=new Renderer(plan).render(0,Math.ceil(plan.length*RATE)+100);
    assert.ok(l.every(Number.isFinite)&&r.every(Number.isFinite)&&power(l.slice(2.88*RATE,3*RATE))>.0001,id);
    const end=Math.ceil(plan.notes[0].end*RATE);
    assert.ok(power(l.subarray(end))>0&&l.subarray(end).some((x,i)=>x!==r[end+i]),id);
    for(const frame of [7031,134593,end+1331]){
      const seek=render(plan,1901,frame);
      assert.ok(seek.every((x,i)=>Math.abs(x-l[frame+i])<1e-6),id+' seek '+frame);
    }
    const dry=audition({...track,patch:{...track.patch,release:0}},[midi],baseline,.4);
    assert.equal(dry.length,dry.notes[0].end);
    assert.equal(power(render(dry,2400,Math.ceil(dry.length*RATE)+1)),0);
  }
});

test('a later attack does not change the preceding room tail across render blocks',()=>{
  const a=blank('horn');
  place(a,0,53);place(a,4,60);
  const plan=sequence(a.getSnapshot());
  const n=RATE*2.3;
  const full=render(plan,n);
  const renderer=new Renderer(plan);
  for(let pos=0;pos<n;pos+=4811){
    const block=renderer.render(pos,Math.min(4811,n-pos))[0];
    assert.ok(block.every((x,i)=>Math.abs(x-full[pos+i])<1e-6),'block at '+pos);
  }
});

test('the louder tuba take brings out upper harmonics independently of playback gain',()=>{
  const t=blank('tuba').getSnapshot().track;
  const edge=dynamic=>{
    const tones=voiceSpectrum(listen(t,{dynamic},[46]).notes[0]).filter(x=>x.contour&&!x.cloud);
    return power(tones.filter(x=>x.mode>=4).map(x=>x.gain))/power(tones.map(x=>x.gain));
  };
  assert.ok(edge('f')>edge('p')*2);
  assert.ok(edge('fff')>edge('f')*1.3);
});

test('jet whistle has a pitched rise and return, a finite burst and stable random access',()=>{
  const track=blank('flute').getSnapshot().track;
  const plan=audition(track,[62],{...baseline,fluteTone:'jet'},2);
  const x=render(plan,48000);
  const [start,peak,tail]=[.11,.26,.43].map(t=>windFrame(x,t).centroid);
  assert.ok(start>1300&&peak>start+500&&peak>tail+500&&peak<3500,[start,peak,tail]);
  assert.ok(power(x.subarray(2400,16000))>.015);
  assert.equal(power(x.subarray(30000)),0);
  const seek=render(plan,9600,4163);
  assert.ok(seek.every((v,i)=>Math.abs(v-x[i+4163])<1e-5));
  const whistle=render(listen(track,{fluteTone:'whistle'},[72]));
  assert.ok(Math.abs(windFrame(whistle,.18).strongest-1046)<35);
});

test('wind ornaments connect register changes and contacts use the bore resonance',()=>{
  const track=blank('flute').getSnapshot().track;
  const run=(p,length=1)=>audition(track,[72],{...baseline,...p},length).notes;
  const trill=run({ornament:'trill'});
  assert.deepEqual(trill.slice(0,4).map(v=>v.midi),[72,74,72,74]);
  assert.ok(!trill[0].connected&&trill.slice(1).every(v=>v.connected));
  assert.ok(run({ornament:'grace'},6)[0].gate<.09);
  assert.ok(run({tonguing:'double'}).every(v=>!v.connected));
  const ram=voiceSpectrum(run({fluteTone:'slap'})[0]);
  assert.ok(ram.every(t=>!t.grain));
  assert.ok(Math.abs(ram[0].hz-277.18)<2);
  const key=voiceSpectrum(run({tonguing:'key'})[0]);
  assert.ok(key.every(t=>t.decay>0&&!t.grain));
  const alt=voiceSpectrum(run({fluteTone:'bisbigliando'})[0]);
  assert.ok(alt.some(t=>t.shade));
  const held=render(audition(track,[72],{...baseline,ornament:'vibrato'},4),24000,144000);
  assert.ok(held.every(Number.isFinite)&&power(held)>1e-4);
});

test('muted string responses decay independently and never add generic noise',()=>{
  for(const [id,midi] of Object.entries({guitar:45,nylon:52,electric:50,ukulele:60,mandolin:62,
    electricBass:33,acousticBass:38,doubleBass:40})){
    const track=blank(id).getSnapshot().track;
    const tail={};
    for(const touch of ['dead','chug','light','chunk']){
      const plan=listen(track,{touch,stroke:'down'},[midi]);
      assert.ok(voiceSpectrum(plan.notes[0]).every(t=>!t.grain),id+' '+touch);
      const x=render(plan,19000);
      assert.ok(x.every(Number.isFinite)&&power(x)>1e-6,id+' '+touch);
      tail[touch]=power(x.subarray(9600))/power(x);
    }
    assert.ok(tail.light>tail.chug&&tail.light>tail.dead,id);
  }
});

test('rakes use three moving string attacks with a single landing, even across render blocks',()=>{
  const track=blank('guitar').getSnapshot().track;
  for(const stroke of ['rake','reverseRake']){
    const plan=listen(track,{stroke},[57]);
    assert.equal(plan.notes.length,1);
    const v=plan.notes[0];
    const contacts=voiceSpectrum(v).filter(t=>t.band&&t.fixed&&t.mode===1);
    assert.equal(contacts.length,3);
    assert.ok(contacts[0].offset===0&&contacts[1].offset>0&&contacts[2].offset<v.rake);
    const direction=stroke==='rake'?1:-1;
    for(let i=1;i<3;i++)assert.ok(direction*(contacts[i].hz-contacts[i-1].hz)>0);
    const x=render(plan,13000);
    for(const t of contacts){
      const i=Math.round(t.offset*RATE);
      assert.ok(power(x.subarray(i,i+720))>1e-6);
    }
    const slice=render(plan,3600,1251);
    assert.ok(slice.every((sample,i)=>Math.abs(x[i+1251]-sample)<1e-5));
    const chord=listen(track,{stroke},[45,52,57]).notes;
    assert.equal(chord.flatMap(voiceSpectrum).filter(t=>t.fixed&&t.band&&t.mode===1).length,3);
  }
});

test('Workshop retunes the recorded detail for every rake attack and damps only touched notes',()=>{
  const a=blank('guitar');
  const {profile}=fitSound(Float32Array.from({length:24000},(_,i)=>Math.sin(220*2*Math.PI*i/RATE)*Math.exp(-i/9000)));
  a.applyBoard({format:'pluck-board-1',profile,board:defaultBoard('Pluck','pluck',57)});
  const track=a.getSnapshot().track;
  const play=p=>listen(track,p,[57]);
  const open=render(play({}));
  const details=voiceSpectrum(play({stroke:'rake'}).notes[0]).filter(t=>t.detail);
  assert.equal(details.length,4);
  assert.equal(new Set(details.map(t=>t.detail.shift)).size,4);
  assert.equal(details.filter(t=>t.detail.pressure?.dead).length,3);
  const dead=render(play({touch:'dead'}));
  assert.ok(power(dead.subarray(3456,5300))<power(open.subarray(3456,5300))*.1);
  assert.deepEqual(render(play({})),open);
});

test('custom plucked contacts retain the recording, and sweeps release where strums overlap',()=>{
  const results=[];
  for(const freq of [215,342]){
    const a=blank('guitar');
    const sound=Float32Array.from({length:24000},(_,i)=>Math.sin(i*freq*2*Math.PI/RATE)*Math.exp(-i/5000));
    const {profile}=fitSound(sound);
    a.applyBoard({format:'pluck-board-1',profile,board:defaultBoard('Test string','pluck',57)});
    const track=a.getSnapshot().track;
    const takes=[{stroke:'up'},{stroke:'down'},{stroke:'rake'},{stroke:'reverseRake'},{touch:'dead'},{touch:'choke'}]
      .map(p=>render(listen(track,p,[57])));
    for(const x of takes)assert.ok(power(x)>1e-7);
    for(let i=1;i<takes.length;i++)assert.ok(takes[i].some((v,j)=>v!==takes[i-1][j]));
    results.push(takes);
    for(const dir of ['Down','Up']){
      const [strum,sweep]=['strum','sweep'].map(s=>listen(track,{stroke:s+dir},[48,55,60,64]).notes);
      assert.equal(sweep[0].midi,dir==='Down'?48:64);
      assert.equal(strum[0].midi,sweep[0].midi);
      assert.ok(strum[0].gate>strum[3].start);
      assert.ok(sweep[0].gate<sweep[1].start&&sweep[3].start>strum[3].start*4);
    }
  }
  results[0].forEach((x,k)=>assert.ok(x.slice(0,960).some((v,i)=>v!==results[1][k][i])));
});

test('live and offline leave room between forte and triple forte and keep peaks bounded',()=>{
  for(const id of ['piano','guitar','horn','clarinet','flute','trombone','drums']){
    const readings=[];
    for(const dynamic of ['f','fff','ffff']){
      const a=blank(id);
      for(let i=0;i<4;i++)place(a,i,previewPitch(a.getSnapshot().track),{dynamic});
      const plan=sequence(a.getSnapshot()),r=new Renderer(plan),out=normalizedRenderer(plan);
      const meter=new Loudness(),live=new LiveLevel(),exported=new Loudness();
      for(let at=0;at<96000;at+=12000){
        meter.add(live.apply(r.render(at,12000),plan.level));
        exported.add(out.render(at,12000));
      }
      const row=[meter.result(),exported.result()];
      for(const report of row)assert.ok(report.truePeak<=PEAK_DB+.1&&report.integrated<=TARGET+.1,id);
      readings.push(row.map(v=>v.integrated));
    }
    for(const lane of [0,1])assert.ok(readings[1][lane]-readings[0][lane]>2.9,id+' '+JSON.stringify(readings));
  }
});
