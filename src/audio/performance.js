import {sourceMix} from '../music/workshop.js';
import {single,paired} from './touch-data.js';
import {baseline,humanAmount,randomFor,touchVelocity,stringed} from '../music/expression.js';
import {clamp} from '../music/definitions.js';

// Time and pitch are relative to the written note. The score never gains
// synthetic notes when a player changes technique.
const spreads={strumDown:.018,strumUp:.014,sweepDown:.047,sweepUp:.047,arpeggio:.094};
const strokes={down:1,up:-1,strumDown:1,strumUp:-1,sweepDown:1,sweepUp:-1};
const stops={light:[.54,.11],chug:[.17,.047],chunk:[.058,.033],dead:[.09,.038],
  choke:[.125,.022],snap:[.238,.062],grazed:[.13,.049],behind:[.32,.09],scrape:[.58,.052]};
const articulation={short:.16,staccato:.46,marcato:.74,tenuto:1.06,ring:1.55};
// Choose adjacent measured attacks together so the dependencies between
// force, contact, timbre and pitch survive. Dyads share one hand gesture.
function measured(bank,random) {
  const index=Math.floor((random()+1)*bank.length/2);
  const a=bank[index],b=bank[(index+1)%bank.length];
  const w=(1+random())*.125;
  return a.map((x,i)=>x*(1-w)+b[i]*w);
}
function playNote(out,track,event,when,duration,index,count,chordId) {
  const playing=event.playing??baseline;
  const {accent,touch,stroke,motion,interval}=playing;
  const distance=Number(interval);
  const sweep=stroke==='sweepDown'||stroke==='sweepUp';
  const rank=strokes[stroke]===-1?count-1-index:index;
  const spread=Math.min(spreads[stroke]??0,duration*.66/Math.max(1,count-1));
  const lag=rank*spread;
  let sustain=(duration-lag)*(articulation[accent]??1);
  if(accent==='staccato')sustain=Math.min(.24,sustain);
  if(accent==='short')sustain=Math.min(.085,sustain);
  if(sweep&&rank<count-1)sustain=spread*.98;
  const pad=track.board?.pads[event.pad];
  if(pad?.gate==='hit')sustain=Math.max(.12,track.profile.duration,
    sourceMix(track.profile,track.board)?track.profile.frames.samples/48000:0);
  const [maxGate,maxTail]=stops[touch]??[Infinity,Infinity];
  const tail=Math.min(track.patch.release/1000,maxTail,accent==='short'||accent==='staccato'||sweep?.055:Infinity);
  const delay=Math.max(...track.patch.layers.map(l=>l.delay))/1000;
  const strength=humanAmount(track)/100;
  const random=randomFor(`${track.take}.${event.id}.${event.midi}`);
  const finger=strength>0&&stringed(track.instrument);
  const together=finger&&count>1&&!spread;
  const shared=together?randomFor(track.take+'-hand-'+chordId):null;
  const direction=strokes[stroke]??(stroke==='alternate'?(event.upstroke?-1:1):0);
  const rake=stroke==='rake'?Math.min(.052,sustain*.26):0;
  const legato=motion==='hammer'||motion==='pull';
  const trill=motion==='trill';
  const repeat=stroke==='tremolo'||trill;
  const attacks=repeat?Math.max(legato?2:1,Math.round(sustain/(trill?.112:.1))):legato?2:1;
  // Keep the grid anchored, including the end of the last note. Jitter
  // lives inside that window and cannot reorder a fast sweep.
  for(let i=0;i<attacks;i++) {
    const at=legato&&!repeat&&i?sustain*.38:sustain*i/attacks;
    const span=legato&&!repeat&&!i?sustain*.38:sustain*(i+1)/attacks-at;
    const target=legato&&i>=Math.max(1,Math.round(attacks*.38));
    const linked=(trill&&i>0)||(target&&!repeat);
    const change=target||(trill&&i%2)?distance*(motion==='pull'?-1:1):0;
    const pick=stroke==='tremolo'?(i%2?-1:1):direction;
    const start=when+lag+at;
    const gate=Math.min(maxGate,span);
    const release=Math.min(tail,i<attacks-1?.038:Infinity);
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
    const velocity=touchVelocity(event.velocity*(pad?pad.velocity/85:1),playing,force);
    detune+=random()*strength*(finger?.45:2);
    color+=random()*strength*(finger?.022:.12);
    contact+=random()*strength*(finger?.035:.13);
    const seed=strength?random():0;
    if(!velocity) continue;
    out.push({track,midi:event.midi+change,start,gate,end:start+gate+release+delay,velocity,
      pad:event.pad,choke:pad?.choke,playing,pick,linked,release,jitter,detune,color,contact,seed,rake:i===0?rake:0});
  }
}

export function playChord(out,track,events,start,gateFor) {
  const singleStop=events.length===1&&events[0].playing?.stroke==='double';
  const sorted=singleStop?[events[0],{...events[0],midi:events[0].midi+7}]:
    events.length>1?[...events].sort((a,b)=>a.midi-b.midi):events;
  sorted.forEach((e,i)=>playNote(out,track,e,start,gateFor(e),i,sorted.length,sorted[0].id));
}
export function audition(track,pitches,playing=baseline,gate=.85,take=0,pad) {
  const notes=[];
  const count=playing.stroke==='alternate'&&gate>=.9?4:1;
  for(let beat=0;beat<count;beat++) {
    const events=pitches.map((midi,i)=>({id:'preview'+take+'-'+beat+'-'+i,midi,playing,pad,
      velocity:.85,upstroke:Boolean(beat%2)}));
    playChord(notes,track,events,beat*gate/count,()=>gate/count);
  }
  notes.sort((a,b)=>a.start-b.start);
  return {notes,level:track.patch.volume,length:notes.reduce((max,n)=>Math.max(max,n.end),gate)};
}

const smooth=x=>{x=clamp(x,0,1);return x*x*(3-2*x);};
export function pitchRatio(voice,t) {
  const {motion,interval}=voice.playing;
  const n=Number(interval);
  const x=t/voice.gate;
  let shift=0;
  switch(motion) {
    case 'bendUp': shift=n*smooth((x-.14)*2);break;
    case 'bendDown': shift=-n*smooth((x-.14)*2);break;
    case 'bendReturn': shift=n*(smooth((x-.08)*3)-smooth((x-.5)*2.6));break;
    case 'vibrato':case 'wide':
      shift=(motion==='wide'?.48:.14)*smooth(t*7)*Math.sin(t*2*Math.PI*5.45);break;
    case 'slideUp':case 'slideDown':{
      const slide=n*smooth((x-.12)*1.9);
      shift=(slide*.32+Math.round(slide)*.68)*(motion==='slideUp'?1:-1);break;
    }
    case 'bottle':shift=n*(smooth(x*1.65)-1)+.1*Math.sin(t*31)*smooth(x*2);break;
  }
  return 2**(shift/12);
}

// Cumulative cycles at fixed knots allow independent blocks, seeks and
// export passes to begin at precisely the same phase.
export const STRIDE=96;
export function pitchCurve(voice,rate) {
  if(!voice.playing||['normal','hammer','pull','trill'].includes(voice.playing.motion))return;
  const count=Math.ceil((voice.end-voice.start)*rate/STRIDE)+2;
  const sums=new Float64Array(count+1),steps=new Float64Array(count);
  for(let i=0;i<count;i++){
    steps[i]=pitchRatio(voice,(i+.5)*STRIDE/rate);
    sums[i+1]=sums[i]+STRIDE*steps[i];
  }
  return {sums,steps};
}

const tilt={light:-.42,chug:-.24,neck:-.36,bridge:.15,snap:.12,swelled:-.12,ebow:-.22};
const damping={light:6,chug:11,chunk:36,dead:31,snap:4.2,behind:5,grazed:26};
const noise={chunk:.043,dead:.02,scrape:.024,snap:.023,behind:.011};
export function shapeVoice(tones,v) {
  if(!v.playing)return tones;
  const {touch,dynamic,stroke}=v.playing;
  const swell=touch==='swelled'||touch==='ebow';
  const harmonics={harmonic:2,grazed:2,artificial:3,pinch:4,behind:5}[touch];
  const tiltAmount=v.color+(tilt[touch]??0)-.085*v.pick;
  const excitation=(v.linked?.06:swell?.015:harmonics?.15:1)*(1+v.contact-.13*v.pick);
  const scale=v.linked?.77:v.pick>0?1.05:v.pick<0?.94:1;
  const damp=damping[touch]??0;
  const onset=Math.min(v.gate*.75,v.jitter+v.rake);
  for(const t of tones) {
    t.release=v.release;
    t.offset+=onset;
    if(!t.span)t.gateTrim=onset;
    t.gain*=scale;
    if(dynamic==='fp'||dynamic==='sfp')t.drop=dynamic==='fp'?.38:.29;
    if(t.click){t.gain*=excitation;continue;}
    if(!t.fixed)t.hz*=2**(v.detune/1200);
    t.attack*=clamp(1-v.contact*.8,.6,1.4);
    const n=t.mode;
    t.gain*=Math.min(3.4,n**tiltAmount);
    if(touch==='bridge'&&n===1)t.gain*=.32;
    if(touch==='neck')t.gain*=.76+.38*Math.abs(Math.sin(n*Math.PI*.28));
    if(harmonics)t.gain*=n%harmonics===0?(n===harmonics?2.7:1.6):touch==='pinch'?.105:.017;
    if(touch==='grazed')t.gain=n===1?t.gain*11:t.gain*.38;
    if(touch==='chunk'||touch==='dead'||touch==='scrape')t.gain*=touch==='dead'?.12:.035;
    if(v.linked)t.attack=Math.max(t.attack,.009);
    if(swell){
      // Continuing excitation keeps the modes vibrating. Freeze the complex
      // weights after the pick transient and let the gate release them.
      t.hold=.35;
      t.attack=touch==='ebow'?1.17:1.35;
    }
    if(damp)t.damp=damp*(1+.04*Math.min(n,16));
  }
  if(!tones.length)return tones;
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
  if(stroke==='rake'&&v.rake)for(let i=0;i<3;i++)burst(i*v.rake/3,.024,1300+i*550,.013);
  if(touch==='scrape') {
    for(let t=0;t<v.gate;t+=.017)burst(t,.036,3300-2400*t/v.gate,noise.scrape*(1-.45*t/v.gate));
  } else if(noise[touch])burst(v.rake,touch==='chunk'?.045:.022,touch==='chunk'?1280:2700,noise[touch]);
  return tones;
}
