// The sound of what Ajji says in a talk: shared recordings, and the voice of lines written just now.
import { bytesOf } from '../shared/sarvam.js';
import { fileUrl } from '../shared/published.js';

/** @typedef {import('./playback.js').Recordings} Recordings */
/** @typedef {import('./playback.js').Turns} Turns */

/** What she must be able to say at once, or when the network has failed. @type {import('./playback.js').RecordingKind[]} */
const AT_ONCE = ['thinking', 'not-heard', 'apology', 'bridging'];
const KEY = 'ajji:recordings';

/** Which version came last, so that this browser never hears one twice in a row. @returns {Turns} */
export function lastTurns() {
  try {
    const kept = Object.entries(JSON.parse(localStorage.getItem(KEY) ?? '{}'));
    return Object.fromEntries(kept.filter(([, turn]) => Number.isInteger(turn) && turn >= 0));
  } catch {
    return {};
  }
}

/** @param {Turns} turns */
export function rememberTurns(turns) {
  try {
    localStorage.setItem(KEY, JSON.stringify(turns));
  } catch {
    // A browser that refuses to store anything starts over with the first versions next time.
  }
}

/** @param {Recordings | null} recordings */
export function createSounds(recordings) {
  /** Addresses inside this page, by file. @type {Map<string, string>} */
  const here = new Map();
  /** The address of the last written line's voice. */
  let voice = '';
  let started = false;
  let closed = false;

  /** @param {string} file */
  const fetchOne = async (file) => {
    const response = await fetch(fileUrl(file), { priority: 'low' });
    if (!response.ok) return;
    const sound = await response.blob();
    if (!closed) here.set(file, URL.createObjectURL(sound));
  };

  return {
    /** Fetches what she needs at once. One that fails is asked for again when she says it. */
    preload(kinds = AT_ONCE) {
      if (started || !recordings) return;
      started = true;
      for (const kind of kinds) for (const { file } of recordings[kind]) fetchOne(file).catch(() => {});
    },
    /** @param {import('./playback.js').Said['sound']} sound */
    addressOf(sound) {
      if ('file' in sound) return here.get(sound.file) ?? fileUrl(sound.file);
      URL.revokeObjectURL(voice);
      voice = URL.createObjectURL(new Blob([bytesOf(sound.mp3)], { type: 'audio/mpeg' }));
      return voice;
    },
    close() {
      closed = true;
      for (const address of [...here.values(), voice]) URL.revokeObjectURL(address);
    },
  };
}
