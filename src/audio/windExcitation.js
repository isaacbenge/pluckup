import {clamp} from '../music/definitions.js';
import {randomFor} from '../music/expression.js';
import {windData} from './windData.js';

const mix=(a,b,w)=>a+(b-a)*w;

// Energy just outside the harmonic cores, measured in two registers.
// Generate close, free-running neighbours of the same sounding modes.
// They move with the note and beat against one another without a loop.
export function windSource(id,midi,mode,tongue,click,measured){
  const [lo,hi]=measured?[measured,measured]:windData[id];
  const w=measured?0:clamp((midi-lo.midi)/(hi.midi-lo.midi),0,1);
  const breath=tongue==='breath',through=mode==='air';
  const level=mix(lo.level,hi.level,w);
  const amount=through?.24:breath?.112+level*.91:level*.48;
  const response=lo.shape.map((x,i)=>mix(x,hi.shape[i],w));
  return {response,amount:amount*click/45,width:through?1.55:breath?1.28:.56,
    count:through?10:breath?7:3,through,breath};
}

export function addWind(tones,t,source,weight,random){
  const {response,amount,width,count,through}=source;
  const n=t.mode;
  if(!amount||!response[n-1])return;
  const hz=t.hz,gain=weight*amount*response[n-1]/Math.sqrt(count);
  const radius=Math.min(.32*hz/n,19+.037*hz)*width;
  for(let i=0;i<count;i++){
    const offset=radius*(2*(i+.5+.37*random())/count-1);
    const f=hz+offset;
    if(f<20||f>=21500)continue;
    tones.push({...t,hz:f,phase:t.phase+random()*Math.PI,gain,
      pan:t.pan+random()*.18,attack:t.attack*(through?.53:.72),
      bore:undefined,cloud:true,ripple:random()*Math.PI});
  }
}

// A covered jet excites successive tube resonances, opens into a wider
// upper register, then subsides. Approximate relative time, pressure,
// spectral peak and bandwidth from the Flutecolors jet example.
const jetStages=[
  [0,0,1190,240],[.07,.17,1340,245],[.15,.65,1750,212],
  [.27,1,1800,144],[.35,.86,1820,162],[.41,.58,2100,413],
  [.48,.81,2670,536],[.56,.53,2520,680],[.66,.39,2300,543],
  [.74,.46,1880,375],[.8,.26,1350,365],[.9,.065,1480,457],[1,0,1350,425]
];
export function jetEnvelope(t,age,gate){
  const x=age/gate;
  if(x>=1)return 0;
  let i=0;
  while(jetStages[i+1][0]<x)i++;
  return mix(t.contour[i],t.contour[i+1],(x-jetStages[i][0])/(jetStages[i+1][0]-jetStages[i][0]));
}
export function jetSpectrum(common,base,layers,power,patch,seed){
  const tones=[];
  // Fingering changes the spacing more than the player's mouth resonance.
  const scale=clamp((base/294)**.42,.68,1.88);
  for(const layer of layers){
    const n=layer.band;
    if(layer.mute||n>23)continue;
    const random=randomFor('jet'+seed+'-'+n);
    const center=225*layer.ratio*scale*2**(layer.cents/1200);
    const level=power*10**(layer.db/20)*(layer.invert?-1:1)*
      (n/8)**((patch.brightness-50)*.018);
    const contour=jetStages.map(([,amp,hz,width])=>{
      const d=(n*225-hz)/width;
      return amp*Math.sqrt(225/(1.57*width))/(1+d*d);
    });
    // A narrow core and a small cluster with a broader distribution as
    // the breath control opens. No spectrum-independent noise source.
    for(let j=0;j<6;j++){
      const spread=j?(.14+random()*.47):.01;
      const hz=center*(1+spread/n);
      if(hz>21500)continue;
      tones.push({...common,mode:n,hz,contour,jet:true,phase:layer.phase*Math.PI/180+random()*Math.PI,
        gain:level*(j?.38*patch.click/45:.63),offset:layer.delay/1000,
        pan:common.pan+random()*.105,attack:.001});
    }
  }
  return tones;
}

// A pad or valve impact has a short mechanical tick and a longer
// resonance in the bore. A tongue ram closes the tube at the headjoint.
export function contactSpectrum(common,id,base,mode,power,patch,seed){
  const key=mode==='key',flute=id==='flute',reed=id==='clarinet';
  const random=randomFor('mechanism'+seed+id+base);
  const root=key?base:flute?base*2**(-11/12):base;
  const tones=[],decay=key?58:flute?32:43;
  for(const layer of patch.layers){
    const n=layer.band;
    if(layer.mute||n>13)continue;
    const hz=root*layer.ratio*2**(layer.cents/1200)*(1+(key?.008:.001)*n*random());
    if(hz>=21500)continue;
    const bore=key?.32:1.25;
    const weight=(reed&&n%2===0?.46:1)/n**(key?.78:1.12);
    tones.push({...common,mode:n,hz,gain:power*bore*weight*10**(layer.db/20)*(layer.invert?-1:1),
      phase:layer.phase*Math.PI/180+random()*Math.PI,offset:layer.delay/1000,
      attack:.001,decay:decay+n*4,fixed:true});
  }
  if(patch.click){
    const body={flute:1260,clarinet:860,horn:545,trombone:385}[id];
    for(const [i,r] of [1,1.46,2.11,2.64,3.38,4.13].entries()){
      tones.push({...common,mode:i+1,hz:body*r*(1+.038*random()),phase:random()*Math.PI,
        gain:power*patch.click/45*(key?.32:.22)/(i+1)**.72,decay:123+29*i,
        offset:i<4?0:.006,attack:.00045,click:true});
    }
  }
  return tones;
}
