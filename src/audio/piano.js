import {frequency,clamp} from '../music/definitions.js';
import {randomFor} from '../music/expression.js';
import {textureBand} from './workshopSpectrum.js';

// Damping, treble slope, contact ratio and rattle. These are acoustic
// approximations of individual preparations, independent of pedal state.
const materials={
  felt:[6,-.54,.54,0],cloth:[13,-.63,.49,0],rubber:[19,-.46,.81,.02],eraser:[23,-.31,.72,.01],
  paper:[3,-.08,2.1,.34],card:[5,-.15,1.91,.25],leather:[9,-.37,.62,0],tape:[11,-.3,1.4,.055],
  cork:[8,-.22,1.63,.04],wood:[5,.04,2.33,.14],plastic:[6,.08,2.59,.19],foil:[3,.14,3.12,.48],
  screw:[4,.09,1.62,.36],bolt:[6,-.04,1.36,.45],nut:[4,.13,1.83,.42],washer:[3,.14,2.42,.51],
  coin:[3,.12,2.71,.44],chain:[5,.04,1.18,.63],clip:[4,.03,1.54,.25],beads:[4,.08,3.45,.57],
  tack:[1,.22,3.06,.23],'honky-tonk':[.5,.07,1.012,.02],water:[3.6,-.19,.947,.13],
  glass:[1.2,.09,2.76,.07],bowl:[1,-.12,.718,.09],'ping-pongball':[5,-.15,1.27,.31],toyrods:[3,.13,2.756,.2]
};
const taps={bassTap:119,board:172,rim:412,lid:236,keybed:327,bridge:510};
const plucks={pluck:[-.1,.085],nail:[.22,.15],pick:[.13,.21],stopped:[-.29,.15]};
export function pianoVoice(tones,v) {
  const {pedal,pianoTouch:action,preparation:prep,keyAction}=v.playing;
  const material=materials[prep],tap=taps[action],pluck=plucks[action];
  const soft=pedal==='soft'||action==='gentle',felt=pedal==='practice';
  const ring=['repedal','sustain','half','sostenuto','flutter','resonant'].includes(pedal);
  const held=['rub','bow','magnet'].includes(action);
  const random=randomFor('keys'+v.seed+v.midi),root=frequency(v.midi);
  const level=.105*v.velocity*(v.track.patch.volume/100)**1.35;
  const pan=clamp((v.midi-60)/75,-.55,.55);
  const base={phase:0,attack:.001,offset:v.jitter,release:v.release,pan,mode:1};
  const silent=keyAction==='silent';
  if(!tones.length)return tones;
  function add(hz,amount,loss,options={}){
    if(hz<25||hz>21500)return;
    tones.push({...base,hz,gain:amount*level,decay:loss,...options});
  }
  const contact=(offset,volume,band=5,span=.024)=>{
    tones.push({...base,hz:52*2**band,grain:textureBand(band),from:Math.floor((1+random())*4095),
      offset,span,click:true,attack:0,gain:level*volume});
  };
  if(silent)return [];
  if(tap){
    tones.length=0;
    for(const ratio of [1,1.54,2.8,3.97,5.3])add(tap*ratio,.8/Math.sqrt(ratio),17+ratio*4);
    contact(0,.31,4);contact(.003,.25,6);return tones;
  }
  const grand=v.track.instrument==='piano';
  const bass=clamp((62-v.midi)/18,0,1);
  const reflections=[];
  for(const t of tones){
    const n=t.mode??4;
    if(grand&&t.band&&!t.click){
      // Keep the measured hammer attack. Bring out the lowest strings,
      // especially the bass fundamental under a softer right hand.
      t.gain*=n===1?1+.21*bass:n===2?1-.27*bass:n**(-.10*bass);
    }
    if(soft||felt)t.gain*=n**(felt?-.55:-.24)*(felt?.5:.77);
    if(action==='hard')t.gain*=Math.min(2.2,n**.21);
    if(material) {t.damp=(t.damp??0)+material[0]*(1+n*.055);t.gain*=Math.min(2,n**material[1])*.72;}
    if(held){t.gain*=t.click?.02:.42;t.attack=action==='rub'?.28:action==='bow'?.18:.43;t.hold=.2;}
    if(action==='node')t.gain*=n%2?.027:1.4;
    if(pluck)t.gain*=t.click?.09:.36;
    if(action==='scrape')t.gain*=.038;
    if(action==='stop'){t.damp=14+n*.6;t.gain*=.6;}
    if(action==='sweep')t.gain*=.23;
    if(keyAction==='nail')t.gain*=t.click?1.7:Math.min(2.35,n**.27);
    if(keyAction==='knuckle')t.gain*=t.click?1.3:n**-.32;
    if(keyAction==='finger')t.gain*=t.click?.29:.93;
    if(pedal==='repedal')t.repedal=true;
    if(pedal==='flutter')t.flutterPedal=true;
    if(grand&&t.band&&!t.click&&n<=8&&!material&&!held&&action==='normal'){
      // Soft, differently timed returns across the soundboard. End them
      // with their parent note, including staccato and pedal changes.
      for(const [delay,pan,level] of [[.0217,.73,.18],[.0479,-.77,.13]]){
        if(v.gate<=delay+(t.gateTrim??0))continue;
        reflections.push({...t,pan,gain:t.gain*level,attack:Math.max(.028,t.attack),
          offset:t.offset+delay,gateTrim:(t.gateTrim??0)+delay});
      }
    }
  }
  tones.push(...reflections);
  if(pluck){
    for(let i=1;i<=16;i++)add(root*i,Math.sin(i*.41)*1.5/i**(.86-pluck[0]),(action==='stopped'?19:3)+.66*i);
    contact(0,pluck[1],6,.012);
  }
  if(held){
    for(let i=1;i<11;i++)add(root*i,.81/i, .31,{attack:action==='magnet'?.4:.17,mode:i});
    if(action!=='magnet')for(let t=.01;t<Math.min(5,v.gate);t+=.07)contact(t,action==='rub'?.09:.038,5,.133);
  }
  if(action==='scrape')for(let t=0;t<Math.min(3,v.gate);t+=.028){
    contact(t,.36,Math.max(3,7-Math.floor(t*5)),.057);
    add(root*(2+random()),.21,72,{offset:t,span:.04});
  }
  if(action==='sweep')for(let i=0;i<9;i++){
    const at=i*Math.min(.031,v.gate/12);
    contact(at,.24,4+(i%3),.022);
    for(let n=1;n<6;n++)add(root*n*2**(i/12),.59/n,4+n,{offset:at});
  }
  if(prep==='water'){
    for(let i=0;i<8;i++){
      const time=.021+i*.059+.012*random();
      contact(time,.15/(1+i*.23),2+i%3,.11);
      add(730+random()*390,.37/(1+i*.31),21,{offset:time,attack:.004,span:.079});
    }
  }
  if(material){
    const [loss,,ratio,rattle]=material;
    for(let i=1;i<6;i++)add(root*ratio*i*(1+.002*i*i),.65/i,loss+i*.66);
    for(let j=0;j<Math.ceil(18*rattle);j++){
      const offset=.012+j*(.015+.007*random())+(prep==='water'?j*.049:0);
      contact(offset,rattle*.85/(1+j*.35),prep==='water'?4:5+j%3,.012+.01*(1+random()));
      add(root*(ratio+1+random()),rattle/(1+.2*j),23+j*4,{offset,span:.047});
    }
  }
  if(ring||v.sympathy?.length) {
    const gain=pedal==='half'?.095:pedal==='resonant'?.31:.17;
    for(const ratio of [1,2,3,4,6])add(root*ratio*1.0013,gain/ratio,.85+.19*ratio,{attack:.053,pan:-pan});
    for(const pitch of v.sympathy??[])add(frequency(pitch),.13,1.8,{attack:.061,pan:-pan});
  }
  if(pedal==='release'||ring||soft){
    contact(0,.09,2,.032);
    contact(Math.max(0,v.gate-.018),.12,3,.039);
  }
  return tones;
}
