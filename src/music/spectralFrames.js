// Version 1 stores sparse positive-frequency Fourier bins. Four bytes per
// sinusoid hold a 10-bit bin index, 10-bit log magnitude and 12-bit phase.
export const frameSize=2048,frameStep=512,frameLines=52,frameRate=48000,levelStep=128;
export const frameCount=samples=>1+Math.ceil(samples/frameStep);

export function validFrames(f) {
  if(!f||f.version!==1||Object.keys(f).length!==4||!Number.isInteger(f.samples)||
     f.samples<1||f.samples>3*frameRate||typeof f.data!=='string')return false;
  const n=frameCount(f.samples),levels=Math.ceil(f.samples/levelStep);
  if(typeof f.levels!=='string'||f.levels.length!==4*Math.ceil(levels/3)||!/^[a-zA-Z0-9+/]+={0,2}$/.test(f.levels))return false;
  if(f.data.length>4*Math.ceil(n*(1+frameLines*4)/3)||!/^[a-zA-Z0-9+/]+={0,2}$/.test(f.data))return false;
  try {
    if(atob(f.levels).length!==levels)return false;
    const bytes=atob(f.data);
    let cursor=0,active=false;
    for(let i=0;i<n;i++){
      const count=bytes.charCodeAt(cursor++);
      if(!(count<=frameLines)||cursor+count*4>bytes.length)return false;
      let previous=0;
      for(let j=0;j<count;j++,cursor+=4){
        const bin=(bytes.charCodeAt(cursor)<<2)|(bytes.charCodeAt(cursor+1)>>6);
        if(bin<=previous||bin>920)return false;
        previous=bin;active=true;
      }
    }
    return active&&cursor===bytes.length;
  }catch{return false;}
}
