import {frequency,clamp} from '../music/definitions.js';
import {sourceMix} from '../music/workshop.js';
import {harmonicsOf} from '../music/resonances.js';
import {detectedNote} from '../music/references.js';
import {workshopResponse,measuredTake,detachedNote,columnLevels,attackColumn} from './workshopResponse.js';
import {workshopSpectrum} from './workshopSpectrum.js';
import {columnBand} from './boreMotion.js';
import {fitColumn} from './fitColumn.js';
import {randomFor,usesBow} from '../music/expression.js';
import {reconstruct} from './sourceDetail.js';

const columns=new WeakMap();
function measured(fit){
  if(fit.column)return fit.column;
  if(!fit.frames||!fit.bore)return;
  if(!columns.has(fit.frames)){
    const x=reconstruct(fit.frames);
    columns.set(fit.frames,fitColumn(x,fit.rootHz,Math.min(2.7,fit.duration*.81)));
  }
  return columns.get(fit.frames);
}

// A pluck gives one view of the instrument's transfer function. Use the
// measured modes around the attack while the bow replenishes their energy.
function pluckBody(bands){
  const levels=bands.slice(0,36).map(b=>{
    if(!b)return 0;
    let peak=0;
    for(let i=9;i<Math.min(41,b.length-1);i+=2)peak=Math.max(peak,Math.hypot(b[i],b[i+1]));
    return peak;
  });
  const top=Math.max(1,...levels);
  return levels.map(x=>x/top);
}

function pizzicato(track,midi,velocity,voice,rows){
  const b=track.board,at=b.unpitched?0:midi-b.root;
  const t=rows.reduce((a,x)=>Math.abs(x.steps-at)<Math.abs(a.steps-at)?x:a);
  const board={...b,root:b.root+t.steps,family:'pluck'};
  return workshopSpectrum({...track,board,profile:t.fit},midi,velocity,voice?.pad,voice?.seed,voice);
}

export function bowGain(d,t){
  // Unequal pressure changes move the upper partials more than the core.
  const drift=Math.sin(t*13+d.seed)+.57*Math.sin(t*27.7)+.3*Math.sin(t*67+d.phase);
  // Low guitar strings in the two bowed tests develop over several
  // hundred milliseconds. Higher partials settle first under pressure.
  const load=d.rise?1-.76*Math.exp(-t/d.rise):1;
  const slip=d.rise?.065*Math.sin(6.2*t+d.phase+1.1*Math.sin(16*t))+.036*Math.sin(49*t+d.phase):0;
  return load*(1+drift*d.depth+slip)*(1+d.grip*Math.exp(-t*11));
}

export function stringSpectrum(track,midi,velocity,voice,original){
  const {patch,board,profile}=track;
  const bowed=voice?.bowed??usesBow(track,voice?.playing);
  const pizz=profile?.references?.styles?.filter(t=>t.style==='pizzicato');
  if(!bowed&&pizz?.length)return pizzicato(track,midi,velocity,voice,pizz);
  const detail=profile?sourceMix(profile,board)/100:1;
  const response=profile&&workshopResponse(track,midi,velocity,voice?.seed,voice);
  const parts=response?.sources??(profile?[{fit:profile,weight:1,steps:0}]:[]);
  const dominant=parts.length?parts.reduce((a,b)=>a.weight>=b.weight?a:b):null;
  const chosen=dominant&&measuredTake(track,midi,voice,dominant);
  const column=chosen&&board.family==='bow'&&detail>.4?
    attackColumn(track,midi,voice,parts,chosen,dominant,measured(chosen.fit)):null;
  const detached=!!(column?.short&&detachedNote(voice));
  const base=profile?(board.keepTuning?profile.rootHz:frequency(detectedNote(profile)))*
    2**((board.unpitched?0:midi-board.root)/12):frequency(midi);
  const model=Array(36).fill(0);
  if(original){
    pluckBody(original).forEach((level,i)=>model[i]=level);
  }else{
    for(const part of parts){
      const row=harmonicsOf(part.fit);
      const pressure=part.fit.bore?.harmonic[4];
      for(let i=0;i<model.length;i++){
        const value=pressure?.[i]??row[i];
        model[i]+=part.weight*value/1000;
      }
    }
  }
  const rng=randomFor('bow/'+midi+'/'+(voice?.seed??0));
  const pressure=((board?.texture??45)-45)/55;
  const body=((board?.body??55)-55)/55;
  const color=(patch.brightness-50)/80+pressure*.48-body*.33+(velocity-.85)*.33;
  const levels=columnLevels(parts,chosen,dominant,column);
  const weights=model.map((v,i)=>{
    const n=i+1;
    const peak=(levels[i]??0)/1000;
    const blend=column?clamp((detail-.4)/.56,0,1):0;
    let strength=v+(peak-v)*blend;
    if(!bowed){
      // A released string starts sharply and quickly sheds bow harmonics.
      strength*=Math.abs(Math.sin(n*.59))*.96/n**.68;
    }else if(!column){
      // Replace a pick-position notch with sustained stick-slip drive.
      // A fixed body reinforces low-mid motion. The paired bowed guitar
      // examples emphasize harmonic 2 or 3 while upper modes fall away.
      const warmth=1+.76*Math.exp(-((n*base-240)**2)/12500);
      strength=(.71*strength+.21/n**.85+.095*Math.sqrt(v))*warmth/(1+(n/12)**1.7);
    }
    return strength*clamp(n**color,.13,3.8);
  });
  const norm=Math.hypot(...weights)||1;
  const power=velocity*(patch.volume/100)**1.35*(bowed?.115:.16);
  const pan=clamp((midi-60)*.006,-.24,.24);
  const attack=patch.attack/1000;
  const common={pan,release:voice?.release??patch.release/1000};
  const seed=rng()*Math.PI;
  const tones=[];
  const continuous=voice?.connected||voice?.linked;
  for(const layer of patch.layers){
    const n=layer.band,hz=base*layer.ratio*2**(layer.cents/1200);
    if(layer.mute||!weights[n-1]||hz>=21500)continue;
    const band=bowed&&columnBand(column,n-1);
    const gain=power*weights[n-1]/norm*10**(layer.db/20)*(layer.invert?-1:1);
    const rise=continuous?.006:band?.005:bowed?.068/(1+pressure*.33):.002;
    const t={...common,hz,gain,mode:n,phase:layer.phase*Math.PI/180+(band?0:rng()*Math.PI),
      attack:Math.min((voice?.gate??1)*.52,attack+rise),offset:layer.delay/1000,
      decay:bowed?0:clamp(1.95+hz*.0024+n*.36+body*1.1,1,32)};
    if(band)t.bore={...band,detached,extend:column.short&&!detached,
      skip:continuous?.19:0,speed:!continuous&&voice?.gate<.15?1.5:1};
    if(bowed)t.draw={seed,depth:(band?.009:.033)*Math.min(2.5,n**.42),phase:rng()*Math.PI,
      rise:continuous||band?0:clamp(25/base,.06,.3)/((1+pressure*.45)*n**.23),
      grip:continuous||band?0:.24+pressure*.19};
    tones.push(t);
    if(bowed&&n<=12&&patch.click){
      // A very narrow pair around the actual partial carries bow friction.
      for(const sign of [-1,1])tones.push({...t,hz:hz+sign*(4.6+1.6*n+2*rng()),gain:gain*patch.click*(band?.00072:.00245),phase:rng()*Math.PI});
    }
  }
  if(bowed&&column?.frames&&tones.length&&!continuous&&patch.click){
    tones.push({...common,mode:1,hz:base,fixed:true,phase:0,attack:.002,offset:0,decay:0,
      gain:power*column.level*patch.click/45*detail,
      detail:{frames:column.frames,shift:clamp(base/chosen.fit.rootHz,.6,1.6),centers:[]}});
  }
  return tones;
}
