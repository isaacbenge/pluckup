import {wavSource,decodedSource,overview,excerpt} from './clip.js';
import {fitSound} from './fitSound.js';

let source;
self.onmessage=async({data})=>{
  const {op,id}=data;
  try{
    if(op==='check'){
      const {soundCheck}=await import('./soundCheck.js');
      const result=soundCheck(data);
      postMessage({id,result},Object.values(result).map(c=>c.signal.buffer));
    }else if(op==='sustain'){
      const {scanSustains}=await import('./scanSustains.js');
      postMessage({id,result:await scanSustains(source,data)});
    }else if(op==='scan'){
      const {scanPlucks}=await import('./scanPlucks.js');
      postMessage({id,result:await scanPlucks(source,data)});
    }else if(op==='open'){
      source=data.arrays?decodedSource(data.arrays):await wavSource(data.file);
      const result=await overview(source);
      postMessage({id,result},[result.peaks.buffer]);
    } else {
      const raw=await excerpt(source,data.start,data.length,data.channel);
      if(op==='window'){postMessage({id,result:{raw}},[raw.buffer]);return;}
      const result=fitSound(raw,data.cleanup,data.strings);
      result.raw=raw;
      postMessage({id,result},[raw.buffer,result.clean.buffer,result.removed.buffer]);
    }
  }catch(error){postMessage({id,error:error.message});}
};
