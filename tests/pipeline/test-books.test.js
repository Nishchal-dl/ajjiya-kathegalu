// The invented books on the preview, for trying a phone. Kept in memory here in place of Cloudflare.
import { readFile } from 'node:fs/promises';
import { expect, test } from 'vitest';
import { putTestBooks, removeTestBooks } from '../../scripts/test-books.js';
import { FORMAT, liveKeys, published } from '../../shared/published.js';

/** @param {Record<string, unknown>} [there] */
function memory(there = {}) {
  const files = new Map(Object.entries(there).map(([key, value]) => [key, new TextEncoder().encode(JSON.stringify(value))]));
  /** @type {string[]} */
  const sent = [];
  /** @type {import('../../pipeline/storage.js').Storage} */
  const storage = {
    where: 'the preview',
    get: async (key) => files.get(key) ?? null,
    put: async (key, path) => {
      files.set(key, await readFile(path));
      sent.push(key);
    },
    spent: async () => 0,
    close: async () => {},
  };
  const json = (/** @type {string} */ key) => JSON.parse(new TextDecoder().decode(files.get(key)));
  return { storage, files, sent, json };
}
const silent = () => {};
const SHORT = { spoken: 0.1, line: 0.1, scene: 0.1, question: 0.1 };

test('an episode lasts long enough to lock a phone in it, with the pauses of a real one', async () => {
  const { storage, files, sent, json } = memory();
  await putTestBooks(storage, silent);
  const book = published('book', json(liveKeys.book('holeya-dari')));
  const episode = published('episode', json(book.episodes[0].file));
  expect(episode.audio.main.seconds).toBeGreaterThan(120);
  const lines = [...episode.opening, ...episode.acts.flatMap((a) => a.scenes.flatMap((s) => s.lines)), ...episode.closing];
  const waits = lines.flatMap((line, i) => (line.type === 'aside' && line.question && i < lines.length - 1 ? [episode.audio.main.times[i + 1].start - episode.audio.main.times[i].start] : []));
  expect(waits).toHaveLength(2);
  for (const seconds of waits) expect(seconds).toBeCloseTo(18, 0);
  // Nothing on the shelf points to a file that isn't there yet.
  expect(sent.at(-1)).toBe(liveKeys.books);
  for (const { file, answerFile } of book.episodes) for (const key of [file, answerFile]) expect(files.has(key)).toBe(true);
});

test("real books and Ajji's real recordings stay, and the invented books can be taken off", async () => {
  const recordings = { real: true };
  const { storage, sent, json } = memory({ [liveKeys.books]: { format: FORMAT, books: ['real-life'] }, [liveKeys.recordings]: recordings });
  await putTestBooks(storage, silent, SHORT);
  expect(json(liveKeys.books).books).toEqual(['real-life', 'holeya-dari', 'galigudda']);
  expect(json(liveKeys.recordings)).toEqual(recordings);
  expect(sent.filter((key) => key.includes('recordings'))).toEqual([]);
  await putTestBooks(storage, silent, SHORT);
  expect(json(liveKeys.books).books).toEqual(['real-life', 'holeya-dari', 'galigudda']);
  await removeTestBooks(storage, silent);
  expect(json(liveKeys.books).books).toEqual(['real-life']);
});
