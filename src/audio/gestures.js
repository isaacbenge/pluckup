import {pieceFor} from '../music/ensemble.js';
import {clamp} from '../music/definitions.js';

// Return a small sequence of interval, start fraction, length fraction
// and relative strength. Sub-hits stay attached to a single score note.
export function pattern(v,gate,midi) {
  const {keyAction:keys,kitStroke:hit,ornament:orn,tonguing:air}=v;
  const repeat=(steps,period,ratio=1,weight=[])=>{
    const n=Math.max(steps.length,Math.round(gate/period));
    return Array.from({length:n},(_,i)=>[steps[i%steps.length],i/n,ratio/n,weight[i%weight.length]??1]);
  };
  if(keys==='wash')return repeat([0,7,12,16,19,16,12,7],.092,1,[.61,.53,.54,.4]);
  if(keys==='knuckle'||keys==='nail'){
    const notes=Array.from({length:18},(_,n)=>n).filter(n=>![1,3,6,8,10].includes((midi+n)%12));
    return notes.map((step,i)=>[step,i/notes.length,1.8/notes.length,keys==='knuckle'?.91:.63]);
  }
  if(keys==='octave')return repeat([0,12],.102,.89);
  if(keys==='repeat')return repeat([0],.127,.76,[1,.88]);
  if(['white','black','chromatic','descending'].includes(keys)){
    const pitches=[];
    for(let n=0;n<=12;n++){
      const black=[1,3,6,8,10].includes((midi+n)%12);
      if(keys==='white'&&black||keys==='black'&&!black)continue;
      pitches.push(keys==='descending'?-n:n);
    }
    return pitches.map((d,i)=>[d,i/pitches.length,1.35/pitches.length,.75]);
  }
  if(orn==='turn'||keys==='turn')return [[2,0,.16],[0,.16,.16],[-1,.32,.16],[0,.48,.52]];
  if(orn==='mordent'||keys==='mordent')return [[0,0,.12],[-1,.12,.12],[0,.24,.76]];
  if(orn==='grace')return [[2,0,.11,.66],[0,.11,.89]];
  if(orn==='semitrill'||orn==='trill'||orn==='slow'||keys==='trill')return repeat([0,orn==='semitrill'?1:2],orn==='slow'?.153:.082,1,[1,.93]);
  if(air==='doodle')return repeat([0,0],.105,.96,[1,.65]);
  if(air==='double')return repeat([0,0],.096,.79,[1,.81]);
  if(air==='triple')return repeat([0,0,0],.087,.79,[1,.87,.76]);
  if(hit==='roll'||hit==='buzz')return repeat([0],hit==='buzz'?.032:.07,.84,[1,.63,.8,.68]);
  if(hit==='flam'||hit==='drag'||hit==='double'){
    const offset=hit==='double'?.48:clamp(.032/gate,.02,.28);
    return hit==='drag'?[[0,0,offset,.32],[0,offset,offset,.51],[0,2*offset,1-2*offset]]:
      [[0,0,offset,hit==='flam'?.43:1],[0,offset,1-offset,hit==='flam'?1:.86]];
  }
}

export function adjustGate(v,track){
  const p=v.playing;
  if(track.kit){
    const m=pieceFor(v.midi).midi;
    v.gate=p.kitStroke==='choke'?.089:m===49?2.6:m===51?1.5:m===46?1.28:m===42||m===44?.18:.78;
    if([42,44,46].includes(m))v.choke=5;
    if(p.kitStroke==='choke')v.release=.021;
  }
  if(p.pedal&&p.pedal!=='normal'){
    const tail={repedal:1.95,sustain:2.7,half:1.06,sostenuto:2.1,flutter:.85,resonant:1.85}[p.pedal];
    if(tail){
      const added=Math.min(tail,v.pedalLeft??tail);
      v.gate+=Math.max(0,added);
      v.release=Math.min(v.release,.19);
    }
  }
  if(p.keyAction==='finger')v.gate*=1.065;
  if(p.keyAction==='wash'){v.gate+=1.34;v.release=.21;}
  if(p.tonguing==='portato')v.gate*=.88;
  if(p.tonguing==='cut'){v.gate*=.89;v.release=.009;}
  if(p.tonguing==='separate')v.gate*=.68;
  if(p.tonguing==='legato')v.gate*=1.055;
  if(p.fluteTone==='slap'||p.reedTone==='slap'||p.tonguing==='key'){v.gate=Math.min(v.gate,.071);v.release=.036;}
}
