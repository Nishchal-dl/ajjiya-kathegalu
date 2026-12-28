import { expect, test } from 'vitest';
import { inventedBooks, publishedFiles } from '../invented-books/index.js';

/** @param {(book: any) => void} spoil */
const spoiled = (spoil) => {
  const book = structuredClone(inventedBooks[0]);
  spoil(book);
  return publishedFiles([book]);
};

test('the invented books become valid published files, the live ones last', async () => {
  const files = await publishedFiles();
  const areas = files.map((f) => f.key.split('/')[0]);
  expect(areas.lastIndexOf('public')).toBeLessThan(areas.indexOf('live'));
  expect(areas.lastIndexOf('private')).toBeLessThan(areas.indexOf('live'));
  expect(files.at(-1)?.key).toBe('live/books.json');
});

test.each([
  ['a book line without a passage', (/** @type {any} */ b) => (b.episodes[0].opening[1].cites = []), /opening\.1\.passages/],
  ['an episode without its moment', (/** @type {any} */ b) => (b.episodes[0].acts[2].scenes[0].lines[3].moment = false), /momentLine/],
  ['two lines with one ID', (/** @type {any} */ b) => (b.episodes[0].opening[1].id = b.episodes[0].opening[0].id), /its own ID/],
  ['a line that is missing its caption', (/** @type {any} */ b) => (b.episodes[0].closing[0].en = ' '), /closing\.0\.en: must not be blank/],
  ['a missing act', (/** @type {any} */ b) => b.episodes[0].acts.pop(), /four acts/],
  ["reading pages without the moment's page", (/** @type {any} */ b) => (b.episodes[0].readingPages = [{ page: 12, paragraphs: [[1]] }, { page: 13, paragraphs: [[3]] }]), /moment's page/],
  ['a marked episode in an unmarked book', (/** @type {any} */ b) => (b.episodes[0].contentNote = inventedBooks[1].contentNote), /content note/],
])('publishing refuses %s', async (_, spoil, problem) => {
  await expect(spoiled(spoil)).rejects.toThrow(problem);
});
