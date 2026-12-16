import {drumDots} from './drumResonance.js';
import {sourceDots} from './sourceDetail.js';
import {pitchRatio} from './performance.js';
import {rampGain,voiceSpectrum,envelope,sequence} from './synthesis.js';
import {clamp} from '../music/definitions.js';
import {secondsAt,visibleBars} from '../music/timeline.js';

// One logarithmic scale for source modes and measured FFT bins. Include
// the sounding low B of the hollowbody bass alongside the guitar range.
export const frequencyPosition=hz=>Math.log2(hz/24)/Math.log2(18000/24);

// Log-frequency display of the actual synthesis voices before stereo summing.
// Each dot samples a partial's envelope. Density is bounded in display space.
export function drawField(ctx, s, theme, first, last, left, right, top, bottom) {
  const {events,timeline} = s;
  
  const width = right-left, height = bottom-top;
  const from=secondsAt(timeline,first);
  const scale=width/(secondsAt(timeline,last)-from);
  const x = tick => left+(secondsAt(timeline,tick)-from)*scale;
  const y = hz => bottom-height*frequencyPosition(hz);
  ctx.save();
  ctx.font = '10px Consolas, monospace';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillStyle = theme.text;
  ctx.strokeStyle = theme.grid;
  ctx.lineWidth = 1;
  for (const [hz,label] of [[8000,'8 kHz'],[2000,'2 kHz'],[500,'500 Hz'],[125,'125 Hz'],[40,'40 Hz']]) {
    const pos = Math.round(y(hz))+.5;
    ctx.fillText(label,Math.max(4,left-61),pos);
    ctx.beginPath(); ctx.moveTo(left,pos); ctx.lineTo(right,pos); ctx.stroke();
  }
  ctx.beginPath(); ctx.rect(left,top,width,height+4); ctx.clip();
  for(const bar of visibleBars(timeline,first,last)) {
    for(let t=bar.start;t<bar.end;t+=bar.settings.beatTicks) {
      ctx.globalAlpha=t===bar.start?.25:.08;
      ctx.fillRect(Math.floor(x(t)),top,.65,height);
    }
  }
  ctx.globalAlpha = 1;
  let seed = 51;
  const random = () => ((seed = (Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  let count = 0;
  ctx.globalCompositeOperation = 'lighter';
  const window=events.filter(e=>e.start<last&&from-secondsAt(timeline,e.end)<12);
  for(const e of sequence({...s,events:window},true).notes) {
    const tones=voiceSpectrum(e),gate=e.gate;
    for (const tone of tones) {
      if(tone.detail||tone.drum){
        const dots=tone.drum?drumDots:sourceDots;
        dots(tone.drum??tone.detail,scale,(time,hz,strength)=>{
          const age=tone.offset+time,px=left+(e.start+age-from)*scale,py=y(hz);
          if(px<left||px>right||py<top||py>bottom||e.start+age>e.end)return;
          const gain=Math.abs(envelope(tone,age,gate))*strength*rampGain(e,age);
          if(gain<.000035)return;
          ctx.fillStyle=theme.bands[hz<310?0:hz<950?1:hz<2450?2:3];
          ctx.globalAlpha=clamp((Math.log10(gain)+4.5)*.26,.06,.82);
          ctx.fillRect(px,py,1.25,1.25);count++;
        });
        continue;
      }
      const pos = y(tone.hz);
      if (pos < top-5 || pos > bottom+5) continue;
      const start = left+(e.start-from)*scale;
      const range = Math.min(right-start,(e.end-e.start)*scale,(tone.offset+(tone.span??gate+tone.release))*scale);
      const begin = Math.max(left-start,tone.offset*scale);
      if (range <= begin) continue;
      count++;
      const band = tone.hz < 310 ? 0 : tone.hz < 950 ? 1 : tone.hz < 2450 ? 2 : 3;
      ctx.fillStyle = theme.bands[band];
      for (let i=begin;i<range;i+=1.7+random()*2.45) {
        const volume = Math.abs(envelope(tone,tone.span?(i+Math.min(1,range-i)*.5)/scale:i/scale,gate))*rampGain(e,i/scale);
        if (volume < .000035) continue;
        const energy = clamp((Math.log10(volume)+3.93)/2.86,0,1);
        const size = (.48+random()*.95+energy*.62)*clamp(height/146,.86,1.5);
        const px = start+i, py = (tone.click||tone.fixed||!e.air&&e.playing.motion==='normal'?pos:y(tone.hz*pitchRatio(e,i/scale))) + (random()-.5)*2.25;
        ctx.globalAlpha = Math.min(1,(.39+random()*.8)*energy);
        ctx.fillRect(px,py,size,size);
        ctx.globalAlpha = energy*.065;
        ctx.fillRect(px-1.6,py-1.6,size+3.2,size+3.2);
        ctx.globalAlpha = energy*.44;
        ctx.fillRect(px+random()*4-2,py+random()*9-4.5,1,1);
      }
    }
  }
  ctx.restore();
  return count;
}
