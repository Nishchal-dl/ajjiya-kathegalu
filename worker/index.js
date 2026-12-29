// The live requests. Every other address gets the app's one page: see `assets` in wrangler.jsonc.
import { liveKeys } from '../shared/published.js';
import { me, openPrivateLink, opening, saveName, savePlace } from './listeners.js';
import { takeName } from './name.js';
import { askQuestion } from './questions.js';
import { takeReply } from './replies.js';

/** @typedef {import('../shared/published.js').BookFile} BookFile */
/** @typedef {import('../shared/published.js').BookForApp} BookForApp */
/** @typedef {import('../shared/published.js').BookList} BookList */
/** @typedef {import('@cloudflare/workers-types').ExecutionContext} ExecutionContext */

/** Browsers always say which site a changing request comes from, and only the app's own may make one. @type {Record<string, (request: Request, env: WorkerEnv, context: ExecutionContext) => Promise<Response>>} */
const changing = {
  'POST /api/name': takeName,
  'PUT /api/me': saveName,
  'PUT /api/progress': savePlace,
  'POST /api/question': askQuestion,
  'POST /api/reply': takeReply,
};

export default {
  /** @param {Request} request @param {WorkerEnv} env @param {ExecutionContext} context @returns {Promise<Response>} */
  async fetch(request, env, context) {
    const { pathname, origin } = new URL(request.url);
    const [, area, ...rest] = pathname.split('/');
    const change = changing[`${request.method} ${pathname}`];
    if (change) return request.headers.get('Origin') === origin ? change(request, env, context) : problem(403);
    if (request.method !== 'GET' && request.method !== 'HEAD') return problem(405);

    if (area === 'files') return publicFile(request, env, rest.join('/'));
    if (area === 'l') return openPrivateLink(request, env, rest.join('/'));
    if (pathname === '/api/me') return me(request, env);
    if (pathname === '/api/recordings') {
      const list = await env.FILES.get(liveKeys.recordings);
      return list ? fresh(await list.json()) : problem(404);
    }
    if (area === 'api' && rest[0] === 'opening' && rest.length === 3) return opening(request, env, rest[1], rest[2]);
    if (area === 'api' && rest[0] === 'books') {
      if (rest.length === 1) return fresh({ books: await shelf(env) });
      if (rest.length === 2) {
        const book = await bookForApp(env, rest[1]);
        return book ? fresh(book) : problem(404);
      }
    }
    return problem(404);
  },
};

/** @param {WorkerEnv} env */
async function shelf(env) {
  const list = await env.FILES.get(liveKeys.books);
  if (!list) return [];
  const { books } = /** @type {BookList} */ (await list.json());
  const found = await Promise.all(books.map((book) => bookForApp(env, book)));
  return found.filter((book) => book !== null);
}

/** @param {WorkerEnv} env @param {string} name @returns {Promise<BookForApp | null>} */
async function bookForApp(env, name) {
  const file = await env.FILES.get(liveKeys.book(name));
  if (!file) return null;
  const book = /** @type {BookFile} */ (await file.json());
  return { ...book, episodes: book.episodes.map(({ answerFile, ...shown }) => shown) };
}

/**
 * Sends a file from `public/`, whole or in part. No other R2 area has an address: the key always
 * starts with `public/`, and R2 takes `..` literally.
 * @param {Request} request @param {WorkerEnv} env @param {string} path
 */
async function publicFile(request, env, path) {
  const key = `public/${path}`;
  const file = await (request.method === 'HEAD'
    ? env.FILES.head(key)
    : env.FILES.get(key, { range: headersOf(request), onlyIf: headersOf(request) }).catch(outOfRange));
  const range = /^bytes=(?:(\d+)-\d*|-\d+)$/.exec(request.headers.get('Range') ?? '');
  if (file === 'out of range' || (file && range && Number(range[1] ?? 0) >= file.size)) {
    const { size } = file === 'out of range' ? ((await env.FILES.head(key)) ?? { size: 0 }) : file;
    return problem(416, { 'Content-Range': `bytes */${size}` });
  }
  if (!file) return problem(404);

  const headers = new Headers({
    'Content-Type': file.httpMetadata?.contentType ?? 'application/octet-stream',
    'Content-Length': String(file.size),
    'Accept-Ranges': 'bytes',
    ETag: file.httpEtag,
    // A published file never changes: a new version gets a new name.
    'Cache-Control': 'public, max-age=31536000, immutable',
  });
  if (request.method === 'HEAD') return new Response(null, { headers });
  if (!('body' in file) || !file.body) {
    headers.delete('Content-Length');
    return new Response(null, { status: request.headers.has('If-None-Match') ? 304 : 412, headers });
  }

  const body = /** @type {ReadableStream} */ (/** @type {unknown} */ (file.body));
  if (!range || !file.range || !('offset' in file.range)) return new Response(body, { headers });
  const { offset = 0, length = file.size - offset } = file.range;
  headers.set('Content-Length', String(length));
  headers.set('Content-Range', `bytes ${offset}-${offset + length - 1}/${file.size}`);
  return new Response(body, { status: 206, headers });
}

/** R2's own types name a different `Headers` class. @param {Request} request @returns {any} */
const headersOf = (request) => request.headers;

/** Deployed R2 throws error 10039 for a range beyond the end of the file; local R2 sends the whole file. @param {unknown} error */
function outOfRange(error) {
  if (String(error).includes('(10039)')) return /** @type {const} */ ('out of range');
  throw error;
}

/** Live files are replaced when a book is published, so they are never kept. @param {unknown} data */
const fresh = (data) => Response.json(data, { headers: { 'Cache-Control': 'no-cache' } });

/** @param {number} status @param {HeadersInit} [headers] */
const problem = (status, headers) => new Response(null, { status, headers });
