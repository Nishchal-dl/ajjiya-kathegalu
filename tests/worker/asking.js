// What the tests of questions share: the invented books in R2, a stand-in for Sarvam, and a phone that asks.
import { env, exports } from 'cloudflare:workers';
import { beforeAll, beforeEach } from 'vitest';
import holeyaDari from '../invented-books/holeya-dari.js';
import { publishedFiles } from '../invented-books/index.js';
import { standInAt } from '../stand-in/control.js';

export const SITE = 'https://ajji.test';
/** One of its own for each file, because files run at the same time. */
export const standIn = standInAt(/** @type {string} */ (env.SARVAM_ADDRESS)).room(`asking-${Math.random().toString(36).slice(2)}`);
// The Worker under test is given this same `env`.
env.SARVAM_ADDRESS = standIn.address;
export const [first] = holeyaDari.episodes;
/** @param {typeof first} episode */
export const linesOf = (episode) => [...episode.opening, ...episode.acts.flatMap((a) => a.scenes.flatMap((s) => s.lines)), ...episode.closing, ...episode.ending.lines];
export const lines = linesOf(first);
/** What the listener asks, unless a test says otherwise. */
export const ASKED = 'ಮಾವನ ಕೈಗೆ ಏನಾಯ್ತು ಅಜ್ಜಿ?';

/** Starts every test with the books, an unscripted stand-in and nothing spent. */
export function prepare() {
  beforeAll(async () => {
    for (const { key, body, contentType } of await publishedFiles()) await env.FILES.put(key, body, { httpMetadata: { contentType } });
  });
  beforeEach(async () => {
    await standIn.reset();
    await env.DB.prepare('DELETE FROM spending').run();
  });
}

/** The start of a real file of each kind, then anything. */
export const starts = {
  'audio/webm;codecs=opus': [0x1a, 0x45, 0xdf, 0xa3],
  'audio/mp4': [0, 0, 0, 24, 0x66, 0x74, 0x79, 0x70],
  'audio/ogg; codecs=opus': [0x4f, 0x67, 0x67, 0x53],
};
/** @param {string} [type] @param {number} [size] @param {number[]} [start] */
export function recording(type = 'audio/webm;codecs=opus', size = 4000, start = starts[/** @type {'audio/mp4'} */ (type)] ?? starts['audio/webm;codecs=opus']) {
  const bytes = new Uint8Array(size);
  bytes.set(start.slice(0, size));
  return new File([bytes], 'question.webm', { type });
}

/** @param {Record<string, string | File>} [fields] @param {{ headers?: Record<string, string>, body?: BodyInit, signal?: AbortSignal }} [init] */
export function ask(fields, { headers, body, signal } = {}) {
  const form = new FormData();
  const all = { book: 'holeya-dari', episode: '1', line: lines[9].id, seconds: '3.20', recording: recording(), ...fields };
  for (const [name, value] of Object.entries(all)) form.append(name, value);
  return exports.default.fetch(new Request(`${SITE}/api/question`, { method: 'POST', headers: { Origin: SITE, ...headers }, body: body ?? form, signal }));
}

export const spending = async () => (await env.DB.prepare('SELECT * FROM spending ORDER BY service').all()).results;
