import { MPEGDecoder } from 'mpg123-decoder';
import { expect, test } from 'vitest';
import { joinClips } from '../../pipeline/audio.js';

const RATE = 24000;

/** A steady tone, loud from its first sample to its last. @param {number} seconds */
const tone = (seconds) =>
  Int16Array.from({ length: seconds * RATE }, (_, i) => 12000 * Math.sin((2 * Math.PI * 440 * i) / RATE + 1));

test('clips are joined into a constant 64 kbps mono recording with the time of every line', () => {
  const { mp3, seconds, times } = joinClips([
    { line: 'one', samples: tone(0.5), pause: 0.4 },
    { line: 'two', samples: tone(0.25), pause: 1 },
    { line: 'three', samples: tone(0.5), pause: 0 },
  ], RATE);

  const first = times[0].start; // MP3 adds a sliver of silence in front: see the next test
  expect(first).toBeLessThan(0.1);
  expect(times.map(({ line, start, end }) => [line, start - first, end - first])).toEqual([
    ['one', 0, expect.closeTo(0.5)],
    ['two', expect.closeTo(0.9), expect.closeTo(1.15)],
    ['three', expect.closeTo(2.15), expect.closeTo(2.65)],
  ]);
  expect(seconds).toBeGreaterThanOrEqual(2.65);
  expect(mp3.length / seconds).toBeCloseTo(64000 / 8, -2);
});

test('each line is heard at its published time', async () => {
  const { mp3, times } = joinClips([
    { line: 'one', samples: tone(0.5), pause: 0.4 },
    { line: 'two', samples: tone(0.5), pause: 0.4 },
  ], RATE);

  const decoder = new MPEGDecoder({ enableGapless: false });
  await decoder.ready;
  const { channelData, sampleRate } = decoder.decode(mp3);
  decoder.free();
  expect(sampleRate).toBe(RATE);

  const loud = Array.from({ length: Math.floor(channelData[0].length / 240) }, (_, i) =>
    channelData[0].subarray(i * 240, (i + 1) * 240).some((s) => Math.abs(s) > 0.1),
  ); // one entry per 10 ms
  const starts = loud.flatMap((on, i) => (on && !loud[i - 1] ? [i / 100] : []));
  const ends = loud.flatMap((on, i) => (on && !loud[i + 1] ? [(i + 1) / 100] : []));
  expect(starts).toHaveLength(2);
  for (const [i, { start, end }] of times.entries()) {
    expect(Math.abs(starts[i] - start)).toBeLessThanOrEqual(0.02);
    expect(Math.abs(ends[i] - end)).toBeLessThanOrEqual(0.02);
  }
});
