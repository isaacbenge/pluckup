import {drawField} from '../audio/field.js';
import {surface} from './Score.js';
import {pitchName,clamp} from '../music/definitions.js';

export function colors() {
  const style = getComputedStyle(document.documentElement);
  const read = key => style.getPropertyValue('--'+key).trim();
  // Canvas resolves modern CSS color functions as well as hex.
  const tint = (key,pct) => 'color-mix(in srgb,'+read(key)+' '+pct+'%,'+read('cream')+')';
  return {dark:read('night'),text:read('light'),cream:read('cream'),orange:read('glow'),
    ink:read('ink'),paper:read('paper'),line:read('line'),sub:read('sub'),warm:read('warm'),
    gridLight:tint('gray',24),rust:read('rust'),blue:read('blue'),
    bands:[tint('blue',60),tint('blue',79),tint('purple',66),tint('rust',78)],
    grid:'color-mix(in srgb,'+read('cream')+' 12%,transparent)'};
}

export class Monitor {
  constructor(canvas,theme) {
    this.canvas=canvas; this.theme=theme;
    this.mode='spectrum';
  }
  draw(song,first,last) {
    this.job?.terminate();
    const {c,w,h} = surface(this.canvas);
    if (!w||!h) return;
    const left = this.left = 73, right = this.right=w-24;
    const stats = document.querySelector('#stats');
    if (this.mode==='spectrum') {
      const count = drawField(c,song,this.theme,first,last,left,right,5,h-6);
      stats.textContent=count.toLocaleString()+' tones';
      return;
    }
    const fft = this.mode==='fft';
    stats.textContent=fft?'Summed mix · 4096 pt':'Stereo';
    const width=Math.max(1,Math.floor(right-left));
    const worker=this.job=new Worker(new URL('../audio/analysis.worker.js',import.meta.url),{type:'module'});
    worker.onmessage=({data}) => {
      if (worker !== this.job) return;
      worker.terminate();
      if (fft) {
        const {bins,rows,columns}=data;
        drawField(c,{...song,events:[]},this.theme,first,last,left,right,5,h-6);
        for(let y=0;y<rows;y++) {
          c.fillStyle=this.theme.bands[Math.floor(y*4/rows)];
          for(let x=0;x<columns;x++) {
            const level=bins[x*rows+y];
            if(level<.00008) continue;
            c.globalAlpha=clamp((Math.log10(level)+4.1)/3.2,0,1);
            c.fillRect(left+width*x/columns,h-6-(h-11)*(y+1)/rows,width/columns*.9,Math.max(1,(h-11)/rows));
          }
        }
        c.globalAlpha=1;
        return;
      }
      for(let i=0;i<2;i++) {
        const y = h*(i?.75:.25);
        c.font='12px DM';
        c.fillStyle=this.theme.cream;
        c.fillText(i?'R':'L',30,y+3);
        c.fillStyle=this.theme.bands[i?3:1];
        data[i].forEach((v,x) => {
          const dy=Math.max(.4,v*h*.25);
          c.fillRect(left+x,y-dy,1,dy*2);
        });
      }
    };
    worker.postMessage({song,first,last,width,fft});
  }
  dispose() { this.job?.terminate(); }
}

export function keyboard(element,octave) {
  const count=clamp(Math.floor(element.clientWidth/185),1,6);
  const start=clamp(octave,0,8-count);
  const first=Math.max(21,(start+1)*12),last=(start+1+count)*12;
  const whites=count*7-(start===0?5:0)+(last===108?1:0);
  const keys=[];
  let white=0;
  for(let midi=first;midi<last||midi===108;midi++) {
    const name=pitchName(midi),black=name.includes('♯');
    keys.push(`<button class="${black?'black':'white'}" data-midi="${midi}" aria-label="${name}" title="${name}" ${black?`style="left:${white*100/whites}%;width:${61/whites}%"`:''}>${midi%12?'':name}</button>`);
    if(!black) white++;
  }
  element.innerHTML=keys.join('');
  document.querySelector('#lower').disabled=start<=0;
  document.querySelector('#higher').disabled=start+count>=8;
  return start;
}
