import {frameRate as rate,frameSize,frameStep} from '../music/spectralFrames.js';

// Check the time domain too. The energy of two nearby sinusoids should
// pulse at their separation in Hz. A sliding single pitch can leave two
// Fourier peaks without producing that pattern. Measure log-level changes
// so the natural decay of the string does not look like a beat.
function beats(x,root,{center,n,hz}){
  const cycles=Math.max(3,Math.round(root*Math.min(.045,.38/hz)));
  const width=Math.round(cycles*rate/root);
  const step=240,lag=Math.max(1,Math.round(.25*rate/(step*hz)));
  const duration=Math.min(x.length,Math.round(rate*1.38));
  const omega=2*Math.PI*n*center/rate;
  const c=Math.cos(omega),s=Math.sin(omega),levels=[];
  let peak=0;
  for(let i=1440;i+width<=duration;i+=step){
    let a=0,b=0;
    for(let j=i;j<i+width;j++){
      const v=a*c-b*s+x[j];
      b=a*s+b*c;a=v;
    }
    const level=Math.hypot(a,b);
    peak=Math.max(peak,level);levels.push(level);
  }
  if(!peak)return false;
  let u=0,v=0,sum=0,power=0,count=0;
  for(let i=lag;i<levels.length;i++){
    if(Math.max(levels[i],levels[i-lag])<peak*.06)continue;
    const d=Math.log((levels[i]+peak*.02)/(levels[i-lag]+peak*.02));
    const phase=2*Math.PI*i*step*hz/rate;
    u+=d*Math.sin(phase);v+=d*Math.cos(phase);
    sum+=d;power+=d*d;count++;
  }
  if(count*step*hz/rate<1.55)return false;
  const variance=power/count-(sum/count)**2;
  const periodic=2*(u*u+v*v)/(count*count);
  return variance>.008&&periodic>.32*variance;
}

// A matched pair of strings (one course) produces double peaks whose
// separation grows with harmonic order. A fixed room echo or modulation
// sidebands at a constant distance in Hz are insufficient evidence.
export function measureCourse(peaks,root,resolution,signal){
  const pairs=[];
  for(let n=1;n<=16;n++){
    const near=peaks.filter(p=>Math.abs(p.hz/(n*root)-1)<.022);
    if(near.length<2)continue;
    const [a,b]=near;
    if(b.level<a.level*.14||near[2]?.level>b.level*.66)continue;
    const hz=Math.abs(a.hz-b.hz);
    const center=(a.hz+b.hz)/(2*n);
    const cents=1200*Math.abs(Math.log2(a.hz/b.hz));
    if(cents<1||cents>38||hz<resolution*2.15)continue;
    pairs.push({n,hz,center,cents,ratio:b.level/a.level,weight:Math.sqrt(a.level*b.level)});
  }
  let best,score=0;
  for(const pair of pairs){
    const group=pairs.filter(p=>Math.abs(p.cents-pair.cents)<Math.max(.65,pair.cents*.23)&&
      Math.abs(p.center/pair.center-1)<.004);
    if(group.length<2||group[0].n>6)continue;
    const first=group[0],last=group.at(-1);
    if(last.hz<first.hz*1.28||last.n<first.n*1.35)continue;
    const total=group.reduce((s,p)=>s+p.weight,0);
    if(total<=score||total<peaks[0].level*.055)continue;
    const checked=group.filter(p=>p.beat??=beats(signal,root,p));
    if(checked.length<2)continue;
    // With only two matched orders, require especially close agreement
    // to avoid confusing a bend or brief pitch wobble with two strings.
    if(checked.length===2&&(Math.abs(checked[0].cents-checked[1].cents)>.09*pair.cents||
      Math.abs(checked[0].center/checked[1].center-1)>.0018))continue;
    score=total;
    const mean=key=>group.reduce((s,p)=>s+p.weight*p[key],0)/total;
    best={cents:+mean('cents').toFixed(2),balance:+mean('ratio').toFixed(3),
      orders:group.map(p=>p.n),centers:group.map(p=>+(p.n*p.center).toFixed(3))};
  }
  return best;
}

// A short Fourier window sees two close strings as one varying peak.
// Follow that peak across frames in a coordinate system rotating at the
// measured midpoint. The two strings then move at equal and opposite
// speeds. Fit their cosine and sine coefficients locally, preserving the
// unmodelled residual, and advance only the relative phase on transpose.
const dt=frameStep/rate,binHz=rate/frameSize;
function moveBin(rows,bin,hz,beat,shift,contact){
  const omega=Math.PI*beat*dt;
  const radius=Math.max(4,Math.min(32,Math.round(.4/(beat*dt))));
  const samples=rows.map(({peaks},i)=>{
    const p=peaks.find(v=>v.bin===bin);
    if(!p)return;
    const phase=2*Math.PI*hz*i*dt;
    const a=p.phase-phase;
    return {p,phase,re:p.amp*Math.cos(a),im:p.amp*Math.sin(a)};
  });
  const table=Array.from({length:2*radius+1},(_,i)=>({
    c:Math.cos((i-radius)*omega),s:Math.sin((i-radius)*omega),
    w:1-Math.abs(i-radius)/(radius+1)
  }));
  for(const [i,sample] of samples.entries()){
    const age=i*dt-contact;
    if(!sample||age<.04)continue;
    let cc=0,ss=0,cs=0,cr=0,ci=0,sr=0,si=0,power=0;
    for(let j=Math.max(0,i-radius);j<=Math.min(samples.length-1,i+radius);j++){
      const point=samples[j];
      if(!point||j*dt<contact+.025)continue;
      const {re,im}=point,{w,c,s}=table[j-i+radius];
      cc+=w*c*c;ss+=w*s*s;cs+=w*c*s;
      cr+=w*c*re;ci+=w*c*im;sr+=w*s*re;si+=w*s*im;
      power+=w*(re*re+im*im);
    }
    const det=cc*ss-cs*cs;
    if(det<.5||!power)continue;
    const a=(cr*ss-sr*cs)/det,b=(ci*ss-si*cs)/det;
    const u=(sr*cc-cr*cs)/det,v=(si*cc-ci*cs)/det;
    const explained=(a*cr+b*ci+u*sr+v*si)/power;
    // A noisy transient, a moving pitch or the end of a damped string
    // gives an unreliable fit. Keep that part of the original spectrum.
    if(explained<=.75)continue;
    const mix=Math.min(1,(explained-.75)*5,(age-.04)/.09);
    const angle=Math.PI*beat*age*(shift-1);
    const c=(Math.cos(angle)-1)*mix,s=Math.sin(angle)*mix;
    const re=sample.re+c*a+s*u,im=sample.im+c*b+s*v;
    sample.p.amp=Math.min(Math.hypot(re,im),2.4*Math.sqrt(power/(cc+ss)));
    sample.p.phase=sample.phase+Math.atan2(im,re);
  }
}

export function moveCourse(frames,course,shift,contactAt,pins){
  const rows=Array.from(frames);
  const r=2**(course.cents/1200);
  const used=new Set();
  // The fundamental can remain unresolved even when its upper
  // harmonics clearly split. Use the lowest measured pair as the
  // reference for the missing lower orders.
  const first=course.orders[0];
  const centers=Array.from({length:first-1},(_,i)=>(i+1)*course.centers[0]/first);
  for(const hz of [...centers,...course.centers]){
    const beat=2*hz*(r-1)/(r+1);
    if(beat>binHz*.85||hz*shift>21000||pins?.some(f=>Math.abs(f-hz)<binHz*.75))continue;
    const center=Math.round(hz/binHz);
    for(let k=center-1;k<=center+1;k++){
      if(used.has(k))continue;
      used.add(k);
      moveBin(rows,k,hz,beat,shift,contactAt/rate);
    }
    for(const {peaks} of rows)for(const p of peaks)if(Math.abs(p.bin-center)<=1)p.midpoint=hz/binHz;
  }
  return rows;
}

// Recorded Fourier layers already contain both strings. Only split the
// synthesized modes, including notes held beyond the natural recording.
// Power stays constant as the two oscillators move in and out of phase.
export function soundCourse(tones,profile,root){
  const sources=profile.sources??[{fit:profile,weight:1}];
  let cents=0,mix=0,weight=0;
  for(const {fit,weight:w} of sources){
    if(!fit.course)continue;
    cents+=w*fit.course.cents;
    mix+=w*fit.course.balance;
    weight+=w;
  }
  if(!weight||mix<.015)return;
  const ratio=2**(cents/weight/1200);
  const gain=1/Math.hypot(1,mix);
  const pairs=[];
  const used=new Set();
  for(const tone of tones){
    if(tone.detail||tone.fixed||!tone.gain||tone.ring?.levels)continue;
    const n=Math.round(tone.hz/root);
    if(n<1||n>24||used.has(n)||Math.abs(tone.hz/(n*root)-1)>.027)continue;
    used.add(n);
    // Some high orders are already resolved as two independent modes.
    if(tones.some(t=>t!==tone&&!t.fixed&&!t.detail&&t.gain&&
      Math.abs(1200*Math.abs(Math.log2(t.hz/tone.hz))-cents/weight)<1.5))continue;
    const lower=2*tone.hz/(1+ratio);
    if(lower*ratio>=21500)continue;
    tone.gain*=gain;
    tone.hz=lower;
    pairs.push({...tone,hz:lower*ratio,gain:tone.gain*mix,
      projection:tone.projection&&{...tone.projection}});
  }
  tones.push(...pairs);
}
