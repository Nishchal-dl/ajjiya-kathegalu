// Joins line clips into one recording: mono MP3 at a constant 64 kbps, with the time of every line.
import { Mp3Encoder } from '@breezystack/lamejs';

const KBPS = 64;
/** MP3 encoding and decoding puts this many samples of silence before the sound. */
const MP3_DELAY = 1105;

/**
 * @typedef {object} Clip
 * @property {string} line The line's ID.
 * @property {Int16Array} samples Mono sound.
 * @property {number} pause Seconds of silence after the line.
 */

/**
 * @param {Clip[]} clips In the order they are spoken.
 * @param {number} sampleRate
 * @returns {{ mp3: Uint8Array<ArrayBuffer>, seconds: number, times: { line: string, start: number, end: number }[] }}
 */
export function joinClips(clips, sampleRate) {
  const length = clips.reduce((sum, c) => sum + c.samples.length + Math.round(c.pause * sampleRate), 0);
  const joined = new Int16Array(length);
  const inSeconds = (/** @type {number} */ samples) => Math.round((samples / sampleRate) * 1000) / 1000;
  let at = 0;
  const times = clips.map(({ line, samples, pause }) => {
    joined.set(samples, at);
    const start = at + MP3_DELAY;
    const end = start + samples.length;
    at += samples.length + Math.round(pause * sampleRate);
    return { line, start: inSeconds(start), end: inSeconds(end) };
  });
  const mp3 = encodeMp3(joined, sampleRate);
  return { mp3, seconds: (mp3.length * 8) / (KBPS * 1000), times };
}

/** @param {Int16Array} samples @param {number} sampleRate */
function encodeMp3(samples, sampleRate) {
  const encoder = new Mp3Encoder(1, sampleRate, KBPS);
  const parts = [encoder.encodeBuffer(samples), encoder.flush()];
  const mp3 = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let at = 0;
  for (const part of parts) {
    mp3.set(new Uint8Array(part), at); // lamejs may give signed bytes
    at += part.length;
  }
  return mp3;
}
