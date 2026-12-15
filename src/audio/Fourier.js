// Radix-2 transform shared by the mix display and the instrument analyzer.
export class Fourier {
  constructor(size = 4096) {
    if (size < 2 || (size & (size-1))) throw new Error('Expected a power of two');
    this.size = size;
    this.re = new Float64Array(size);
    this.im = new Float64Array(size);
    this.reverse = new Uint32Array(size);
    this.window = new Float64Array(size);
    this.sin = new Float64Array(size/2);
    this.cos = new Float64Array(size/2);
    for (let i=0;i<size;i++) {
      const phase = 2*Math.PI*i/size;
      this.window[i] = .5-.5*Math.cos(phase);
      this.reverse[i] = (this.reverse[i>>1]>>1) | ((i&1)*(size>>1));
      if (i<size/2) {
        this.sin[i] = -Math.sin(phase);
        this.cos[i] = Math.cos(phase);
      }
    }
  }
  analyze(signal,start=0) {
    const {size,re,im,reverse,window,sin,cos} = this;
    for(let i=0;i<size;i++) {
      re[reverse[i]]=(signal[start+i]??0)*window[i];
      im[i]=0;
    }
    this.transform();
  }
  // Invert a modified spectrum to reconstruct a window for overlap-add.
  inverse() {
    const {size,re,im,reverse}=this;
    for(let i=0;i<size;i++) {
      const j=reverse[i];
      if(i>j)continue;
      const a=re[i],b=im[i];
      re[i]=re[j];im[i]=-im[j];re[j]=a;im[j]=-b;
    }
    this.transform();
    for(let i=0;i<size;i++)re[i]/=size;
    return re;
  }
  transform() {
    const {size,re,im,sin,cos}=this;
    for(let half=1;half<size;half*=2) {
      const step=size/(2*half);
      for(let base=0;base<size;base+=half*2) {
        for(let j=0;j<half;j++) {
          const a=base+j,b=a+half,k=j*step;
          const x=re[b]*cos[k]-im[b]*sin[k];
          const y=re[b]*sin[k]+im[b]*cos[k];
          re[b]=re[a]-x;im[b]=im[a]-y;
          re[a]+=x;im[a]+=y;
        }
      }
    }
  }
  magnitude(bin) {
    return 4*Math.sqrt(this.re[bin]**2+this.im[bin]**2)/this.size;
  }
}
