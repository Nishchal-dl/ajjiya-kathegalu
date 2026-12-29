// `POST /api/question`: a listener's recorded question in, and what Ajji says back.
import * as v from 'valibot';
import { LONGEST_PREVIOUS } from '../shared/live.js';
import { bookName, episodeNumber, permanentId, spokenLines } from '../shared/published.js';
import { writeAnswer } from './answers.js';
import { findEpisode, partAt } from './episodes.js';
import { fromHerProfile } from './from-her-profile.js';
import { fromTheBook } from './from-the-book.js';
import { Recording, SpokenSeconds, answerLive, formOf, hear, isGenuine } from './live.js';
import { sortQuestion } from './sorting.js';

/** @param {number} longest */
const words = (longest) => v.optional(v.pipe(v.string(), v.maxLength(longest), v.regex(/\S/)));

/** What comes with anything a listener says during an episode. */
export const speechFields = {
  book: bookName,
  episode: v.pipe(v.string(), v.regex(/^\d{1,3}$/), v.transform(Number), episodeNumber),
  /** The listener's place: the furthest line heard. */
  line: permanentId,
  /** The scene it is in, for when the episode has changed since the phone fetched it. */
  scene: v.optional(permanentId),
  seconds: SpokenSeconds,
  recording: Recording,
  /** What the listener asked just before, and what she said. Only the phone keeps it. */
  previousQuestion: words(LONGEST_PREVIOUS.question),
  previousAnswer: words(LONGEST_PREVIOUS.answer),
};
const Question = v.pipe(
  v.strictObject(speechFields),
  v.check((form) => !form.previousQuestion === !form.previousAnswer, 'one needs the other'),
);
/** @typedef {v.InferOutput<typeof Question>} Speech */
/** @typedef {NonNullable<Awaited<ReturnType<typeof findEpisode>>>} Found */

/** @param {Speech} speech @returns {import('./answers.js').Exchange | null} */
export const previousOf = ({ previousQuestion, previousAnswer }) => (previousQuestion && previousAnswer ? { question: previousQuestion, answer: previousAnswer } : null);

/**
 * The request's form and the episode it is about, or the refusal to send. All of it is checked before
 * anything is paid for.
 * @template {v.GenericSchema<any, Speech>} S
 * @param {Request} request @param {WorkerEnv} env @param {S} shape @returns {Promise<{ form: v.InferOutput<S>, found: Found } | { refusal: Response }>}
 */
export async function takeSpeech(request, env, shape) {
  const taken = await formOf(request, shape);
  if ('refusal' in taken) return taken;
  const { form } = taken;
  const refuse = (/** @type {number} */ status) => ({ refusal: new Response(null, { status }) });
  if (!(await isGenuine(form.recording))) return refuse(415);
  const found = await findEpisode(env, form.book, form.episode);
  if (!found) return refuse(404);
  const place = placeNow(found.episode, form);
  return place ? { form: { ...form, line: place }, found } : refuse(409);
}

/**
 * The listener's place in the episode as it is now. The phone may still have an older version, with a line
 * that is gone. Then only what comes before that line's scene is sure to have been heard. Null when the
 * scene is gone too.
 * @param {import('./episodes.js').EpisodeFile} episode @param {Speech} speech
 */
function placeNow(episode, { line, scene }) {
  const lines = spokenLines(episode);
  if (lines.some(({ id }) => id === line)) return line;
  const first = episode.acts.flatMap((act) => act.scenes).find(({ id }) => id === scene)?.lines[0].id;
  return first ? lines[Math.max(0, lines.findIndex(({ id }) => id === first) - 1)].id : null;
}

/**
 * For somebody who says that they want to die. Nothing is made up on the spot for them: she says a gentle
 * recorded line, and the phone shows the helpline.
 * @type {import('../shared/live.js').Answered}
 */
export const HELP = { recording: 'reaction', replied: true, helpline: true };

/** @param {Request} request @param {WorkerEnv} env @param {import('@cloudflare/workers-types').ExecutionContext} context */
export async function askQuestion(request, env, context) {
  const taken = await takeSpeech(request, env, Question);
  if ('refusal' in taken) return taken.refusal;
  const { form, found } = taken;
  const { line, seconds, recording } = form;

  return answerLive(request, env, context, async (sarvam, time) => {
    const [question, answers] = await Promise.all([hear(sarvam, recording, seconds, time.signal), found.answers()]);
    if (!question) return { recording: 'not-heard' };
    const { told, later, elsewhere } = /** @type {NonNullable<ReturnType<typeof partAt>>} */ (partAt(found.episode, answers, line));
    const heard = { question, previous: previousOf(form) };
    const sorted = await sortQuestion(sarvam, { ...heard, woman: found.book.woman.kn, told, later, elsewhere }, time.signal);
    return sorted.wantsToDie ? HELP : answerTo(sarvam, found, heard, sorted, told, time);
  });
}

/**
 * What she says to a question, once it is known what it is about. Nothing here gets what comes later.
 * @param {import('../shared/sarvam.js').Sarvam} sarvam @param {Found} found @param {import('./answers.js').Heard} heard
 * @param {import('./sorting.js').Sorted} sorted @param {import('./episodes.js').Material} told
 * @param {{ signal: AbortSignal, decideBy: AbortSignal }} time @returns {Promise<import('../shared/live.js').Answered>}
 */
export async function answerTo(sarvam, found, heard, { sort, graphic }, told, time) {
  const { question } = heard;
  if (sort === 'not-heard') return { recording: sort };
  if (sort !== 'answerable' && sort !== 'about-ajji' && sort !== 'not-sure') return { recording: sort, asked: question };

  const source = sort === 'about-ajji' ? fromHerProfile : sort === 'answerable' && told.sentences.length ? fromTheBook(found.book.woman, found.episode, told) : null;
  const lines = source && (await writeAnswer(sarvam, source, { ...heard, graphic }, time));
  return lines ? { lines, asked: question } : { recording: graphic ? 'wont-say' : 'not-sure', asked: question };
}
