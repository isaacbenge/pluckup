import {playableString} from '../music/captures.js';
import {gracePitch} from '../music/rhythm.js';
import {boreRoom,effectTail} from './Room.js';
import {pattern,adjustGate} from './gestures.js';
import {stringContact} from './strings.js';
import {stringShift} from './stringResponse.js';
import {STRIDE,vibratoFor,vibratoShift} from './stringVibrato.js';
import {airPitch,windTrace} from './air.js';
import {sourceMix} from '../music/workshop.js';
import {recordingSpan} from '../music/references.js';
import {single,paired} from './touch-data.js';
import {baseline,levels,humanAmount,randomFor,touchVelocity,stringed,usesBow} from '../music/expression.js';
import {clamp,instrumentInfo} from '../music/definitions.js';

// Time and pitch are relative to the written note. The score never gains
// synthetic notes when a player changes technique.
const spreads={strumDown:.014,strumUp:.011,sweepDown:.094,sweepUp:.094,arpeggio:.135,rollUp:.04,rollDown:.04};
const strokes={down:1,up:-1,strumDown:1,strumUp:-1,sweepDown:1,sweepUp:-1};
const stops={light:[.54,.11],chug:[.17,.047],chunk:[.058,.033],dead:[.114,.047],
  choke:[.103,.016],snap:[.238,.062],grazed:[.13,.049],behind:[.32,.09],scrape:[.58,.052]};
const articulation={short:.16,staccato:.46,marcato:.74,tenuto:1.06,ring:1.55};
// Choose adjacent measured attacks together so the dependencies between
// force, contact, timbre and pitch survive. Dyads share one hand gesture.
function measured(bank,random) {
  const index=Math.floor((random()+1)*bank.length/2);
  const a=bank[index],b=bank[(index+1)%bank.length];
  const w=(1+random())*.125;
  return a.map((x,i)=>x*(1-w)+b[i]*w);
}
function playNote(out,track,event,when,duration,index,count,lowest) {
  const playing={...baseline,...event.playing};
  const {accent,touch,stroke,motion,interval}=playing;
  const distance=Number(interval);
  const sweep=stroke==='sweepDown'||stroke==='sweepUp';
  const rank=strokes[stroke]===-1||playing.keyAction==='rollDown'?count-1-index:index;
  const spread=Math.min(spreads[stroke]??spreads[playing.keyAction]??0,duration*.66/Math.max(1,count-1));
  const lag=rank*spread;
  let sustain=(duration-lag)*(articulation[accent]??1);
  if(accent==='staccato')sustain=Math.min(.24,sustain);
  if(accent==='short')sustain=Math.min(.085,sustain);
  const pad=track.board?.pads[event.pad];
  const follow=!!(track.profile||instrumentInfo[track.instrument].capture)&&track.patch.resonance&&pad?.gate!=='hit'&&!playing.sourceLength;
  if(pad?.gate==='hit')sustain=Math.max(.12,recordingSpan(track.profile,sourceMix(track.profile,track.board),track.board,event.midi));
  if(sweep&&rank<count-1)sustain=spread*.84;
  if(touch==='choke')sustain=Math.min(sustain,Math.max(.014,.111-lag));
  const [maxGate,maxTail]=stops[touch]??[Infinity,Infinity];
  const tail=Math.min(track.patch.release/1000,maxTail,sweep?.014:accent==='short'||accent==='staccato'?.055:Infinity);
  const delay=Math.max(...track.patch.layers.map(l=>l.delay))/1000;
  const strength=humanAmount(track)/100;
  const random=randomFor(`${track.take}.${event.id}.${event.midi}`);
  const bowed=usesBow(track,playing);
  const finger=!bowed&&strength>0&&stringed(track.instrument);
  const together=finger&&count>1&&!spread;
  const shared=together?randomFor(track.take+'-hand-'+lowest.id):null;
  const direction=strokes[stroke]??(stroke==='alternate'?(event.upstroke?-1:1):0);
  const rake=['rake','reverseRake'].includes(stroke)?Math.min(.083,sustain*.34,maxGate*.45):0;
  const legato=motion==='hammer'||motion==='pull';
  const trill=motion==='trill';
  const repeat=stroke==='tremolo'||trill;
  const grace=event.grace||playing.grace;
  const plucked=!bowed&&track.profile&&track.patch.resonance&&stringed(track.instrument);
  // A grace pluck can disappear under several simultaneous attacks.
  // Borrow a little lead time in a chord, keeping the end beat intact.
  if(grace&&plucked&&count>1&&!spread){
    const lead=Math.min(when,.067,sustain*.15);
    when-=lead;
    sustain+=lead;
  }
  const graceTime=plucked?Math.min(.26,.096/sustain):Math.min(.19,.076/sustain);
  let gesture;
  if(grace){
    const rest=1-graceTime;
    gesture=[[gracePitch({...event,grace})-event.midi,0,graceTime,plucked?.94:.67]];
    if(legato)gesture.push([0,graceTime,rest*.38,1],
      [distance*(motion==='pull'?-1:1),graceTime+rest*.38,rest*.62,1]);
    else gesture.push([0,graceTime,rest,1]);
  }else gesture=pattern(playing,sustain,event.midi);
  const attacks=gesture?gesture.length:repeat?Math.max(legato?2:1,Math.round(sustain/(trill?.112:.1))):legato?2:1;
  // Keep the grid anchored, including the end of the last note. Jitter
  // lives inside that window and cannot reorder a fast sweep.
  for(let i=0;i<attacks;i++) {
    const step=gesture?.[i];
    const at=step?step[1]*sustain:legato&&!repeat&&i?sustain*.38:sustain*i/attacks;
    const span=step?step[2]*sustain:legato&&!repeat&&!i?sustain*.38:sustain*(i+1)/attacks-at;
    const target=legato&&i>=Math.max(1,Math.round(attacks*.38));
    const linked=(trill&&i>0)||(target&&!repeat)||Boolean(event.connected&&!i||grace&&plucked&&i);
    const change=step?step[0]:target||(trill&&i%2)?distance*(motion==='pull'?-1:1):0;
    const pick=stroke==='tremolo'?(i%2?-1:1):direction;
    const start=when+lag+at;
    const gate=Math.min(maxGate,span);
    // A short key release should never swamp the following few notes.
    const release=Math.min(tail,i<attacks-1?.038:Infinity,follow?.008+gate*.27:Infinity);
    let jitter=(random()+1)*strength*Math.min(.009,gate*.1,spread?spread*.3:Infinity);
    let force=random()*strength,detune=0,color=0,contact=0;
    if(finger) {
      const [db,attack,treble,cents,lagMs]=together?measured(paired,shared):measured(single,random);
      // One tilt exponent changes the sixth harmonic by about 15.6 dB.
      // Velocity already contributes to the upper partial balance.
      force=10**(strength*db/20)-1+force*.026;
      color=treble*strength/15.6-force*.24;
      contact=10**(strength*attack/20)-1;
      detune=cents*strength;
      if(together) {
        const position=index/(count-1);
        const lag=Math.abs(lagMs)*(lagMs>0?position:1-position);
        jitter=jitter*.16+strength*Math.min(gate*.22,lag/1000);
      }
    } else force*=.14;
    const curve=playing.curve;
    const velocity=touchVelocity(event.velocity*(pad?pad.velocity/85:1)*(step?.[3]??1),
      curve?{...playing,dynamic:'normal'}:playing,force);
    detune+=random()*strength*(finger?.45:2);
    color+=random()*strength*(finger?.022:.12);
    contact+=random()*strength*(finger?.035:.13);
    const seed=strength?random():0;
    if(!velocity) continue;
    const voice={track,bowed,midi:event.midi+change,start,gate,velocity,rank,string:event.string,
      air:instrumentInfo[track.instrument].engine==='air',
      connected:Boolean(event.connected||i&&gesture&&(grace||playing.ornament!=='normal')),sympathy:event.sympathy,pedalLeft:event.pedalLeft,
      pad:event.pad,choke:pad?.choke,playing,pick,linked,release,jitter,detune,color,contact,seed,follow,rake:i===0?rake:0};
    if(grace&&!i)voice.grace=true;
    // A louder initial string need not stay dominant as a chord rings.
    // Vary each contact independently and keep the variation on Fourier
    // detail too, even when the oscillator layer has been turned down.
    if(finger&&track.profile){
      // In the paired plucks the higher string led some attacks, then
      // receded. Scale by interval, independent of the chosen root key.
      const upper=together&&count===2?Math.min(1,(event.midi-lowest.midi)/8)*Math.sqrt(strength):0;
      voice.pluck={attack:clamp(contact+seed*strength*.17,-.32,.32),
        loss:strength*.3*(1+seed),upper};
    }
    if(curve){
      const from=levels[curve.from],to=levels[curve.to];
      const a=curve.a+(curve.b-curve.a)*at/sustain;
      const b=curve.a+(curve.b-curve.a)*Math.min(1,(at+span)/sustain);
      const gain=t=>from*(to/from)**t;
      voice.ramp={from:gain(a),to:gain(b),span:gate};
    }
    if(bowed){
      const detached=accent==='staccato'||accent==='short';
      voice.release=Math.min(voice.release,detached?.075:.24);
    }
    if(voice.air&&track.patch.resonance){
      voice.trace=windTrace(voice);
      const family=instrumentInfo[track.instrument].family;
      const mapped=track.profile?.column;
      if(boreRoom(track,voice)&&attacks===1&&!voice.connected&&(!follow||mapped)){
        // Stop the lip or reed drive at the gate. Leave room for the
        // resonating column and early reflections after a detached attack.
        const detached=gate<.18||accent==='staccato'||accent==='short';
        const factor=track.instrument==='trombone'&&detached?2.25:family==='brass'?1.32:1.12;
        const scale=mapped&&detached?.49/(instrumentInfo[track.instrument].defaults.release/1000):factor;
        voice.release=Math.min(.6,track.patch.release/1000*scale);
      }
    }
    adjustGate(voice,track);
    if(event.slur&&i===attacks-1){
      voice.gate+=Math.min(.042,span*.14);
      voice.release=Math.min(.065,voice.release);
    }
    if(plucked&&(motion==='vibrato'||motion==='wide'))
      voice.vibrato=vibratoFor(voice,count,index,strength);
    voice.end=start+voice.gate+voice.release+delay;
    out.push(voice);
  }
}

export function playChord(out,track,events,start,gateFor) {
  track=playableString(track);
  if(events.length===1){
    const e=events[0],key=e.playing?.keyAction;
    const offsets=key==='forearm'?Array.from({length:13},(_,i)=>i-6):key==='cluster'?[0,1,2,3,4,5]:key==='fifth'?[0,7]:null;
    if(offsets)events=offsets.map(step=>({...e,midi:e.midi+step,velocity:e.velocity*(key==='forearm'?.37:key==='cluster'?.54:.85)}));
  }
  const singleStop=events.length===1&&events[0].playing?.stroke==='double';
  const sorted=singleStop?[events[0],{...events[0],midi:events[0].midi+7}]:
    events.length>1?[...events].sort((a,b)=>a.midi-b.midi):events;
  sorted.forEach((e,i)=>playNote(out,track,e,start,gateFor(e),i,sorted.length,sorted[0]));
}
export function audition(track,pitches,playing=baseline,gate=.85,take=0,pad,scale=false) {
  const notes=[];
  const count=scale?pitches.length:playing.stroke==='alternate'&&gate>=.9?4:1;
  for(let beat=0;beat<count;beat++) {
    const events=(scale?[pitches[beat]]:pitches).map((midi,i)=>({id:'preview'+take+'-'+beat+'-'+i,midi,playing,pad,
      velocity:.85,upstroke:Boolean(beat%2)}));
    const span=scale?gate:gate/count;
    playChord(notes,track,events,beat*span,()=>scale&&beat===count-1?span*2:span);
  }
  notes.sort((a,b)=>a.start-b.start);
  return {notes,level:track.patch.volume,length:notes.reduce((max,n)=>Math.max(max,n.end+effectTail(track,n)),gate)};
}

export function pitchRatio(voice,t) {
  let shift=voice.vibrato?vibratoShift(voice.vibrato,t):stringShift(voice.playing,t,voice.gate);
  if(voice.playing.pianoTouch==='twist')shift+=1.3*Math.sin(9*t)*Math.exp(-1.5*t);
  if(voice.playing.preparation==='water')shift-=.18+.38*Math.sin(t*12)*Math.exp(-1.7*t);
  if(voice.air)shift+=airPitch(voice,t);
  if(voice.bowed&&voice.track.board?.family!=='bow'){
    const x=t*13+voice.seed;
    shift+=.029*Math.sin(x+.6*Math.sin(2.3*x))+.018*Math.sin(2.9*x)-.07*Math.exp(-26*t);
  }
  return 2**(shift/12);
}

// Cumulative cycles at fixed knots allow independent blocks, seeks and
// export passes to begin at precisely the same phase.
export {STRIDE};
export function pitchCurve(voice,rate) {
  if(!voice.playing||!voice.air&&!voice.bowed&&voice.playing.preparation!=='water'&&voice.playing.pianoTouch!=='twist'&&['normal','hammer','pull','trill'].includes(voice.playing.motion))return;
  const count=Math.ceil((voice.end-voice.start)*rate/STRIDE)+2;
  const sums=new Float64Array(count+1),steps=new Float64Array(count);
  for(let i=0;i<count;i++){
    steps[i]=pitchRatio(voice,(i+.5)*STRIDE/rate);
    sums[i+1]=sums[i]+STRIDE*steps[i];
  }
  return {sums,steps};
}

const tilt={neck:-.36,bridge:.15,snap:.12,swelled:-.12,ebow:-.22};
const damping={snap:4.2,behind:5,grazed:26};
const noise={snap:.023,behind:.011};
export function shapeVoice(tones,v) {
  if(!v.playing)return tones;
  const {touch,dynamic,stroke}=v.playing;
  const swell=touch==='swelled'||touch==='ebow';
  const harmonics={harmonic:2,grazed:2,artificial:3,pinch:4,behind:5}[touch];
  const tiltAmount=v.color+(tilt[touch]??0)-.18*v.pick;
  const excitation=(v.linked?.06:swell?.015:harmonics?.15:1)*(1+v.contact-.13*v.pick);
  const scale=v.linked?.77:v.pick>0?1.05:v.pick<0?.94:1;
  // On an ordinarily plucked instrument a written pizzicato asks for a
  // shorter, lightly damped finger pluck. Bowed instruments have a separate take.
  const damp=touch==='pizzicato'&&v.track.board?.family!=='bow'?3.4:damping[touch]??0;
  const onset=Math.min(v.gate*.75,v.jitter+v.rake);
  for(const t of tones) {
    t.release=v.release;
    t.offset+=onset;
    if(!t.span)t.gateTrim=onset+(t.reflection??0);
    t.gain*=scale;
    if(dynamic==='fp'||dynamic==='sfp')t.drop=dynamic==='fp'?.38:.29;
    if(t.click){t.gain*=excitation;continue;}
    if(v.pluck)t.pluck=v.pluck;
    if(!t.fixed)t.hz*=2**(v.detune/1200);
    t.attack*=clamp(1-v.contact*.8,.6,1.4);
    const n=t.mode;
    t.gain*=Math.min(3.4,n**tiltAmount);
    if(touch==='bridge'&&n===1)t.gain*=.32;
    if(touch==='neck')t.gain*=.76+.38*Math.abs(Math.sin(n*Math.PI*.28));
    if(harmonics)t.gain*=n%harmonics===0?(n===harmonics?2.7:1.6):touch==='pinch'?.105:.017;
    if(touch==='grazed')t.gain=n===1?t.gain*11:t.gain*.38;
    if(touch==='scrape')t.gain*=.035;
    if(v.linked)t.attack=Math.max(t.attack,.009);
    if(swell){
      // Continuing excitation keeps the modes vibrating. Freeze the complex
      // weights after the pick transient and let the gate release them.
      t.hold=.35;
      t.attack=touch==='ebow'?1.17:1.35;
    }
    if(damp)t.damp=damp*(1+.04*Math.min(n,16));
  }
  if(!tones.length||v.bowed)return tones;
  // Windowed, inharmonic sine bursts for pick, fret and wound-string noise.
  // Successive windows fall in frequency as the plectrum travels.
  const random=randomFor(v.seed);
  function burst(offset,span,hz,amount) {
    for(let j=0;j<18;j++) {
      const frequency=hz*(.19+1.6*((random()+1)/2)**2);
      tones.push({hz:frequency,gain:amount*v.velocity*(v.track.patch.volume/100)**1.35,
        phase:Math.PI*random(),span,pan:random()*.33,offset:v.jitter+offset,
        release:v.release,attack:0,click:true});
    }
  }

  if(noise[touch])burst(v.rake,.022,2700,noise[touch]);
  if(stringed(v.track.instrument))return stringContact(tones,v);
  return tones;
}
