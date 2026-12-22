// Observe the original selection, before trimming, noise reduction or
// synthetic tails. Durations are counts of 5 ms RMS blocks in milliseconds.
export function captureEvidence(levels,peak,clipped,windows,hz) {
  const first=levels.findIndex(v=>v>=peak*.05);
  const last=levels.findLastIndex(v=>v>=peak*.05);
  const loud=levels.findLastIndex(v=>v>=peak*.3);
  let frames=0,matches=0;
  const floor=Math.max(0,...windows.map(w=>w.peaks[0]?.level??0))*.08;
  for(const {peaks} of windows){
    if(!peaks.length||peaks[0].level<floor)continue;
    // Count intervals with most of their power near the proposed harmonic
    // series. Do not promote a loud, single transient to a stable pitch.
    frames++;
    let total=0,supported=0;
    for(const p of peaks){
      const order=Math.round(p.hz/hz);
      const power=p.level*p.level;
      total+=power;
      if(order>=1&&order<=36&&Math.abs(p.hz-hz*order)<Math.min(.23*hz,3+p.hz*.016))supported+=power;
    }
    if(supported>=total*.65)matches++;
  }
  return {lead:first*5,quiet:(levels.length-last-1)*5,fade:(last-loud)*5,
    clipped,frames,matches,context:'single'};
}
