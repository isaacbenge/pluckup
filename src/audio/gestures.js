import {drumGate} from './drums.js';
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
  // A long held note should not turn its grace note into another beat.
  if(orn==='turn'||keys==='turn'){
    const step=keys==='turn'?.16:Math.min(.16,.106/gate);
    return [[2,0,step],[0,step,step],[-1,2*step,step],[0,3*step,1-3*step]];
  }
  if(orn==='mordent'||keys==='mordent'){
    const step=keys==='mordent'?.12:Math.min(.12,.081/gate);
    return [[0,0,step],[-1,step,step],[0,2*step,1-2*step]];
  }
  if(orn==='grace'){
    const step=Math.min(.11,.083/gate);
    return [[2,0,step,.66],[0,step,1-step]];
  }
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
  if(track.kit&&track.patch.resonance)drumGate(v,track);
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
  if(p.fluteTone==='jet'){
    v.gate=Math.min(v.gate,.55);
    v.release=Math.min(v.release,.025);
  }
  if(p.fluteTone==='slap'||p.reedTone==='slap'||p.tonguing==='key'){v.gate=Math.min(v.gate,.071);v.release=.036;}
}
