import {clamp} from '../music/definitions.js';
const rate=48000;
const bytes=(file,start,length)=>file.slice(start,start+length).arrayBuffer();
function tag(view,i) {return String.fromCharCode(...new Uint8Array(view.buffer,i,4));}

// Parse the RIFF directory without reading a long recording into RAM.
export async function wavSource(file) {
  if(file.size<44)throw Error('This file is too short for a WAV header.');
  const header=new DataView(await bytes(file,0,12));
  if(tag(header,0)!=='RIFF'||tag(header,8)!=='WAVE')throw Error('Expected a PCM or float WAV file.');
  let format,channels,sampleRate,align,depth,start,size;
  for(let i=12,count=0;i+8<=file.size&&count++<1024;) {
    const v=new DataView(await bytes(file,i,48)),name=tag(v,0),length=v.getUint32(4,true);
    if(i+8+length>file.size)throw Error('Incomplete WAV chunk.');
    if(name==='fmt '&&length>=16){
      format=v.getUint16(8,true);channels=v.getUint16(10,true);sampleRate=v.getUint32(12,true);
      align=v.getUint16(20,true);depth=v.getUint16(22,true);
      if(format===65534&&length>=40)format=v.getUint16(32,true);
    }else if(name==='data'){start=i+8;size=length;}
    if(start&&format)break;
    i+=8+length+length%2;
  }
  if(!start||!size||![1,2].includes(channels)||sampleRate<8000||sampleRate>192000||
      !(format===1&&[8,16,24,32].includes(depth)||format===3&&depth===32)||
      align!==channels*depth/8||size%align)throw Error('Use a mono or stereo PCM WAV (8 to 32 bit) or 32-bit float WAV.');
  const frames=size/align;
  return {channels,sampleRate,frames,async read(first,count,channel){
    const v=new DataView(await bytes(file,start+first*align,count*align));
    function sample(j) {
      if(format===3)return v.getFloat32(j,true);
      if(depth===8)return (v.getUint8(j)-128)/128;
      if(depth===16)return v.getInt16(j,true)/32768;
      if(depth===24)return (v.getUint16(j,true)+v.getInt8(j+2)*65536)/8388608;
      return v.getInt32(j,true)/2147483648;
    }
    return Float32Array.from({length:count},(_,i)=>{
      const l=sample(i*align);
      if(channels===1||channel==='left')return l;
      const r=sample(i*align+depth/8);
      return channel==='right'?r:channel==='max'?(Math.abs(l)>Math.abs(r)?l:r):(l+r)/2;
    });
  }};
}
export function decodedSource(arrays) {
  return {channels:arrays.length,sampleRate:rate,frames:arrays[0].length,read(i,n,channel){
    const a=arrays[0].slice(i,i+n);
    if(!arrays[1]||channel==='left')return a;
    const b=arrays[1].subarray(i,i+n);
    return channel==='right'?b:a.map((v,j)=>channel==='max'?(Math.abs(v)>Math.abs(b[j])?v:b[j]):(v+b[j])/2);
  }};
}
export async function overview(source){
  const {frames,channels,sampleRate}=source;
  const duration=frames/sampleRate;
  if(duration<.015)throw Error('Choose at least 15 ms of audio.');
  const peaks=new Float32Array(Math.min(1400,Math.ceil(duration*200)));
  const step=Math.max(1,Math.ceil(frames/9000000));
  // Exact peaks on typical recordings. Long files use a sparse thumbnail
  // while the analysis window always reads the original sample frames.
  for(let first=0;first<frames;){
    const count=Math.min(196608,frames-first);
    const data=await source.read(first,count,'max');
    for(let j=0;j<count;j+=Math.min(step,24)){
      const k=Math.floor((first+j)*peaks.length/frames);
      peaks[k]=Math.max(peaks[k],Math.abs(data[j]));
    }
    first+=Math.max(count,Math.floor(frames/300));
  }
  const peak=Math.max(...peaks);
  const i=peaks.findIndex(x=>x>peak*.09);
  const start=clamp(i*duration/peaks.length-.22,0,Math.max(0,duration-3));
  return {duration,channels,sampleRate,peaks,start};
}
export async function excerpt(source,start,length,channel='mix') {
  const {sampleRate,frames}=source;
  if(!Number.isFinite(start)||!Number.isFinite(length)||start<0||length<.015||length>3)throw Error('Select up to three seconds.');
  const first=Math.floor(sampleRate*start),n=Math.min(frames-first,Math.ceil(length*sampleRate));
  if(n<.015*sampleRate)throw Error('Move the selection inside the recording.');
  const data=await source.read(first,n,channel);
  if(!data.every(v=>Number.isFinite(v)&&Math.abs(v)<32))throw Error('Invalid sample values in this selection.');
  if(sampleRate===rate)return data;
  // A windowed sinc also attenuates out-of-band frequencies on downsampling.
  const step=sampleRate/rate,cutoff=Math.min(1,1/step)*.94;
  return Float32Array.from({length:Math.min(144000,Math.round(n/step))},(_,i)=>{
    const at=i*step;
    let sum=0,weight=0;
    for(let k=Math.max(0,Math.ceil(at-14));k<=Math.min(n-1,at+14);k++){
      const d=k-at,t=d*cutoff*Math.PI;
      const w=(t?Math.sin(t)/t:1)*(.5+.5*Math.cos(d*Math.PI/14));
      sum+=data[k]*w;weight+=w;
    }
    return sum/weight;
  });
}
