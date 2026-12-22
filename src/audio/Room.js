import {instrumentInfo} from '../music/definitions.js';
import {ampTail} from '../music/amplifiers.js';

// Four unequal paths with an energy-preserving sum/difference matrix.
// Loss at every round trip is set from the requested decay time.
function delay(samples,decay){
  const buffer=new Float32Array(samples);
  const feedback=10**(-3*samples/decay);
  let i=0,loss=0;
  return x=>{
    const y=buffer[i];
    loss+=.64*(y-loss);
    buffer[i]=x;
    if(++i===samples)i=0;
    return loss*feedback;
  };
}
export class Room {
  constructor(rate,duration){
    this.paths=[.0197,.0272,.0349,.0431].map(t=>delay(Math.round(rate*t),rate*duration));
    this.l=this.r=this.c=this.d=0;
  }
  step(l,r){
    const a=this.l,b=this.r,c=this.c,d=this.d;
    const p=this.paths;
    this.l=p[0](l+(a+b+c+d)*.5);
    this.r=p[1](r+(a-b+c-d)*.5);
    this.c=p[2](r+(a+b-c-d)*.5);
    this.d=p[3](l+(a-b-c+d)*.5);
  }
}

// The column stops at the player's gate. Early reflections and diffuse
// room energy can persist independently. Release at zero keeps a dry path.
export function boreRoom(track,voice){
  // Keep grace-sized contacts and explicit tongue stops dry.
  if(voice&&(voice.gate<.04||['key','cut'].includes(voice.playing?.tonguing)||voice.playing?.reedTone==='slap'))return 0;
  const info=instrumentInfo[track?.instrument];
  if(info?.engine!=='air'||!track.patch.resonance||!track.patch.release)return 0;
  const factor=Math.min(1.2,track.patch.release/info.defaults.release);
  if(info.family==='wind'&&track.profile?.column)return factor*.68;
  if(info.family==='brass')return factor*1.05;
  if(info.family==='reed'&&track.instrument!=='clarinet')return factor*.74;
  return 0;
}
export const effectTail=(track,voice)=>ampTail(track)||boreRoom(track,voice);

export class AirSpace {
  constructor(track,rate){
    const time=boreRoom(track);
    this.room=new Room(rate,time);
    this.send=Math.min(.205,.17*time);
  }
  process(left,right){
    const {room,send}=this;
    for(let i=0;i<left.length;i++){
      room.step(left[i],right[i]);
      left[i]+=send*(room.l-room.c);
      right[i]+=send*(room.r+room.d);
    }
  }
}
