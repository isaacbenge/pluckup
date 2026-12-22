import {randomFor} from '../music/expression.js';
import {textureBand} from './workshopSpectrum.js';
import {clamp,frequency,tuningFor} from '../music/definitions.js';
import {pressureFor,pressureGain,dampMode} from './stringResponse.js';
import {frameRate} from '../music/spectralFrames.js';

// A rake is a series of independent muted string attacks. The notes stay
// virtual, so playback, exports and the tone field share the same gesture.
export function rakeContacts(v,excite){
  const reverse=v.playing.stroke==='reverseRake';
  const tuning=tuningFor(v.track.instrument);
  const index=v.string??tuning.findIndex(n=>n<=v.midi);
  const gap=v.rake;
  const result=[];
  for(let i=0;i<3;i++){
    const distance=(reverse?-1:1)*(3-i);
    const neighbor=tuning[index+distance],anchor=tuning[index];
    const shift=neighbor!=null&&anchor!=null?neighbor-anchor:-distance*5;
    const midi=clamp(v.midi+shift,21,108);
    const at=v.jitter+gap*[0,.37,.7][i];
    const playing={...v.playing,touch:'dead',stroke:reverse?'up':'down',motion:'normal'};
    const cross={...v,midi,playing,bowed:false,rake:0,crossing:true,vibrato:null,jitter:0,pick:reverse?-1:1,linked:false};
    for(const t of excite(cross)){
      // Negative-offset analysis windows mustn't pre-echo the previous string.
      if(t.offset<0)continue;
      t.offset+=at;
      t.gain*=[.78,.96,1.15][i];
      t.fixed=true;
      if(!t.span)t.gateTrim=at;
      result.push(t);
    }
  }
  return result;
}

export function stringContact(tones,v){
  if(!tones.length)return tones;
  const {touch,stroke}=v.playing;
  const dead=touch==='dead'||touch==='chunk',palm=touch==='light'||touch==='chug';
  const sweep=stroke.startsWith('sweep'),strum=stroke.startsWith('strum');
  const track=v.track,profile=track.profile;
  const seed='contact'+v.seed+'-'+v.midi;
  const pressure=dead||palm?pressureFor(v,tones.find(t=>t.detail)?.hz??frequency(v.midi)):null;
  for(const t of tones){
    if(t.detail&&!v.crossing){
      const {motion,interval}=v.playing;
      // A fretting hand keeps the string alive. Enter the new pitch
      // after the original pick noise and let the two releases overlap.
      if(v.linked&&!pressure){
        t.detail.skip=Math.max(t.detail.skip??0,Math.round(t.detail.contact*frameRate));
        t.attack=Math.min(v.gate*.3,motion==='pull'?.007:.012);
      }
      if(v.vibrato)t.detail.vibrato=v.vibrato;
      else if(!['normal','hammer','pull','trill'].includes(motion))
        t.detail.bend={motion,interval,gate:v.gate,skip:t.detail.skip??0};
    }
    if(v.vibrato&&!t.click&&!t.detail)t.vibrato=v.vibrato;
    if(v.pick){
      if(t.detail)t.pickFilter=v.pick;
      if(t.click)t.gain*=v.pick<0?1.47:.81;
      if(strum)t.gain*=v.rank===0?1.12:Math.max(.56,1-.1*v.rank);
      if(sweep)t.gain*=.86;
    }
    if(!pressure)continue;
    if(t.detail){
      t.detail.pressure=pressure;
      t.gain*=dead?.83:.91;
    }else if(t.click){
      const ms=1000*(t.offset-v.jitter-v.rake+(t.span??0)*.5);
      const edge=v.crossing?3.1:dead?1.8:touch==='chug'?1.35:.82;
      t.gain*=pressureGain(pressure,t.hz,ms)*edge;
    }else if(track.patch.resonance){
      dampMode(t,pressure,seed);
      if(palm)t.gain*=t.mode===1?1.36:1/Math.max(1,t.mode)**(touch==='light'?.48:.16);
      if(v.crossing)t.gain*=clamp((t.hz/300)**.3,.72,2);
    }else t.damp=dead?88:touch==='light'?7:15;
  }
  if(touch!=='scrape'&&touch!=='choke')return tones;
  const rng=randomFor(seed);
  const gain=v.velocity*(track.patch.volume/100)**1.35*(profile ? .105 : .16);
  const shape=profile?.modes??tones.filter(t=>!t.click&&!t.detail).slice(0,9).map((t,i)=>[t.hz,1/(1+i*.45)]);
  const colors=profile?.noise??[.02,.11,.37,.58,.52,.53,.4,.23,.13];
  const pan=tones[0].pan;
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
  if(touch==='choke')strike(v.jitter+Math.max(.004,v.gate-.006),.52,3,.025,.76);
  if(touch==='scrape'){
    for(let t=.001;t<v.gate;t+=.013+.006*(1+rng())){
      const x=clamp(t/v.gate,0,1);
      strike(t,.52-.19*x,7-4*x,.027,1.4-.7*x);
    }
  }
  return tones;
}
