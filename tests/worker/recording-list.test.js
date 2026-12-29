import { expect, test } from 'vitest';
import { liveKeys, published } from '../../shared/published.js';
import { publishedFiles } from '../invented-books/index.js';

const list = async () => {
  const file = (await publishedFiles([])).find(({ key }) => key === liveKeys.recordings);
  return JSON.parse(String(file?.body));
};

test('the test recordings make a valid list', async () => {
  const valid = await list();
  expect(published('recordings', valid)).toEqual(valid);
});

test.each([
  ['with a kind missing', (/** @type {any} */ r) => delete r.apology, /recordings\.apology/],
  ['with an unknown kind', (/** @type {any} */ r) => (r.greeting = r.thinking), /greeting/],
  ['with too few versions to take turns', (/** @type {any} */ r) => r['not-in-book'].splice(2), /at least 3 versions/],
  ['with too few bridging lines', (/** @type {any} */ r) => r.bridging.splice(5), /at least 6 versions/],
  ['with one version twice', (/** @type {any} */ r) => (r.thinking[1].kn = r.thinking[0].kn), /versions must differ/],
  ['without a caption', (/** @type {any} */ r) => (r.thinking[0].en = ' '), /thinking\.0\.en/],
  ['with a file nobody can reach', (/** @type {any} */ r) => (r.thinking[0].file = 'private/x.mp3'), /thinking\.0\.file/],
  ['without a length', (/** @type {any} */ r) => (r.thinking[0].seconds = 0), /thinking\.0\.seconds/],
])('a list is refused %s', async (_, spoil, problem) => {
  const spoiled = await list();
  spoil(spoiled.recordings);
  expect(() => published('recordings', spoiled)).toThrow(problem);
});
