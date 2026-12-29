// How answers of the real Sarvam 105B look when they are not quite in the form asked for. Each of these came
// back from it on 29 December 2026.
import { describe, expect, test } from 'vitest';
import { BadLine, readLines } from '../../pipeline/plain-lines.js';

const score = { SCORE: (/** @type {string} */ id, /** @type {string} */ number, /** @type {string} */ why) => {
  if (!/^E\d+$/.test(id)) throw new BadLine('no such event');
  return [id, number, why];
} };
const titles = { TITLE: (/** @type {string} */ kn, /** @type {string} */ en) => ['title', kn, en], ACT: (/** @type {string} */ n, /** @type {string} */ kn, /** @type {string} */ en) => [n, kn, en] };

describe('a line from Sarvam', () => {
  test.each([
    ['has a number in place of its first word', score, '8 | E2 | 8 | Her father undoes them', ['E2', '8', 'Her father undoes them']],
    ['has a Roman number there', score, 'II | E2 | 8 | Her father undoes them', ['E2', '8', 'Her father undoes them']],
    ['only lacks its first word', score, 'E2 | 8 | Her father undoes them', ['E2', '8', 'Her father undoes them']],
    ['joins its number to its first word', titles, 'ACT 1 | ಸಣ್ಣ ಮಗ್ಗ | Small loom', ['1', 'ಸಣ್ಣ ಮಗ್ಗ', 'Small loom']],
  ])('that %s is read, but not when Claude wrote it', (_, kinds, text, expected) => {
    expect(readLines(text, /** @type {any} */ (kinds), true)).toMatchObject({ lines: [expected], dropped: [] });
    expect(readLines(text, /** @type {any} */ (kinds))).toMatchObject({ lines: [], dropped: [{ text }] });
  });

  test.each([
    ['could be of two kinds', titles, 'ಕೆಂಪು ಅಂಚು | The red border'],
    ['fails the check of its fields', score, '8 | 9 | 8 | Something'],
    ['has a word nobody asked for', score, 'WHY | E2 | 8 | Her father undoes them'],
  ])('that %s is dropped', (_, kinds, text) => {
    expect(readLines(text, /** @type {any} */ (kinds), true)).toMatchObject({ lines: [], dropped: [{ text }] });
  });

  test('that says there is none of a kind counts for nothing', () => {
    expect(readLines('SCORE | E1 | 3 | Near it\nSCORE | NONE\nNONE | NONE | NONE', /** @type {any} */ (score), true)).toMatchObject({ lines: [['E1', '3', 'Near it']], dropped: [] });
  });
});
