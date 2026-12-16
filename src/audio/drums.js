import {ensembleData} from './ensembleData.js';
import {pieceFor} from '../music/ensemble.js';
import {randomFor} from '../music/expression.js';
import {textureBand} from './workshopSpectrum.js';

const mutes={open:[1,1],gel:[.65,.85],tape:[.46,.7],ring:[.32,.76],cloth:[.19,.36]};
const contacts={stick:[.004,1],brush:[.036,.48],mallet:[.012,.56],rod:[.009,.76],hand:[.007,.44],hard:[.002,1.38]};
const pitch={36:62,38:189,37:580,50:183,47:139,43:96,53:735,56:660};
export function drumSpectrum(track,midi,velocity,voice){
  const part=pieceFor(midi),hit=part.midi,config=track.kit[hit],p=track.patch;
  const stroke=voice?.playing?.kitStroke;
  const rng=randomFor('kit'+hit+(voice?.seed??0));
  const brush=stroke==='brush'||config.beater==='brush';
  const bank=ensembleData.drums;
  const source=bank[config.bank+'-'+part.sample]??bank['acoustic-kit-'+part.sample]??bank[part.sample];
  const [damping,color]=mutes[config.mute];
  const [attack,edge]=contacts[brush?'brush':config.beater];
  const brightness=color*edge*(.28+p.brightness*.014);
  const ratio=2**(config.tune/12);
  const level=.165*velocity*(p.volume/100)**1.35*config.level/85*(stroke==='ghost'?.27:1);
  const base={phase:0,release:p.release/1000,offset:0,attack:attack*.26+p.attack/1000,pan:config.pan/100};
  const metal=part.cross&&hit!==37;
  const length=(hit===46?1.28:hit===44?.09:hit===42?.17:hit===37?.106:hit===51?1.35:source.tail*.0014)*damping;
  const time=Math.max(.018,length)*(brush?1.32:1);
  const root=(pitch[hit]??620)*ratio*(config.bank==='CR78'?.89:config.bank==='LINN'?1.08:1);
  const tones=[];
  const shell=hit===36||[43,47,50].includes(hit)||hit===38;
  const modes=[1,1.594,2.136,2.296,2.653,2.918];
  const norm=Math.max(1,...source.modes.map(m=>m[1]));
  for(const l of p.layers){
    const n=l.band-1;
    if(l.mute||n>15)continue;
    const shape=source.modes[n%source.modes.length];
    const membrane=shell&&n<6;
    const hz=(membrane?root*modes[n]:shape[0]*ratio*(hit===53?1.7:hit===37?2.8:1))*l.ratio/l.band*2**(l.cents/1200);
    if(hz>21700||hz<26)continue;
    const gain=level*(l.invert?-1:1)*10**(l.db/20)*(membrane?[1,.44,.33,.26,.15,.1][n]:
      (metal?.22:.175)*shape[1]/norm)*(n===0?1:brightness)*(brush?.41:1);
    const decay=(2.45+Math.min(n,8)*.48)/time;
    tones.push({...base,mode:l.band,gain,hz,phase:l.phase*Math.PI/180+(membrane?.12:rng()*3),decay,offset:l.delay/1000});
    if(hit===36&&n<3)tones.push({...base,mode:l.band,hz:hz*1.73,decay:48,gain:gain*.73});
  }
  if(p.click){
    const rim=stroke==='rim'||hit===37;
    const strength=level*p.click/50*(brush?1.25:hit===38?1.22:metal?1.05:.68);
    const bands=source.bands;
    const weights=bands[0].map((v,i)=>Math.max(v,bands[1][i],brush&&i>4?240:0)*(i<3?.25:1));
    const total=Math.hypot(...weights)||1;
    for(let i=0;i<9;i++){
      const amount=weights[i]/total*(i>4?brightness:1);
      if(amount<.006)continue;
      const tail=bands[2][i]/Math.max(1,weights[i]);
      const span=Math.min(2.5,Math.max(.02,time*(.3+Math.min(1,tail))*(brush?1.8:1)));
      const steps=Math.max(1,Math.ceil(span/.08));
      for(let j=0;j<steps;j++) {
        tones.push({...base,click:true,hz:55*2**i,attack:0,span:Math.min(.154,span*1.35),
          grain:textureBand(i),from:Math.floor((1+rng())*4095),offset:j*.078,
          gain:strength*amount*Math.exp(-3*j/steps)*(.9+.1*rng())});
      }
    }
    for(let i=0;i<6;i++)tones.push({...base,click:true,attack:0,span:attack*2.5,
      gain:strength*(rim?.49:.24)*brightness,hz:(rim?1260:hit===36?950:2300)*(1+.67*rng()),phase:rng()*3});
  }
  return tones;
}
