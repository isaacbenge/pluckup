import {ensembleData} from './ensembleData.js';
import {clamp,frequency} from '../music/definitions.js';
import {textureBand} from './workshopSpectrum.js';
import {baseline,randomFor} from '../music/expression.js';

const positions=[.065,.15,.30,.51,.72];
const anchors=Object.fromEntries(Object.entries(ensembleData).filter(([id])=>id!=='drums').map(([id,bank])=>[id,Object.keys(bank).map(Number)]));
const lerp=(a,b,w)=>a+(b-a)*w;
function sample(note,velocity,n,frame) {
  const soft=note.p??note.f,loud=note.f??note.ff??soft;
  const a=soft.harmonic[frame][n]??0,b=loud.harmonic[frame][n]??0;
  if(velocity>.8&&note.ff)return lerp(b,note.ff.harmonic[frame][n]??0,clamp((velocity-.8)/.32,0,1));
  return lerp(a,b,clamp((velocity-.22)/.6,0,1));
}
function color(n,hz,mode,id){
  switch(mode){
    case 'chalumeau':return (n%2?1:.2)*Math.pow(n,-.35);
    case 'altissimo':return n===1?.65:Math.min(2,n**.45);
    case 'bucket':return 1.07/(1+(hz/870)**2);
    case 'practice':return .41/(1+(hz/2100)**2);
    case 'solo':return .19+3.7/(1+((hz-1230)/155)**2);
    case 'echo':return .58/(1+(hz/1220)**2);
    case 'glide':return (.49+.15*n)/(1+(hz/2400)**2);
    case 'half':return .85/(1+hz/2600);
    case 'covered':return 1/(1+hz/840);
    case 'whistle':return n===1?.68:.008;
    case 'bamboo':return n===1?.34:1/(1+n*.22);
    case 'brassy':return Math.min(4,n**.58);
    case 'bells':return 1+Math.min(.9,hz/2500);
    case 'straight':case 'cup':case 'harmon':case 'stopped':case 'wah':{
      const f={straight:1550,cup:980,harmon:1920,stopped:2370,wah:1250}[mode];
      const q={straight:3,cup:2,harmon:6,stopped:4,wah:3}[mode];
      return (mode==='harmon'?.08:.22)+2.8/(1+(q*(hz/f-1))**2);
    }
    case 'air':case 'jet':case 'slap':return .09;
    default:return 1;
  }
}
export function airSpectrum(track,midi,velocity,voice) {
  const {instrument:id,patch:p}=track,playing=voice?.playing??baseline;
  const rng=randomFor('air'+(voice?.seed??0)+midi);
  const {tonguing,ornament}=playing;
  const mode=id==='flute'?playing.fluteTone:id==='clarinet'?playing.reedTone:playing.brassTone;
  const bank=ensembleData[id],keys=anchors[id];
  const lo=keys.findLast(k=>k<=midi)??keys[0],hi=keys.find(k=>k>=midi)??keys.at(-1);
  const fraction=lo===hi?0:(midi-lo)/(hi-lo);
  const ref=bank[lo].f??bank[lo].p;
  const base=frequency(midi)*({harmonic:2,third:3,clarion:3,pedal:.5,squeak:2,half:.975,whistle:2}[mode]??1);
  const gate=voice?.gate??.8;
  const power=.087*velocity*(p.volume/100)**1.35;
  const pan=clamp((midi-60)*.005,-.16,.16);
  const attack=clamp(ref.attack*.00074,.012,.09)*({legato:.18,tongued:.47,portato:.79,doodle:.43,hard:.35,soft:1.45,double:.31,triple:.3,separate:.5}[tonguing]??1);
  const common={pan,release:voice?.release??p.release/1000,attack:Math.min(gate*.65,p.attack/1000+attack),offset:0,decay:0};
  const tones=[],strengths=[];
  for(let i=0;i<36;i++){
    const h=positions.map((_,j)=>lerp(sample(bank[lo],velocity,i,j),sample(bank[hi],velocity,i,j),fraction));
    if(Math.max(...h)<2)h.fill(0);
    strengths.push(h);
  }
  const norm=Math.sqrt(strengths.reduce((s,h)=>s+Math.max(...h)**2,0))||1;
  const air=tonguing==='breath'||mode==='air';
  const flutter=tonguing==='flutter'?27:mode==='growl'?39:tonguing==='pulse'?6.5:0;
  const phase=rng()*Math.PI;
  for(const l of p.layers){
    if(l.mute)continue;
    const n=l.band,h=strengths[n-1];
    if(!h||!Math.max(...h))continue;
    const hz=base*l.ratio*2**(l.cents/1200);
    if(hz>=21500)continue;
    const amplitude=Math.max(...h)/norm;
    const edge=clamp(n**((p.brightness/100-.5)*1.42+(velocity-.74)*.29),.1,3.8);
    const gain=power*amplitude*edge*color(n,hz,mode,id)*10**(l.db/20)*(l.invert?-1:1)*(air?.46:1)*(tonguing==='key'?.003:1);
    const contour=h.map(x=>.2+.8*x/Math.max(...h));
    const t={...common,hz,mode:n,phase:l.phase*Math.PI/180+phase*n+.4*rng(),gain,
      offset:l.delay/1000,attack:common.attack*(1+Math.min(.42,n*.045)),contour,
      flutter,wah:mode==='wah',shade:mode==='bisbigliando',swell:tonguing==='swell',ripple:rng()*3};
    tones.push(t);
    if(n<=5&&['multi','growl','jet'].includes(mode))tones.push({...t,hz:hz*(mode==='multi'?1.479:mode==='jet'?2.11:.741),gain:gain*.51,pan:-pan});
    // A quiet early room reflection follows the direct attack.
    if(n<=5&&p.release>35)tones.push({...t,offset:t.offset+.019+ref.tail*.000052,gain:gain*.096,pan:-pan-.17,phase:t.phase+.6});
  }
  if(p.click){
    const breath=(id==='flute'?.054:.024)+ref.breath*.08;
    const intensity=power*p.click/45;
    const click=mode==='slap'||tonguing==='key';
    for(let i=3;i<9;i++){
      const gain=intensity*(air?.46:mode==='jet'?.74:breath)*(i===8?.42:1);
      const hz=56*2**i;
      tones.push({...common,hz,phase:0,mode:i,grain:textureBand(i),from:Math.floor((1+rng())*4095),
        span:Math.min(.18,gate*.5+.035),gain:intensity*(click?.72:tonguing==='hard'?.22:tonguing==='legato'?.012:tonguing==='tongued'?.122:.071),click:true,attack:0});
      if(!click)tones.push({...common,hz,phase:0,mode:i,grain:textureBand(i),from:Math.floor((1+rng())*4095),
        gain,breath:true,click:true,flutter,swell:tonguing==='swell'});
    }
  }
  return tones;
}

export function airPitch(v,t){
  const {ornament:o,fluteTone,reedTone,brassTone}=v.playing;
  const progress=clamp(t/v.gate,0,1);
  let cents=-9*Math.exp(-48*t)+2.1*Math.sin(t*12)+1.5*Math.sin(t*31);
  if(o==='vibrato'||o==='fast')cents+=Math.min(1,t*5)*Math.sin(t*(o==='fast'?46:33))*(o==='fast'?27:18);
  if(o==='scoop')cents-=190*Math.max(0,1-t/.125)**2;
  if(o==='fall'||o==='doit')cents+=(o==='fall'?-540:480)*Math.max(0,(progress-.54)/.46)**2;
  if(o==='bend')cents-=90*Math.sin(Math.PI*progress);
  if(o==='slideDown')cents-=700*progress;
  if(brassTone==='glide')cents-=117*Math.sin(Math.PI*progress);
  if(o==='gliss')cents+=700*progress;
  if(o==='shake')cents+=87*(1-Math.cos(48*t));
  if([fluteTone,reedTone].includes('bisbigliando'))cents+=9*Math.sin(40*t);
  if(fluteTone==='jet')cents+=1200*progress;
  if(brassTone==='lip')cents+=145*(1-Math.cos(46*t));
  if(brassTone==='rip')cents-=100*Math.round(12*Math.max(0,1-t/.17));
  return cents/100;
}

export function airGain(t,age,gate) {
  let gain=1;
  if(t.contour){
    const h=t.contour;
    let n=0;
    while(n<4&&age>positions[n+1])n++;
    gain=n===4?h[4]:lerp(h[n],h[n+1],clamp((age-positions[n])/(positions[n+1]-positions[n]),0,1));
    // Small, uneven breath pulses vary the upper partials more than the fundamental.
    const pressure=.038*Math.sin(16.7*age)+.021*Math.sin(23.5*age+.41)+.013*Math.sin(47*age);
    gain*=1+pressure*Math.min(2.7,.6+t.mode*.16)+.021*Math.sin(18*age+t.ripple);
    if(t.shade)gain*=1+.32*Math.sin(40*age)*(t.mode%2?1:-1);
    if(t.wah)gain*=1+.68*Math.sin(age*15+t.mode*.54);
  }
  if(t.flutter)gain*=.68+.32*Math.sin(age*2*Math.PI*t.flutter);
  if(t.swell)gain*=.14+.86*Math.sin(Math.PI*clamp(age/gate,0,1));
  return gain;
}
