// The one audio element of the page. A phone lets an element that sounded during a tap play again later,
// also with another sound and after a delay, but may refuse a new one. So the name screen and the story
// after it share it.

/** A few milliseconds of silence. */
const SILENCE = 'data:audio/wav;base64,UklGRjQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YRAAAACAgICAgICAgICAgICAgICA';

/** @type {HTMLAudioElement | null} */
let audio = null;
let allowed = false;

export function theAudio() {
  if (!audio) {
    audio = new Audio();
    audio.preload = 'auto';
  }
  return audio;
}

/** Call this within a tap, before anything else sounds, when she is to speak only some time after it. */
export function allowSound() {
  if (allowed) return;
  allowed = true;
  const element = theAudio();
  element.src = SILENCE;
  // Replaced by what she says before it has ended, or refused: then the next tap that plays will do.
  element.play().catch(() => {});
}
