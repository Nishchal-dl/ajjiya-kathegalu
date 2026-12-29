// Puts the invented books on the preview, to try the app on a phone before there is a real episode:
// `npm run test-books`, and `npm run test-books -- --remove` to take them off the shelf again.
// It only ever knows the preview. Real books that are there stay.
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { Refusal } from '../pipeline/files.js';
import { jsonAt } from '../pipeline/publish.js';
import { cloudStorage } from '../pipeline/storage.js';
import { FORMAT, liveKeys, published } from '../shared/published.js';
import { inventedBooks, publishedFiles, REAL } from '../tests/invented-books/index.js';

/** @typedef {import('../pipeline/storage.js').Storage} Storage */

/** Each upload starts wrangler anew, which is mostly waiting. */
const AT_ONCE = 4;
const invented = inventedBooks.map((b) => b.book);

/** @param {Storage} storage @param {(line: string) => void} print @param {import('../tests/invented-books/index.js').Lengths} [lengths] */
export async function putTestBooks(storage, print, lengths = REAL) {
  const [shelf, recordings] = await Promise.all([realBooks(storage), storage.get(liveKeys.recordings)]);
  const files = await publishedFiles(inventedBooks, lengths);
  const folder = await mkdtemp(join(tmpdir(), 'test-books-'));
  let made = 0;
  /** @param {string} key @param {string | Uint8Array} body @param {string} type */
  const put = async (key, body, type) => {
    const path = join(folder, String(made++));
    await writeFile(path, body);
    await storage.put(key, path, type);
  };
  try {
    /** @type {string[]} */
    const live = Object.values(liveKeys).filter((key) => typeof key === 'string');
    const isLive = (/** @type {string} */ key) => live.includes(key) || invented.some((book) => key === liveKeys.book(book));
    const fresh = files.filter(({ key }) => !isLive(key) && !(recordings && key.startsWith('public/recordings/')));
    print(`Sending ${fresh.length} files to ${storage.where}. This takes a few minutes.`);
    const waiting = [...fresh];
    await Promise.all(Array.from({ length: AT_ONCE }, async () => {
      for (let next = waiting.shift(); next; next = waiting.shift()) await put(next.key, next.body, next.contentType);
    }));
    // What points to them comes last, and the shelf after everything. Ajji's real recordings are left alone.
    for (const { key, body, contentType } of files) if (isLive(key) && key !== liveKeys.books && !(recordings && key === liveKeys.recordings)) await put(key, body, contentType);
    await put(liveKeys.books, shelfWith([...shelf, ...invented]), 'application/json');
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
  print('The invented books are on the shelf of the preview. Their voices are only tones.');
}

/** @param {Storage} storage @param {(line: string) => void} print */
export async function removeTestBooks(storage, print) {
  const folder = await mkdtemp(join(tmpdir(), 'test-books-'));
  try {
    await writeFile(join(folder, 'books'), shelfWith(await realBooks(storage)));
    await storage.put(liveKeys.books, join(folder, 'books'), 'application/json');
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
  print('The invented books are off the shelf of the preview.');
}

/** @param {Storage} storage @returns {Promise<string[]>} */
async function realBooks(storage) {
  const shelf = await jsonAt(storage, liveKeys.books);
  return shelf ? published('books', shelf).books.filter((book) => !invented.includes(book)) : [];
}
/** @param {string[]} books */
const shelfWith = (books) => JSON.stringify(published('books', { format: FORMAT, books }));

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const given = process.argv.slice(2);
    if (given.some((word) => word !== '--remove')) throw new Refusal('Only --remove can be given. These books never go to the live version.');
    await (given.length ? removeTestBooks : putTestBooks)(await cloudStorage('preview'), console.log);
  } catch (error) {
    if (!(error instanceof Refusal)) throw error;
    console.error(error.message);
    process.exitCode = 1;
  }
}
