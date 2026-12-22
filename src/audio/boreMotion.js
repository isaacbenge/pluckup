// Measure in-phase and quadrature coefficients of each harmonic at
// 10 ms intervals. These are relative to the played fundamental, so
// transposing a note does not change the timing of tongue or lip motion.
const rate=48000,step=480,tau=2*Math.PI;
const cache=new WeakMap();

export function measureBore(sound,root,stop){
  return measureColumn(sound,root,stop)?.bands;
}

export function measureColumn(sound,root,stop=1.8){
  const radius=Math.round(Math.max(540,Math.min(2300,rate*2.45/root)));
  const count=Math.floor(Math.min(sound.length/rate,stop)*100);
  const bands=[];
  for(let order=1;order<=Math.min(36,Math.floor(8400/root));order++){
    const omega=tau*order*root/rate;
    const a=new Float64Array(2*radius),b=new Float64Array(2*radius);
    for(let i=-radius;i<radius;i++){
      const w=(1+Math.cos(Math.PI*i/radius))/radius;
      a[i+radius]=w*Math.sin(i*omega);
      b[i+radius]=w*Math.cos(i*omega);
    }
    const values=[];
    let peak=0;
    for(let j=0;j<count*step;j+=step){
      let sin=0,cos=0;
      for(let i=Math.max(0,j-radius);i<Math.min(j+radius,sound.length);i++){
        const k=i-j+radius;
        sin+=a[k]*sound[i];cos+=b[k]*sound[i];
      }
      const u=Math.cos(j*omega),v=Math.sin(j*omega);
      values.push(sin*u+cos*v,cos*u-sin*v);
      peak=Math.max(peak,Math.hypot(sin,cos));
    }
    bands.push({peak,values});
  }
  const top=Math.max(...bands.map(b=>b.peak));
  if(!top||count<16)return;
  return {top,bands:bands.map(({peak,values})=>{
    if(peak<top*.012)return null;
    const bytes=values.map(x=>128+Math.round(x*125/peak));
    return [Math.round(1000*peak/top),btoa(String.fromCharCode(...bytes))];
  })};
}

export function boreBand(bank,index){
  const band=bank?.[index];
  if(!band)return;
  if(!cache.has(band)){
    const values=Float32Array.from(atob(band[1]),x=>(x.charCodeAt(0)-128)/125);
    cache.set(band,{values,peak:band[0]});
  }
  return cache.get(band);
}

// Use one performance for phase and contact. Estimate the strength and
// timing of the missing pitch from the two takes bracketing it. This is
// playback-only metadata, never another copy of the encoded recording.
export function betweenColumns(column,key,target,others){
  if(!column||!Number.isFinite(target)||key===target)return column;
  let neighbor,weight=0;
  for(const [other,take] of others){
    const w=(target-key)/(other-key);
    if(!take?.bands||w<=weight||w>=1)continue;
    weight=w;neighbor=take.bands;
  }
  return neighbor?{...column,neighbor,weight}:column;
}

export function columnPeak(column,i){
  const a=column.bands[i]?.[0]??0;
  if(!column.neighbor)return a;
  const b=column.neighbor[i]?.[0]??0;
  return Math.sqrt((1-column.weight)*a*a+column.weight*b*b);
}

export function columnBand(column,index){
  const primary=boreBand(column?.bands,index);
  if(!column?.neighbor)return primary;
  const other=boreBand(column.neighbor,index);
  // If only one take contains a partial, use its measured motion at
  // the interpolated level instead of a constant oscillator.
  if(!primary||!other)return primary??other;
  const peak=columnPeak(column,index);
  if(!peak)return primary;
  const weight=column.weight*(other.peak/peak)**2;
  const values=primary.values.slice();
  // Interpolate harmonic energy every 10 ms. After 50 ms, ease back
  // into the unmodified sustain or stop by the 100 ms knot.
  for(let i=0;i<Math.min(20,values.length,other.values.length);i+=2){
    const power=values[i]**2+values[i+1]**2;
    if(!power)continue;
    const next=other.values[i]**2+other.values[i+1]**2;
    const x=Math.min(1,(20-i)/10);
    const amount=weight*x*x*(3-2*x);
    const scale=Math.sqrt(1-amount+amount*next/power);
    values[i]*=scale;values[i+1]*=scale;
  }
  return {values,peak};
}

// Read the motion at an absolute time, including when seeking. For long
// ties travel back and forth within the settled portion, never the attack.
export function borePoint(motion,time){
  const {values,skip,speed}=motion;
  let pos=(time*speed+skip)*100;
  const end=values.length/2-1;
  // A tongue stop is a single event. Never reverse its recorded release.
  if(motion.detached&&pos>end){
    const fade=Math.max(0,1-(pos-end)/3);
    return {a:values[2*end]*fade,b:values[2*end+1]*fade};
  }
  if(motion.extend){
    // A short take has no sustained region. Hold near the strongest
    // part of its initial pulse, avoiding the recorded fall to silence.
    const center=Math.min(10,end*.46);
    if(pos>center){
      const t=(pos-center)*.01;
      pos=center+.65*Math.sin(9.7*t)+.32*Math.sin(15.1*t)+.24*Math.sin(4.9*t);
    }
  }
  if(pos>end){
    const span=Math.min(end*.55,end-5);
    pos=end-Math.abs(((pos-end+span)%(span*2))-span);
  }
  const i=Math.min(Math.floor(pos),end-1),w=pos-i;
  return {a:values[2*i]*(1-w)+values[2*i+2]*w,
    b:values[2*i+1]*(1-w)+values[2*i+3]*w};
}
