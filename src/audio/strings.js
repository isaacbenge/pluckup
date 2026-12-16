import {randomFor} from '../music/expression.js';
import {textureBand} from './workshopSpectrum.js';
import {clamp} from '../music/definitions.js';

// Use the actual instrument's attack bands and cavity modes for contacts.
// Muted strings keep a short, pitched resonance behind the fret noise.
export function stringContact(tones,v){
  if(!tones.length)return tones;
  const {touch,stroke}=v.playing;
  const dead=touch==='dead',chunk=touch==='chunk',choke=touch==='choke';
  const sweep=stroke.startsWith('sweep'),strum=stroke.startsWith('strum');
  const ra=v.rake&&v.rank===0;
  const playing=v.pick||dead||chunk||choke||ra||touch==='scrape';
  if(!playing)return tones;
  const track=v.track,profile=track.profile;
  const rng=randomFor('contact'+v.seed+v.midi);
  const gain=v.velocity*(track.patch.volume/100)**1.35*(profile ? .105 : .16);
  const shape=profile?.modes??tones.filter(t=>!t.click&&!t.detail).slice(0,9).map((t,i)=>[t.hz,1/(1+i*.45)]);
  const colors=profile?.noise??[.02,.11,.37,.58,.52,.53,.4,.23,.13];
  const pan=tones[0].pan;
  for(const t of tones){
    if(dead||chunk){
      if(t.click)t.gain*=.42;
      else if(t.detail){t.gain*=1.95;t.damp=dead?52:34;}
      else {t.hz*=1+rng()*.014;t.damp=dead?69:47;t.gain*=dead?2:3;}
    }
    if(v.pick){
      if(t.detail)t.pickFilter=v.pick;
      if(t.click)t.gain*=v.pick<0?1.47:.81;
      if(strum)t.gain*=v.rank===0?1.12:Math.max(.56,1-.1*v.rank);
      if(sweep)t.gain*=.86;
    }
  }
  function strike(at,strength,center,duration,ratio=1){
    const level=gain*strength;
    for(const [hz,w] of shape.slice(0,8)){
      if(hz*ratio>21000)continue;
      tones.push({hz:hz*ratio*(1+rng()*.009),offset:at,gain:level*w*.84,decay:3.2/duration,
        attack:.0008,phase:rng()*Math.PI,pan,release:.026,mode:1,fixed:true});
    }
    for(let i=1;i<9;i++){
      const contact=(.12+.88*Math.sqrt(colors[i]??0))/(1+.22*(i-center)**2);
      tones.push({hz:54*2**i,phase:0,pan,offset:at,span:duration*(1.1-i*.07),attack:0,release:.02,
        grain:textureBand(i),from:Math.floor((1+rng())*4095),gain:level*contact,click:true});
    }
  }
  if(v.pick)strike(v.jitter,v.pick<0?.62:.53,v.pick<0?6:4,v.pick<0?.012:.02);
  if(dead||chunk) {
    // A dead string loses its periodic pluck almost immediately. The lower
    // body modes outlive the fret contact, particularly on electric bass.
    if(dead)for(const [hz,w] of shape.slice(0,4)){
      const f=hz/2**Math.max(0,Math.ceil(Math.log2(hz/510)));
      tones.push({hz:f,offset:v.jitter,gain:gain*.69*w,decay:21+f*.014,phase:rng()*Math.PI,
        attack:.002,pan,release:.039,mode:1,fixed:true});
    }
    strike(v.jitter,dead?.74:1.08,dead?4:3,dead?.024:.046);
    strike(v.jitter+.009,dead?.24:.53,3,.023,.71);
  }
  if(choke)strike(v.jitter+Math.max(.004,v.gate-.006),.52,3,.025,.76);
  if(ra)for(let j=0;j<3;j++)strike(v.jitter+v.rake*[0,.3,.65][j],.55+j*.22,stroke==='reverseRake'?6-j:3+j,.024,(stroke==='reverseRake'?[1.89,1.55,1.22]:[.52,.68,.79])[j]);
  if(touch==='scrape'){
    for(let t=.001;t<v.gate;t+=.013+.006*(1+rng())){
      const x=clamp(t/v.gate,0,1);
      strike(t,.52-.19*x,7-4*x,.027,1.4-.7*x);
    }
  }
  return tones;
}
