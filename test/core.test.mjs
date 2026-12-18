import test from 'node:test';
import assert from 'node:assert/strict';
import StudioInterface from '../src/core/StudioInterface.js';
import {KEYS,atBar,barStart,barIndex,secondsAt,tickAt,spell,adjustment} from '../src/music/timeline.js';
import {noteTicks,rhythmAt,snapTime,defaultSpace} from '../src/music/rhythm.js';
import {writtenTick,runTime,passAt,playbackLength} from '../src/music/navigation.js';
import {displayTime,parseTime} from '../src/ui/playbackTime.js';
import {DURATIONS,PPQ,makePatch,tabPositions,INSTRUMENTS,METERS,stepMidi} from '../src/music/definitions.js';
import {Note,Rest,Track} from '../src/music/models.js';
import {Renderer,RATE,sequence,spectrum,channelTrim} from '../src/audio/synthesis.js';
import {Fourier} from '../src/audio/Fourier.js';
import {audioFile} from '../src/export/audioFiles.js';
import {Loudness,LiveLevel,normalizedRenderer,TARGET,PEAK_DB,MOMENTARY_MAX} from '../src/audio/Loudness.js';

const empty = () => {const api=new StudioInterface();api.newProject();return api;};
const note={type:'note',start:0,midi:60,duration:'quarter'};
const rest={type:'rest',start:0,duration:'quarter'};
const peak = data=>data.reduce((p,v)=>Math.max(p,Math.abs(v)),0);
const render = (api,frame=0,n=10000) =>
  new Renderer(sequence(api.getSnapshot())).render(frame,n)[0];

test('tuplets close exactly for all values and dots, including seventh and ninth boundaries',()=>{
  for(const {id:duration,ticks} of DURATIONS)for(const dots of [0,1,2]){
    for(let count=2;count<=9;count++){
      const tuplet={count,space:defaultSpace[count]},value={duration,dots,tuplet};
      let tick=0;
      for(let i=0;i<count;i++){
        const e=rhythmAt(value,tick);
        assert.equal(e.slot,i);
        assert.equal(snapTime(tick,0,value),tick);
        tick+=noteTicks(e);
      }
      assert.equal(tick,ticks*[1,1.5,1.75][dots]*tuplet.space);
    }
  }
  const a=empty();
  const ids=new Set([0,1,2].map((n)=>a.place({...note,start:n*PPQ})));
  a.editSelection(ids,{tuplet:{count:3,space:2}});
  assert.deepEqual(a.getSnapshot().events.map(e=>e.end),[640,1280,1920]);
  a.copy(ids);a.paste(1920);
  a.express(640,null,{dynamic:'p'});
  assert.equal(a.getSnapshot().events[1].playing.dynamic,'p');
  assert.equal(a.getSnapshot().events.at(-1).end,3840);
  a.place({...rest,dots:2,start:3840});
  assert.equal(a.getSnapshot().events.at(-1).end,5520);
  const b=empty();b.open(a.save());assert.deepEqual(b.save(),a.save());
  for(const bad of [{dots:3},{slot:5},{tuplet:{count:0,space:8}},{start:3.1},{link:'jump'},{grace:35}]){
    const corrupt=a.save();Object.assign(corrupt.events[0],bad);
    assert.throws(()=>b.open(corrupt));
    assert.deepEqual(b.save(),a.save());
  }
});

test('ties cross bar lines without retrigger, slurs soften the next attack and grace leaves the next beat fixed',()=>{
  const a=empty();a.configure({bpm:120});
  const one=a.place({...note,start:3*PPQ});
  a.connect(new Set([one]),'tie');
  const plan=()=>sequence(a.getSnapshot()).notes;
  assert.equal(plan().length,1);assert.equal(plan()[0].gate,1);
  a.undo();assert.equal(a.getSnapshot().events.length,1);
  a.redo();
  const two=a.getSnapshot().events.at(-1).id;
  const three=a.place({...note,midi:64,start:5*PPQ});
  a.connect(new Set([two,three]),'slur');
  assert.ok(plan()[1].linked&&plan()[1].connected);
  assert.ok(plan()[0].gate>1);
  a.editSelection(new Set([one]),{grace:-2});
  assert.deepEqual(plan().map(v=>v.midi),[58,60,64]);
  assert.ok(plan()[1].start>1.5&&plan()[1].start<1.6);
  assert.equal(plan()[2].start,2.5);
  const b=empty();b.open(a.save());
  assert.deepEqual(sequence(b.getSnapshot()).notes.map(n=>n.midi),[58,60,64]);
  a.remove(two);
  assert.equal(plan().at(-1).connected,false);
});

test('the transport clock accepts seconds and timestamps without losing hundredths',()=>{
  assert.equal(parseTime('1:02.5'),62.5);
  assert.equal(parseTime(' 62,50 '),62.5);
  assert.equal(parseTime('1:20:03.125'),4803.125);
  assert.equal(parseTime('0'),0);
  for(const n of [.29,10.54,3599.99,9061.17])assert.equal(parseTime(displayTime(n)),n);
  for(const s of ['','1:60','1:00:60','7:','-4','1:2:3:4','1..3','NaN','1e2','1.23.4'])
    assert.equal(parseTime(s),null,s);
});

test('a time jump keeps the second visit through a note edit and a tempo change',()=>{
  const a=empty();a.configure({bpm:120});
  a.setBar(0,{},false,{left:true});
  a.setBar(1,{},false,{right:true});
  const s=a.getSnapshot(),elapsed=5.25,tick=writtenTick(s,elapsed);
  assert.equal(playbackLength(s),12);
  assert.equal(tick,2.5*PPQ);
  const pass=passAt(s,elapsed,tick);
  assert.equal(pass,1);
  assert.equal(passAt(s,4,0),1);
  assert.equal(passAt(s,1.25,tick),0);
  a.place(note);
  assert.equal(runTime(a.getSnapshot(),tick,pass),elapsed);
  a.setBar(1,{bpm:60},true,{right:true});
  assert.equal(runTime(a.getSnapshot(),tick,pass),7.25);
  assert.equal(writtenTick(a.getSnapshot(),7.25),tick);
});

test('repeats and endings share tempo-aware transport, playback and export, without modifying written notes',()=>{
  const a=empty();a.configure({bpm:120});
  for(let i=0;i<4;i++)a.place({...note,start:i*4*PPQ,midi:60+i});
  a.setBar(0,{},false,{left:true});
  a.setBar(1,{bpm:60},true,{ending:1,right:true});
  a.setBar(2,{},false,{ending:2});
  const s=a.getSnapshot(),plan=sequence(s);
  assert.deepEqual(plan.notes.map(n=>n.midi),[60,61,60,62,63]);
  assert.deepEqual(plan.notes.map(n=>n.start),[0,2,6,8,10]);
  assert.equal(plan.length,12);
  assert.equal(writtenTick(s,6),0);
  assert.equal(runTime(s,8*PPQ),8);
  assert.equal(writtenTick(s,8),8*PPQ);
  assert.equal(sequence(s,true).notes.length,4);
  assert.equal(a.save().events.length,4);
  const b=empty();b.open(a.save());assert.deepEqual(sequence(b.getSnapshot()).notes.map(n=>n.start),[0,2,6,8,10]);
  for(const m of [{bar:-1,left:true},{bar:1,right:4},{bar:0,jump:'goto'},{bar:1,ending:3}]){
    const corrupt=a.save();corrupt.song.navigation=[m];assert.throws(()=>b.open(corrupt));
    assert.deepEqual(b.save(),a.save());
  }
});
test('nested repeat pairs, D.C. al Fine, D.S. al Coda and implicit voltas terminate',()=>{
  const a=empty();a.configure({bars:6,bpm:120});
  for(let b=0;b<6;b++)a.place({...note,start:b*4*PPQ,midi:60+b});
  const check=(navigation,order)=>{
    a.configure({navigation});
    assert.deepEqual(sequence(a.getSnapshot()).notes.map(n=>n.midi-60),order);
  };
  check([{bar:0,left:true},{bar:1,left:true},{bar:2,right:true},{bar:3,right:true}],
    [0,1,2,1,2,3,0,1,2,1,2,3,4,5]);
  check([{bar:1,jump:'fine'},{bar:3,jump:'dcFine'}],[0,1,2,3,0,1]);
  check([{bar:1,sign:'segno'},{bar:2,jump:'toCoda'},{bar:3,jump:'dsCoda'},{bar:5,sign:'coda'}],[0,1,2,3,1,2,5]);
  check([{bar:1,ending:1},{bar:3,ending:2}],[0,1,2,0,3,4,5]);
  check([{bar:0,right:true}],[0,0,1,2,3,4,5]);
  check([{bar:1,left:true},{bar:2,right:true},{bar:3,right:true}],[0,1,2,1,2,3,3,4,5]);
  check([{bar:1,jump:'dsFine'}],[0,1,2,3,4,5]);
});

test('independent subscriptions, detached snapshots, cleanup and derived values',()=>{
  const api=empty();
  let a,b,calls=0;
  const stop=api.subscribe(s=>{a=s;calls++;s.track.patch.layers[0].db=-80;});
  api.subscribe(s=>{b=s;});
  api.configure({bpm:120,bars:6});
  assert.equal(a.seconds,12);
  assert.equal(a.seconds,b.seconds);
  assert.notEqual(a.track.patch.layers[0].db,b.track.patch.layers[0].db);
  b.track.patch.layers.length=0;
  assert.equal(api.getSnapshot().track.patch.layers.length,makePatch('piano').harmonics);
  stop();api.configure({meter:3});
  assert.equal(calls,1);assert.equal(b.seconds,9);
});

test('no shared mutable defaults, note vs rest overlap, preserving chords',()=>{
  const a=new Track({}),b=new Track({});
  a.json.patch.layers.pop();
  assert.equal(b.json.patch.layers.length,makePatch('piano').harmonics);
  const n=new Note({...note,trackId:'t'});
  assert.equal(n.clashes(new Note({...note,midi:64,trackId:'t'})),false);
  assert.equal(n.clashes(new Rest({...rest,trackId:'t'})),true);
  const api=empty();
  api.place(note);api.place({...note,midi:64});api.place({...note,midi:45});
  assert.equal(api.getSnapshot().events.length,3);
  api.place(rest);
  assert.deepEqual(api.getSnapshot().events.map(e=>e.type),['rest','note']);
  api.undo();assert.equal(api.getSnapshot().events.length,3);
  api.redo();assert.equal(api.getSnapshot().events.length,2);
});

test('all durations, long songs, edits, rebar without truncating events',()=>{
  const api=empty();
  for (const [i,d] of DURATIONS.entries()) {
    api.place({...note,start:i*PPQ*8,duration:d.id});
    api.place({...rest,start:i*PPQ*8,staff:1,duration:d.id});
  }
  const s=api.getSnapshot();
  assert.equal(s.events.length,16);
  for(const [i,e] of s.events.entries()) assert.equal(e.end-e.start,DURATIONS[i>>1].ticks);
  const id=api.place({...note,start:PPQ*40000,duration:'breve'});
  assert.equal(api.getSnapshot().song.bars,10002);
  api.configure({meter:3});
  assert.equal(api.getSnapshot().song.bars,13336);
  assert.throws(()=>api.configure({bars:2}));
  api.place({midi:62},id);assert.equal(api.getSnapshot().events.at(-1).midi,62);
  api.duplicateBar(0);assert.equal(api.getSnapshot().events.length,19);
  api.remove(id);assert.equal(api.getSnapshot().events.length,18);
});

test('round trip hydrates behavior, rejects invalid saves without partial replacement',()=>{
  const api=new StudioInterface();
  api.setTone('instrument','guitar');
  api.layer(0,'edit',{phase:30,delay:20});
  const data=JSON.parse(JSON.stringify(api.save()));
  assert.ok(!('end' in data.events[0]));
  const second=empty();second.open(data);
  assert.deepEqual(second.save(),data);
  for(const change of [
    s=>s.events[0].type='unregistered',s=>s.events[0].midi=132,
    s=>s.events[0].id=s.events[1].id,s=>s.events[1].trackId='unknown',
    s=>s.song.meter=0,s=>s.tracks[0].patch.layers[0].phase=900,
    s=>s.events[0].start=Number.NaN,s=>s.schemaVersion=4,
  ]) {
    const malformed=structuredClone(data);change(malformed);
    assert.throws(()=>second.open(malformed));
    assert.deepEqual(second.save(),data);
  }
  second.place(rest);
  assert.equal(second.getSnapshot().events[0].type,'rest');
  second.setTone('harmonics',5);
  assert.equal(second.save().tracks[0].patch.layers.length,5);
});

test('bar changes share a reversible timeline and time notes across tempo changes',()=>{
  const api=empty();
  api.newProject(false,{title:'Settings',key:'G',bpm:120,meter:4});
  api.setBar(1,{key:'B♭',meter:'6/8',bpm:60},true);
  api.setBar(3,{meter:3});
  api.place({...note,start:3*PPQ,duration:'half'});
  let s=api.getSnapshot();
  assert.equal(s.totalTicks,14*PPQ);
  assert.equal(s.seconds,8.5);
  assert.equal(atBar(s.timeline,2).key,'G');
  assert.equal(atBar(s.timeline,1).key,'B♭');
  assert.equal(sequence(s).notes[0].gate,1.5);
  assert.equal(sequence(s).notes[0].start,1.5);
  for(let i=0;i<=14*16;i++){
    const t=i*PPQ/16;
    assert.ok(Math.abs(tickAt(s.timeline,secondsAt(s.timeline,t))-t)<1e-7);
  }
  api.setBar(0,{bpm:150});
  assert.equal(atBar(api.getSnapshot().timeline,2).bpm,150);
  api.setBar(2,{key:'Dm'});
  api.setBar(3,{bpm:99,meter:'7/8'},true);
  api.configure({bars:5});
  s=api.getSnapshot();
  assert.equal(atBar(s.timeline,4).meter,3);
  assert.equal(atBar(s.timeline,4).bpm,150);
  assert.equal(atBar(s.timeline,4).key,'Dm');
  const save=api.save(),other=empty();
  other.open(save);
  assert.deepEqual(other.getSnapshot().timeline,s.timeline);
  for(const patch of [{key:'bad'},{meter:'4/7'},{bpm:0}]) {
    assert.throws(()=>api.setBar(2,patch));
    assert.deepEqual(api.save(),save);
  }
  api.setBar(1,{meter:null,bpm:null,key:null});
  assert.equal(atBar(api.getSnapshot().timeline,1).bpm,150);
  assert.equal(api.getSnapshot().events[0].midi,note.midi);
});

test('all keys, signatures, legacy saves, short last bars and bar copies',()=>{
  const api=empty(),legacy=api.save();
  delete legacy.song.key;delete legacy.song.changes;
  api.open(legacy);
  assert.equal(api.getSnapshot().song.key,'C');
  for(const key of KEYS) for(let midi=21;midi<=108;midi++){
    const {step,accidental}=spell(midi,key.id);
    assert.equal(stepMidi(step)+(accidental??adjustment(key.id,step)),midi);
  }
  assert.equal(spell(66,'G').accidental,null);
  assert.equal(spell(65,'G').accidental,0);
  api.setBar(0,{key:'B♭'});
  const bFlat=api.place({...note,midi:70});
  api.editSelection([bFlat],{accidental:0});
  assert.equal(api.getSnapshot().events[0].midi,71);
  api.remove(bFlat);
  for(const meter of METERS) {
    api.setBar(0,{meter},true);
    const map=api.getSnapshot().timeline;
    assert.equal(atBar(map,1).meter,4);
    for(let i=1;i<=4;i++) assert.equal(barIndex(map,barStart(map,i)-1),i-1);
  }
  api.newProject(false,{meter:4,bars:1});
  api.setBar(0,{meter:'3/8',bpm:135,key:'Em'},true);
  api.place({...note,duration:'breve'});
  assert.equal(api.getSnapshot().song.bars,3);
  api.duplicateBar(0);
  const s=api.getSnapshot();
  assert.equal(atBar(s.timeline,3).key,'Em');
  assert.equal(atBar(s.timeline,3).bpm,135);
  assert.equal(atBar(s.timeline,3).meter,'3/8');
  assert.equal(s.events[1].start,9.5*PPQ);
  assert.ok(s.events[1].end<=s.totalTicks);
});

test('multi-edit and copy preserve chords, rests, dynamics, offsets and history',()=>{
  const api=empty();
  const ids=new Set([api.place({...note,velocity:.4,string:1}),api.place({...note,midi:67}),
    api.place({...rest,start:2*PPQ,duration:'16th'})]);
  assert.equal(api.copy(ids),3);
  const before=api.save();
  const pasted=api.paste(16*PPQ);
  const s=api.getSnapshot();
  assert.equal(s.song.bars,5);
  assert.equal(s.events[3].velocity,.4);
  assert.equal(s.events[3].string,1);
  assert.equal(s.events[5].start,18*PPQ);
  assert.equal(s.events[5].type,'rest');
  assert.ok(pasted.every(id=>!ids.has(id)));
  api.undo();assert.deepEqual(api.save(),before);
  api.redo();api.editSelection(pasted,{ticks:PPQ,semitones:1});
  assert.equal(api.getSnapshot().events[3].midi,61);
  assert.equal(api.getSnapshot().events[5].start,19*PPQ);
  const moved=api.save();
  assert.throws(()=>api.editSelection(pasted,{length:'whole'}));
  assert.throws(()=>api.editSelection(pasted,{semitones:72}));
  assert.deepEqual(api.save(),moved);
  api.remove(pasted);assert.equal(api.getSnapshot().events.length,3);
  api.undo();assert.deepEqual(api.save(),moved);
  api.newProject();
  api.paste(0);
  assert.equal(api.getSnapshot().events.length,3);
  assert.equal(api.getSnapshot().events[0].trackId,api.getSnapshot().track.id);
});

test('staves keep independent sound, events, strings and selection with shared time',()=>{
  let updates=0;
  const api=new StudioInterface({player:{stop(){},update(){updates++;}}});
  api.newProject(false,{bpm:120});
  const first=api.getSnapshot().activeId;
  api.setTone('instrument','electric');
  api.setTone('brightness',64);
  const lead=api.place({...note,string:1});
  api.copy([lead]);
  const second=api.addTrack('nylon');
  assert.equal(api.getSnapshot().activeId,second);
  const [other]=api.paste(0);
  assert.notEqual(lead,other);
  const both=api.getSnapshot();
  assert.equal(both.rows.get(first)[0].tab.string,1);
  assert.equal(both.rows.get(second)[0].tab.string,1);
  api.place(rest);
  assert.equal(api.getSnapshot().rows.get(first)[0].id,lead);
  assert.throws(()=>api.place({midi:62},lead));
  api.remove(lead);
  assert.equal(api.getSnapshot().rows.get(first).length,1);
  api.undo();
  api.setBar(1,{meter:'6/8',key:'A',bpm:60});
  const changes=updates;
  api.selectTrack(first);
  assert.equal(updates,changes);
  assert.equal(api.getSnapshot().track.patch.brightness,64);
  assert.equal(sequence(api.getSnapshot()).notes.length,2);
  api.duplicateBar(0);
  const s=api.getSnapshot();
  assert.equal(s.events.length,4);
  const late=sequence(s).notes.slice(-2);
  assert.equal(late[0].start,11);
  assert.equal(late[0].start,late[1].start);
  assert.equal(late[0].gate,.5);
  const before=api.save();
  api.removeTrack(first);
  assert.equal(api.getSnapshot().activeId,second);
  assert.equal(api.getSnapshot().events.length,2);
  assert.throws(()=>api.removeTrack(second));
  api.undo();
  assert.deepEqual(api.save(),before);
  const otherApi=empty();
  otherApi.open(JSON.parse(JSON.stringify(before)));
  assert.deepEqual(otherApi.save(),before);
  for(const change of [doc=>doc.activeId='missing',doc=>doc.tracks[1].id=first,
    doc=>doc.tracks[1].muted=1,doc=>doc.tracks[1].instrument='missing',doc=>doc.events[1].trackId='missing']) {
    const invalid=structuredClone(before);change(invalid);
    assert.throws(()=>otherApi.open(invalid));
    assert.deepEqual(otherApi.save(),before);
  }
});

test('bass tuning keeps low E and changes fingering without transposing notes',()=>{
  const api=empty();
  api.setTone('instrument','acousticBass');
  const id=api.place({...note,midi:28,string:3});
  assert.deepEqual(api.getSnapshot().events[0].tab,{string:3,fret:0});
  assert.throws(()=>api.place({...note,string:5,midi:40}));
  api.copy([id]);
  api.setTone('instrument','electric');
  assert.equal(api.getSnapshot().events[0].midi,28);
  assert.equal(api.getSnapshot().events[0].tab,undefined);
  api.addTrack('guitar');
  const [copy]=api.paste(0);
  const e=api.getSnapshot().events.find(e=>e.id===copy);
  assert.equal(e.string,null);assert.equal(e.midi,28);
  api.setTone('instrument','electricBass');
  assert.deepEqual(api.getSnapshot().rows.get(api.getSnapshot().activeId)[0].tab,{string:3,fret:0});
});

test('mixed render equals summed tracks, honors per-track releases, mute and solo, and ignores edit focus',()=>{
  const api=empty();
  api.configure({bars:1,bpm:240});
  const first=api.getSnapshot().activeId;
  api.setTone('release',1300);api.setTone('volume',70);
  api.place({...note,duration:'whole'});
  const one=render(api);
  const second=api.addTrack('electricBass');
  api.setTone('release',200);
  api.place({...note,midi:40,duration:'whole'});
  const sum=render(api);
  const plan=sequence(api.getSnapshot());
  assert.equal(plan.length,2.3);assert.equal(plan.level,100);
  api.selectTrack(first);assert.deepEqual(render(api),sum);
  api.mixTrack(second,'solo');
  const two=render(api);
  assert.equal(sequence(api.getSnapshot()).length,1.2);
  for(let i=0;i<sum.length;i++) assert.ok(Math.abs(sum[i]-one[i]-two[i])<.00002);
  api.mixTrack(first,'solo');assert.deepEqual(render(api),sum);
  api.mixTrack(second,'muted');assert.deepEqual(render(api),one);
  api.mixTrack(first,'muted');assert.equal(peak(render(api)),0);
  assert.equal(sequence(api.getSnapshot()).notes.length,0);
  api.undo();assert.deepEqual(render(api),one);
  api.newProject();
  api.configure({bars:1,bpm:240});
  for(const instrument of ['electric','piano','acousticBass','doubleBass','nylon']) {
    if(instrument==='electric') api.setTone('instrument',instrument);else api.addTrack(instrument);
    for(const midi of [40,47,52,57,60,64]) api.place({...note,midi,velocity:1,duration:'whole'});
  }
  const dense=sequence(api.getSnapshot());
  const output=normalizedRenderer(dense);
  const meter=new Loudness();meter.add(output.render(0,dense.frames));
  assert.ok(meter.result().integrated<=TARGET+.1);
  assert.ok(meter.result().truePeak<=PEAK_DB+.05);
});

test('all measured instruments render finite distinct tones across registers',()=>{
  const api=empty(),fingerprints=new Set();
  api.place(note);
  for(const instrument of Object.keys(INSTRUMENTS)){
    api.setTone('instrument',instrument);
    const track=api.getSnapshot().track;
    for(const midi of [21,55,60,69,84,108]) {
      const modes=spectrum(track,midi);
      assert.ok(modes.length&&modes.every(t=>isFinite(t.gain)&&isFinite(t.hz)));
    }
    const wave=render(api);
    assert.ok(wave.every(Number.isFinite)&&peak(wave)>.005);
    fingerprints.add(wave.slice(500,1000).join(','));
  }
  assert.equal(fingerprints.size,Object.keys(INSTRUMENTS).length);
});

test('TAB assigns separate strings and flags impossible pitches',()=>{
  const events=[64,63,60,30].map(midi=>({...note,midi,id:String(midi)}));
  const tab=tabPositions(events);
  assert.equal(tab.size,3);
  assert.equal(new Set(Array.from(tab.values(),p=>p.string)).size,3);
  assert.equal(tab.get('64').fret,0);assert.equal(tab.has('30'),false);
});

test('single sine, offset, polarity cancellation and release to silence',()=>{
  const api=empty();api.place(note);api.setTone('sine');
  const original=render(api);
  assert.ok(peak(original)>.1);
  api.layer(0,'duplicate');
  api.layer(1,'edit',{invert:true});
  assert.ok(peak(render(api))<1e-7);
  api.layer(1,'edit',{delay:25});
  assert.deepEqual(render(api,0,1100),original.slice(0,1100));
  api.layer(1,'remove');
  api.layer(0,'edit',{delay:25});
  assert.equal(peak(render(api,0,1200)),0);
  assert.equal(peak(render(api,RATE*2)),0);
  api.setTone('volume',0);assert.equal(peak(render(api)),0);
});

test('random-access blocks match a continuous render, patches differ, Nyquist guard',()=>{
  const api=new StudioInterface();
  const full=render(api,0,RATE*2);
  const block=render(api,30000,4096);
  for (let i=0;i<block.length;i++) assert.ok(Math.abs(block[i]-full[i+30000])<1e-6);
  api.setTone('instrument','guitar');
  assert.notDeepEqual(block,render(api,30000,4096));
  const track={instrument:'piano',patch:makePatch('piano')};
  assert.ok(spectrum(track,108).every(t=>t.hz<RATE/2));
  assert.ok(peak(full)<1);
});

test('FFT recovers sine pitch and amplitude, with cancellation in summed signal',()=>{
  const fft=new Fourier();
  const samples=Float32Array.from({length:fft.size},(_,i)=>.75*Math.sin(2*Math.PI*40*i/fft.size));
  fft.analyze(samples);
  assert.ok(Math.abs(fft.magnitude(40)-.75)<1e-6);
  assert.ok(fft.magnitude(37)<1e-6);
  const api=empty();api.place(note);api.setTone('sine');api.layer(0,'duplicate');api.layer(1,'edit',{invert:true});
  fft.analyze(render(api));
  for(let i=0;i<fft.size/2;i++) assert.ok(fft.magnitude(i)<1e-7);
});

test('stereo 24-bit PCM header, sample length and release tail',async()=>{
  const api=empty();api.configure({bars:1,bpm:240});api.place({...note,duration:'whole'});
  const plan=sequence(api.getSnapshot());
  assert.ok(plan.length>1);
  const wav=await audioFile('wav',plan,new Renderer(plan),()=>{});
  const b=Buffer.from(await wav.arrayBuffer());
  assert.equal(b.toString('ascii',0,4),'RIFF');
  assert.equal(b.readUInt16LE(22),2);assert.equal(b.readUInt32LE(24),48000);
  assert.equal(b.readUInt16LE(34),24);assert.equal(b.length,44+plan.frames*6);
});

test('export trim rechecks gating when a long release falls below the absolute gate',()=>{
  const m=new Loudness();
  m.blocks=[-13.39,-15.34,-16.47,-17.33,-17.88,-18.64,-19.31,-20.75,-22.82,-25.46,
    -30.28,-37,-40.72,-44.04,-47.69,-52.18,-56.99,-62.87,-69.3].map(db=>10**((db+.691)/10));
  const {factor}=m.result(),after=new Loudness();
  after.blocks=m.blocks.map(p=>p*factor**2);
  assert.ok(Math.abs(after.result().integrated-TARGET)<.001);
});

test('K-weighted meter, gating and no gain on quiet material',()=>{
  const tone=Float32Array.from({length:RATE},(_,i)=>.1*Math.sin(2*Math.PI*1000*i/RATE));
  const silence=new Float32Array(RATE);
  const meter=new Loudness();
  meter.add([tone,tone]);
  const reading=meter.result();
  assert.ok(Math.abs(reading.integrated+20)<.1);
  assert.ok(Math.abs(reading.truePeak+20)<.2);
  assert.ok(reading.factor<1);
  const quiet=new Loudness();
  quiet.add([silence,silence]);
  assert.equal(quiet.result().factor,1);
  tone.forEach((v,i)=>tone[i]=v*.01);
  quiet.add([tone,tone]);
  assert.equal(quiet.result().factor,1);
});

test('dense fortissimo chords and 128 coherent copies stay within export and live limits',()=>{
  const api=empty();
  api.configure({bars:1,bpm:240});
  for(const instrument of [...Object.keys(INSTRUMENTS),'sine']) {
    if(instrument==='sine') {
      api.newProject();api.configure({bars:1,bpm:240});api.setTone('sine');
      const layer=api.getSnapshot().track.patch.layers[0];
      api.setTone('layers',Array.from({length:128},()=>({...layer,db:6})));
      api.place({...note,duration:'whole',velocity:1});
    } else {
      api.setTone('instrument',instrument);api.setTone('brightness',100);
      for(let midi=45;midi<61;midi++) api.place({...note,midi,duration:'half',velocity:1});
    }
    const plan=sequence(api.getSnapshot());
    const normalized=normalizedRenderer(plan);
    // Total attenuation includes the fixed calibration before the meter.
    assert.ok(normalized.result.factor*channelTrim(plan.notes[0].track)<.2);
    const meter=new Loudness();
    meter.add(normalized.render(0,plan.frames));
    const result=meter.result();
    assert.ok(result.integrated<=TARGET+.1);
    assert.ok(result.truePeak<=PEAK_DB+.01);
    assert.ok(result.momentary<=MOMENTARY_MAX+.01);
    const live=new LiveLevel(),output=new Loudness();
    const source=new Renderer(plan);
    for(let i=0;i<RATE;i+=12000) output.add(live.apply(source.render(i,12000),100));
    const active=output.result();
    assert.ok(active.truePeak<=PEAK_DB+.1);
    assert.ok(active.integrated<-22);
    console.log(instrument,'export LUFS / dBTP',result.integrated.toFixed(2),result.truePeak.toFixed(2),
      'live LUFS / dBTP',active.integrated.toFixed(2),active.truePeak.toFixed(2));
  }
});
