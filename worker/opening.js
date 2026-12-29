// The personal opening: Ajji's greeting, and one or two asides about an earlier reply, before an episode
// is started for the first time.
//
// It is made in the background when an episode is finished, for the next one of the book that they
// haven't started. The one before the very first episode is made with the name: see `name.js`. An
// opening that isn't there in time is left out, so nothing ever waits for one.
import { SarvamError, bytesOf } from '../shared/sarvam.js';
import { asks, spokenLines } from '../shared/published.js';
import { voiced, writeAnswer } from './answers.js';
import { findEpisode, partAt } from './episodes.js';
import { sarvamFor } from './live.js';
import { isFitToMention, mentionOf } from './mentioning.js';
import { greeting } from './names.js';

/** @typedef {import('../shared/live.js').VoicedLine} VoicedLine */
/** @typedef {{ listener: string, book: string, episode: number }} Heard Who listened to what. */
/** @typedef {{ line: VoicedLine['line'], clip: string, seconds: number }} SavedLine As the database holds it. `clip` is a full R2 key. */

/** Milliseconds. Cloudflare allows 30 seconds after the response, and saving needs a moment. */
const TIME = 25_000;
/** Then what there is gets its voice. */
const DECIDE_BY = 18_000;
/** The replies she may mention, the best first. Never the guess about the moment. */
const MENTIONED = /** @type {const} */ (['closing', 'act-1']);

/**
 * Makes the opening of the next episode. It never throws: without it the story simply starts.
 * @param {WorkerEnv} env @param {import('@cloudflare/workers-types').ExecutionContext} context @param {Heard} finished
 */
export async function makeOpening(env, context, finished) {
  const { listener, book } = finished;
  try {
    const found = await findEpisode(env, book, finished.episode);
    const next = found && (await nextEpisode(env, listener, found.book, finished.episode));
    if (!found || !next) return;
    const { name, replies } = await rememberedOf(env, finished);
    if (!name && !replies.length) return;

    const signal = AbortSignal.timeout(TIME);
    const time = { signal, decideBy: AbortSignal.any([signal, AbortSignal.timeout(DECIDE_BY)]) };
    const sarvam = sarvamFor(env, context);
    const opening = { listener, book, episode: next };
    try {
      const [hello, mention] = await Promise.all([voiced(sarvam, greeting(name), signal), mentionOne(sarvam, found, replies, time)]);
      // Being called "child" is nothing personal by itself.
      if (!name && !mention) return;
      await saveOpening(env, opening, finished, [hello, ...(mention?.lines ?? [])], mention?.question ?? null);
    } catch (error) {
      if (!(error instanceof SarvamError)) throw error;
      await replaceOpening(env, opening, 'failed', []);
    }
  } catch (error) {
    // Its message may hold what somebody said.
    console.error(`An opening broke: ${error instanceof Error ? error.name : 'unknown'}`);
  }
}

/** The first episode after this one that they haven't started, or else the first of all. @param {WorkerEnv} env @param {string} listener @param {import('./episodes.js').BookFile} book @param {number} finished */
async function nextEpisode(env, listener, book, finished) {
  const { results } = await env.DB.prepare('SELECT episode FROM progress WHERE listener = ? AND book = ?').bind(listener, book.book).all();
  const started = new Set(results.map(({ episode }) => episode));
  const left = book.episodes.map(({ episode }) => episode).filter((episode) => !started.has(episode));
  return left.find((episode) => episode > finished) ?? left[0] ?? null;
}

/** Their name, and the replies in the finished episode that weren't mentioned yet, the best first. @param {WorkerEnv} env @param {Heard} finished */
async function rememberedOf(env, { listener, book, episode }) {
  const name = /** @type {string | null} */ (await env.DB.prepare('SELECT name FROM listeners WHERE code = ?').bind(listener).first('name'));
  const { results } = await env.DB.prepare('SELECT question, words FROM replies WHERE listener = ? AND book = ? AND episode = ? AND mentioned = 0').bind(listener, book, episode).all();
  const all = /** @type {{ question: string, words: string }[]} */ (results);
  return { name, replies: MENTIONED.flatMap((which) => all.filter(({ question }) => question === which)) };
}

/**
 * What she says about the first reply that is fit for it. Null when none is, or when nothing good was
 * written about it: then she only greets them.
 * @param {import('../shared/sarvam.js').Sarvam} sarvam @param {NonNullable<Awaited<ReturnType<typeof findEpisode>>>} found
 * @param {{ question: string, words: string }[]} replies @param {{ signal: AbortSignal, decideBy: AbortSignal }} time
 */
async function mentionOne(sarvam, found, replies, time) {
  const { woman } = found.book;
  const lines = spokenLines(found.episode);
  try {
    for (const { question, words } of replies) {
      const herQuestion = lines.find((line) => asks(line) === question);
      if (!herQuestion || !(await isFitToMention(sarvam, { reply: words, herQuestion: herQuestion.kn, woman: woman.kn }, time.decideBy))) continue;
      const { told } = /** @type {NonNullable<ReturnType<typeof partAt>>} */ (partAt(found.episode, await found.answers(), herQuestion.id));
      const said = await writeAnswer(sarvam, mentionOf({ woman, herQuestion, reply: words, told }), { question: words, previous: null, graphic: false }, time);
      return said && { question, lines: said };
    }
  } catch (error) {
    if (!(error instanceof SarvamError) || error.kind === 'no-credits') throw error;
  }
  return null;
}

/** @param {WorkerEnv} env @param {Heard} opening @param {Heard} finished @param {VoicedLine[]} lines @param {string | null} mentioned Which reply it speaks of. */
async function saveOpening(env, opening, finished, lines, mentioned) {
  // The listener's code must never be in a file's name.
  const folder = `openings/${crypto.randomUUID()}`;
  const saved = lines.map(({ line, seconds }, i) => ({ line, seconds, clip: `${folder}/${i + 1}.mp3` }));
  await Promise.all(lines.map(({ mp3 }, i) => env.FILES.put(saved[i].clip, bytesOf(mp3), { httpMetadata: { contentType: 'audio/mpeg' } })));
  const used = env.DB.prepare(
    `UPDATE replies SET mentioned = 1 WHERE listener = ?1 AND book = ?2 AND episode = ?3 AND question = ?4
       AND EXISTS (SELECT 1 FROM openings WHERE listener = ?1 AND book = ?2 AND episode = ?5)`,
  ).bind(finished.listener, finished.book, finished.episode, mentioned, opening.episode);
  await replaceOpening(env, opening, 'ready', saved, mentioned ? [used] : []);
}

/**
 * Saves it in place of any other opening of the book that wasn't played: that one speaks of an episode
 * they finished earlier. If they started the episode meanwhile, it is too late, and nothing is kept.
 * @param {WorkerEnv} env @param {Heard} opening @param {'ready' | 'failed'} status @param {SavedLine[]} lines @param {import('@cloudflare/workers-types').D1PreparedStatement[]} [also]
 */
async function replaceOpening(env, { listener, book, episode }, status, lines, also = []) {
  const [old, made] = await env.DB.batch([
    env.DB.prepare('DELETE FROM openings WHERE listener = ? AND book = ? RETURNING lines').bind(listener, book),
    env.DB.prepare(
      `INSERT INTO openings (listener, book, episode, status, lines) SELECT ?1, ?2, ?3, ?4, ?5
       WHERE NOT EXISTS (SELECT 1 FROM progress WHERE listener = ?1 AND book = ?2 AND episode = ?3)`,
    ).bind(listener, book, episode, status, JSON.stringify(lines)),
    ...also,
  ]);
  await deleteClips(env, [.../** @type {{ lines: string }[]} */ (old.results), ...(made.meta.changes ? [] : [{ lines: JSON.stringify(lines) }])]);
}

/** Once an episode is started its opening is never played again, so nothing of it is kept. @param {WorkerEnv} env @param {Heard} started */
export async function forgetOpening(env, { listener, book, episode }) {
  const { results } = await env.DB.prepare('DELETE FROM openings WHERE listener = ? AND book = ? AND episode = ? RETURNING lines').bind(listener, book, episode).all();
  await deleteClips(env, results);
}

/** @param {WorkerEnv} env @param {Record<string, unknown>[]} openings */
async function deleteClips(env, openings) {
  const clips = openings.flatMap(({ lines }) => /** @type {SavedLine[]} */ (JSON.parse(String(lines))).map(({ clip }) => clip));
  if (clips.length) await env.FILES.delete(clips);
}

/**
 * The opening of an episode with its sound, if it is ready and the episode was never started.
 * @param {WorkerEnv} env @param {Heard} wanted @returns {Promise<VoicedLine[] | null>}
 */
export async function readOpening(env, { listener, book, episode }) {
  const row = await env.DB.prepare(
    `SELECT lines FROM openings o WHERE listener = ?1 AND book = ?2 AND episode = ?3 AND status = 'ready'
       AND NOT EXISTS (SELECT 1 FROM progress p WHERE p.listener = o.listener AND p.book = o.book AND p.episode = o.episode)`,
  )
    .bind(listener, book, episode)
    .first('lines');
  if (!row) return null;
  const lines = /** @type {SavedLine[]} */ (JSON.parse(String(row)));
  const voicedLines = await Promise.all(
    lines.map(async ({ line, clip, seconds }) => {
      const sound = await env.FILES.get(clip);
      return sound && { line, seconds, mp3: base64Of(new Uint8Array(await sound.arrayBuffer())) };
    }),
  );
  return voicedLines.every((line) => line !== null) ? voicedLines : null;
}

/** @param {Uint8Array} bytes */
function base64Of(bytes) {
  let text = '';
  // As many at a time as a function takes.
  for (let at = 0; at < bytes.length; at += 8192) text += String.fromCharCode(...bytes.subarray(at, at + 8192));
  return btoa(text);
}
