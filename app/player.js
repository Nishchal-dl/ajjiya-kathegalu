// Carries out the playback module's actions with one audio element, and reports back as its events.
// One element for both recordings, because phones only let an element the listener started play on.
import { fileUrl } from '../shared/published.js';

/** @typedef {import('./playback.js').AudioName} AudioName */
/** @typedef {import('./playback.js').Action} Action */
/** @typedef {import('./playback.js').PlaybackEvent} PlaybackEvent */

/** How often the clock is reported, in milliseconds. `timeupdate` alone comes only four times a second. */
const TICK = 50;

/**
 * @param {Record<AudioName, { file: string }>} recordings
 * @param {{ send: (event: PlaybackEvent) => void, onTrouble: () => void }} listener
 *   `onTrouble` is called when a recording cannot be loaded.
 */
export function createPlayer(recordings, { send, onTrouble }) {
  const audio = new Audio();
  audio.preload = 'auto';
  /** @type {AudioName} */
  let current = 'main';
  /** Where to start once the recording is loaded. @type {number | null} */
  let startAt = null;
  /** @type {ReturnType<typeof setInterval> | undefined} */
  let ticking;

  const load = (/** @type {AudioName} */ name) => {
    current = name;
    audio.src = fileUrl(recordings[name].file);
  };
  const report = () => {
    if (startAt === null && !audio.seeking && !audio.paused) send({ type: 'clock', audio: current, at: audio.currentTime });
  };
  /** @type {Record<string, () => void>} */
  const listeners = {
    loadedmetadata() {
      if (startAt !== null) audio.currentTime = startAt;
      startAt = null;
    },
    playing() {
      clearInterval(ticking);
      ticking = setInterval(report, TICK);
    },
    timeupdate: report,
    // Also when the phone itself stops the sound, such as for a call. It comes before `ended` too.
    pause() {
      clearInterval(ticking);
      if (audio.paused && !audio.ended) send({ type: 'pause' });
    },
    ended: () => send({ type: 'audioEnded', audio: current }),
    error: onTrouble,
  };
  for (const [name, listener] of Object.entries(listeners)) audio.addEventListener(name, listener);
  load('main');

  return {
    /** @param {Action} action */
    do(action) {
      if (action.type === 'stop') return audio.pause();
      if (action.audio !== current) load(action.audio);
      if (audio.readyState >= audio.HAVE_METADATA) audio.currentTime = action.at;
      else startAt = action.at;
      audio.play().catch((error) => {
        // AbortError only means that something else was asked for before the sound began.
        if (error.name === 'NotAllowedError') send({ type: 'pause' });
      });
    },
    close() {
      clearInterval(ticking);
      for (const [name, listener] of Object.entries(listeners)) audio.removeEventListener(name, listener);
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
    },
  };
}
