import {times,units} from './profiles.js';
import {contours} from './stringTouchData.js';
import {clamp} from '../music/definitions.js';
import {randomFor} from '../music/expression.js';

// Semitones at the same elapsed time for both free oscillators and
// moving Fourier peaks. Hammer-ons and pull-offs use separate contacts.
const smooth=x=>{x=clamp(x,0,1);return x*x*(3-2*x);};
export function stringShift({motion,interval},t,gate){
  const n=Number(interval),x=t/gate;
  switch(motion){
    case 'bendUp':return n*smooth((x-.14)*2);
    case 'bendDown':return -n*smooth((x-.14)*2);
    case 'bendReturn':return n*(smooth((x-.08)*3)-smooth((x-.5)*2.6));
    case 'vibrato':case 'wide':
      return (motion==='wide'?.48:.14)*smooth(t*7)*Math.sin(t*2*Math.PI*5.45);
    case 'slideUp':case 'slideDown':{
      const slide=n*smooth((x-.12)*1.9);
      return (slide*.32+Math.round(slide)*.68)*(motion==='slideUp'?1:-1);
    }
    case 'bottle':return n*(smooth(x*1.65)-1)+.1*Math.sin(t*31)*smooth(x*2);
    default:return 0;
  }
}

// The calibration curves describe the hand. The actual vibrating modes,
// their phases and the attack all belong to the selected instrument.
export function pressureFor(voice,root) {
  const {touch}=voice.playing;
  const pickup=['electric','electricBass'].includes(voice.track.instrument);
  const dead=touch==='dead'||touch==='chunk';
  const brush=touch==='chunk'||(touch==='dead'&&voice.playing.stroke.startsWith('strum'));
  const type=dead?(brush?'brush':'dead'):(pickup?'pickup':'wood');
  const speed=touch==='light'?.71:touch==='chug'?(pickup?.96:1.22):voice.crossing?1.18:1;
  const register=pickup&&!dead?clamp((root/520)**.32,.85,1.2):clamp((root/185)**.14,.8,1.24);
  return {type,root,dead,speed:speed*register};
}

const curves=Object.fromEntries(Object.entries(contours).map(([key,rows])=>
  [key,rows.map(row=>row.map(db=>10**(db/20)))]));
function at(row,ms){
  let i=0;
  while(i+1<row.length&&times[i+1]<ms)i++;
  if(i===row.length-1)return 0;
  return row[i]+(row[i+1]-row[i])*(ms-times[i])/(times[i+1]-times[i]);
}

// Smooth crossovers also work on inharmonic Workshop peaks. A dead
// string's energy is mostly a contact sound, independent of the fret.
export function pressureGain({root,type,speed,dead},hz,ms){
  const rows=curves[type],n=hz/(dead?240:root),t=Math.max(0,ms)*speed;
  const band=n<3?0:1;
  const ratio=band?clamp((n-3)/3,0,1):clamp(n-1,0,1);
  return (1-ratio)*at(rows[band],t)+ratio*at(rows[band+1],t);
}

// A palm arrests the string before an open note has time to bloom.
// Re-excite its early complex Fourier coefficients, then give each
// frequency region its own measured decay instead of gating the mix.
export function dampMode(t,pressure,seed){
  const {dead,type}=pressure;
  const {band,hz}=t;
  let a=units,b=0;
  if(band){
    let energy=0;
    a=0;
    for(let k=1;k+1<band.length&&k<=21;k+=2){
      const power=band[k]**2+band[k+1]**2;
      if(power>energy){a=band[k];b=band[k+1];energy=power;}
    }
  }
  if(dead&&!t.fixed){
    // Irregular stop positions break the harmonic relationship. Preserve
    // fixed body resonances and allow the lower modes to ring the longest.
    // Equal and inverted copies of the same mode must still cancel.
    const scatter=randomFor(seed+'-'+t.mode)();
    t.hz*=1+clamp(scatter*.115,-.115,Math.min(.115,22500/t.hz-1));
    t.fixed=true;
  }
  const loss=dead?(type==='brush'?.54:.68):.86;
  const response=[t.hz];
  // Keep a moving component of the original attack and its phase. The
  // initial deflection also sharpens the string briefly under pressure.
  const bend=dead?.058:pressure.speed>.9?.012:.004;
  const sweep=2*Math.PI*t.hz*bend*.012;
  for(let i=0;i<times.length;i++){
    const ms=times[i],gain=loss*pressureGain(pressure,hz,ms);
    const motion=band&&!dead?.42:0;
    const x=a*(1-motion)+(band?.[2*i+1]??0)*motion;
    const y=b*(1-motion)+(band?.[2*i+2]??0)*motion;
    const angle=sweep*(1-Math.exp(-ms/12));
    const c=gain*Math.cos(angle),s=gain*Math.sin(angle);
    response.push(c*x-s*y,c*y+s*x);
    if(!gain)break;
  }
  t.band=response;
}
