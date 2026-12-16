// Fast impact analysis (5.3 ms between measurements) and narrower
// frequency bins for the resonant body. Both use 50% overlap.
export const rate=48000;
export const tau=2*Math.PI;
export const stages=[{size:512,first:0,last:2048},{size:2048,first:1024}];
export const bins=size=>Math.floor(size*21300/rate);
export function ranges(size){
  const edges=[1],end=bins(size)+1;
  while(edges.at(-1)<end){
    const k=edges.at(-1);
    edges.push(Math.min(end,k+Math.max(2,Math.round(k*.051))));
  }
  return edges;
}
// 24 independently editable spectral regions from sub-bass to cymbal air.
export const region=hz=>Math.max(0,Math.min(23,Math.floor(3*Math.log2(hz/84)+1)));
export const magnitude=level=>level?2**((level-211)/13):0;
export const quantize=amplitude=>Math.max(0,Math.min(255,Math.round(211+13*Math.log2(amplitude))));
