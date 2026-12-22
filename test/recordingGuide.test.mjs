import test from 'node:test';
import assert from 'node:assert/strict';
import Studio from '../src/core/StudioInterface.js';
import {fitSound} from '../src/audio/fitSound.js';
import {soundCheck} from '../src/audio/soundCheck.js';
import {Loudness} from '../src/audio/Loudness.js';
import {frequency} from '../src/music/definitions.js';
import {withTake,withoutPitch,mappedNotes} from '../src/music/references.js';
import {takeEvidence} from '../src/music/recordingGuide.js';
import {scanSustains} from '../src/audio/scanSustains.js';
import {decodedSource,excerpt} from '../src/audio/clip.js';

function note(midi,span=.7,lead=.08,tail=.18){
  return Float32Array.from({length:Math.round((span+lead+tail)*48000)},(_,i)=>{
    const t=i/48000-lead,a=t*frequency(midi)*2*Math.PI;
    if(t<0||t>=span)return 0;
    return .18*Math.min(1,t/.014,(span-t)/.12)*(Math.sin(a)+.44*Math.sin(2*a)+.33*Math.sin(3*a));
  });
}
function studio(analyze=soundCheck){
  const api=new Studio({workshop:{analyze}});
  api.newProject();
  return api;
}
function pluck(midi){
  const {profile:fit,clean}=fitSound(note(midi),0,true);
  return {fit,midi,clean};
}

test('report separates uncertain pitch, clipped or missing attack and estimated or incomplete release',()=>{
  const good=pluck(57).fit;
  const read=x=>takeEvidence(fitSound(x,0,true).profile);
  assert.deepEqual(takeEvidence(good),{pitch:'Clear',attack:'Clear',release:'Captured',cents:0});
  assert.equal(read(note(57,.7,0)).attack,'At start');
  assert.equal(read(note(57).map(v=>v*6)).attack,'Clipping risk');
  assert.equal(read(note(57).slice(0,24000)).release,'At end');
  const cut=note(57);cut.fill(0,20000);
  assert.equal(read(cut).release,'Abrupt');
  const mixed=takeEvidence({...good,capture:{...good.capture,context:'mixed'}});
  assert.equal(mixed.release,'Estimated');assert.equal(mixed.attack,'Overlap');
  assert.equal(takeEvidence({...good,rootHz:frequency(57.46)}).pitch,'Between keys');
  assert.equal(takeEvidence({...good,pitched:false}).pitch,'Unclear');
  const {capture,...old}=good;
  assert.equal(takeEvidence(old).release,'Unverified');
});

test('leaving out the middle pitch re-roots the comparison only and excludes every version of that note',async()=>{
  const api=studio(),notes=[52,57,64].map(pluck);
  const data=api.buildPlucks('Three strings',notes);
  data.profile=withTake(data.profile,'soft',notes[1].fit);
  data.board.tracking={0:'fixed'};
  const before=structuredClone(data),score=api.save();
  const guide=api.recordingGuide(data);
  assert.deepEqual(guide.tests.map(t=>[t.midi,t.lower,t.upper]),[[57,52,64]]);
  const draft=withoutPitch(data,57);
  assert.equal(draft.board.root,52);assert.equal(draft.board.tracking,undefined);
  assert.deepEqual(mappedNotes(draft.profile),[0,12]);
  assert.ok(!JSON.stringify(draft).includes(notes[1].fit.frames.data));
  const clips=await api.checkOmitted(data,guide.tests[0],null,notes[1].clean);
  assert.ok(!clips.test.restored&&clips.shift.restored);
  assert.ok(clips.test.end>400&&clips.test.end<900);
  assert.ok(clips.model.signal.every(v=>Number.isFinite(v)&&Math.abs(v)<.105));
  assert.throws(()=>api.checkOmitted(data,{midi:52,style:'normal'}),/interior/);
  assert.deepEqual(data,before);assert.deepEqual(api.save(),score);
  data.board.unpitched=true;
  assert.deepEqual(api.recordingGuide(data).tests,[]);
  data.board.unpitched=false;
  data.profile.references.takes.high.fit=notes[1].fit;
  assert.deepEqual(api.recordingGuide(data).tests,[]);
});

test('suggested pitch fills a gap without replacing a recorded key and supports a targeted retake',()=>{
  const api=studio(),notes=[40,56,60].map(pluck);
  const data=api.buildPlucks('Wide span',notes);
  const {next}=api.recordingGuide(data);
  assert.equal(next.midi,48);
  assert.ok(next.map&&!next.replace);
  const short=fitSound(note(48).slice(0,25000),0,true).profile;
  const filled=api.setMappedPitch(data,next,short);
  assert.deepEqual(mappedNotes(filled.profile),[-16,-8,0,4]);
  assert.deepEqual(mappedNotes(data.profile),[-16,0,4]);
  assert.throws(()=>api.setMappedPitch(filled,next,short),/suggested key/);
  const [low,mid,high]=[51,55,60].map(pluck);
  const first=api.buildPlucks('Retake',[low,mid,high,{midi:57,fit:fitSound(note(57).slice(0,25000),0,true).profile}]);
  const correction=api.recordingGuide(first).next;
  assert.equal(correction.midi,57);
  assert.ok(correction.map&&correction.replace);
  const fixed=api.setMappedPitch(first,correction,pluck(57).fit);
  assert.equal(api.recordingGuide(fixed).rows.find(t=>t.midi===57).release,'Captured');
  assert.deepEqual(fixed.profile.references.takes,first.profile.references.takes);
  assert.deepEqual(mappedNotes(fixed.profile),mappedNotes(first.profile));
  api.applyBoard(fixed);
  const saved=api.save();api.open(saved);
  assert.deepEqual(api.save(),saved);
});

test('held and staccato evidence stay independent through comparison, validation, save and reload',async()=>{
  const raw=new Float32Array(7*48000);
  const parts=[[72,1.45],[36,.24],[48,.23],[60,.21],[72,.22]];
  parts.forEach(([midi,span],i)=>raw.set(note(midi,span),i?48000*(i+1):0));
  const source=decodedSource([raw]);
  const {notes}=await scanSustains(source);
  const api=studio(async request=>{
    if(request.op==='fit')return fitSound(await excerpt(source,request.start,request.length),0);
    assert.equal(request.reference.style,'staccato');
    assert.equal(request.track.profile.references.styles.length,3);
    return soundCheck(request);
  });
  const data=api.buildScanned('Five notes',notes,'brass');
  const {tests,ranges,next}=api.recordingGuide(data);
  assert.deepEqual(ranges.map(r=>r.keys),[[72],[36,48,60,72]]);
  assert.equal(next.midi,36);
  assert.deepEqual(tests.map(t=>t.midi),[48,60]);
  const retained=await api.keepTestTake(data,notes,'mix',0);
  const clips=await api.checkOmitted(data,tests[0],retained);
  assert.ok(!clips.test.restored);
  const levels=Object.values(clips).map(c=>{
    const m=new Loudness();m.add([c.signal,c.signal]);return m.result().integrated;
  });
  assert.ok(Math.max(...levels)-Math.min(...levels)<.3);
  const other=await api.checkOmitted(data,tests[1],retained);
  assert.ok(other.test.restored);
  api.applyBoard(data);
  const save=api.save();
  assert.ok(!JSON.stringify(save).includes('"clean"'));
  api.open(structuredClone(save));
  const loaded=api.getSnapshot().track;
  assert.deepEqual(api.recordingGuide(loaded),api.recordingGuide(data));
  for(const patch of [{matches:65},{lead:-1},{context:'wrong'},{clipped:1},{extra:0}]){
    const bad=structuredClone(save);
    Object.assign(bad.profiles[0].references.styles[0].fit.capture,patch);
    assert.throws(()=>api.open(bad),/recording measurements/);
    assert.deepEqual(api.save(),save);
  }
});
