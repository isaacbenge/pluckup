import {Renderer, sequence, RATE} from './synthesis.js';
import {audition} from './performance.js';
import {LiveLevel} from './Loudness.js';
import {recordingSpan} from '../music/references.js';

let renderer,level;
self.onmessage = ({data}) => {
  const {op,id,frame,count,track,midi} = data;
  if (op === 'load') {
    renderer = new Renderer(sequence(data.snapshot));
    level = new LiveLevel();
    return;
  }
  let channels,hat;
  if (op === 'preview') {
    const natural=track.profile&&Array.isArray(midi)&&!data.seconds;
    const gate=data.seconds??(Array.isArray(midi)?Math.max(.95,...(natural?
      midi.map(key=>recordingSpan(track.profile,true,track.board,key)):[])):.42);
    const playing=natural?{...data.playing,sourceLength:true}:data.playing;
    const plan=audition(track,Array.isArray(midi)?midi:[midi],playing,gate,data.take,data.pad,data.scale);
    if(track.kit&&plan.notes.some(n=>n.choke===5))hat=track.id;
    channels=new Renderer(plan).render(0,Math.ceil(plan.length*RATE));
    new LiveLevel().apply(channels,track.patch.volume);
  } else {
    channels = renderer.render(frame,count);
    level.apply(channels,renderer.plan.level);
  }
  postMessage({op,id,previewId:data.previewId,hat,frame,channels},channels.map(c => c.buffer));
};
