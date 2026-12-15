import {writeFile} from 'node:fs/promises';
import {decode} from './decode.mjs';
import {catalog} from './catalog.mjs';
import {Fourier} from '../src/audio/Fourier.js';
import {frequency,clamp} from '../src/music/definitions.js';

// Fit slowly varying complex coefficients to isolated notes. Values are signed
// projections onto sine and cosine, measured more often near the attack.
const times=[0,3,6,10,15,21,28,36,46,58,72,88,106,126,150,180,215,255,300,
  350,405,465,530,600,680,770,870,980,1100,1240,1400,1580,1780,2000,2250,
  2550,2900,3300,3750,4300,5000,5800,6800,8000,10000,12000];
const tau=2*Math.PI;
const long=new Fourier(32768);
const short=new Fourier(1024);
const units=100000;
const quantize=v=>Math.round(units*v);
const ms=(time,rate)=>Math.round(time*rate/1000);
const round=v=>Math.round(v*1000)/1000;

function rms(signal,from,to) {
  let sum=0;
  for(let j=from;j<to;j++) sum+=(signal[j]??0)**2;
  return Math.sqrt(sum/(to-from));
}
function peakNear(target,width,rate) {
  const binHz=rate/long.size;
  let best=0,bin;
  for(let k=Math.max(2,Math.ceil((target-width)/binHz));k<=(target+width)/binHz;k++) {
    const m=long.magnitude(k);
    if (m>best) {best=m;bin=k;}
  }
  if(!bin || best<.00006) return {hz:target,level:0};
  const a=Math.log(long.magnitude(bin-1)), b=Math.log(best), c=Math.log(long.magnitude(bin+1));
  const shift=clamp(.5*(a-c)/(a-2*b+c||1),-.5,.5);
  return {hz:(bin+shift)*binHz,level:best};
}

// Find the pitch and stretch of each note first. Strings depart from integer
// ratios, particularly on the high end of the piano and low wound strings.
function modes(signal,rate,midi,instrument) {
  long.analyze(signal);
  const nominal=frequency(midi);
  const pitch=peakNear(nominal,Math.max(3,nominal*(midi>96?.075:.025)),rate);
  const second=peakNear(nominal*2,Math.max(4,nominal*.032),rate);
  const root=(midi<40 || pitch.level<second.level*.08) ? second.hz/2 : pitch.hz;
  const result=[];
  let stretch=['piano','upright','cp80'].includes(instrument)?.00014:.000026;
  for(let n=1;n<=64;n++) {
    const target=root*n*Math.sqrt(1+stretch*(n*n-1));
    if(target>Math.min(16500,rate*.47)) break;
    const {hz,level}=peakNear(target,Math.min(.38*root,Math.max(3.5,target*.012)),rate);
    if(n>=3 && level>.0006) {
      const estimate=((hz/(root*n))**2-1)/(n*n-1);
      if(estimate>0 && estimate<.01) stretch=stretch*.35+estimate*.65;
    }
    result.push(round(hz));
  }
  return result;
}
function fit(signal,rate,root,hz) {
  const width=Math.round(rate*clamp(2.55/root,.012,.093));
  const angle=tau*hz/rate, cos=Math.cos(angle),sin=Math.sin(angle);
  const coeff=[];
  for(const time of times) {
    const begin=ms(time,rate)-Math.floor(width/2);
    let x=Math.cos(angle*begin),y=Math.sin(angle*begin),a=0,b=0;
    for(let i=0;i<width;i++) {
      const v=(signal[i+begin]??0)*(.5-.5*Math.cos(tau*i/width));
      a+=y*v;b+=x*v;
      const next=x*cos-y*sin;
      y=y*cos+x*sin;x=next;
    }
    coeff.push(quantize(a*4/width),quantize(b*4/width));
  }
  return coeff;
}
function subtract(residue,rate,hz,coeff) {
  for(let k=1;k<times.length;k++) {
    const start=ms(times[k-1],rate),end=ms(times[k],rate);
    if(start>=residue.length) break;
    const a=coeff[k*2-2],b=coeff[k*2-1];
    const da=coeff[k*2]-a,db=coeff[k*2+1]-b;
    for(let i=start;i<end && i<residue.length;i++) {
      const u=(i-start)/(end-start),angle=tau*hz*i/rate;
      residue[i]-=((a+u*da)*Math.sin(angle)+(b+u*db)*Math.cos(angle))/units;
    }
  }
}
// Remaining short-lived hammer, finger and body modes. Analyze overlapping
// square-root Hann windows, retaining only the strongest spectral lines.
function transient(residue,rate) {
  const size=short.size,hop=size/2;
  const frames=[];
  const windowed=new Float32Array(size);
  for(let start=-hop;start<residue.length-hop;start+=hop) {
    for(let j=0;j<size;j++) windowed[j]=(residue[start+j]??0)*Math.sin(Math.PI*j/size);
    short.analyze(windowed);
    const peaks=[];
    for(let k=1;k<size*.4;k++) {
      const amplitude=short.magnitude(k);
      if(amplitude>.0007) peaks.push([k,amplitude]);
    }
    peaks.sort((a,b)=>b[1]-a[1]);
    const bins=[];
    for(const [k] of peaks.slice(0,frames.length<4?36:12)) {
      bins.push(k,quantize(-short.im[k]*2/size),quantize(short.re[k]*2/size));
    }
    frames.push(bins);
  }
  return frames;
}
// The upper piano strings decay before the soundboard. Fit independently
// ringing modes from the late spectrum, excluding the subsonic mic rumble.
function board(signal,rate,freqs) {
  long.analyze(signal,ms(150,rate));
  const candidates=[];
  for(let k=Math.ceil(56*long.size/rate);k<Math.floor(8000*long.size/rate);k++) {
    const m=long.magnitude(k),hz=k*rate/long.size;
    if(m>.00045 && m>long.magnitude(k-1) && m>long.magnitude(k+1) &&
       freqs.every(f=>Math.abs(f-hz)>85)) candidates.push([hz,m]);
  }
  const modes=[];
  for(const [hz] of candidates.sort((a,b)=>b[1]-a[1])) {
    if(modes.some(([f])=>Math.abs(f-hz)<24)) continue;
    const measured=round(peakNear(hz,2,rate).hz);
    const coeff=fit(signal,rate,30,measured);
    modes.push([measured,...coeff]);
    if(modes.length===14) break;
  }
  return modes;
}
// Analysis and synthesis use a sine window for the transient frames.
short.window.fill(1);
const profiles={};
const report=[];
for(const [instrument,[,notes]] of Object.entries(catalog)) {
  profiles[instrument]={};
  for(const midi of notes) {
    const {signal,rate}=await decode(instrument,midi);
    const initial=rms(signal,ms(15,rate),ms(235,rate));
    if(!(initial>0)) throw new Error('Silent input '+instrument+' '+midi);
    const gain=.205/initial * Math.min(1,2**((80-midi)/42));
    for(let i=0;i<signal.length;i++) signal[i]*=gain;
    const residue=signal.slice(0,ms(212,rate));
    const freqs=modes(signal,rate,midi,instrument);
    const bands=freqs.map((hz,i)=>{
      const coefficients=fit(signal,rate,frequency(midi),hz);
      if(i>=8 && Math.max(...coefficients.map(Math.abs))<60) return null;
      subtract(residue,rate,hz,coefficients);
      while(coefficients.length>6 && Math.abs(coefficients.at(-1))+Math.abs(coefficients.at(-2))<10 &&
        Math.abs(coefficients.at(-3))+Math.abs(coefficients.at(-4))<10) coefficients.splice(-2);
      return [hz,...coefficients];
    });
    while(bands.at(-1)===null) bands.pop();
    const ringing=['piano','upright','cp80'].includes(instrument) && midi>=75 ? board(signal,rate,freqs) : [];
    for(const [hz,...coeff] of ringing) subtract(residue,rate,hz,coeff);
    const impulses=transient(residue,rate);
    profiles[instrument][midi]={rate,bands,ringing,impulses};
    report.push({instrument,midi,hz:freqs[0],modes:bands.filter(Boolean).length,
      attackLines:impulses.reduce((sum,f)=>sum+f.length/3,0),
      residual:round(rms(residue,0,residue.length)),
      decayDb:round(20*Math.log10(rms(signal,ms(900,rate),ms(1100,rate))/(initial*gain)))});
  }
}
const generated='// Generated by tools/calibrate.mjs. See licenses/instruments.txt.\n'+
  'export const times = '+JSON.stringify(times)+';\nexport const units = '+units+';\n'+
  'export const profiles = '+JSON.stringify(profiles).replaceAll('],"impulses"','],\n"impulses"')+';\n';
await writeFile(new URL('../src/audio/profiles.js',import.meta.url),generated);
await writeFile(new URL('../output/references/analysis.json',import.meta.url),JSON.stringify(report,null,2));
console.log('Analyzed',report.length,'references. Wrote',generated.length,'bytes of synthesis parameters.');
console.table(report.filter(({hz,midi})=>Math.abs(hz/frequency(midi)-1)>.04));
