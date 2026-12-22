import test from 'node:test';
import assert from 'node:assert/strict';
import Studio from '../src/core/StudioInterface.js';
import {decodedSource} from '../src/audio/clip.js';
import {scanSustains} from '../src/audio/scanSustains.js';
import {frequency,makePatch,builtins} from '../src/music/definitions.js';
import {maxInstrumentBytes,withTake} from '../src/music/references.js';
import {audition} from '../src/audio/performance.js';
import {boreBand,columnBand,columnPeak,betweenColumns} from '../src/audio/boreMotion.js';
import {workshopWind} from '../src/audio/workshopWind.js';
import {Renderer,voiceSpectrum,RATE} from '../src/audio/synthesis.js';

function exercise(parts){
  const x=new Float32Array(Math.ceil(parts.reduce((s,[,seconds,gap=.21])=>s+seconds+gap,.15)*RATE));
  let at=4800;
  for(const [midi,seconds,gap=.21] of parts){
    const n=Math.round(seconds*RATE);
    for(let i=0;i<n;i++){
      const t=i/RATE;
      const a=t*2*Math.PI*frequency(midi);
      const wave=midi===36?Math.sin(a*8)+Math.sin(a*9)+Math.sin(a*11)+.2*Math.sin(a):
        Math.sin(a)+.42*Math.sin(2*a)+.28*Math.sin(3*a);
      x[i+at]=.23*wave*Math.min(1,t/.038,(n-i)/2400);
    }
    at+=n+Math.round(gap*RATE);
  }
  return decodedSource([x]);
}
const blank=()=>{const api=new Studio();api.newProject();return api;};
const signal=(p,i,n=3200)=>new Renderer(p).render(i,n)[0];
const energy=x=>Math.hypot(...x);

test('scan separates short and held takes on one key, restores a weak fundamental and round-trips the map',async()=>{
  const {notes}=await scanSustains(exercise([[72,1.8],[36,.22],[48,.23],[60,.18],[72,.22]]));
  assert.deepEqual(notes.map(n=>[n.midi,n.style]),[[72,'held'],[36,'staccato'],[48,'staccato'],[60,'staccato'],[72,'staccato']]);
  const api=blank();
  for(const family of ['brass','wind','reed','bow']){
    const data=api.buildScanned('Exercise',notes,family);
    const t=api.inspectBoard(data);t.humanize=0;
    const {styles}=data.profile.references;
    assert.equal(styles.length,4);
    assert.deepEqual(styles.map(n=>n.steps),[-36,-24,-12,0]);
    const hit=audition(t,[72],{accent:'staccato'},.2);
    assert.ok(voiceSpectrum(hit.notes[0]).some(t=>t.bore?.detached),family);
    const long=audition(t,[72],{},4);
    assert.ok(!voiceSpectrum(long.notes[0]).some(t=>t.bore?.detached));
    assert.ok(energy(signal(long,3*RATE))>.02,family);
    assert.ok(energy(signal(audition(t,[36],{},3),2*RATE))>.02,family);
    assert.equal(api.removeStyle(data,1).profile.references.styles.length,3);
    assert.deepEqual(withTake(data.profile,'repeat',notes[1].fit).references.styles,styles);
    api.applyBoard(data);
    const other=blank();other.open(JSON.parse(JSON.stringify(api.save())));
    const restored=other.getSnapshot().track;
    assert.equal(restored.profile.references.styles.length,4);
    assert.equal(restored.board.family,family);
    const bad=api.save();
    const active=bad.profiles.find(n=>n.references?.styles);
    active.references.styles[0].fit.column.bands[0]=[990,'!!'];
    const before=api.save();
    assert.throws(()=>api.open(bad));
    assert.deepEqual(api.save(),before);
  }
});

test('unrecorded short notes use neighboring short attacks without changing the measured keys',async()=>{
  const {notes}=await scanSustains(exercise([[72,1.8],[36,.22],[60,.24]]));
  const api=blank();
  for(const family of ['brass','wind','reed','bow']){
    const data=api.buildScanned('Exercise',notes,family);
    const t=api.inspectBoard(data);
    const original=JSON.stringify(t.profile);
    const played=audition(t,[48],{accent:'staccato'},.2);
    const [a,b]=t.profile.references.styles.map(s=>s.fit.column);
    const middle=betweenColumns(a,36,48,[[60,b]]);
    const band=columnBand(middle,0),low=boreBand(a.bands,0),high=boreBand(b.bands,0);
    const power=({values,peak},i)=>peak**2*(values[i]**2+values[i+1]**2);
    assert.equal(columnPeak(middle,0),band.peak);
    assert.ok(Math.abs(power(band,6)-.5*(power(low,6)+power(high,6)))<.2);
    assert.deepEqual(band.values.slice(20),low.values.slice(20));
    const tones=voiceSpectrum(played.notes[0]);
    assert.ok(tones.some(t=>t.bore?.detached&&t.mode===1&&t.bore.peak===band.peak),family);
    if(family!=='bow'){
      const at=midi=>workshopWind(t,midi,.85,played.notes[0]).column;
      assert.equal(at(48).weight,.5);
      for(const k of [32,36,60,75])assert.ok(!at(k).neighbor);
      assert.ok(!workshopWind(t,48,.85,{connected:true,gate:.12}).column.neighbor);
    }
    const signalAll=signal(played,0,7600);
    assert.ok(signal(played,1357).every((v,i)=>Math.abs(v-signalAll[1357+i])<1e-6));
    assert.equal(JSON.stringify(t.profile),original);
  }
});

test('held scale separates connected pitches and ignores silence and repeated anchors',async()=>{
  const {notes}=await scanSustains(exercise([[55,.75,0],[62,.85,0],[67,.68],[62,1.45]]));
  assert.deepEqual(notes.map(n=>n.midi).sort(),[55,62,67]);
  assert.ok(notes.find(n=>n.midi===62).length>1.25);
  const result=await scanSustains(decodedSource([new Float32Array(RATE)]));
  assert.equal(result.notes.length,0);
});

test('all built-in string staves play arco and pizzicato and can seek into held notes',()=>{
  for(const [instrument,info] of Object.entries(builtins)){
    if(info.family!=='plucked')continue;
    const track={instrument,patch:makePatch(instrument),humanize:0};
    const key=info.preview??55;
    const bow=audition(track,[key],{touch:'arco'},3);
    const pluck=audition(track,[key],{touch:'pizzicato'},3);
    const late=signal(bow,2*RATE+125);
    assert.ok(late.every(Number.isFinite)&&energy(late)>.01,instrument);
    assert.ok(energy(signal(pluck,800))>.01,instrument);
    assert.ok(voiceSpectrum(bow.notes[0]).some(t=>t.draw));
    assert.ok(!voiceSpectrum(pluck.notes[0]).some(t=>t.draw));
    assert.notDeepEqual(signal(bow,750),signal(pluck,750));
  }
});

test('violin and cello use measured bowed and plucked takes in presets and editable copies',()=>{
  const api=blank();
  for(const id of ['violin','cello']){
    const data=api.presetBoard(id);
    assert.ok(JSON.stringify(data).length<maxInstrumentBytes);
    assert.ok(data.profile.references.styles.filter(n=>n.style==='pizzicato').length>=4);
    api.addTrack(id);
    const preset=api.getSnapshot().track,portable=api.inspectBoard(data);
    preset.humanize=portable.humanize=0;
    for(const style of ['normal','pizzicato']){
      const preview=t=>audition(t,[data.board.root],{touch:style},2.8);
      const plan=preview(preset);
      const sounds=voiceSpectrum(plan.notes[0]);
      assert.ok(sounds.some(t=>style==='normal'?t.bore:t.detail));
      const [x]=new Renderer(plan).render(0,2.6*RATE);
      const seek=signal(preview(portable),48891);
      assert.ok(seek.every((a,i)=>Math.abs(a-x[48891+i])<1e-6));
    }
    delete data.profile.references.styles;
    const own=api.inspectBoard(data);
    const pluck=audition(own,[data.board.root],{touch:'pizzicato'},2);
    assert.ok(energy(signal(pluck,600))>3*energy(signal(pluck,RATE)));
  }
});
