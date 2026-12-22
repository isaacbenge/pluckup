import {capturedWinds} from './capturedWindData.js';
import {capturedBows} from './capturedBowData.js';
import {capturedStrings} from './capturedStringData.js';

export const captures={...capturedWinds,...capturedStrings,...capturedBows};

// Attach shared, immutable measurements only while rendering. A score
// keeps the preset ID until a musician explicitly edits a Workshop copy.
export function playableString(track){
  const capture=capturedStrings[track.instrument]??capturedBows[track.instrument];
  return capture&&!track.profile?{...track,profile:capture.profile,board:capture.board}:track;
}
