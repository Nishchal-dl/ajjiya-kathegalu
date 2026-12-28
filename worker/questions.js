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

const Question = v.pipe(
  v.strictObject({
    book: bookName,
    episode: v.pipe(v.string(), v.regex(/^\d{1,3}$/), v.transform(Number), episodeNumber),
    /** The listener's place: the furthest line heard. */
    line: permanentId,
    seconds: SpokenSeconds,
    recording: Recording,
    /** What the listener asked just before, and what she said. Only the phone keeps it. */
    previousQuestion: words(LONGEST_PREVIOUS.question),
    previousAnswer: words(LONGEST_PREVIOUS.answer),
  }),
  v.check((form) => !form.previousQuestion === !form.previousAnswer, 'one needs the other'),
);

/** @param {Request} request @param {WorkerEnv} env @param {import('@cloudflare/workers-types').ExecutionContext} context */
export async function askQuestion(request, env, context) {
  const taken = await formOf(request, Question);
  if ('refusal' in taken) return taken.refusal;
  const { book, episode, line, seconds, recording, previousQuestion, previousAnswer } = taken.form;
  if (!(await isGenuine(recording))) return new Response(null, { status: 415 });
  const found = await findEpisode(env, book, episode);
  if (!found) return new Response(null, { status: 404 });
  // Checked before anything is paid for. The phone may still have an older version of the episode.
  if (!spokenLines(found.episode).some(({ id }) => id === line)) return new Response(null, { status: 409 });

  return answerLive(request, env, context, async (sarvam, time) => {
    const [question, answers] = await Promise.all([hear(sarvam, recording, seconds, time.signal), found.answers()]);
    if (!question) return { recording: 'not-heard' };
    const { told, later } = /** @type {NonNullable<ReturnType<typeof partAt>>} */ (partAt(found.episode, answers, line));
    const previous = previousQuestion && previousAnswer ? { question: previousQuestion, answer: previousAnswer } : null;
    const { sort, graphic } = await sortQuestion(sarvam, { question, previous, woman: found.book.woman.kn, told, later }, time.signal);
    if (sort === 'not-heard') return { recording: sort };
    if (sort !== 'answerable' && sort !== 'about-ajji' && sort !== 'not-sure') return { recording: sort, asked: question };

    // From here on nothing gets `later`.
    const source = sort === 'about-ajji' ? fromHerProfile : sort === 'answerable' && told.sentences.length ? fromTheBook(found.book.woman, found.episode, told) : null;
    const lines = source && (await writeAnswer(sarvam, source, { question, previous, graphic }, time));
    return lines ? { lines, asked: question } : { recording: graphic ? 'wont-say' : 'not-sure', asked: question };
  });
}
