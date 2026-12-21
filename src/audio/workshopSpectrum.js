import {clamp,frequency} from '../music/definitions.js';
import {sourceMix} from '../music/workshop.js';
import {detectedNote} from '../music/references.js';
import {randomFor} from '../music/expression.js';
import {attackFrames} from './sourceDetail.js';
import {Fourier} from './Fourier.js';
import {headMode,workshopResponse} from './workshopResponse.js';
import {exciteRidges} from './ridgedScrape.js';
import {shapeDuration} from './workshopDuration.js';

// Cache a random-phase sum of sines per octave. Sample different sections
// of each band per contact so a long scrape doesn't whistle or loop.
const textures=new Map();
export function textureBand(index) {
  if(textures.has(index))return textures.get(index);
  const size=8192,fft=new Fourier(size),random=randomFor('band'+index);
  const low=Math.ceil(42*2**index*size/48000);
  const high=Math.min(2*low,Math.floor(size*.45));
  const weight=size/(2*Math.sqrt(high-low));
  for(let i=low;i<high;i++) {
    const angle=random()*Math.PI;
    fft.re[i]=fft.re[size-i]=weight*Math.cos(angle);
    fft.im[i]=weight*Math.sin(angle);
    fft.im[size-i]=-fft.im[i];
  }
  const wave=Float32Array.from(fft.inverse());
  textures.set(index,wave);
  return wave;
}

// A played note can change the exciter, the vibrating object or both.
// Each returned partial uses the same renderer as the built-in instruments.
export function workshopSpectrum(track,midi,velocity,padIndex,seed=0,voice) {
  const {profile,board:b,patch}=track;
  const p=workshopResponse(track,midi,velocity,seed,voice);
  const pad=b.pads[padIndex];
  const kind=b.family,body=b.body/100,texture=b.texture/100;
  const hardness=pad?pad.hardness/100:.5;
  // Changing the root remaps the recorded key, including octave corrections.
  // Quantize only the fine tuning, leaving the chosen key assignment intact.
  const nearest=detectedNote(p);
  const tune=b.keepTuning?1:frequency(nearest)/p.rootHz;
  const ratio=b.unpitched?1:tune*2**((midi-b.root)/12);
  const target=p.rootHz*ratio;
  const order=clamp(ratio,.125,8);
  const detail=sourceMix(profile,b)/100;
  const strength=.153*velocity*(patch.volume/100)**1.35;
  const level=strength*(1-detail*.79);
  const base={attack:Math.max(.00012,patch.attack/1000),release:patch.release/1000,
    pan:clamp((midi-60)/120,-.36,.36),offset:0};
  const random=randomFor('texture'+seed+'-'+midi);
  const tones=[],modes=p.modes;
  const energy=Math.sqrt(modes.reduce((s,m)=>s+m[1]**2,0))||1;
  const scratch=kind==='scratch',rain=kind==='drops';
  const shells=modes.filter(m=>m[5]===-1||!m[4]&&!m[5]).slice(0,6);
  function response(hz) {
    let boost=0;
    for(const [center,weight] of shells)boost+=weight/(1+((hz-center)/(center*.09+16))**2);
    return 1+body*Math.min(1,boost);
  }
  for(const layer of patch.layers){
    if(layer.mute)continue;
    const mode=modes[layer.band-1];
    if(!mode)continue;
    const [measured,weight,loss,phase,aligned,motion]=mode;
    const n=Math.max(1,Math.round(measured/p.rootHz));
    let hz=measured*ratio,decay=loss,amount=weight/energy;
    let fixed=false;
    if(kind==='pluck'){
      fixed=motion?motion<0:!aligned;
      if(fixed) {hz=measured;amount*=body;decay=Math.max(loss,6);}
      else {
        // Small stretch increases in the upper partials of heavier strings.
        hz*=Math.sqrt(1+(texture-.45)*.00016*Math.min(650,n*n-1));
        decay*=order**.22*(.68+texture*.72);
        amount*=response(hz);
      }
    }else if(kind==='skin'){
      fixed=motion?motion<0:!headMode(measured,p.rootHz);
      if(fixed){hz=measured;amount*=body;}
      decay*=.56+texture*1.9;
    }else if(kind==='hollow'){
      // The low cavity mode and the shell move at different rates.
      if(motion<0){fixed=true;hz=measured;amount*=body;}
      else if(!aligned&&!motion){
        // Broad low modes are more sensitive to a change in air volume
        // than the higher bending modes of the container.
        const cavity=1/(1+(measured/420)**2);
        hz=measured*order**(.68+.28*cavity);
        amount*=body;
      }
      decay*=order**.32*(.6+texture*1.32);
    }else if(kind==='chime'){
      const length=1/Math.sqrt(ratio);
      fixed=motion<0;
      hz=fixed?measured:measured/(length*length);
      decay=clamp(loss,.42,12)*(.42+texture*1.35)*order**.18;
    }else if(scratch){
      // Retain the surface at the contact. A held stroke also needs a
      // pitched core to carry a written melody after those contacts end.
      fixed=b.tracking?.[layer.band-1]?motion<0:!p.ridges&&!voice?.follow;
      hz=fixed?measured:measured*ratio;
      amount*=fixed?body*.12:.32+body*.35;decay=18;
    }else if(rain){
      if(motion<0){fixed=true;hz=measured;}
      amount*=.48;decay=Math.max(28,loss)*(1+Math.max(0,.45-texture)*2);
    }
    hz*=layer.ratio/layer.band*2**(layer.cents/1200);
    if(hz<18||hz>21500)continue;
    const color=(patch.brightness/100-.5)*1.3+(hardness-.5)*.86+(velocity-.85)*.4;
    const gain=level*amount*10**(layer.db/20)*(layer.invert?-1:1)*
      clamp((measured/p.rootHz)**color,.13,3);
    const tone={...base,mode:layer.band,hz,gain,decay,phase:phase+layer.phase*Math.PI/180,phaseEdit:layer.phase*Math.PI/180,
      offset:layer.delay/1000,fixed};
    tones.push(tone);
    if(kind==='chime'&&layer.band<=6&&body>0&&!modes.some(other=>
      other&&other!==mode&&Math.abs(other[0]-measured)<measured*.012)){
      // Do not double an already measured beating pair.
      tones.push({...tone,hz:hz*(1.00042+layer.band*.00012),gain:gain*.31*body*(1-detail*.6),pan:-tone.pan,decay:decay*1.3});
    }
  }
  if(detail&&tones.length&&level>0) {
    const pitched=kind==='pluck'||kind==='chime'||scratch||rain;
    const centers=[];
    if(kind==='hollow'||kind==='skin'){
      for(const t of tones){
        if(centers.length>=5)break;
        if(!centers.some(([f])=>Math.abs(f-t.hz)<f*.08))
          centers.push([t.hz,Math.min(1,Math.abs(t.gain)/level)]);
      }
    }
    for(const source of p.sources??[{fit:p,weight:1,ratio:1}]){
      const shift=ratio/source.ratio;
      tones.push({...base,mode:1,hz:target,phase:0,decay:0,fixed:true,
        gain:strength*detail*source.weight,detail:{frames:source.fit.frames,pins:source.pins,root:source.fit.rootHz,
          shift:pitched?clamp(shift,.125,8):centers.length?clamp(shift**(kind==='skin'?.72:.83),.4,2.5):1,
          centers,body,damping:texture,hardness,
          speed:scratch?clamp(shift**.42,.65,1.75):1,
          contact:Math.min(.09,source.fit.duration*.31,source.fit.attack+.033)}});
    }
  }
  if(scratch&&p.ridges){
    // The measured train already supplies the contact sound. Avoid
    // covering its gaps with the diffuse grain of a continuous brush.
    exciteRidges(tones,p.ridges,voice,clamp(order**.42,.65,1.75),texture,patch.click,detail);
    return tones;
  }
  shapeDuration(tones,p,voice,detail,kind);
  if(!patch.click)return tones;
  // Short windowed sine packets recreate the measured attack texture. Contact
  // speed affects packet spacing, independent of the fixed surface modes.
  const excitation=level*patch.click/50*(kind==='pluck'?1:1-detail*.72);
  const weights=p.noise.map((x,i)=>Math.sqrt(x)*(.23+Math.min(1,i*.19)));
  const norm=Math.sqrt(weights.reduce((a,x)=>a+x*x,0))||1;
  function contact(time,span,strength,speed=1) {
    for(let i=0;i<10;i++){
      if(i===9||weights[i]<.012)continue;
      for(let k=0;k<(scratch?1:3);k++){
        const hz=42*2**i*(1.42+.4*random())*speed;
        if(hz>20000||hz<30)continue;
        const grain=scratch?textureBand(i):null;
        tones.push({...base,hz,gain:excitation*strength*weights[i]/norm*(scratch?.65:.56),
          grain,from:grain?Math.floor((1+random())*4096):0,
          offset:time,span,phase:random()*Math.PI,click:true,attack:0});
      }
    }
  }
  if(scratch) {
    const speed=order**.65,interval=(.028-.015*texture)/speed;
    const length=clamp(p.duration/speed,.075,3);
    for(let t=0;t<length;t+=Math.max(.009,interval*(1+random()*.3)))
      contact(t,clamp(interval*2.4,.021,.09),(.44+.2*random())*Math.min(1,(length-t)/.04),speed**.24);
  } else if(rain) {
    // One drop at the neutral setting. Additional droplets excite the
    // actual recorded surface with slightly different sizes and timing.
    const count=Math.round(18*clamp((texture-.45)/.55,0,1)**1.5);
    const first=tones.filter(t=>t.detail).sort((a,b)=>b.gain-a.gain)[0];
    const ringing=tones.filter(t=>!t.detail).slice(0,5);
    contact(0,.012,.24);
    for(let j=1;j<=count;j++){
      const time=(j+.28*random())*Math.min(voice?.gate??3,Math.max(.55,p.duration))/(count+1);
      const scale=2**(random()*.39),pan=random()*.55;
      const strength=(.28+.11*random())*patch.click/50;
      if(first){
        const {frames,shift}=first.detail;
        tones.push({...base,hz:first.hz*scale,mode:1,phase:0,offset:time,pan,
          fixed:true,attack:.001,decay:0,damp:9,gain:first.gain*strength,
          detail:{...first.detail,frames:attackFrames(frames),shift:clamp(shift*scale,.125,8),skip:0}});
      }
      for(const t of ringing){
        const hz=t.fixed?t.hz:t.hz*scale;
        if(hz>=21500)continue;
        tones.push({...base,mode:t.mode,hz,phase:t.phase,offset:time,pan,
          gain:t.gain*strength*(.5+body),decay:Math.max(23,t.decay),attack:.001});
      }
    }
  }else{
    contact(0,clamp(p.attack*.4+.012,.009,.035)*(1.32-hardness*.65),
      (kind==='chime'?.08:kind==='pluck'?.19:.62)*(.6+hardness));
    if(kind==='pluck'||kind==='skin') {
      // Keep body response at its absolute frequencies even on a strongly
      // harmonic clip with no clearly isolated cavity peak.
      for(const [hz,weight] of modes.filter(Boolean).slice(0,4))tones.push({...base,click:true,hz,phase:0,
        gain:excitation*weight*body*.19,decay:34,span:.062});
    }
  }
  return tones;
}
