import {readFile} from 'node:fs/promises';
import {MPEGDecoder} from 'mpg123-decoder';
import {FLACDecoder} from '@wasm-audio-decoders/flac';
import {reference} from './catalog.mjs';
const decoder=new MPEGDecoder();
const lossless=new FLACDecoder();
await Promise.all([decoder.ready,lossless.ready]);
// Several hall recordings have persistent 10–30 Hz rumble louder than
// the note tail. Remove it before measuring the attack and doing the fit.
function removeRumble(signal,rate) {
  const k=Math.tan(Math.PI*94/rate);
  const norm=1/(1+Math.SQRT2*k+k*k);
  for(const reverse of [false,true]) {
    let x1=signal[reverse?signal.length-1:0],x2=x1,y1=0,y2=0;
    for(let i=0;i<signal.length;i++) {
      const j=reverse?signal.length-1-i:i;
      const x=signal[j];
      const y=norm*(x-2*x1+x2-2*(k*k-1)*y1-(1-Math.SQRT2*k+k*k)*y2);
      signal[j]=y;
      x2=x1;x1=x;y2=y1;y1=y;
    }
  }
}
// Karoryfer's original mono 24-bit PCM WAVE files use WAVE_FORMAT_EXTENSIBLE.
function monoWave(data) {
  if(data.toString('ascii',8,12)!=='WAVE'||data.readUInt16LE(22)!==1||data.readUInt16LE(34)!==24||
    ![1,65534].includes(data.readUInt16LE(20))) throw new Error('Expected mono PCM24');
  for(let i=12;i+8<=data.length;) {
    const size=data.readUInt32LE(i+4);
    if(data.toString('ascii',i,i+4)==='data') {
      if(i+8+size>data.length||size%3) throw new Error('Truncated PCM');
      const mono=new Float32Array(size/3);
      for(let j=0;j<mono.length;j++) mono[j]=data.readIntLE(i+8+j*3,3)/8388608;
      return {channelData:[mono],sampleRate:data.readUInt32LE(24)};
    }
    i+=8+size+(size%2);
  }
  throw new Error('Missing WAV data');
}
export async function decode(instrument,midi) {
  const {file}=reference(instrument,midi);
  const data=await readFile(file);
  const flac=file.pathname.endsWith('.flac');
  const wave=file.pathname.endsWith('.wav');
  const {channelData,sampleRate:rate}=wave?monoWave(data):flac?await lossless.decodeFile(data):decoder.decode(data);
  if(!wave) await (flac?lossless:decoder).reset();
  const signal=channelData[0];
  if(instrument==='mandolin'||(instrument==='upright'&&midi>=84)) removeRumble(signal,rate);
  let peak=0;
  for(const v of signal) peak=Math.max(peak,Math.abs(v));
  if(!peak || !rate || signal.length<rate*.25) throw new Error('Invalid reference '+file);
  const onset=signal.findIndex(v=>Math.abs(v)>.025*peak);
  return {rate,signal:signal.slice(Math.max(0,onset-Math.round(.001*rate))),peak,onset};
}
