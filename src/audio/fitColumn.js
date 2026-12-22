import {captureFrames} from './sourceDetail.js';
import {measureColumn,borePoint,boreBand} from './boreMotion.js';

// Subtract the fitted harmonics before measuring the first 160 ms.
// Keep only the changing Fourier peaks of tongue, lip or bow contact.
export function fitColumn(x,root,stop){
  const measurement=measureColumn(x,root,stop);
  if(!measurement)return;
  const {bands,top}=measurement;
  const residual=x.slice(0,7680);
  const norm=top*Math.hypot(...bands.map(b=>b?.[0]??0))/1000;
  for(let k=0;k<bands.length;k++){
    const band=boreBand(bands,k);
    if(!band)continue;
    const motion={...band,speed:1,skip:0};
    for(let i=0;i<residual.length;i++){
      const {a,b}=borePoint(motion,i/48000);
      const phase=2*Math.PI*root*(k+1)*i/48000;
      residual[i]-=top*band.peak/1000*(a*Math.sin(phase)+b*Math.cos(phase));
    }
  }
  let power=0,peak=0;
  for(let i=0;i<residual.length;i++){
    residual[i]*=Math.min(1,(residual.length-i)/1900);
    power+=residual[i]**2-(residual[i-960]??0)**2;
    peak=Math.max(peak,power);
  }
  const level=Math.min(.4,Math.sqrt(peak/960)/(.77*norm));
  return {bands,level:+level.toFixed(4),frames:captureFrames(residual)};
}
