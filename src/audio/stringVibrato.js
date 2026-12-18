import {clamp} from '../music/definitions.js';
import {frameRate} from '../music/spectralFrames.js';

// One gesture per note. Strings in a chord share the movement of the
// instrument, but take different amounts of tension from the fretting hand.
const tau=2*Math.PI;
const ease=x=>{x=clamp(x,0,1);return x*x*(3-2*x);};
export const STRIDE=96;
export function vibratoFor(voice,count,index,human){
  const wide=voice.playing.motion==='wide',chord=count>1;
  const variation=voice.seed*human;
  const depth=wide?.315:.079;
  const tension=chord ? .29+.44*index/(count-1) : 1;
  const body=voice.track.board.body/100;
  return {
    depth:depth*tension*(1+.24*variation),
    rate:(wide?4.75:4.12)+(chord ? .22 : .56)*variation,
    start:(wide ? .072 : .094)+.024*variation,
    rise:(wide ? .122 : .168)+.038*variation,
    gate:voice.gate,body,wide,
    // Broad crossover between the lower body and the brighter string sound.
    crossover:clamp(voice.track.profile.rootHz*2.6,280,700)
  };
}

function strength(v,t){
  const progress=ease((t-v.start)/v.rise);
  return progress*(1-ease((t-v.gate+.07)/.17));
}
function phase(v,t){
  const a=t-v.start;
  return tau*v.rate*a+.27*Math.sin(5.7*a)+.16*Math.sin(9.4*a);
}
export function vibratoShift(v,t){
  const level=strength(v,t);
  if(!level)return 0;
  const p=phase(v,t);
  // A shallow, slightly asymmetric change of tension. Let it develop
  // after the pick, and settle rather than cycling into the release.
  return v.depth*level*(.89+.11*Math.sin(7.3*t))*(Math.sin(p)-.12*Math.sin(2*p));
}

// The cavity's modes stay at their measured frequencies. Its contribution
// changes as the instrument rocks, slightly behind the finger movement.
function coupling(v,t){
  return v.body*strength(v,t)*(v.wide?.24:.19)*Math.sin(phase(v,t)-.83);
}
export function bodyGain(v,hz,fixed,t){
  const warm=1/(1+(hz/v.crossover)**2);
  return 1+coupling(v,t)*(fixed?1.3:2*warm-.82);
}

// Zero-phase low shelf. Both pieces add back to the original signal at
// rest. Only the string part changes pitch, using a smooth fractional read
// instead of moving between discrete FFT bins on every vibrato cycle.
function lowBand(signal,hz){
  const a=1-Math.exp(-tau*hz/frameRate);
  const low=new Float32Array(signal.length);
  let y=0;
  for(let i=0;i<low.length;i++)low[i]=y+=a*(signal[i]-y);
  for(let i=low.length-1;i>=0;i--)low[i]=y+=a*(low[i]-y);
  return low;
}
function read(signal,x){
  const i=Math.floor(x),u=x-i;
  const a=signal[i-1]??0,b=signal[i]??0,c=signal[i+1]??0,d=signal[i+2]??0;
  return b+.5*u*(c-a+u*(2*a-5*b+4*c-d+u*(3*(b-c)+d-a)));
}

export function vibrateDetail(dry,string,v,skip){
  const result=dry.slice(),low=lowBand(string,v.crossover);
  let position=skip;
  for(let base=skip;base<dry.length;base+=STRIDE){
    const t=(base-skip)/frameRate;
    const step=2**(vibratoShift(v,t+.5*STRIDE/frameRate)/12);
    let gain=coupling(v,t);
    const slope=(coupling(v,t+STRIDE/frameRate)-gain)/STRIDE;
    const end=Math.min(base+STRIDE,dry.length);
    for(let j=base;j<end;j++,position+=step,gain+=slope){
      if(position===j&&!gain)continue;
      // Return to the original boundary taper at the end of the clip.
      const at=j+(position-j)*ease((dry.length-1-j)/960);
      const shell=dry[j]-string[j],moving=read(string,at);
      result[j]=shell+moving+gain*(1.3*shell+2*read(low,at)-.82*moving);
    }
  }
  return result;
}
