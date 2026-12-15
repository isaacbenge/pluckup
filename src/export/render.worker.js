import {sequence} from '../audio/synthesis.js';
import {normalizedRenderer} from '../audio/Loudness.js';
import {audioFile,wavHeader} from './audioFiles.js';

self.onmessage = async ({data:{snapshot,format,theme}}) => {
  try {
    const plan = sequence(snapshot);
    if (format==='wav') wavHeader(plan.frames);
    let reported = -1;
    function progress(fraction) {
      const percent = Math.floor(fraction*100);
      if (percent !== reported) postMessage({percent});
      reported = percent;
    }
    const renderer=normalizedRenderer(plan,f=>progress(.4*f));
    const encoding=f=>progress(.4+.6*f);
    const file = format === 'mp4' ?
      await (await import('./video.js')).videoFile(snapshot,theme,plan,renderer,encoding) :
      await audioFile(format,plan,renderer,encoding);
    postMessage({file});
  } catch (error) { postMessage({error:error.message}); }
};
