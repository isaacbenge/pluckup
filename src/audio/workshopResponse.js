import {betweenColumns,columnPeak} from './boreMotion.js';
import {scanFamilies} from '../music/references.js';
import {clamp} from '../music/definitions.js';
import {humanAmount} from '../music/expression.js';
import {resonancePlan,close,harmonic} from '../music/resonances.js';

// Resolve measurements once per immutable profile. The renderer only needs
// an excitation, resonances, damping and Fourier layers for the current note.
// A future pressure or material control can drive this same response.
const banks=new WeakMap();
const fraction=x=>clamp(x,0,1);

export const headRatios=[1,1.594,2.136,2.296,2.653,2.918,3.156,3.5,3.6,4.1];
export const headMode=(hz,root)=>headRatios.some(r=>Math.abs(hz/(r*root)-1)<.055);

function prepare(profile,family,tracking,key) {
  const {sources,bands}=resonancePlan(profile);
  if(family==='pluck'||scanFamilies.includes(family)||profile.column)for(const {fit,steps} of profile.references?.keys??[]){
    const observed=fit.rootHz/profile.rootHz;
    const ratio=Math.abs(12*Math.log2(observed)-steps)<.85?observed:2**(steps/12);
    sources['key'+steps]={fit,steps,ratio};
  }
  const motion=bands.map(({index,follow,fixed,hz})=>tracking?.[index]==='fixed'?-1:
    tracking?.[index]==='follow'?1:close(hz,profile.rootHz)?0:follow.length-fixed.length);
  const forced=bands.filter(b=>tracking?.[b.index]==='fixed').map(b=>b.hz);
  const pins=profile.modes.filter((m,i)=>motion[i]<0).map(m=>m[0]);
  for(const source of Object.values(sources)){
    const {fit,ratio}=source;
    // Keep each main layer's identity for per-partial edits, including
    // polarity and phase. Match by frequency, never by loudness rank.
    const used=new Set(),extra=[];
    const fundamental=profile.rootHz*ratio;
    // Keep nearby fundamentals and upper partials free to move even
    // when the shorter Fourier window cannot resolve two nearby peaks.
    source.pins=pins.filter(hz=>forced.includes(hz)||!fit.modes.some(m=>harmonic(m[0],fundamental)&&
      Math.abs(m[0]-hz)<Math.max(21,.018*hz)));
    source.modes=[];
    // Prefer the measured frequency requested by the user. If an extra
    // take has only the moving counterpart of a pinned peak (or vice versa),
    // keep its amplitude and damping, but honor the edited tuning.
    const assigned=new Set();
    for(const [k,rule] of Object.entries(tracking??{})){
      const i=Number(k),hz=profile.modes[i][0],fixed=rule==='fixed';
      const nearest=target=>fit.modes.filter(m=>!assigned.has(m)&&close(m[0],target))
        .sort((a,b)=>Math.abs(a[0]-target)-Math.abs(b[0]-target))[0];
      const m=fit===profile?profile.modes[i]:
        nearest(fixed?hz:hz*ratio)??nearest(fixed?hz*ratio:hz);
      if(!m)continue;
      assigned.add(m);used.add(i);
      source.modes[i]=[hz,m[1],m[2],m[3],profile.modes[i][4],fixed?-1:1];
    }
    for(const m of fit.modes){
      if(assigned.has(m))continue;
      const aligned=fit===profile?m[4]:Number(harmonic(m[0],fundamental));
      const follows=profile.modes.some(([hz],i)=>motion[i]>0&&close(hz*ratio,m[0]));
      const pinned=pins.some(hz=>close(hz,m[0]))&&!harmonic(m[0],fundamental);
      const fixed=pinned||!follows&&(
        family==='pluck'&&!aligned||family==='skin'&&!headMode(m[0],fundamental));
      const hz=fixed?m[0]:m[0]/ratio;
      let index=-1,distance=Infinity;
      profile.modes.forEach(([f],i)=>{
        const d=Math.abs(f-hz);
        if(!used.has(i)&&!tracking?.[i]&&close(hz,f)&&d<distance){index=i;distance=d;}
      });
      const follow=fixed?-1:follows?1:0;
      const row=[hz,m[1],m[2],m[3],aligned,follow];
      if(index<0)extra.push(row);
      else {source.modes[index]=row;used.add(index);}
    }
    // Strong new partials can replace missing ones in dense spectra.
    for(let i=profile.modes.length;i<32&&extra.length;i++)source.modes[i]=extra.shift();
    for(let i=31;i>=0&&extra.length;i--)if(!used.has(i)&&!tracking?.[i]&&i<profile.modes.length)source.modes[i]=extra.shift();
  }
  banks.set(profile,{key,sources});
  return sources;
}

// The axes are independent. A soft low note keeps evidence from both
// performances. No reference imports microphone gain into score dynamics.
// Interpolate within the nearest interval only. At a recorded pitch
// the neighbouring strings must disappear, even with very uneven gaps.
function pitchMix(sources,steps,pluck){
  // For a small fret change, stay close to the main timbre. Across
  // separate registers (or a full pitch map), use both adjacent strings.
  const side=steps<0?'low':'high';
  if(pluck&&(Math.abs(sources[side]?.steps)>=12||Object.keys(sources).some(k=>k.startsWith('key')))){
    const keys=Object.keys(sources).filter(k=>k==='main'||sources[k].steps)
      .sort((a,b)=>(sources[a].steps??0)-(sources[b].steps??0));
    const right=keys.findIndex(k=>(sources[k].steps??0)>=steps);
    if(right<=0)return {[keys[right<0?keys.length-1:0]]:1};
    const a=keys[right-1],b=keys[right],lo=sources[a].steps??0,hi=sources[b].steps??0;
    const x=(steps-lo)/(hi-lo);
    return {[a]:1-x,[b]:x};
  }
  const region=sources[side]?fraction(steps/sources[side].steps)**2:0;
  return {main:1-region,[side]:region};
}

function weights(sources,steps,force,playing,variation,short,pluck){
  const pitches=pitchMix(sources,steps,pluck);
  const region=1-(pitches.main??0);
  const strike=force<.85?'soft':'hard';
  const intensity=sources[strike]?fraction((force-.85)/(strike==='soft'?-.54:.19)):0;
  const mute=sources.mute?(playing.touch==='light'?.5:
    ['dead','chunk','chug','choke'].includes(playing.touch)||playing.accent==='short'?1:short):0;
  const attack=intensity*(1-mute);
  const normal=(1-attack-mute);
  const blend=region*(1-.45*attack-.78*mute);
  const rest=1-blend;
  const w={main:normal*rest*(1-variation),repeat:normal*rest*variation,
    [strike]:attack*rest,mute:mute*rest};
  for(const [key,part] of Object.entries(pitches))if(key!=='main'&&part)w[key]=part*(1-.45*attack-.78*mute);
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

export const detachedNote=(voice)=>!voice?.connected&&(voice?.gate<.18||
  ['short','staccato'].includes(voice?.playing?.accent));

// Preserve independent short and long takes at one key. A distant held
// anchor can borrow the local attack spectrum from a closer short take.
export function measuredTake(track,midi,voice,dominant){
  const {profile,board}=track;
  const at=board.unpitched?0:midi-board.root;
  const short=detachedNote(voice);
  const styles=profile.references?.styles?.filter(t=>t.style==='staccato')??[];
  const nearest=styles.reduce((best,t)=>!best||Math.abs(t.steps-at)<Math.abs(best.steps-at)?t:best,null);
  if(nearest&&(short||Math.abs(nearest.steps-at)+6<Math.abs(at-(dominant.steps??0))))return nearest;
  return dominant;
}

// Interpolate within one articulation. Never turn a connected bow change
// or slur into a fresh attack, or borrow a held note for a staccato.
export function attackColumn(track,midi,voice,parts,chosen,main,column){
  if(!column||voice?.linked||voice?.connected||track.board.unpitched)return column;
  const peers=chosen!==main?track.profile.references.styles.filter(s=>s.style===chosen.style):parts;
  const others=peers.filter(s=>!!s.fit.column?.short===!!column.short)
    .map(s=>[s.steps??0,s.fit.column]);
  return betweenColumns(column,chosen.steps??0,midi-track.board.root,others);
}

// Blend harmonic power without averaging phase between unrelated notes.
// The dominant take still supplies the contact and motion clock.
export function columnLevels(parts,selected,main,column){
  if(!column)return [];
  if(column.neighbor&&selected!==main)return Array.from({length:36},(_,i)=>columnPeak(column,i));
  if(selected!==main||parts.some(p=>!p.fit.column))return column.bands.map(b=>b?.[0]??0);
  return Array.from({length:36},(_,i)=>Math.sqrt(parts.reduce((sum,p)=>
    sum+p.weight*(p.fit.column.bands[i]?.[0]??0)**2,0)));
}

export function workshopResponse(track,midi,velocity,seed=0,voice){
  const {profile,board}=track;
  const tracking=board.tracking;
  if(!profile.references&&!tracking)return profile;
  const key=board.family+(tracking?JSON.stringify(tracking):'');
  const cached=banks.get(profile);
  const bank=cached?.key===key?cached.sources:prepare(profile,board.family,tracking,key);
  const variation=bank.repeat?voice?.playing?.repeatMix??fraction(humanAmount(track)/100*1.65*(seed+1)/2):0;
  const short=voice?.follow&&!voice.grace&&!voice.linked?fraction(1-voice.gate/Math.min(.24,profile.duration*.36))*.32:0;
  const map=board.family==='pluck'||board.family==='bow'||!!profile.column||
    (scanFamilies.includes(board.family)&&!!profile.references?.keys);
  const parts=weights(bank,board.unpitched?0:midi-board.root,velocity*(voice?.ramp?.from??1),
    voice?.playing??{},variation,short,map);
  const average=fn=>parts.reduce((sum,s)=>sum+s.weight*fn(s.fit),0);
  const dominant=parts.reduce((a,b)=>a.weight>=b.weight?a:b);
  return {rootHz:profile.rootHz,modes:combineModes(parts),
    noise:profile.noise.map((_,i)=>average(f=>f.noise[i])),
    duration:average(f=>f.duration),attack:average(f=>f.attack),pulses:dominant.fit.pulses,ridges:dominant.fit.ridges,
    sources:parts.filter(s=>s.weight>.005&&s.fit.frames)};
}
