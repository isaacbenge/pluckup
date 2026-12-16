import {Muxer, ArrayBufferTarget} from '../../assets/mp4-muxer.mjs';
import {RATE} from '../audio/synthesis.js';
import {builtins as INSTRUMENTS} from '../music/definitions.js';
import {drawField} from '../audio/field.js';
import {writtenTick} from '../music/navigation.js';
import {tickAt,atTick,barIndex,barStart,meterName,secondsAt} from '../music/timeline.js';

const width = 1280, height = 720, frameRate = 24;
async function supported(Encoder,configs) {
  for (const config of configs) {
    try { if ((await Encoder.isConfigSupported(config)).supported) return config; }
    catch { /* Try the next codec. */ }
  }
  throw new Error('MP4 needs WebCodecs. Try current desktop Chrome or Edge over HTTPS or localhost.');
}

export async function videoFile(s,theme,plan,renderer,progress) {
  const video = await supported(self.VideoEncoder,['avc1.42001f','vp09.00.31.08'].map(codec =>
    ({codec,width,height,framerate:frameRate,bitrate:3800000})));
  const audio = await supported(self.AudioEncoder,['mp4a.40.2','opus'].map(codec =>
    ({codec,sampleRate:RATE,numberOfChannels:2,bitrate:192000})));
  const target = new ArrayBufferTarget();
  const mux = new Muxer({target,fastStart:'in-memory',firstTimestampBehavior:'offset',
    video:{codec:video.codec.startsWith('avc')?'avc':'vp9',width,height,frameRate},
    audio:{codec:audio.codec === 'opus'?'opus':'aac',sampleRate:RATE,numberOfChannels:2}});
  let failure;
  const error = e => { failure = e; };
  const ve = new VideoEncoder({output:(chunk,meta) => mux.addVideoChunk(chunk,meta),error});
  const ae = new AudioEncoder({output:(chunk,meta) => mux.addAudioChunk(chunk,meta),error});
  ve.configure(video);
  ae.configure(audio);
  const base = new OffscreenCanvas(width,height);
  const bg = base.getContext('2d');
  const canvas = new OffscreenCanvas(width,height);
  const ctx = canvas.getContext('2d');
  const step = RATE/frameRate;
  const map=s.timeline;
  const names=s.tracks.filter(t=>t.audible&&t.patch.volume).map(t=>t.board?.name??INSTRUMENTS[t.instrument].label);
  const mix=names.length>3?names.length+' instruments':names.join(' + ')||'Silent';
  let first = -1;
  for (let frame=0;frame<plan.frames;frame+=step) {
    if (failure) throw failure;
    const time = frame/RATE;
    const tick=writtenTick(s,time);
    const page=Math.floor(barIndex(map,Math.min(tick,s.totalTicks-1))/4)*4;
    const start=barStart(map,page);
    const last=page+4>=s.song.bars?(s.route?s.totalTicks:tickAt(map,plan.length)):barStart(map,page+4);
    if (start !== first) {
      first = start;
      bg.fillStyle = theme.dark;
      bg.fillRect(0,0,width,height);
      bg.fillStyle = theme.cream;
      bg.font = '54px Georgia,serif';
      bg.fillText(s.song.title,70,98,1050);
      bg.fillStyle = theme.orange;
      bg.font = 'bold 22px Georgia,serif';
      bg.fillText('Pluck Up',1100,142);
      drawField(bg,s,theme,first,last,90,1210,190,518);
    }
    const count = Math.min(step,plan.frames-frame);
    const [l,r] = renderer.render(frame,count);
    const timestamp = Math.round(time*1e6);
    const samples = new Float32Array(count*2);
    samples.set(l); samples.set(r,count);
    const data = new AudioData({format:'f32-planar',sampleRate:RATE,numberOfFrames:count,
      numberOfChannels:2,timestamp,data:samples});
    ae.encode(data);
    data.close();
    ctx.drawImage(base,0,0);
    const settings=atTick(map,tick);
    ctx.font='21px sans-serif';
    ctx.fillStyle=theme.text;
    ctx.fillText([mix,settings.key,meterName(settings.meter),settings.bpm+' BPM'].join('   /   '),72,146,985);
    ctx.fillStyle = theme.orange;
    const from=secondsAt(map,first);
    ctx.fillRect(90+1120*Math.min(1,(secondsAt(map,tick)-from)/(secondsAt(map,last)-from)),184,2,344);
    ctx.strokeStyle = theme.bands[1];
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i=0;i<count;i++) ctx.lineTo(90+i*1120/step,606+(l[i]+r[i])*65);
    ctx.stroke();
    const output = new VideoFrame(canvas,{timestamp,duration:Math.round(1e6*count/RATE)});
    ve.encode(output,{keyFrame:frame%(2*RATE) === 0});
    output.close();
    if (ve.encodeQueueSize > 8 || ae.encodeQueueSize > 16)
      await new Promise(resolve => setTimeout(resolve,8));
    while (!failure && (ve.encodeQueueSize > 16 || ae.encodeQueueSize > 24))
      await new Promise(resolve => setTimeout(resolve,8));
    progress(frame/plan.frames);
  }
  await Promise.all([ae.flush(),ve.flush()]);
  if (failure) throw failure;
  ae.close(); ve.close();
  mux.finalize();
  return new Blob([target.buffer],{type:'video/mp4'});
}
