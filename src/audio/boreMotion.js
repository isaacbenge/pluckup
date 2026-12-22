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
