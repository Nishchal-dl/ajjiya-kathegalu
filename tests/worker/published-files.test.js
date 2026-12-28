import { env, exports } from 'cloudflare:workers';
import { beforeAll, describe, expect, test } from 'vitest';
import { fileUrl, published } from '../../shared/published.js';
import { publishedFiles } from '../invented-books/index.js';

/** @type {import('../invented-books/index.js').PublishedFile[]} */
let files;

beforeAll(async () => {
  files = await publishedFiles();
  for (const { key, body, contentType } of files) await env.FILES.put(key, body, { httpMetadata: { contentType } });
});

/** @param {string} path @param {RequestInit} [init] */
const ask = (path, init) => exports.default.fetch(new Request(`https://ajji.test${path}`, init));
/** @param {string} path */
const askJson = async (path) => (await ask(path)).json();
/** @param {RegExp} name */
const fileLike = (name) => /** @type {import('../invented-books/index.js').PublishedFile} */ (files.find((f) => name.test(f.key)));

test('the shelf lists the books in order, with what the shelf shows', async () => {
  const { books } = await askJson('/api/books');
  expect(books.map((/** @type {any} */ b) => [b.book, b.woman.en, b.hook.en])).toEqual([
    ['holeya-dari', 'Tungavva Holekoppa', 'Told never to touch an oar, she rowed a whole village across'],
    ['galigudda', 'Elina Marvik', 'She opened the door of a school that had closed'],
  ]);
  expect(books[0].edition.translation).toBeNull();
  expect(books[1].edition).toMatchObject({
    translation: { translator: { en: 'Vanamala Kadaluru' }, from: { en: 'English' } },
    shortened: true,
  });
});

test('a shelf with nothing published yet is empty', async () => {
  const list = /** @type {any} */ (await env.FILES.get('live/books.json'));
  const before = await list.text();
  await env.FILES.delete('live/books.json');
  expect(await askJson('/api/books')).toEqual({ books: [] });
  await env.FILES.put('live/books.json', before);
});

test('a book file links to every one of its episodes, and each opens', async () => {
  const book = /** @type {import('../../shared/published.js').BookForApp} */ (await askJson('/api/books/holeya-dari'));
  expect(book.episodes.map((e) => e.title.en)).toEqual(['The First Boat', 'The Lamp on the Bank']);
  for (const { episode, file } of book.episodes) {
    const opened = published('episode', await askJson(fileUrl(file)));
    expect(opened).toMatchObject({ book: 'holeya-dari', episode });
  }
});

test('live files are always asked for afresh, and episode files are kept for good', async () => {
  expect((await ask('/api/books')).headers.get('Cache-Control')).toBe('no-cache');
  expect((await ask('/api/books/holeya-dari')).headers.get('Cache-Control')).toBe('no-cache');
  expect((await ask(fileUrl(fileLike(/episode-/).key))).headers.get('Cache-Control')).toMatch(/max-age=31536000.*immutable/);
});

describe('audio', () => {
  const audio = () => fileLike(/holeya-dari\/1\/main/);
  /** @param {string} range */
  const jump = (range) => ask(fileUrl(audio().key), { headers: { Range: range } });

  test('comes whole, saying that jumps are possible', async () => {
    const response = await ask(fileUrl(audio().key));
    expect(response.status).toBe(200);
    expect(response.headers.get('Content-Type')).toBe('audio/mpeg');
    expect(response.headers.get('Accept-Ranges')).toBe('bytes');
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(audio().body);
  });

  test.each([
    ['from the very start, as phones first ask', 'bytes=0-', 0, undefined],
    ['from a place to the end', 'bytes=5000-', 5000, undefined],
    ['a stretch in the middle', 'bytes=100-299', 100, 300],
    ['the last bytes', 'bytes=-50', -50, undefined],
  ])('can be jumped into: %s', async (_, range, start, end) => {
    const whole = /** @type {Uint8Array} */ (audio().body);
    const wanted = whole.slice(start, end);
    const first = start < 0 ? whole.length + start : start;
    const response = await jump(range);
    expect(response.status).toBe(206);
    expect(response.headers.get('Content-Range')).toBe(`bytes ${first}-${first + wanted.length - 1}/${whole.length}`);
    expect(response.headers.get('Content-Length')).toBe(String(wanted.length));
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(wanted);
  });

  test('a jump past the end is refused with the real length', async () => {
    const response = await jump('bytes=99999999-');
    expect(response.status).toBe(416);
    expect(response.headers.get('Content-Range')).toBe(`bytes */${/** @type {Uint8Array} */ (audio().body).length}`);
  });

  test('is not sent again to a phone that has it', async () => {
    const etag = /** @type {string} */ ((await ask(fileUrl(audio().key), { method: 'HEAD' })).headers.get('ETag'));
    const response = await ask(fileUrl(audio().key), { headers: { 'If-None-Match': etag } });
    expect(response.status).toBe(304);
  });
});

describe('private files', () => {
  test('cannot be reached by any address', async () => {
    const answers = fileLike(/^private\//).key;
    await env.FILES.put('openings/abc/1.mp3', 'opening');
    await env.FILES.put('backup/holeya-dari/1/clips.zip', 'clips');
    const paths = [
      `/files/${answers}`,
      `/files/${answers.replace('private/', '')}`,
      `/files/../${answers}`,
      `/files/%2e%2e/${answers}`,
      `/files/..%2f${answers}`,
      `/files//${answers}`,
      `/${answers}`,
      '/files/openings/abc/1.mp3',
      '/files/backup/holeya-dari/1/clips.zip',
      '/files/live/books.json',
      '/api/books/../../private',
      '/files/',
    ];
    const statuses = await Promise.all(paths.map(async (path) => [path, (await ask(path)).status]));
    expect(statuses).toEqual(paths.map((path) => [path, 404]));
  });

  test('are not even named in what the app is sent', async () => {
    for (const path of ['/api/books', '/api/books/holeya-dari']) {
      expect(await (await ask(path)).text()).not.toContain('private/');
    }
  });
});

test.each(['/api/books/no-such-book', '/api/nothing', '/files/holeya-dari/1/gone.mp3'])('%s is not found', async (path) => {
  expect((await ask(path)).status).toBe(404);
});

test('files and the shelf can only be read', async () => {
  expect((await ask('/api/books', { method: 'POST' })).status).toBe(405);
  expect((await ask(fileUrl(fileLike(/main/).key), { method: 'DELETE' })).status).toBe(405);
});

test('the database starts with a table for each kind of listener data', async () => {
  const { results } = await env.DB.prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name").all();
  expect(results.map((/** @type {any} */ row) => row.name)).toEqual(expect.arrayContaining(['listeners', 'openings', 'progress', 'replies', 'spending']));
});
