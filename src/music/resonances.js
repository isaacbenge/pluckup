import {registerFor} from './references.js';
import {families} from './workshop.js';

export const close=(hz,target)=>Math.abs(hz-target)<Math.max(5,target*.014);
export const harmonic=(hz,root)=>close(hz,Math.max(1,Math.round(hz/root))*root);

// The editor and the renderer must agree about which matches are evidence.
// Repeated strikes at one pitch confirm presence but cannot show motion.
export function resonancePlan(profile){
  const sources={main:{fit:profile,ratio:1}};
  const seen=new Set([profile.frames?.data]);
  const bands=profile.modes.map(([hz,level],index)=>({hz,index,level,fixed:[],follow:[],also:[],mixed:[]}));
  for(const [key,{fit,steps}] of Object.entries(profile.references?.takes??{})){
    const expected=2**(steps/12),observed=fit.rootHz/profile.rootHz;
    const anchor=registerFor(profile,key,fit);
    const relative=anchor.relative&&anchor.steps===steps;
    const ratio=relative?(fit.pitched&&profile.pitched||Math.abs(Math.log2(observed))<.1?observed:1):
      Math.abs(12*Math.log2(observed/expected))<.85?observed:expected;
    sources[key]={fit,ratio,steps};
    if(relative||fit.frames&&seen.has(fit.frames.data))continue;
    if(fit.frames)seen.add(fit.frames.data);
    sources[key].independent=true;
    const present=target=>fit.modes.some(m=>close(m[0],target));
    for(const band of bands){
      const {hz}=band;
      if(!steps){
        if(present(hz))band.also.push(key);
        continue;
      }
      // An octave can put another harmonic at the original frequency.
      const stationary=present(hz)&&!harmonic(hz,profile.rootHz*ratio)&&!close(hz,profile.rootHz);
      const moves=present(hz*ratio);
      if(moves&&stationary)band.mixed.push(key);
      else if(moves)band.follow.push(key);
      else if(stationary)band.fixed.push(key);
    }
  }
  return {sources,bands};
}

export function harmonicsOf(fit){
  const row=Array(36).fill(0);
  for(const [hz,level] of fit.modes){
    const i=Math.round(hz/fit.rootHz)-1;
    if(i>=0&&i<36)row[i]=Math.max(row[i],1000*level);
  }
  return row;
}

export function evidence(profile,board){
  const {sources,bands}=resonancePlan(profile);
  if(families[board.family].engine!=='air')return bands;
  // Breath instruments play harmonics of the bore. Match harmonic order
  // and require at least 1% of the strongest partial in a measured frame.
  const rows=Object.entries(sources).filter(([key,s])=>key==='main'||s.independent).map(([key,{fit}])=>{
    const row=fit.bore?fit.bore.harmonic[0].map((_,i)=>Math.max(...fit.bore.harmonic.map(h=>h[i]))):harmonicsOf(fit);
    const top=Math.max(...row)||1;
    return {key,levels:row.map(x=>x/top)};
  });
  return rows[0].levels.map((level,index)=>({hz:profile.rootHz*(index+1),index,level,
    also:rows.slice(1).filter(r=>r.levels[index]>=.01).map(r=>r.key)}))
    .filter(b=>b.level>=.01&&b.hz<21500);
}
