import {ampTail} from '../music/amplifiers.js';

// Two-pole sections in transposed direct form II. Each speaker has its own
// low cutoff, cone resonance, presence peak and breakup roll-off.
const speakers={
  open: [77,126,2.7,2250,2.9,5000],
  twin: [74,115,.8,2440,5.1,4780],
  stack:[74,108,3.2,2540,4.1,4210],
  bass: [33,78,1.2,1080,1.8,3860]
};
function section(rate,type,f,q,db=0){
  const w=2*Math.PI*f/rate,c=Math.cos(w),s=Math.sin(w)/(2*q),a=10**(db/40);
  const d=1+s/a;
  const b0=(type==='peak'?1+s*a:type==='hp'?(1+c)/2:(1-c)/2)/d;
  const b1=type==='peak'?-2*c/d:type==='hp'?-2*b0:2*b0;
  const b2=type==='peak'?(1-s*a)/d:b0;
  const a1=-2*c/d,a2=(1-s/a)/d;
  let z1=0,z2=0;
  return x=>{
    const y=x*b0+z1;
    z1=x*b1-y*a1+z2;
    z2=x*b2-y*a2;
    return y;
  };
}
const pole=(rate,hz)=>1-Math.exp(-2*Math.PI*hz/rate);
const clip=x=>x/Math.sqrt(1+x*x);
// Minimum gain, drive range, low cut, treble boost into clipping, bias, output.
const circuits={
  clean:[2,10,37,.48,.04,.057],
  valve:[3,40,66,1.38,.14,.049],
  stack:[5,44,89,1.72,.08,.052],
  fuzz:[7,54,43,.57,.24,.047],
  bass:[3,22,23,.32,.06,.062]
};
function channel(p,rate) {
  const eq=[];
  if(p.cab!=='direct'){
    const [lo,body,bump,mid,presence,hi]=speakers[p.cab];
    eq.push(section(rate,'hp',lo,.77),section(rate,'peak',body,1.2,bump),
      section(rate,'peak',mid,.81,presence),section(rate,'lp',hi,.54),section(rate,'lp',hi,1.31));
  }
  const tilt=(p.tone-50)/50;
  if(tilt)eq.push(section(rate,'peak',255,.5,-4*tilt),section(rate,'peak',2950,.55,11*tilt));
  let preamp;
  if(p.head!=='direct'){
    const [base,range,cut,boost,bias,level]=circuits[p.head];
    const drive=base*range**(p.drive/100),scale=Math.hypot(1/drive,level);
    const high=pole(rate,cut),edge=pole(rate,780),ac=pole(rate,25);
    const stack=p.head==='stack',fuzz=p.head==='fuzz';
    const zero=clip(bias);
    let rumble=0,body=0,previous=0,dc=0;
    preamp=x=>{
      rumble+=high*(x-rumble);
      x-=rumble;
      body+=edge*(x-body);
      x=(x+(x-body)*boost)*drive;
      // Interpolate between adjacent samples and integrate the nonlinear
      // stage at 4x. Remove bias before the cabinet and parallel dry path.
      let y=0;
      for(let k=1;k<=4;k++){
        const a=previous+(x-previous)*(.25*k);
        const b=clip(a+bias)-zero;
        y+=fuzz?Math.max(-.87,Math.min(1,b*2.7)):stack?clip(2.1*b):b;
      }
      previous=x;
      y*=.25;
      dc+=ac*(y-dc);
      return (y-dc)*scale;
    };
  }
  return x=>{
    if(preamp)x=preamp(x);
    for(let j=0;j<eq.length;j++)x=eq[j](x);
    return x;
  };
}

// Four unequal paths with an energy-preserving sum/difference matrix.
// Loss at every round trip is set from the requested decay time.
function delay(samples,decay){
  const buffer=new Float32Array(samples);
  const feedback=10**(-3*samples/decay);
  let i=0,loss=0;
  return x=>{
    const y=buffer[i];
    loss+=.64*(y-loss);
    buffer[i]=x;
    if(++i===samples)i=0;
    return loss*feedback;
  };
}
class Room {
  constructor(rate,duration){
    this.paths=[.0197,.0272,.0349,.0431].map(t=>delay(Math.round(rate*t),rate*duration));
    this.l=this.r=this.c=this.d=0;
  }
  step(l,r){
    const a=this.l,b=this.r,c=this.c,d=this.d;
    const p=this.paths;
    this.l=p[0](l+(a+b+c+d)*.5);
    this.r=p[1](r+(a-b+c-d)*.5);
    this.c=p[2](r+(a+b-c-d)*.5);
    this.d=p[3](l+(a-b-c+d)*.5);
  }
}

export class Amp {
  constructor(track,rate){
    const p=this.p=track.amp;
    this.volume=(track.patch.volume/100)**1.35;
    this.left=channel(p,rate);
    this.right=channel(p,rate);
    this.attack=pole(rate,40);
    this.release=pole(rate,1.4);
    this.envelope=0;
    if(p.room)this.room=new Room(rate,ampTail(track));
  }
  process(left,right){
    const {p,volume,room}=this;
    if(!volume)return;
    const mix=p.mix/100,wet=volume*mix,level=10**(p.output/20);
    const c=p.compression/100,send=p.room*.0056;
    for(let i=0;i<left.length;i++){
      // The staff fader comes after the insert. Link the two channels of
      // the compressor so a hard attack doesn't move the stereo image.
      let l=left[i]/volume,r=right[i]/volume;
      if(c){
        const delta=Math.max(Math.abs(l),Math.abs(r))-this.envelope;
        this.envelope+=delta*(delta>0?this.attack:this.release);
        const gain=(1+c*.88)*(1+(this.envelope/.046)**2)**(-.42*c);
        l*=gain;r*=gain;
      }
      l=this.left(l);
      r=this.right(r);
      if(room){
        room.step(l,r);
        l+=send*(room.l-room.c);
        r+=send*(room.r+room.d);
      }
      left[i]=level*((1-mix)*left[i]+wet*l);
      right[i]=level*((1-mix)*right[i]+wet*r);
    }
  }
}
