import {families} from '../music/workshop.js';
import {ridgeGain} from './ridgedScrape.js';
import {clamp} from '../music/definitions.js';
import {frameRate as rate,levelStep} from '../music/spectralFrames.js';
import {unmodulatedSignal} from './sourceDetail.js';

// Find a ringing part of a take, after the contact but before silence or
// another hit. Work only on the compact level trace, including on old saves.
const shapes=new WeakMap();
function bodyOf(fit){
  if(shapes.has(fit))return shapes.get(fit);
  const life=Math.min(fit.duration,fit.pulses[1]??Infinity);
  let at=Math.min(life*.46,fit.attack+.21*life,.42);
  let onset=0;
  if(fit.frames){
    const levels=atob(fit.frames.levels),dt=levelStep/rate;
    const end=Math.min(levels.length,Math.ceil(life/dt)+5);
    let peak=0;
    for(let i=0;i<end;i++)peak=Math.max(peak,levels.charCodeAt(i));
    let first=0;
    while(first<end&&levels.charCodeAt(first)<peak-48)first++;
    onset=Math.max(0,(first-1)*dt);
    // Avoid projecting a quiet gap, an abruptly stopped string or a breath.
    let index=Math.min(end-1,Math.round((onset+at)/dt));
    while(index>first+1&&levels.charCodeAt(index)<peak-32)index--;
    at=Math.max(.003,index*dt);
  }
  const shape={at,onset,life};
  shapes.set(fit,shape);
  return shape;
}

const smooth=x=>{x=clamp(x,0,1);return x*x*(3-2*x);};
const damped=['dead','light','chug','choke','chunk','scrape','grazed'];

// Keep the natural recording separate from the extrapolated sustain.
export function extension(voice,profile,kind,detail=1){
  if(!voice?.follow||voice.crossing||damped.includes(voice.playing.touch))return 0;
  if(detail>.4&&kind==='pluck'&&(profile.ringOut||profile.sources?.some(s=>s.fit.ringOut&&s.weight>=.5)))return 0;
  const start=families[kind].pitchedContact?1:.88;
  return smooth((voice.gate/profile.duration-start)/(1.5-start));
}

// The first transient stays on its own clock. Longer keys slow the loss
// of the fitted modes, each by a different amount. No attack is repeated
// and neither storage nor the number of oscillators grows with note length.
export function shapeDuration(tones,profile,voice,detail,kind){
  if(!voice||voice.crossing||damped.includes(voice.playing.touch))return;
  const gate=voice.gate;
  if(!voice.follow&&!(kind==='pluck'&&gate>2.38&&detail))return;
  const sources=profile.sources?.length?profile.sources:[{fit:profile,weight:1}];
  const dominant=sources.reduce((a,b)=>a.weight>=b.weight?a:b);
  const body=detail?bodyOf(dominant.fit):{at:Math.min(profile.duration*.46,profile.attack+.21*profile.duration,.42)};
  const life=profile.duration;
  // Long, noisy selections can contain several impacts. Preserve their
  // original pattern until a sustained note actually exceeds that sound.
  const extend=extension(voice,profile,kind,detail);
  const details=tones.filter(t=>t.detail);
  let principal;
  for(const t of details){
    const source=sources.find(s=>s.fit.frames===t.detail.frames);
    const shape=bodyOf(source.fit);
    // On a 32nd or 64th, remove the quiet lead-in without speeding up
    // the oscillators. The end still follows the score's release envelope.
    if(gate<.14)t.detail.skip=Math.round(shape.onset*rate*smooth((.14-gate)/.1));
    if(voice.grace)t.detail.skip=Math.round(shape.onset*rate);
    if(!principal||t.gain>principal.gain)principal=t;
  }
  if(kind==='pluck'&&!extend&&gate>2.38&&detail){
    for(const t of details){
      const tail=sources.find(s=>s.fit.frames===t.detail.frames).fit.ringOut;
      if(!tail)continue;
      const start=2.38,width=.24;
      t.ring={fade:true,start,width,extend:1};
      for(const f of tail.modes){
        const hz=f*t.detail.shift;
        if(hz<20||hz>21000)continue;
        tones.push({hz,phase:0,phaseEdit:0,offset:0,mode:t.mode,gain:t.gain,pan:t.pan,attack:t.attack,release:t.release,
          decay:0,ring:{start,width,extend:1,levels:tail.levels},projection:{source:t.detail,at:2.5}});
      }
    }
  }
  if(!extend)return;
  const pitched=tones.filter(t=>!t.detail&&!t.fixed);
  const candidates=pitched.length?pitched:tones.filter(t=>!t.detail);
  if(!candidates.length)return;
  const first=candidates.reduce((a,b)=>Math.abs(a.gain)>Math.abs(b.gain)?a:b);
  // A long clip may contain a very short strike. Begin sustaining while
  // the strongest carrier is still audible, before it can die and swell back.
  const at=Math.min(body.at,life*.5,1.15/first.decay);
  const width=Math.min(.22,life*.35,at*1.65);
  const start=at-width*.5;
  for(const t of details){
    // Keep late detail in complex clips (consonants, rain, multiple hits).
    if(dominant.fit.pulses.length===1&&(kind==='pluck'||kind==='chime'))
      t.ring={fade:true,start,width,extend};
  }
  const scale=clamp(first.decay*life,.7,4);
  const texture=kind==='scratch'||kind==='drops';
  const reinforcement=families[kind].pitchedContact ? .55 : texture?1.4:2.55;
  for(const t of candidates){
    const brightness=clamp(Math.log2(t.hz/first.hz),0,6);
    const loss=t.decay;
    const relative=clamp(loss/Math.max(.1,first.decay),.35,5);
    // Fast-decaying contacts must still leave a playable body. Keep the
    // upper partials shorter than the fundamental across very long ties.
    const transient=Math.min(loss,(texture?.62:1.15)/Math.max(.01,at));
    const slope=(.63+.32*scale+.32*brightness+.38*(relative-1))/gate;
    t.ring={start,width,extend,loss,transient,slope:Math.max(.32/gate,slope),
      boost:1+detail*reinforcement,texture,phase:t.mode*.87};
    t.decay=0;
    if(principal&&detail>.4&&Math.abs(t.gain)>.035*Math.abs(first.gain)&&!texture)
      t.projection={source:principal.detail,at};
  }
}

export function ringGain(r,t){
  if(r.ridges)return ridgeGain(r,t);
  const blend=r.extend*smooth((t-r.start)/r.width);
  if(r.fade)return 1-blend;
  if(r.levels){
    const pos=Math.max(0,(t-2.5)*4),i=Math.min(Math.floor(pos),r.levels.length-1);
    const value=i===r.levels.length-1?r.levels[i]*Math.exp(-(pos-i)*.14):
      r.levels[i]+(r.levels[i+1]-r.levels[i])*(pos-i);
    return blend*value/1000*(r.amplitude??1);
  }
  const natural=Math.exp(-r.loss*t);
  if(!blend)return natural;
  const age=Math.max(0,t-r.start);
  const early=r.start+r.width*.5*(1-Math.exp(-2*age/r.width));
  const ripple=r.texture?1+.13*Math.sin(43*t+r.phase)+.08*Math.sin(83*t-r.phase):1;
  const held=r.boost*ripple*Math.exp(-r.transient*early-r.slope*age);
  return natural+(held-natural)*blend;
}

// Project the reconstructed body onto the oscillator at the handoff.
// Do this only in the audio renderer. The tone field needs only envelopes.
// Cache the phase on this voice, never in the user's profile.
export function alignedPhase(tone){
  const p=tone.projection;
  if(!p)return tone.phase;
  if(p.phase!==undefined)return p.phase;
  // The oscillator will apply its own pitch curve from this same phase.
  const wave=unmodulatedSignal(p.source);
  const skip=p.source.skip??0;
  const w=2*Math.PI*tone.hz/rate,center=Math.floor(p.at*rate);
  const radius=Math.min(2100,center,wave.length-center-skip);
  if(radius<32)return tone.phase;
  const c=Math.cos(w),s=Math.sin(w);
  let x=Math.cos(w*(center-radius)),y=Math.sin(w*(center-radius)),a=0,b=0;
  for(let i=-radius;i<radius;i++){
    const v=wave[center+i+skip]*(1-Math.abs(i)/radius);
    a+=v*y;b+=v*x;
    const next=c*x-s*y;y=s*x+c*y;x=next;
  }
  if(tone.ring?.levels)tone.ring.amplitude=Math.min(1.5,2*Math.hypot(a,b)/radius);
  p.phase=Math.hypot(a,b)<.003*radius?tone.phase:Math.atan2(b,a)+tone.phaseEdit;
  return p.phase;
}
