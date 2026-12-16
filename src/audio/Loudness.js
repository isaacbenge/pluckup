// ITU-R BS.1770-5, stereo, 48 kHz. Two K-weighting stages and four-phase
// interpolation for intersample peaks. Input blocks may have any length.
import {RATE,Renderer} from './synthesis.js';
export const TARGET = -23;
export const PEAK_DB = -4;
export const MOMENTARY_MAX = -17;
export const DEFAULT_MONITOR = 50;
const hop=RATE/10;
const db=energy=>-.691+10*Math.log10(energy);
const gain=db=>10**(db/20);
const gate=10**((-70+.691)/10);
const first=[.001708984375,.010986328125,-.0196533203125,.033203125,-.0594482421875,.1373291015625,
  .97216796875,-.102294921875,.047607421875,-.026611328125,.014892578125,-.00830078125];
const second=[-.0291748046875,.029296875,-.0517578125,.089111328125,-.16650390625,.465087890625,
  .77978515625,-.2003173828125,.1015625,-.0582275390625,.0330810546875,-.0189208984375];
const phases=[first,second,[...second].reverse(),[...first].reverse()];

class Channel {
  x1=0;x2=0;y1=0;y2=0;z1=0;z2=0;
  samples=new Float64Array(24);
  pos=0;
  peak=0;
  power(x) {
    const y=1.53512485958697*x-2.69169618940638*this.x1+1.19839281085285*this.x2+
      1.69065929318241*this.y1-.73248077421585*this.y2;
    const z=y-2*this.y1+this.y2+1.99004745483398*this.z1-.99007225036621*this.z2;
    this.x2=this.x1;this.x1=x;this.y2=this.y1;this.y1=y;this.z2=this.z1;this.z1=z;
    return z*z;
  }
  measurePeak(x) {
    const buffer=this.samples;
    const pos=this.pos;
    buffer[pos]=buffer[pos+12]=x;
    this.pos=(pos+1)%12;
    let peak=Math.max(this.peak,Math.abs(x));
    for(const phase of phases) {
      let value=0;
      for(let i=0;i<12;i++) value+=phase[i]*buffer[this.pos+i];
      peak=Math.max(peak,Math.abs(value));
    }
    this.peak=peak;
  }
}
function integratedLevel(blocks,floor){
  let sum=0,n=0;
  for(const energy of blocks)if(energy>floor){sum+=energy;n++;}
  const threshold=Math.max(floor,sum/Math.max(1,n)*.1);
  sum=0;n=0;
  for(const energy of blocks)if(energy>threshold){sum+=energy;n++;}
  return db(sum/Math.max(1,n));
}
export class Loudness {
  left=new Channel();
  right=new Channel();
  blocks=[];
  history=[];
  sum=0;count=0;total=0;frames=0;
  add([l,r]) {
    for(let i=0;i<l.length;i++) {
      this.left.measurePeak(l[i]);this.right.measurePeak(r[i]);
      this.sum+=this.left.power(l[i])+this.right.power(r[i]);
      if(++this.count===hop) {
        this.history.push(this.sum);
        this.total+=this.sum;
        this.sum=0;this.count=0;
        if(this.history.length===4) {
          this.blocks.push(this.history.reduce((a,b)=>a+b)/(4*hop));
          this.history.shift();
        }
      }
    }
    this.frames+=l.length;
  }
  result(volume=100) {
    for(let i=0;i<12;i++) {this.left.measurePeak(0);this.right.measurePeak(0);}
    const peak=Math.max(this.left.peak,this.right.peak);
    // Use available energy for live buffers shorter than one 400 ms window.
    const blocks=this.blocks.length?this.blocks:[(this.total+this.sum)/Math.max(1,this.frames)];
    let highest=0;
    for(const energy of blocks)highest=Math.max(highest,energy);
    const integrated=integratedLevel(blocks,gate);
    const momentary=db(highest);
    const truePeak=20*Math.log10(peak);
    const trim=Math.min(0,TARGET-integrated,MOMENTARY_MAX-momentary,PEAK_DB-truePeak);
    let factor=volume===0?0:Math.min(1,gain(trim)*(volume/100)**1.35);
    // A fading block may cross the absolute gate after attenuation. That
    // can raise the relative gate and remove a second block. Recheck the
    // stored energies at the proposed gain without rendering audio again.
    if(factor>0&&factor<1&&blocks.length>1){
      for(let i=0;i<8;i++){
        const adjusted=integratedLevel(blocks,gate/(factor*factor));
        const safe=gain(TARGET-adjusted);
        if(safe>=factor)break;
        factor=i===7?gain(TARGET-momentary):safe;
      }
    }
    return {integrated,momentary,truePeak,factor};
  }
}

export function scale(channels,level) {
  for(const data of channels) for(let i=0;i<data.length;i++) data[i]*=level;
  return channels;
}

// Two passes use constant gain for the entire export, keeping expressive
// differences between quiet and loud sections. Audio need not fit in memory.
export function normalizedRenderer(plan,progress=()=>{}) {
  const meter=new Loudness();
  const renderer=new Renderer(plan);
  for(let frame=0;frame<plan.frames;frame+=RATE) {
    meter.add(renderer.render(frame,Math.min(RATE,plan.frames-frame)));
    progress(frame/plan.frames);
  }
  const result=meter.result(plan.level);
  return {result,render:(start,count)=>scale(renderer.render(start,count),result.factor)};
}

// Playback cannot wait for a whole-song pass. Look ahead one block, reduce
// before a loud block and recover slowly. Crossfade gain changes at boundaries.
export class LiveLevel {
  previous;
  apply(channels,volume) {
    const meter=new Loudness();
    meter.add(channels);
    const {factor,truePeak}=meter.result(volume);
    const previous=this.previous??factor;
    const level=Math.min(factor,previous+.025);
    const start=Math.min(previous,gain(PEAK_DB-truePeak));
    for(const data of channels) {
      for(let i=0;i<data.length;i++) data[i]*=level+(start-level)*Math.max(0,1-i/144);
    }
    this.previous=level;
    return channels;
  }
}
