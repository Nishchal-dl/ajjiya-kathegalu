// The sound of one line: reading a WAV clip, trimming the silence around it and bringing it to the same
// loudness as the others. The clip on disk stays as Sarvam gave it.
import { Refusal } from './files.js';

/** What Sarvam is asked for, and what a joined recording has. */
export const SAMPLE_RATE = 24_000;

/** Sound is measured in pieces of this many seconds. */
const PIECE = 0.01;
/** Quieter than this share of the clip's loudest piece counts as silence, and so does anything under `FLOOR`. */
const SILENT = 0.02;
const FLOOR = 40;
/** Kept around the speech, so that a soft first or last sound is not cut. */
const KEEP = { before: 0.02, after: 0.05 };

/** How loud the speech in every clip is made, as a share of full scale: about -20 dBFS. */
const LOUDNESS = 0.1;
/** No sample goes over this share of full scale. MP3 can come out a little higher than what went in. */
const PEAK = 0.85;
/** A clip is never made more than this many times louder, or its noise would be too. */
const MOST_GAIN = 6;

/** The samples of a mono 16-bit WAV file at the usual rate. @param {Uint8Array} bytes @returns {Int16Array} */
export function samplesOf(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const name = (/** @type {number} */ at) => String.fromCharCode(...bytes.subarray(at, at + 4));
  if (bytes.length < 12 || name(0) !== 'RIFF' || name(8) !== 'WAVE') throw new Refusal('A clip is not a WAV file.');
  let isUsual = false;
  for (let at = 12; at + 8 <= bytes.length; ) {
    const size = view.getUint32(at + 4, true);
    const start = at + 8;
    if (name(at) === 'fmt ') {
      const [format, channels, rate, bits] = [view.getUint16(start, true), view.getUint16(start + 2, true), view.getUint32(start + 4, true), view.getUint16(start + 14, true)];
      // 0xFFFE says that the format is named further on. With 16 bits it is the plain one.
      isUsual = (format === 1 || format === 0xfffe) && channels === 1 && rate === SAMPLE_RATE && bits === 16;
      if (!isUsual) throw new Refusal(`A clip must be mono, 16-bit and ${SAMPLE_RATE} Hz, not ${channels} channels, ${bits}-bit and ${rate} Hz.`);
    }
    if (name(at) === 'data') {
      if (!isUsual) break;
      // A file written as a stream can claim to be longer than it is.
      const count = Math.floor(Math.min(size, bytes.length - start) / 2);
      return Int16Array.from({ length: count }, (_, i) => view.getInt16(start + i * 2, true));
    }
    at = start + size + (size % 2);
  }
  throw new Refusal('A clip has no sound in it.');
}

/** How loud each piece is. @param {Int16Array} samples */
function loudnessOf(samples) {
  const size = PIECE * SAMPLE_RATE;
  return Array.from({ length: Math.ceil(samples.length / size) }, (_, i) => {
    const piece = samples.subarray(i * size, (i + 1) * size);
    return Math.sqrt(piece.reduce((sum, s) => sum + s * s, 0) / piece.length);
  });
}

/** Where the speech is, in pieces, or null when there is none. @param {number[]} pieces */
function speechIn(pieces) {
  const limit = Math.max(FLOOR, SILENT * pieces.reduce((most, p) => Math.max(most, p), 0));
  const first = pieces.findIndex((p) => p > limit);
  return first < 0 ? null : { first, last: pieces.findLastIndex((p) => p > limit), limit };
}

/** @param {Int16Array} samples */
export const hasSpeech = (samples) => speechIn(loudnessOf(samples)) !== null;

/** The clip without the silence around its speech, and as loud as every other. @param {Int16Array} samples @returns {Int16Array} */
export function evenedOut(samples) {
  const pieces = loudnessOf(samples);
  const speech = speechIn(pieces);
  if (!speech) return new Int16Array(0);
  const size = PIECE * SAMPLE_RATE;
  const start = Math.max(0, speech.first * size - KEEP.before * SAMPLE_RATE);
  const end = Math.min(samples.length, (speech.last + 1) * size + KEEP.after * SAMPLE_RATE);
  const kept = samples.slice(start, end);

  // Pauses inside the line say nothing about how loud she speaks.
  const spoken = pieces.filter((p) => p > speech.limit);
  const loudness = Math.sqrt(spoken.reduce((sum, p) => sum + p * p, 0) / spoken.length);
  const peak = kept.reduce((most, s) => Math.max(most, Math.abs(s)), 0);
  const gain = Math.min((LOUDNESS * 32767) / loudness, (PEAK * 32767) / peak, MOST_GAIN);
  // The cut ends fade over what was kept around the speech, so that neither clicks.
  const [fadeIn, fadeOut] = [speech.first * size - start, KEEP.after * SAMPLE_RATE / 2];
  return kept.map((s, i) => Math.round(s * gain * Math.min(1, fadeIn ? i / fadeIn : 1, (kept.length - i) / fadeOut)));
}
