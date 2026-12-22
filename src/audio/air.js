import {measureBore,betweenColumns,columnPeak,columnBand} from './boreMotion.js';
import {boreMotion} from './boreMotionData.js';
import {attackFrames,reconstruct} from './sourceDetail.js';
import {capturedWinds} from '../music/capturedWindData.js';
import {detachedNote} from './workshopResponse.js';
import {workshopWind,workshopTrace} from './workshopWind.js';
import {windMotion} from './windData.js';
import {ensembleData} from './ensembleData.js';
import {clamp,frequency} from '../music/definitions.js';
import {windSource,addWind,jetSpectrum,jetEnvelope,contactSpectrum} from './windExcitation.js';
import {baseline,randomFor} from '../music/expression.js';

const positions=[.065,.15,.30,.51,.72];
const anchors=Object.fromEntries(Object.entries(ensembleData).filter(([id])=>id!=='drums').map(([id,bank])=>[id,Object.keys(bank).map(Number)]));
const lerp=(a,b,w)=>a+(b-a)*w;
function fingering(id,playing){
  const mode=id==='flute'?playing.fluteTone:id==='clarinet'?playing.reedTone:playing.brassTone;
  const ratio={harmonic:2,third:3,clarion:3,pedal:.5,squeak:2,half:.975,whistle:2}[mode]??1;
  return {mode,ratio};
}

function withCapture(track){
  const capture=capturedWinds[track.instrument];
  return capture?{...track,board:capture.board,profile:capture.profile}:track;
}
export function windTrace(v){
  const track=withCapture(v.track);
  if(track.profile)return workshopTrace({...v,track});
  const id=v.track.instrument;
  const {ratio,mode}=fingering(id,v.playing);
  if(mode==='jet'||mode==='slap'||v.playing.tonguing==='key')return;
  const midi=v.midi+12*Math.log2(ratio);
  const key=anchors[id].reduce((a,b)=>Math.abs(a-midi)<Math.abs(b-midi)?a:b);
  const bank=windMotion[id];
  return bank[key+'-'+(v.velocity<.53?'p':v.velocity>1?'ff':'f')]??bank[key+'-f'];
}

// Pressure and tuning travel together. Once a held note outlasts its
// measured contour, stay inside the stable body and avoid replaying the attack.
function traceAt(data,age){
  let x=Math.max(0,(age-.05)*50);
  const end=data.length-5;
  if(x>end){
    const width=end-7;
    x=end-Math.abs(((x-end+width)%(width*2))-width);
  }
  const i=Math.floor(x);
  return lerp(data[i],data[i+1],x-i);
}

function sample(note,velocity,n,frame) {
  const soft=note.p??note.f,loud=note.f??note.ff??soft;
  const a=soft.harmonic[frame][n]??0,b=loud.harmonic[frame][n]??0;
  if(velocity>.8&&note.ff)return lerp(b,note.ff.harmonic[frame][n]??0,clamp((velocity-.8)/.32,0,1));
  return lerp(a,b,clamp((velocity-.22)/.6,0,1));
}
function color(n,hz,mode){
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
    case 'whistle':return n===1?.5:.008;
    case 'harmonic':case 'third':return n===1?1.08:.49/n**.31;
    case 'squeak':return n===1?.75:.21/n;
    case 'clarion':return n===1?.97:1.28;
    case 'multi':return n===1?.81:1.07;
    case 'bamboo':return n===1?.34:1/(1+n*.22);
    case 'brassy':return Math.min(4,n**.58);
    case 'bells':return 1+Math.min(.9,hz/2500);
    case 'straight':case 'cup':case 'harmon':case 'stopped':case 'wah':{
      const f={straight:1550,cup:980,harmon:1920,stopped:2370,wah:1250}[mode];
      const q={straight:3,cup:2,harmon:6,stopped:4,wah:3}[mode];
      return (mode==='harmon'?.08:.22)+2.8/(1+(q*(hz/f-1))**2);
    }
    case 'air':return .13;
    default:return 1;
  }
}
function preset(id,sounding,velocity){
  const bank=ensembleData[id],keys=anchors[id];
  const lo=keys.findLast(k=>k<=sounding)??keys[0],hi=keys.find(k=>k>=sounding)??keys.at(-1);
  const fraction=lo===hi?0:(sounding-lo)/(hi-lo);
  const ref=bank[lo].f??bank[lo].p,upper=bank[hi].f??bank[hi].p;
  const strengths=Array.from({length:36},(_,i)=>{
    const h=positions.map((_,j)=>lerp(sample(bank[lo],velocity,i,j),sample(bank[hi],velocity,i,j),fraction));
    if(Math.max(...h)<2)h.fill(0);
    return h;
  });
  return {rise:lerp(ref.attack,upper.attack,fraction),tail:ref.tail,strengths};
}
const measuredMotion=new WeakMap();
function movement(id,midi,custom,short){
  if(custom){
    const fit=custom.motion;
    if(!fit?.frames)return;
    if(!measuredMotion.has(fit.frames)){
      const raw=reconstruct(fit.frames);
      measuredMotion.set(fit.frames,measureBore(raw,fit.rootHz,Math.min(1.7,fit.duration*.84)));
    }
    return {bands:measuredMotion.get(fit.frames)};
  }
  const bank=boreMotion[short?'short':id];
  if(!bank)return;
  const key=Object.keys(bank).reduce((a,b)=>Math.abs(a-midi)<Math.abs(b-midi)?a:b);
  const column={...bank[key],key:+key};
  return short?betweenColumns(column,+key,midi,Object.entries(bank)):column;
}

export function airSpectrum(track,midi,velocity,voice) {
  track=withCapture(track);
  const {patch:p}=track,playing=voice?.playing??baseline;
  const custom=track.profile&&workshopWind(track,midi,velocity,voice);
  // Family controls determine fingering, never the source of the timbre.
  const id=custom?({wind:'flute',reed:'clarinet',brass:'horn'})[track.board.family]:track.instrument;
  const seed=id+'-'+(voice?.seed??0)+'-'+midi;
  const {tonguing}=playing;
  const {mode,ratio}=fingering(id,playing);
  const sounding=midi+12*Math.log2(ratio),base=(custom?.base??frequency(midi))*ratio;
  let rise,tail,strengths;
  if(custom){
    rise=custom.attack;tail=75;
    strengths=custom.rows[0].map((_,i)=>custom.rows.map(row=>row[i]));
  }else{
    ({rise,tail,strengths}=preset(id,sounding,velocity));
  }
  const gate=voice?.gate??.8;
  const power=.087*velocity*(p.volume/100)**1.35;
  const pan=clamp((midi-60)*.005,-.16,.16);
  const attack=voice?.connected ? .004 : clamp(rise*.00074,.012,.09)*
    ({legato:.18,tongued:.47,portato:.79,doodle:.43,hard:.28,soft:1.55,double:.31,triple:.3,separate:.5}[tonguing]??1);
  const common={pan,release:voice?.release??p.release/1000,attack:Math.min(gate*.55,p.attack/1000+attack),offset:0,decay:0};
  if(tonguing==='key'||mode==='slap')return contactSpectrum(common,id,base,tonguing==='key'?'key':mode,power,p,seed);
  if(mode==='jet')return jetSpectrum(common,base,p.layers,power,p,seed);
  const short=(id==='trombone'||custom?.column?.short)&&detachedNote(voice);
  const column=custom?.column||movement(id,sounding,custom,short);
  if(id==='trombone'&&(short||sounding>=71)){
    // The four detached notes have different spectra, including weak
    // fundamentals. The high, held note has its own softer register.
    strengths=strengths.map((h,i)=>h.map(x=>.08*x+.92*columnPeak(column,i)));
  }
  const tones=[];
  const norm=Math.sqrt(strengths.reduce((s,h)=>s+Math.max(...h)**2,0))||1;
  const source=windSource(id,sounding,mode,tonguing,p.click,custom?.air);
  const flutter=tonguing==='flutter'?(id==='clarinet'?24:27):mode==='growl'?39:tonguing==='pulse'?6.5:0;
  const phase=randomFor(seed)()*Math.PI;
  const split=mode==='multi',whistle=mode==='whistle';
  for(const l of p.layers){
    if(l.mute)continue;
    const n=l.band,h=strengths[n-1];
    if(!h)continue;
    const random=randomFor(seed+'-'+n);
    const hz=base*l.ratio*2**(l.cents/1200);
    if(hz>=21500)continue;
    const peak=Math.max(...h);
    const edge=clamp(n**((p.brightness/100-.5)*1.42+(custom?0:(velocity-.74)*.29)),.1,3.8);
    const weight=power*edge*10**(l.db/20)*(l.invert?-1:1);
    const softness=source.breath?.76/n**.22:1;
    const gain=weight*peak/norm*color(n,hz,mode)*softness;
    const contour=peak?h.map(x=>.13+.87*x/peak):positions.map(()=>1);
    const band=columnBand(column,n-1);
    const t={...common,hz,mode:n,phase:l.phase*Math.PI/180+phase*n+.4*random(),gain,
      offset:l.delay/1000,attack:common.attack*(1+Math.min(.42,n*.045)),contour,
      flutter,wah:mode==='wah',shade:mode==='bisbigliando',swell:tonguing==='swell',
      ripple:random()*Math.PI,whistle,pressure:voice?.trace?.pressure,split,hard:tonguing==='hard',connected:voice?.connected};
    if(peak){
      if(band){
        const speed=short?clamp(.085/gate,.91,1.34):voice?.connected?1:
          clamp(1/({soft:1.48,hard:.67,tongued:.76,separate:.79,legato:.65}[tonguing]??1),.67,1.6);
        t.bore={...band,speed,detached:short,extend:column.short&&!short,skip:voice?.connected?.22:0};
        t.phase=l.phase*Math.PI/180;
        t.attack=Math.min(t.attack,.007);
      }
      tones.push(t);
      if(n<=5&&(split||mode==='growl')){
        const interval=split?(id==='clarinet'?1.627:1.487):.741;
        if(hz*interval<21500)tones.push({...t,hz:hz*interval,gain:gain*(split?.69:.33),pan:-pan,secondary:true});
      }
      // A quiet early reflection follows the direct attack.
      if(n<=5&&p.release>35&&!voice?.connected&&(!custom||gate>.095))
        tones.push({...t,offset:t.offset+.019+tail*.000052,reflection:custom ? .019+tail*.000052 : 0,gain:gain*.085,pan:-pan-.17,phase:t.phase+.6});
    }
    // Quiet sidebands follow the bore, even when a harmonic core is weak.
    // Preserve bell filtering and user edits to phase, level and polarity.
    const response=source.through?1:clamp(color(n,hz,mode),0,1.25);
    if(!whistle)addWind(tones,t,source,weight*response,random);
  }
  if(column?.frames&&tones.length&&p.click&&!voice?.connected&&(!mode||mode==='normal')&&!source.breath){
    const drive=tonguing==='hard'?1.2:tonguing==='soft'?.62:1;
    tones.push({...common,mode:1,hz:base,fixed:true,attack:.002,phase:0,
      gain:power*column.level*drive*p.click/45,
      detail:{frames:column.frames,shift:clamp(base/frequency(column.key),.65,1.54),centers:[]}});
  }
  if(custom&&tones.length&&ratio===1&&!whistle&&p.click){
    const drive=tonguing==='hard'?1.35:tonguing==='soft'?.61:1;
    for(const onset of custom.onsets){
      tones.push({...common,mode:1,hz:base,fixed:true,attack:.002,phase:0,
        gain:power*onset.level*drive*p.click/(column?.bands?220:85),damp:16,
        detail:{...onset,frames:attackFrames(onset.frames)}});
    }
  }
  return tones;
}

export function airPitch(v,t){
  const {ornament:o,fluteTone,reedTone,brassTone}=v.playing;
  const progress=clamp(t/v.gate,0,1);
  let cents=(v.connected?0:-9*Math.exp(-48*t))+2.1*Math.sin(t*12)+1.5*Math.sin(t*31);
  if(v.measured)cents=0;
  else if(v.trace){
    const depth=o==='vibrato'||o==='fast'?.22:.74;
    cents+=traceAt(v.trace.pitch,t)*depth*Math.min(1,t*17);
  }
  if(fluteTone==='whistle')cents+=13*Math.sin(17*t)+6*Math.sin(41*t);
  if(reedTone==='squeak')cents+=77*Math.sin(8*t)*Math.exp(-4*t)+12*Math.sin(44*t);
  if(v.playing.tonguing==='flutter')cents+=11*Math.sin(163*t+1.3*Math.sin(13*t));
  if(o==='vibrato'||o==='fast')cents+=Math.min(1,t*5)*Math.sin(t*(o==='fast'?46:33))*(o==='fast'?27:18);
  if(o==='scoop')cents-=190*Math.max(0,1-t/.125)**2;
  if(o==='fall'||o==='doit')cents+=(o==='fall'?-540:480)*Math.max(0,(progress-.54)/.46)**2;
  if(o==='bend')cents-=90*Math.sin(Math.PI*progress);
  if(o==='slideDown')cents-=700*progress;
  if(brassTone==='glide')cents-=117*Math.sin(Math.PI*progress);
  if(o==='gliss')cents+=700*progress;
  if(o==='shake')cents+=87*(1-Math.cos(48*t));
  if([fluteTone,reedTone].includes('bisbigliando'))cents+=9*Math.sin(40*t);
  if(fluteTone==='jet')cents+=57*Math.sin(Math.PI*progress)-83*Math.exp(-progress*22)-110*progress**5;
  if(brassTone==='lip')cents+=105*(1-Math.tanh(3.2*Math.cos(45*t)));
  if(brassTone==='rip'){
    const partials=[.5,.625,.75,.875,1];
    cents+=1200*Math.log2(partials[Math.min(4,Math.floor(t/Math.min(.043,v.gate/6)))]);
  }
  return cents/100;
}

export function airGain(t,age,gate) {
  if(t.jet)return jetEnvelope(t,age,gate);
  let gain=1;
  if(t.contour){
    const h=t.contour;
    let n=0;
    while(n<4&&age>positions[n+1])n++;
    gain=n===4?h[4]:lerp(h[n],h[n+1],clamp((age-positions[n])/(positions[n+1]-positions[n]),0,1));
    if(t.bore)gain=.87+.13*gain;
    // Small, uneven breath pulses vary the upper partials more than the fundamental.
    const pressure=t.pressure?traceAt(t.pressure,age)*.008:0;
    const drift=.017*Math.sin(16.7*age)+.012*Math.sin(23.5*age+.41)+.009*Math.sin(47*age);
    gain+=(t.bore&&!t.bore.extend?.16:1)*gain*((pressure+drift)*Math.min(2.25,.8+t.mode*.18)+.019*Math.sin(18*age+t.ripple));
    if(t.shade){
      const alternate=.5-.5*Math.tanh(3*Math.cos(36*age));
      gain*=1+alternate*(t.mode===1?-.19:t.mode%2?-.62:.92);
    }
    if(t.wah){
      const open=.5-.5*Math.cos(14.5*age);
      gain*=.28+.91/(1+((t.hz-(490+1040*open))/390)**2)+.48*open;
    }
    if(t.whistle)gain*=.77+.18*Math.sin(age*17)+.05*Math.sin(age*43);
    if(t.split)gain*=.86+.14*Math.sin(12*age)*(t.secondary?-1:1);
    if(t.hard)gain*=1+Math.min(.85,.14*t.mode)*Math.exp(-age*45);
    if(t.cloud)gain*=(1+.31*Math.sin(age*29+t.ripple))*(1+(t.connected?0:.66)*Math.exp(-age*25));
  }
  if(t.flutter){
    const pulse=Math.sin(age*2*Math.PI*t.flutter+.92*Math.sin(12.1*age));
    gain*=t.flutter<10?.69+.31*pulse:.67+.36*pulse+.07*Math.sin(2*pulse);
  }
  if(t.swell)gain*=.14+.86*Math.sin(Math.PI*clamp(age/gate,0,1));
  return gain;
}
