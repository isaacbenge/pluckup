import {captureEvidence} from './captureEvidence.js';
import {measureCourse} from './stringCourse.js';
import {pluckPitch} from './pluckFit.js';
import {scrapeGroups} from './ridgedScrape.js';
import {breathFit} from './breathFit.js';
import {captureFrames} from './sourceDetail.js';
import {Fourier} from './Fourier.js';
import {clamp} from '../music/definitions.js';

const rate=48000,hop=240;
const db=x=>20*Math.log10(x+1e-10);
const round=x=>Math.round(x*10000)/10000;
function levels(x) {
  const result=[];
  for(let i=0;i<x.length;i+=hop) {
    let power=0;
    for(let j=i;j<Math.min(i+hop,x.length);j++)power+=x[j]**2;
    result.push(Math.sqrt(power/hop));
  }
  return result;
}

// Learn a stationary noise spectrum from a quiet run, never from the attack.
// Hann windows at 75% overlap give a constant sum of squared weights (1.5).
function clean(x,amount,env,max) {
  const n=1024,fft=new Fourier(n),floor=new Float64Array(n);
  const out=new Float32Array(x.length);
  let count=0;
  for(let i=0;i+6<env.length;i+=3) {
    if(Math.max(...env.slice(i,i+6))>max*.055)continue;
    fft.analyze(x,i*hop);
    for(let k=0;k<n;k++)floor[k]+=fft.re[k]**2+fft.im[k]**2;
    count++;
  }
  if(count<2||!amount)return {sound:x,learned:count>=2};
  const mask=new Float64Array(n).fill(1);
  for(let i=-n*3/4;i<x.length;i+=n/4) {
    fft.analyze(x,i);
    for(let k=0;k<n;k++){
      const power=fft.re[k]**2+fft.im[k]**2;
      const ratio=power/(power+floor[k]/count*3.6+1e-15);
      const target=1-(1-ratio)*amount/100;
      mask[k]+=(target-mask[k])*(target>mask[k]?.85:.42);
      fft.re[k]*=mask[k];fft.im[k]*=mask[k];
    }
    const samples=fft.inverse();
    for(let j=Math.max(0,-i);j<n&&i+j<x.length;j++)out[i+j]+=samples[j]*fft.window[j]/1.5;
  }
  return {sound:out,learned:true};
}

export function peaksAt(samples,offset,n) {
  const fft=new Fourier(n);fft.analyze(samples,offset);
  const peaks=[],bins=Array.from({length:Math.floor(n*.43)},(_,i)=>fft.magnitude(i));
  let energy=0,centroid=0;
  for(let i=Math.max(1,Math.round(n*26/rate));i<bins.length-1;i++) {
    const b=bins[i],a=bins[i-1],c=bins[i+1];
    energy+=b*b;centroid+=b*b*i*rate/n;
    if(b<=a||b<=c||b<.000001)continue;
    const shift=.5*(db(a)-db(c))/(db(a)-2*db(b)+db(c));
    const hz=(i+shift)*rate/n;
    if(hz>=26)peaks.push({hz,level:b,phase:Math.atan2(fft.re[i],-fft.im[i])});
  }
  peaks.sort((a,b)=>b.level-a.level);
  const top=peaks[0]?.level||1;
  return {peaks:peaks.filter(p=>p.level>top*.009).slice(0,64),
    centroid:centroid/(energy||1),focus:top*top/(energy||1)};
}

// Score harmonic candidates with a missing fundamental. Correlation helps
// break octave ties without assuming the loudest peak is the played pitch.
function rootOf(list,x,offset) {
  const peaks=list.slice(0,16),top=peaks[0].level;
  let best={score:-1};
  for(const p of peaks.slice(0,7))for(let d=1;d<=5;d++) {
    const hz=p.hz/d;
    if(hz<27||hz>5000)continue;
    const lag=Math.round(rate/hz);
    let xy=0,xx=0,yy=0;
    for(let i=offset;i<Math.min(x.length-lag,offset+7000);i+=2){
      xy+=x[i]*x[i+lag];xx+=x[i]**2;yy+=x[i+lag]**2;
    }
    const corr=xy/Math.sqrt(xx*yy+1e-20);
    let mass=0,ratio=0,match=0,fund=0,support=0;
    const used=new Set();
    for(const q of peaks) {
      const w=Math.sqrt(q.level/top);
      mass+=w;
      const k=Math.round(q.hz/hz);
      if(k<1||k>22||used.has(k)||Math.abs(q.hz-k*hz)>Math.max(5,hz*.037,q.hz*.009))continue;
      used.add(k);match+=w;
      if(k===1)fund=w;
      if(k>=2&&k<=6&&w>.18)support++;
    }
    ratio=match/mass;
    const score=ratio+.26*corr+.095*fund+.034*support-.03*(d-1);
    if(score>best.score)best={score,hz,ratio,corr,support,fund};
  }
  return best;
}
function measure(x,offset,hz) {
  let a=0,b=0;
  const n=Math.round(clamp(rate*4/hz,900,3900)),omega=2*Math.PI*hz/rate;
  const c=Math.cos(omega),s=Math.sin(omega);
  let real=1,imag=0;
  for(let j=0;j<n;j++){
    const v=(x[offset+j]??0)*(1-Math.cos(j*2*Math.PI/n));
    a+=v*real;b+=v*imag;
    const next=real*c-imag*s;
    imag=real*s+imag*c;real=next;
  }
  return Math.hypot(a,b)/n;
}
// Short, bright block strikes can resemble droplets. A block has an
// immediate attack and a resonant band that persists into the early decay.
// Measure that body before a long window lets room rumble dominate.
function blockStrike(sound,start){
  const attack=peaksAt(sound,start-320,2048);
  const body=peaksAt(sound,start+800,2048);
  const first=body.peaks[0];
  if(!first||first.hz<350||body.focus<.065)return;
  const found=attack.peaks.slice(0,10).some(p=>Math.abs(p.hz-first.hz)<Math.max(30,first.hz*.02));
  if(!found)return;
  const early=peaksAt(sound,start-480,4096);
  return early.peaks[0]?.hz>=350?early.peaks:null;
}

export function fitSound(samples,cleanup=55,strings=false,{inferCourse=true}={}) {
  if(!(samples instanceof Float32Array)||samples.length<rate*.015||samples.length>3*rate||!samples.every(Number.isFinite))
    throw Error('Select 0.015 to 3 seconds of playable audio.');
  const dc=samples.reduce((a,v)=>a+v,0)/samples.length;
  const raw=samples.map(v=>v-dc);
  const before=levels(raw),max=Math.max(...before);
  if(max<.00008)throw Error('This selection is silent. Move the window to a clear hit.');
  const {sound,learned}=clean(raw,cleanup,before,max);
  const env=levels(sound),peak=Math.max(...env);
  let onset=env.findIndex(v=>v>peak*.13);
  const last=env.findLastIndex(v=>v>peak*.027);
  const pulses=[];
  for(let i=onset;i<=last&&pulses.length<48;i++){
    if(i!==onset&&(env[i]<peak*.17||env[i]<2.1*Math.min(...env.slice(Math.max(0,i-9),i+1))))continue;
    if(!pulses.length||(i-onset)*.005>pulses.at(-1)+.054)pulses.push(round((i-onset)*.005));
  }
  const duration=clamp((last-onset+1)*.005,.015,3);
  // Use the first clear strike for the fit, retaining the pulse pattern.
  const start=onset*hop;
  const span=Math.min(duration,pulses[1]??duration);
  const strike=env.slice(onset,onset+Math.max(1,Math.round(span/.005)));
  const peakIndex=strike.indexOf(Math.max(...strike));
  const n=span>.235?16384:span>.108?8192:4096;
  const offset=Math.max(0,start-Math.round(n*.14));
  let {peaks,focus,centroid}=peaksAt(sound,offset,n);
  // A weak first contact may be room rumble. Follow strong, narrow resonances
  // through the selection, including strikes that arrive after the onset.
  let ringing,rank=0;
  const sustained=[],windows=[];
  for(let i=start-2300;i<=last*hop&&(duration>.34||strings&&duration>.16);i+=3900){
    const win=peaksAt(sound,i,8192);
    windows.push(win);
    const first=win.peaks.find(p=>p.hz>230);
    if(!first)continue;
    // A windy recording may contain a bell well above the rumble. Check
    // for a persistent, narrow treble peak independently of the bass.
    const high=win.peaks.filter(p=>p.hz>=1300);
    const bell=high[0];
    if(bell?.hz>1800&&bell.level>peak*.009&&bell.level**2>.14*high.reduce((v,p)=>v+p.level**2,0)){
      const band=sustained.find(b=>Math.abs(b.hz-bell.hz)<18);
      const frame={peaks:high,first:bell,offset:Math.max(0,i+2048)};
      if(!band)sustained.push({hz:bell.hz,frame,count:1});
      else {
        band.count++;
        if(bell.level>band.frame.first.level)band.frame=frame;
      }
    }
    const concentration=first.level**2/win.peaks.reduce((v,p)=>v+p.level**2,1e-12);
    const quality=first.level*concentration;
    if(quality>rank&&concentration>.33&&first.level>peak*.035) {
      ringing={...win,first,offset:Math.max(0,i+2048)};rank=quality;
    }
  }
  if(!ringing)ringing=sustained.filter(b=>b.count>=3).sort((a,b)=>b.count-a.count)[0]?.frame;
  if(!peaks.length)throw Error('No usable frequencies here. Try a clearer selection.');
  const root=rootOf(peaks,sound,start);
  const longest=env.slice(onset).filter(v=>v>peak*.1).length*.005;
  const hz=peaks[0].hz;
  const many=pulses.length>=4;
  const harmonic=root.ratio>.54||root.ratio>.44&&root.corr>.82&&root.support>=2;
  const chord=root.support>=4&&root.ratio>.68&&root.corr>.76&&hz<1350;
  const pitchy=chord||harmonic&&root.corr>.52&&root.support>=1&&root.fund>.14&&hz/root.hz<4.5;
  const tonal=focus>.115&&root.corr>.43;
  let suggestion;
  if(pitchy&&longest>.125&&(!many||root.support>=3))suggestion='pluck';
  else if(hz<180&&focus>.29&&root.corr>.5&&root.support<2&&longest<.7)suggestion='skin';
  else if(hz<95&&centroid>350&&centroid<1800&&root.corr<.4&&span<.2)suggestion='drops';
  else if(longest>.28&&ringing&&(many||ringing.first.hz>290))suggestion='chime';
  else if(longest>.48&&many)suggestion='scratch';
  else if(hz>650&&root.corr>.62&&longest<.32||longest<.05&&centroid>1850)suggestion='drops';
  else if(tonal&&longest>.32&&hz>195)suggestion='chime';
  else if(focus<.055&&longest>.65)suggestion='scratch';
  else if(hz<220&&root.corr>.24&&longest>.1)suggestion='skin';
  else suggestion='hollow';
  // A sustained low brass note can have deep periodic troughs too.
  // Check for a stable harmonic series before looking for individual teeth.
  const series=pluckPitch(windows);
  const stable=series?.support>=2&&series.purity>.42;
  const plucked=strings||stable&&(peakIndex<9||series.purity>.78)&&['chime','hollow','skin'].includes(suggestion);
  const breath=!strings&&breathFit(windows,env.slice(onset,last+1),peak);
  const groups=breath||strings?[]:scrapeGroups(sound).filter(run=>run[0][0]>=onset*5-15);
  if(breath)suggestion=breath.suggestion;
  else if(groups.length)suggestion='scratch';
  else if(plucked)suggestion='pluck';
  else if(peakIndex<=1&&span>=.045&&longest<.6&&
    (['drops','scratch','hollow'].includes(suggestion)||suggestion==='skin'&&hz<60&&focus<.15)){
    const block=blockStrike(sound,start);
    if(block){peaks=block;suggestion='hollow';}
  }
  if(suggestion==='chime'&&ringing){
    const floor=ringing.first.hz>2000?280:90;
    peaks=ringing.peaks.filter(p=>p.hz>=floor);
    peaks.sort((a,b)=>b.level-a.level);
  }
  const stringHz=series&&(stable||strings)?series.hz:root.hz;
  const rootHz=clamp(breath?.hz??(suggestion==='pluck'?stringHz:peaks[0].hz),27,12000);
  const modes=[];
  const chime=suggestion==='chime';
  const anchor=chime&&ringing?ringing.offset:start;
  const dt=chime?clamp((sound.length-anchor)/rate*.5,.055,.45):clamp(span*.52,.017,.38);
  for(const p of peaks){
    if(modes.length===32||modes.some(m=>Math.abs(m[0]-p.hz)<Math.max(7,p.hz*.004)))continue;
    const amp=measure(sound,anchor,p.hz);
    const later=measure(sound,anchor+Math.round(dt*rate),p.hz);
    const loss=Math.log((amp+1e-6)/(later+1e-6))/dt;
    // Later bell strikes can reinforce a mode. Blend with a duration prior
    // where a second strike obscures its free decay.
    const decay=chime?clamp(.58*clamp(loss,0,10)+.42*3.1/duration*(1+p.hz/9700),.4,9)
      :clamp(loss,Math.max(.32,1.45/span),Math.max(20,10/span));
    const multiple=Math.max(1,Math.round(p.hz/rootHz));
    const aligned=Math.abs(p.hz-rootHz*multiple)<Math.max(5,p.hz*.015);
    modes.push([round(p.hz),round(p.level/peaks[0].level),round(Math.min(490,decay)),round(p.phase),aligned?1:0]);
  }
  const short=new Fourier(1024),noise=Array(10).fill(0);
  const brush=suggestion==='scratch';
  const end=brush?last*hop:Math.min(start+4200,sound.length);
  for(let t=start;t<end;t+=brush?1440:480) {
    short.analyze(sound,t);
    for(let k=1;k<410;k++){
      const band=clamp(Math.floor(Math.log2(k*rate/1024/42)),0,9);
      noise[band]+=short.magnitude(k)**2;
    }
  }
  const norm=Math.max(...noise,1e-12);
  // The initial modal fit alone cannot represent a word or a changing
  // contact. Include a short lead-in and quiet tail for the spectral layer.
  const begin=Math.max(0,start-3*hop);
  let tail=last+1;
  while(tail<env.length&&tail<last+45&&env[tail]>peak*.005)tail++;
  const frames=captureFrames(sound.subarray(begin,Math.min(sound.length,(tail+3)*hop)));
  const profile={frames,rootHz:round(rootHz),duration:round(duration),attack:round(clamp(peakIndex*.005,.001,.5)),
    modes,noise:noise.map(v=>round(Math.sqrt(v/norm))),pulses,pitched:!!breath||pitchy||tonal||suggestion==='pluck'&&stable,suggestion};
  if(inferCourse&&suggestion==='pluck'&&duration>=.26){
    const size=duration>.75?65536:32768;
    const course=measureCourse(peaksAt(sound,start,size).peaks,rootHz,rate/size,sound.subarray(start));
    if(course)profile.course=course;
  }
  if(breath)profile.bore=breath.bore;
  let stroke;
  if(groups.length){
    const first=groups[0],from=Math.max(0,first[0][0]-65);
    stroke={start:from/1000,length:(first.at(-1)[0]+120-from)/1000,count:groups.length};
    profile.ridges=groups.flat().slice(0,96).map(([ms,level])=>[ms-begin/48,level]);
  }
  const warnings=[];
  const clipped=samples.some(v=>Math.abs(v)>.998);
  profile.capture=captureEvidence(before,max,clipped,windows,rootHz);
  if(clipped)warnings.push('Possible clipping');
  if(last>=env.length-2)warnings.push('Tail reaches the edge');
  if(groups.length>1)warnings.push(groups.length+' separate scrapes. Try one stroke per key');
  else if(!groups.length&&!breath&&pulses.length>1)warnings.push('Multiple attacks');
  if(!learned&&cleanup)warnings.push('No quiet region for cleanup');
  if(!profile.pitched||chord&&root.fund<.14)warnings.push('Root uncertain');
  return {profile,clean:sound,removed:raw.map((v,i)=>v-sound[i]),warnings,
    metrics:{stroke,series,onset:round(onset*.005),centroid:Math.round(centroid),focus:round(focus),corr:round(root.corr),ratio:round(root.ratio),support:root.support,
      hz:Math.round(hz),longest:round(longest),span:round(span),learned}};
}
