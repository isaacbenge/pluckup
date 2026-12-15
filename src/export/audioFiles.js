import {RATE} from '../audio/synthesis.js';

export function wavHeader(frames) {
  const dataSize = frames*6;
  if (dataSize+36 > 0xffffffff) throw new Error('This song exceeds the 4 GB WAV limit. Try MP3.');
  const header = new DataView(new ArrayBuffer(44));
  const text = (offset,s) => [...s].forEach((c,i) => header.setUint8(offset+i,c.charCodeAt(0)));
  text(0,'RIFF'); header.setUint32(4,36+dataSize,true); text(8,'WAVE'); text(12,'fmt ');
  header.setUint32(16,16,true); header.setUint16(20,1,true); header.setUint16(22,2,true);
  header.setUint32(24,RATE,true); header.setUint32(28,RATE*6,true);
  header.setUint16(32,6,true); header.setUint16(34,24,true);
  text(36,'data'); header.setUint32(40,dataSize,true);
  return header;
}
export function pcm24([left,right]) {
  const bytes = new Uint8Array(left.length*6);
  let j = 0;
  for (let i=0;i<left.length;i++) {
    const l = Math.round(left[i]*8388607), r = Math.round(right[i]*8388607);
    bytes[j++] = l; bytes[j++] = l>>8; bytes[j++] = l>>16;
    bytes[j++] = r; bytes[j++] = r>>8; bytes[j++] = r>>16;
  }
  return bytes;
}
export async function audioFile(format,plan,renderer,progress) {
  const mp3 = format === 'mp3';
  const encoder = mp3 && new (await import('../../assets/lamejs.js')).Mp3Encoder(2,RATE,320);
  const chunks = mp3 ? [] : [wavHeader(plan.frames)];
  const block = 1152*24;
  for (let i=0;i<plan.frames;i+=block) {
    const channels = renderer.render(i,Math.min(block,plan.frames-i));
    chunks.push(mp3 ? encoder.encodeBuffer(...channels.map(c => Int16Array.from(c,v => Math.round(v*32767)))) : pcm24(channels));
    progress(i/plan.frames);
  }
  if (mp3) chunks.push(encoder.flush());
  return new Blob(chunks,{type:mp3 ? 'audio/mpeg':'audio/wav'});
}
