// Who is listening, the places they reached and what they replied. One random code is the listener's ID and their
// private link. The browser holds it in a cookie that page scripts cannot read.
//
// The code must not be logged, put in an error message or sent to another site.
import * as v from 'valibot';
import { bookName, episodeNumber, permanentId, spokenLines } from '../shared/published.js';
import { findEpisode } from './episodes.js';

/** @typedef {v.InferOutput<typeof SavedPlace>} SavedPlace */
/**
 * What the app is told about its listener. `link` is null for someone not remembered yet.
 * @typedef {{ link: string | null, places: SavedPlace[] }} Me `places` has the latest first.
 */

const COOKIE = 'listener';
const CODE = /^[0-9a-f]{40}$/;
/** 400 days, the longest that browsers allow. Every visit starts it again. */
const REMEMBERED = 400 * 24 * 60 * 60;
/** Far more than any saved place needs. */
const LONGEST_BODY = 1000;

const SavedPlace = v.strictObject({
  book: bookName,
  episode: episodeNumber,
  /** Both are null before the first scene, and once the episode is over. */
  act: v.nullable(permanentId),
  scene: v.nullable(permanentId),
  /** The furthest line heard. */
  line: v.nullable(permanentId),
  finished: v.boolean(),
});

/** `GET /api/me`. It never makes a listener: looking at the shelf is not remembered. @param {Request} request @param {WorkerEnv} env */
export async function me(request, env) {
  const code = await listenerOf(request, env);
  if (!code) return Response.json(/** @type {Me} */ ({ link: null, places: [] }), { headers: { 'Cache-Control': 'no-store' } });
  const { results } = await env.DB.prepare(
    'SELECT book, episode, act, scene, furthest_line AS line, finished FROM progress WHERE listener = ? ORDER BY last_heard_at DESC',
  )
    .bind(code)
    .all();
  const places = /** @type {SavedPlace[]} */ (results.map((row) => ({ ...row, finished: row.finished === 1 })));
  return Response.json(/** @type {Me} */ ({ link: `/l/${code}`, places }), {
    headers: { 'Cache-Control': 'no-store', 'Set-Cookie': cookie(code, request) },
  });
}

/** `PUT /api/progress`. The first save makes the listener. @param {Request} request @param {WorkerEnv} env */
export async function savePlace(request, env) {
  const place = await bodyOf(request, SavedPlace);
  if (!place) return new Response(null, { status: 400 });
  const order = await lineOrder(env, place.book, place.episode);
  if (!order) return new Response(null, { status: 404 });

  const known = await listenerOf(request, env);
  const code = known ?? newCode();
  const now = new Date().toISOString();
  const save = env.DB.prepare(
    // One statement, so that two saves arriving together cannot undo each other. `instr` gives a line's
    // position in the episode, and 0 for one that is no longer in it.
    `INSERT INTO progress (listener, book, episode, act, scene, furthest_line, finished, last_heard_at)
     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)
     ON CONFLICT (listener, book, episode) DO UPDATE SET
       act = excluded.act,
       scene = excluded.scene,
       furthest_line = CASE
         WHEN instr(?9, coalesce(excluded.furthest_line, '-')) > instr(?9, coalesce(progress.furthest_line, '-')) THEN excluded.furthest_line
         ELSE progress.furthest_line
       END,
       finished = max(progress.finished, excluded.finished),
       last_heard_at = excluded.last_heard_at`,
  ).bind(code, place.book, place.episode, place.act, place.scene, place.line, Number(place.finished), now, order);
  await env.DB.batch(known ? [save] : [env.DB.prepare('INSERT INTO listeners (code, created_at) VALUES (?, ?)').bind(code, now), save]);
  return new Response(null, { status: 204, headers: known ? {} : { 'Set-Cookie': cookie(code, request) } });
}

/**
 * Saves what a listener replied to one of Ajji's questions, in place of any earlier reply to it.
 * Somebody not remembered yet becomes a listener, as with a saved place.
 * @param {Request} request @param {WorkerEnv} env @param {Headers} headers Those of the response.
 * @param {{ book: string, episode: number, question: string, words: string }} reply `question` is which of the three.
 */
export async function saveReply(request, env, headers, { book, episode, question, words }) {
  const known = await listenerOf(request, env);
  const code = known ?? newCode();
  const now = new Date().toISOString();
  const save = env.DB.prepare(
    `INSERT INTO replies (listener, book, episode, question, words, replied_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6)
     ON CONFLICT (listener, book, episode, question) DO UPDATE SET words = excluded.words, replied_at = excluded.replied_at, mentioned = 0`,
  ).bind(code, book, episode, question, words, now);
  await env.DB.batch(known ? [save] : [env.DB.prepare('INSERT INTO listeners (code, created_at) VALUES (?, ?)').bind(code, now), save]);
  if (!known) headers.set('Set-Cookie', cookie(code, request));
}

/**
 * `/l/<code>`: makes this browser the link's listener and gives it the app, which opens their place.
 * The code stays in the address. One that matches nobody leads to the shelf and changes nothing.
 * @param {Request} request @param {WorkerEnv} env @param {string} code
 */
export async function openPrivateLink(request, env, code) {
  const secret = { 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer', 'X-Robots-Tag': 'noindex' };
  if (!(await exists(env, code))) return new Response(null, { status: 302, headers: { ...secret, Location: '/' } });
  const page = await env.ASSETS.fetch(new URL('/', request.url).href);
  return new Response(/** @type {any} */ (page.body), {
    status: page.status,
    headers: { ...secret, 'Content-Type': 'text/html; charset=utf-8', 'Set-Cookie': cookie(code, request) },
  });
}

/**
 * The code of the listener this browser remembers, if there is one. A code nobody has is never taken
 * up: whoever made it up would know it. @param {Request} request @param {WorkerEnv} env
 */
async function listenerOf(request, env) {
  const cookies = (request.headers.get('Cookie') ?? '').split(/;\s*/);
  const code = cookies.find((c) => c.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1) ?? '';
  return (await exists(env, code)) ? code : null;
}

/** @param {WorkerEnv} env @param {string} code */
const exists = async (env, code) => CODE.test(code) && (await env.DB.prepare('SELECT 1 FROM listeners WHERE code = ?').bind(code).first()) !== null;

/** 160 random bits, in letters and digits only, so that no app cuts the link short. */
const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(20)), (b) => b.toString(16).padStart(2, '0')).join('');

/** @param {string} code @param {Request} request */
function cookie(code, request) {
  // Not every browser keeps a `Secure` cookie from a laptop's own plain address.
  const local = /^http:\/\/(localhost|127\.0\.0\.1|\[::1\])(:|\/|$)/.test(request.url);
  return `${COOKIE}=${code}; Path=/; Max-Age=${REMEMBERED}; HttpOnly; SameSite=Lax${local ? '' : '; Secure'}`;
}

/**
 * The request's JSON if it has exactly the right shape, and null if not.
 * @template {v.GenericSchema} S
 * @param {Request} request @param {S} shape @returns {Promise<v.InferOutput<S> | null>}
 */
async function bodyOf(request, shape) {
  if (!/^application\/json\b/.test(request.headers.get('Content-Type') ?? '')) return null;
  if (Number(request.headers.get('Content-Length') ?? 0) > LONGEST_BODY) return null;
  const body = await request.text();
  if (body.length > LONGEST_BODY) return null;
  try {
    const result = v.safeParse(shape, JSON.parse(body));
    return result.success ? result.output : null;
  } catch {
    return null;
  }
}

/** The IDs of an episode's lines in one string, in order. Null when there is no such episode. @param {WorkerEnv} env @param {string} book @param {number} number */
async function lineOrder(env, book, number) {
  const found = await findEpisode(env, book, number);
  return found && spokenLines(found.episode).map((line) => line.id).join(' ');
}
