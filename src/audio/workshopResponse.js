import {clamp} from '../music/definitions.js';
import {humanAmount} from '../music/expression.js';
import {registerFor} from '../music/references.js';

// Resolve measurements once per immutable profile. The renderer only needs
// an excitation, resonances, damping and Fourier layers for the current note.
// A future pressure or material control can drive this same response.
const banks=new WeakMap();
const close=(hz,target)=>Math.abs(hz-target)<Math.max(5,target*.014);
const harmonic=(hz,root)=>close(hz,Math.max(1,Math.round(hz/root))*root);
const fraction=x=>clamp(x,0,1);

export const headRatios=[1,1.594,2.136,2.296,2.653,2.918,3.156,3.5,3.6,4.1];
export const headMode=(hz,root)=>headRatios.some(r=>Math.abs(hz/(r*root)-1)<.055);

function prepare(profile,family) {
  const takes=profile.references.takes;
  const sources={main:{fit:profile,ratio:1}};
  const motion=profile.modes.map(()=>0);
  for(const [key,{fit,steps}] of Object.entries(takes)){
    const expected=2**(steps/12),observed=fit.rootHz/profile.rootHz;
    // Honour a manually corrected octave or an unpitched muted contact.
    const anchor=registerFor(profile,key,fit);
    const relative=anchor.relative&&anchor.steps===steps;
    const ratio=relative?(fit.pitched&&profile.pitched||Math.abs(Math.log2(observed))<.1?observed:1):
      Math.abs(12*Math.log2(observed/expected))<.85?observed:expected;
    sources[key]={fit,ratio,steps};
    if(!steps||relative)continue;
    profile.modes.forEach(([hz],i)=>{
      const present=target=>fit.modes.some(m=>close(m[0],target));
      // An octave can place a different harmonic at the original frequency.
      // Ambiguous matches leave the family model in charge.
      if(!close(hz,profile.rootHz)){
        const stationary=present(hz)&&!harmonic(hz,profile.rootHz*ratio);
        motion[i]+=Number(present(hz*ratio))-Number(stationary);
      }
    });
  }
  const pins=profile.modes.filter((m,i)=>motion[i]<0).map(m=>m[0]);
  for(const source of Object.values(sources)){
    const {fit,ratio}=source;
    // Keep each main layer's identity for per-partial edits, including
    // polarity and phase. Match by frequency, never by loudness rank.
    const used=new Set(),extra=[];
    const fundamental=profile.rootHz*ratio;
    // Keep nearby fundamentals and upper partials free to move even
    // when the shorter Fourier window cannot resolve two nearby peaks.
    source.pins=pins.filter(hz=>!fit.modes.some(m=>harmonic(m[0],fundamental)&&
      Math.abs(m[0]-hz)<Math.max(21,.018*hz)));
    source.modes=[];
    for(const m of fit.modes){
      const aligned=fit===profile?m[4]:Number(harmonic(m[0],fundamental));
      const follows=profile.modes.some(([hz],i)=>motion[i]>0&&close(hz*ratio,m[0]));
      const pinned=pins.some(hz=>close(hz,m[0]))&&!harmonic(m[0],fundamental);
      const fixed=family==='scratch'||pinned||!follows&&(
        family==='pluck'&&!aligned||family==='skin'&&!headMode(m[0],fundamental));
      const hz=fixed?m[0]:m[0]/ratio;
      let index=-1,distance=Infinity;
      profile.modes.forEach(([f],i)=>{
        const d=Math.abs(f-hz);
        if(!used.has(i)&&close(hz,f)&&d<distance){index=i;distance=d;}
      });
      const follow=fixed?-1:follows?1:0;
      const row=[hz,m[1],m[2],m[3],aligned,follow];
      if(index<0)extra.push(row);
      else {source.modes[index]=row;used.add(index);}
    }
    // Strong new partials can replace missing ones in dense spectra.
    for(let i=profile.modes.length;i<32&&extra.length;i++)source.modes[i]=extra.shift();
    for(let i=31;i>=0&&extra.length;i--)if(!used.has(i)&&i<profile.modes.length)source.modes[i]=extra.shift();
  }
  banks.set(profile,{family,sources});
  return sources;
}

// The axes are independent. A soft low note keeps evidence from both
// performances. No reference imports microphone gain into score dynamics.
function weights(sources,steps,force,playing,variation,short){
  const pitch=steps<0?'low':'high';
  // A distant fret can be on a different string. Increase its influence
  // progressively in its own register, retaining the main sound near root.
  const region=sources[pitch]?fraction(steps/sources[pitch].steps)**2:0;
  const strike=force<.85?'soft':'hard';
  const intensity=sources[strike]?fraction((force-.85)/(strike==='soft'?-.54:.19)):0;
  const mute=sources.mute?(playing.touch==='light'?.5:
    ['dead','chunk','chug','choke'].includes(playing.touch)||playing.accent==='short'?1:short):0;
  const attack=intensity*(1-mute);
  const normal=(1-attack-mute);
  const blend=region*(1-.45*attack-.78*mute);
  const rest=1-blend;
  const w={main:normal*rest*(1-variation),repeat:normal*rest*variation,
    [pitch]:blend,[strike]:attack*rest,mute:mute*rest};
  return Object.entries(w).filter(([,weight])=>weight>0).map(([key,weight])=>({...sources[key],weight}));
}

function combineModes(parts){
  const modes=[];
  const count=Math.max(...parts.map(s=>s.modes.length));
  for(let i=0;i<count;i++){
    let power=0,hz=0,loss=0,angle=0,strongest=0,carrier;
    for(const s of parts){
      const m=s.modes[i];
      if(!m)continue;
      const energy=s.weight*m[1]**2;
      if(energy>strongest){strongest=energy;carrier=m;}
    }
    if(!carrier)continue;
    for(const s of parts){
      const m=s.modes[i];
      // Avoid synthesizing an intermediate frequency between unrelated peaks.
      if(!m||!close(m[0],carrier[0]))continue;
      const energy=s.weight*m[1]**2;
      power+=energy;hz+=energy*m[0];loss+=energy*Math.log(m[2]);
      const d=m[3]-carrier[3];
      angle+=energy*Math.atan2(Math.sin(d),Math.cos(d));
    }
    modes[i]=[hz/power,Math.sqrt(power),Math.exp(loss/power),carrier[3]+angle/power,carrier[4],carrier[5]];
  }
  return modes;
}

export function workshopResponse(track,midi,velocity,seed=0,voice){
  const {profile,board}=track;
  if(!profile.references)return profile;
  const cached=banks.get(profile);
  const bank=cached?.family===board.family?cached.sources:prepare(profile,board.family);
  const variation=bank.repeat?voice?.playing?.repeatMix??fraction(humanAmount(track)/100*1.65*(seed+1)/2):0;
  const short=voice?.follow&&!voice.grace&&!voice.linked?fraction(1-voice.gate/Math.min(.24,profile.duration*.36))*.32:0;
  const parts=weights(bank,board.unpitched?0:midi-board.root,velocity*(voice?.ramp?.from??1),
    voice?.playing??{},variation,short);
  const average=fn=>parts.reduce((sum,s)=>sum+s.weight*fn(s.fit),0);
  const dominant=parts.reduce((a,b)=>a.weight>=b.weight?a:b);
  return {rootHz:profile.rootHz,modes:combineModes(parts),
    noise:profile.noise.map((_,i)=>average(f=>f.noise[i])),
    duration:average(f=>f.duration),attack:average(f=>f.attack),pulses:dominant.fit.pulses,
    sources:parts.filter(s=>s.weight>.005&&s.fit.frames)};
}
