// PCM is read by range in the worker. Use browser codecs only after a
// size and metadata check for compressed audio and video.
async function decode(file,signal){
  if(file.size>64000000)throw Error('For files over 64 MB, use a PCM WAV to trim directly from disk.');
  const url=URL.createObjectURL(file),audio=new Audio();
  try{
    const seconds=await new Promise((resolve,reject)=>{
      audio.onloadedmetadata=()=>resolve(audio.duration);
      audio.onerror=()=>reject(Error('Unsupported media. Try a PCM WAV file.'));
      signal.addEventListener('abort',()=>reject(Error('Cancelled')),{once:true});
      audio.preload='metadata';audio.src=url;
    });
    if(!Number.isFinite(seconds)||seconds>600)throw Error('For compressed files over 10 minutes, use a PCM WAV for direct trimming.');
    const context=new OfflineAudioContext(1,1,48000);
    const buffer=await context.decodeAudioData(await file.arrayBuffer());
    if(buffer.numberOfChannels>2||buffer.duration>600)throw Error('Choose mono or stereo audio up to ten minutes, or a longer PCM WAV.');
    return Array.from({length:buffer.numberOfChannels},(_,i)=>buffer.getChannelData(i).slice());
  }finally{audio.removeAttribute('src');audio.load();URL.revokeObjectURL(url);}
}
export default class Workshop {
  #worker;
  #pending;
  #abort;
  #id=0;
  cancel(){
    this.#id++;this.#pending?.reject(Error('Cancelled'));this.#pending=null;
    this.#worker?.terminate();this.#worker=null;
    this.#abort?.abort();this.#abort=null;
  }
  async analyze(request){
    const data={...request};
    if(data.op==='open'){
      this.cancel();
      const signal=(this.#abort=new AbortController()).signal;
      if(!/\.wav$/i.test(data.file.name)&&!data.file.type.includes('wav')){
        data.arrays=await decode(data.file,signal);
        delete data.file;
      }
      if(signal.aborted)throw Error('Cancelled');
    }
    if(data.op==='open'||(data.op==='check'&&!this.#worker)){
      const worker=this.#worker=new Worker(new URL('./workshop.worker.js',import.meta.url),{type:'module'});
      worker.onmessage=({data})=>{
        if(this.#id!==data.id||!this.#pending)return;
        const pending=this.#pending;this.#pending=null;
        if(data.error)pending.reject(Error(data.error));else pending.resolve(data.result);
      };
      worker.onerror=()=>{if(worker===this.#worker)this.#pending?.reject(Error('Analysis interrupted. Reopen your sound.'));};
    }
    if(!this.#worker)throw Error('Choose a recording first.');
    this.#pending?.reject(Error('Cancelled'));
    return new Promise((resolve,reject)=>{
      this.#pending={resolve,reject};
      this.#worker.postMessage({...data,id:++this.#id},data.arrays?.map(a=>a.buffer)??[]);
    });
  }
}
