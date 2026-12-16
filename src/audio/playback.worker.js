import {Renderer, sequence, RATE} from './synthesis.js';
import {audition} from './performance.js';
import {LiveLevel} from './Loudness.js';

let renderer,level;
self.onmessage = ({data}) => {
  const {op,id,frame,count,track,midi} = data;
  if (op === 'load') {
    renderer = new Renderer(sequence(data.snapshot));
    level = new LiveLevel();
    return;
  }
  let channels;
  if (op === 'preview') {
    const gate=Array.isArray(midi)?Math.max(.95,(track.profile?.frames?.samples??0)/RATE):.42;
    const plan=audition(track,Array.isArray(midi)?midi:[midi],data.playing,gate,data.take,data.pad);
    channels=new Renderer(plan).render(0,Math.ceil(plan.length*RATE));
    new LiveLevel().apply(channels,track.patch.volume);
  } else {
    channels = renderer.render(frame,count);
    level.apply(channels,renderer.plan.level);
  }
  postMessage({op,id,previewId:data.previewId,frame,channels},channels.map(c => c.buffer));
};
