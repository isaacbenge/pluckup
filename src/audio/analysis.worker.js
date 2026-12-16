import {sequence,Renderer,RATE} from './synthesis.js';
import {frequencyPosition} from './field.js';
import {Fourier} from './Fourier.js';
import {secondsAt} from '../music/timeline.js';

self.onmessage = ({data:{song,first,last,width,fft}}) => {
  const renderer = new Renderer(sequence(song,true));
  const from = Math.round(secondsAt(song.timeline,first)*RATE);
  const frames = Math.round(secondsAt(song.timeline,last)*RATE)-from;
  const peaks = [new Float32Array(width),new Float32Array(width)];
  const transform = fft && new Fourier();
  const size = transform.size || 0;
  const columns = Math.min(850,Math.ceil(width/2));
  const rows = 120;
  const bins = new Float32Array(columns*rows);
  const signal = new Float32Array(RATE+size);
  let col = 0;
  for(let i=0;i<frames;i+=RATE) {
    const count = Math.min(RATE,frames-i);
    const block = renderer.render(from+i,count);
    if (fft) {
      signal.copyWithin(0,RATE);
      for (let j=0;j<count;j++) signal[size+j]=(block[0][j]+block[1][j])*.5;
      while(col<columns && Math.floor(col*frames/columns)<i+count) {
        transform.analyze(signal,Math.floor(col*frames/columns)-i);
        for(let bin=1;bin<size/2;bin++) {
          const y=Math.floor(rows*frequencyPosition(bin*RATE/size));
          if(y<0 || y>=rows) continue;
          const at=col*rows+y;
          bins[at]=Math.max(bins[at],transform.magnitude(bin));
        }
        col++;
      }
    } else {
      for(let ch=0;ch<2;ch++) for(let j=0;j<count;j++) {
        const x = Math.floor((j+i)*width/frames);
        peaks[ch][x] = Math.max(peaks[ch][x],Math.abs(block[ch][j]));
      }
    }
  }
  if (!fft) {
    let max=1;
    for(const ch of peaks) for(const value of ch) max=Math.max(max,value);
    if(max>1) for(const ch of peaks) for(let i=0;i<width;i++) ch[i]/=max;
  }
  postMessage(fft ? {bins,rows,columns} : peaks);
};
