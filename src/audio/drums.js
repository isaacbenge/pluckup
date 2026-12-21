import {workshopSpectrum} from './workshopSpectrum.js';
import {banks,profiles} from './drumData.js';
import {pieceFor} from '../music/ensemble.js';
import {rate} from './drumFrames.js';
import {clamp} from '../music/definitions.js';

const mutes={open:[0,0],gel:[2.4,-.1],tape:[4,-.19],ring:[6,-.13],cloth:[14,-.52]};
// Rise time, tilt and relative excitation. A felt beater is the reference
// for kick. Other reference strikes use a wood stick.
const beaters={stick:[.0002,0,1],brush:[.001,-.03,.84],mallet:[.005,-.4,.87],
  rod:[.0016,-.13,.88],hand:[.004,-.51,.72],hard:[.0001,.19,1.03]};
// Trim once for the measured impact of each piece. Independent of the
// transport and velocity, so e.g. a ghost note stays quiet in isolation.
const levels={
  'acoustic-kit':{36:.395,37:.135,38:.194,42:.107,44:.063,46:.087,50:.218,47:.251,43:.215,49:.126,51:.15,53:.126,54:.084,56:.094},
  CR78:{36:.215,37:.115,38:.163,42:.084,44:.067,46:.081,50:.162,47:.201,43:.145,49:.064,51:.259,53:.173,54:.095,56:.081},
  LINN:{36:.315,37:.13,38:.236,42:.059,44:.069,46:.094,50:.31,47:.288,43:.306,49:.063,51:.164,53:.132,54:.09,56:.1}
};
const bankTilt={'acoustic-kit':0,CR78:-.11,LINN:.07};

function model(track,midi,stroke){
  const hit=pieceFor(midi).midi,config=track.kit[hit];
  const brush=stroke==='brush'||config.beater==='brush';
  const articulation=hit===38&&['rim','ghost'].includes(stroke)?stroke:hit;
  const id=(brush?banks.brush[hit]:undefined)??banks[config.bank][articulation];
  return {id,hit,config,brush};
}
export function drumGate(v,track){
  const {id,hit,config}=model(track,v.midi,v.playing.kitStroke);
  const loss=mutes[config.mute][0];
  const fit=track.customDrums?.[hit]?.profile;
  const seconds=fit?Math.max(.08,fit.duration+.06):profiles[id].samples/rate/2**(config.tune/12);
  const choke=v.playing.kitStroke==='choke';
  v.gate=choke?.089:Math.min(seconds,loss?6/loss:Infinity);
  v.release=choke?.021:Math.min(.18,track.patch.release/1000);
  if([42,44,46].includes(hit))v.choke=5;
}
export function drumSpectrum(track,midi,velocity,voice){
  const stroke=voice?.playing?.kitStroke;
  const {id,hit,config,brush}=model(track,midi,stroke),p=track.patch;
  const [loss,dark]=mutes[config.mute];
  const beater=brush?'brush':config.beater;
  const [rise,edge,force]=beaters[beater];
  const kickDefault=hit===36&&beater==='mallet';
  const custom=track.customDrums?.[hit];
  if(custom){
    // The pad selects a sound. Only the tune knob moves its head modes.
    const board={...custom.board,unpitched:false,keepTuning:true};
    const tilt=dark+(kickDefault?0:edge)+(stroke==='rim'?.28:0);
    const patch={...p,brightness:clamp(p.brightness+tilt*65,0,100)};
    const power=velocity*config.level/85*(kickDefault?1:force)*(stroke==='ghost'?.31:1);
    const tones=workshopSpectrum({...custom,board,patch,humanize:track.humanize},
      board.root+config.tune,power,undefined,voice?.seed,voice);
    for(const t of tones){
      t.pan=config.pan/100;
      t.attack=Math.max(t.attack,kickDefault?.0002:rise);
      t.damp=loss+(stroke==='rim'?2:0);
      if(t.detail)t.detail.hardness=clamp(.5+tilt,0,1);
    }
    return tones;
  }
  const rim=stroke==='rim'&&hit!==38;
  const tilt=(rim?.27:0)+(p.brightness-50)*.013+dark+bankTilt[config.bank]+
    (kickDefault?0:hit===36?edge+.21:edge);
  const level=levels[brush?'acoustic-kit':config.bank][hit]*velocity*(p.volume/100)**1.35*config.level/85*
    (kickDefault?1:force)*(stroke==='ghost'?.31:1);
  const tunes=2**(config.tune/12);
  const variant=voice?.seed?1+Math.floor((voice.seed+1)*1.5):0;
  const groups=new Map();
  for(const l of p.layers){
    if(l.mute||l.band>24)continue;
    const ratio=l.ratio/l.band*2**(l.cents/1200);
    const key=ratio+':'+l.delay;
    if(!groups.has(key))groups.set(key,{ratio,delay:l.delay,layers:new Array(24)});
    const layers=groups.get(key).layers;
    const level=(l.invert?-1:1)*10**(l.db/20),phase=Math.PI*l.phase/180;
    const layer=layers[l.band-1]??={x:0,y:0};
    layer.x+=level*Math.cos(phase);layer.y+=level*Math.sin(phase);
  }
  const tones=[];
  for(const {ratio,delay,layers:coefficients} of groups.values()){
    const layers=coefficients.map(({x,y})=>({level:Math.hypot(x,y),phase:Math.atan2(y,x)*180/Math.PI}));
    const step=clamp(tunes*ratio,.125,8);
    const cutoff=Math.max(1,step);
    const key=[id,variant,tilt,cutoff,layers.map(l=>l.level+':'+l.phase).join(',')].join('|');
    const drum={id,variant,tilt,key,layers,step,click:p.click/50*(rim?1.34:1),
      samples:profiles[id].samples,softness:clamp((.85-velocity)*.28-(voice?.color??0),-.14,.24)};
    const short=config.bank==='LINN'&&![49,51,53,46].includes(hit);
    tones.push({drum,fixed:true,mode:1,phase:0,hz:1,offset:delay/1000,
      gain:level,decay:0,attack:(kickDefault?.0002:rise)+p.attack/1000,pan:config.pan/100,
      release:p.release/1000,damp:loss+(rim?2:0)+(short?2.2:0)+(brush&&banks.brush[hit]==null?3.2:0)});
  }
  return tones;
}
