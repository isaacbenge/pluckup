// No make-up gain. A bounded, oversampled transfer curve catches coincident
// previews after mixing, before the independent listening fader.
export function monitorBus(context,volume) {
  const fader=context.createGain();
  fader.gain.value=volume/100;
  const input=context.createWaveShaper();
  input.curve=Float32Array.from({length:4097},(_,i)=>{
    const x=i/2048-1;
    return Math.abs(x)<.42?x:Math.sign(x)*(.42+.12*Math.tanh((Math.abs(x)-.42)/.12));
  });
  input.oversample='4x';
  input.connect(fader).connect(context.destination);
  const previews=context.createGain();
  previews.connect(input);
  return {
    input,previews,
    setVolume(percent) { fader.gain.setTargetAtTime(percent/100,context.currentTime,.008); },
    setPreviewCount(n) {
      // A burst of repeated audition gestures cannot multiply the master level.
      const value=1/Math.max(1,n);
      previews.gain.cancelScheduledValues(context.currentTime);
      if(value<previews.gain.value) previews.gain.setValueAtTime(value,context.currentTime);
      else previews.gain.setTargetAtTime(value,context.currentTime,.06);
    },
  };
}
