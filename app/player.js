// Carries out what the playback module asks of the sound, with one audio element, and reports back as
// its events.
//
// One element for everything she says: both recordings of the episode, and whatever she says in a talk.
// A phone lets an element that the listener started play again later, also with another sound and after
// a delay, but may refuse a new one. The cost is that the episode's recording is loaded again after a
// talk, as it already is for the teaser.
import { fileUrl } from '../shared/published.js';

/** @typedef {import('./playback.js').AudioName} AudioName */
/** @typedef {import('./playback.js').PlaybackEvent} PlaybackEvent */
/** @typedef {Extract<import('./playback.js').Action, { type: 'playFrom' | 'stop' | 'say' | 'wait' }>} SoundAction */

/** How often the clock is reported, in milliseconds. `timeupdate` alone comes only four times a second. */
const TICK = 50;
/** Seconds to wait for something she says in a talk to start sounding. */
const PATIENCE = 5;

/**
 * @param {Record<AudioName, { file: string }>} recordings
 * @param {{ send: (event: PlaybackEvent) => void, onTrouble: () => void, addressOf: (sound: import('./playback.js').Said['sound']) => string }} listener
 *   `onTrouble` is called when a recording of the episode cannot be loaded. `addressOf` says where to
 *   find what she says in a talk.
 */
export function createPlayer(recordings, { send, onTrouble, addressOf }) {
  const audio = new Audio();
  audio.preload = 'auto';
  /** What is loaded: a recording of the episode, or something said in a talk. @type {AudioName | import('./playback.js').Said} */
  let current = 'main';
  /** Where to start once the recording is loaded. @type {number | null} */
  let startAt = null;
  /** Where this player itself is moving the recording to. @type {number | null} */
  let movingTo = null;
  /** Whether it was asked to sound. If the sound does something else, it was the phone. */
  let wanted = false;
  /** @type {ReturnType<typeof setInterval> | undefined} */
  let ticking;
  /** @type {ReturnType<typeof setTimeout> | undefined} */
  let waiting;
  /** Goes on without the sound of what she says in a talk. @type {ReturnType<typeof setTimeout> | undefined} */
  let silent;

  const load = (/** @type {AudioName} */ name) => {
    current = name;
    audio.src = fileUrl(recordings[name].file);
  };
  const moveTo = (/** @type {number} */ at) => {
    movingTo = at;
    audio.currentTime = at;
  };
  const start = () => {
    wanted = true;
    audio.play().catch((error) => {
      // AbortError only means that something else was asked for before the sound began.
      if (error.name === 'NotAllowedError') send({ type: 'pause' });
    });
  };
  const goOnAfter = (/** @type {number} */ seconds) => {
    clearTimeout(silent);
    silent = setTimeout(() => send({ type: 'said' }), seconds * 1000);
  };
  const report = () => {
    if (typeof current === 'string' && startAt === null && !audio.seeking && !audio.paused) send({ type: 'clock', audio: current, at: audio.currentTime });
  };
  /** @type {Record<string, () => unknown>} */
  const listeners = {
    loadedmetadata() {
      if (startAt !== null) moveTo(startAt);
      startAt = null;
    },
    // Some phones let the lock screen move the recording without asking the page.
    seeking() {
      const own = movingTo !== null && Math.abs(audio.currentTime - movingTo) < 0.5;
      if (typeof current === 'string' && !own && !audio.paused) send({ type: 'seek', audio: current, at: audio.currentTime });
    },
    seeked: () => void (movingTo = null),
    // The phone started the sound again itself, such as after a call.
    play() {
      if (!wanted && !audio.paused) send({ type: 'play' });
    },
    playing() {
      clearTimeout(silent);
      clearInterval(ticking);
      ticking = setInterval(report, TICK);
    },
    timeupdate: report,
    // The phone itself stopped the sound, such as for a call. This comes before `ended` too.
    pause() {
      clearInterval(ticking);
      if (!wanted || !audio.paused || audio.ended) return;
      wanted = false;
      send({ type: 'pause' });
    },
    ended() {
      if (!audio.ended) return;
      wanted = false;
      send(typeof current === 'string' ? { type: 'audioEnded', audio: current } : { type: 'said' });
    },
    error() {
      if (typeof current === 'string') return onTrouble();
      // Her words are on the screen, so there is time to read them.
      goOnAfter(current.seconds);
    },
  };
  for (const [name, listener] of Object.entries(listeners)) audio.addEventListener(name, listener);
  load('main');

  return {
    /** @param {SoundAction} action */
    do(action) {
      clearTimeout(waiting);
      if (action.type === 'wait') {
        waiting = setTimeout(() => send({ type: 'waitOver' }), action.seconds * 1000);
        return;
      }
      clearTimeout(silent);
      if (action.type === 'stop') {
        wanted = false;
        return audio.pause();
      }
      if (action.type === 'say') {
        startAt = null;
        current = action.said;
        audio.src = addressOf(action.said.sound);
        goOnAfter(PATIENCE);
        return start();
      }
      if (action.audio !== current) load(action.audio);
      if (audio.readyState >= audio.HAVE_METADATA) moveTo(action.at);
      else startAt = action.at;
      start();
    },
    close() {
      clearInterval(ticking);
      clearTimeout(waiting);
      clearTimeout(silent);
      for (const [name, listener] of Object.entries(listeners)) audio.removeEventListener(name, listener);
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
    },
  };
}
