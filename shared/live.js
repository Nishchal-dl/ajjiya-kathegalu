// What the app and the Worker agree on when a listener speaks to Ajji.

/** @typedef {import('./published.js').RecordingKind} RecordingKind */
/**
 * A line written for this listener, with its voice. `line` is as in an episode file, without an ID.
 * @typedef {object} VoicedLine
 * @property {{ type: 'book', kn: string, en: string, passages: import('./published.js').Passage[] } | { type: 'aside', kn: string, en: string }} line
 * @property {string} mp3 Its voice, in base64.
 * @property {number} seconds
 */
/**
 * What Ajji says back: any version of a shared recording, or lines of her own, said in order.
 * `not-heard` is the one that asks the listener to say it again.
 * @typedef {{ recording: RecordingKind } | { lines: VoicedLine[] }} Answered
 */

/** Listening stops by itself after this many seconds. Sarvam takes 30 at most. */
export const LONGEST_SPEECH = 25;

/** From sending the recording. Then she apologises and goes on. */
export const GIVE_UP_AFTER = 10;

/** The largest recording taken, in bytes: 25 seconds from a phone that ignores the bit rate asked for. */
export const LARGEST_RECORDING = 1_000_000;

/**
 * What phones record, the best first: the type to ask for, the type to send, and its file extension.
 * Android gives WebM and an iPhone MP4.
 */
export const recordingTypes = [
  { ask: 'audio/webm;codecs=opus', type: 'audio/webm', extension: 'webm' },
  { ask: 'audio/mp4', type: 'audio/mp4', extension: 'mp4' },
  { ask: 'audio/ogg;codecs=opus', type: 'audio/ogg', extension: 'ogg' },
];
