// `POST /api/question`: a listener's recorded question in, and what Ajji says back.
import * as v from 'valibot';
import { bookName, episodeNumber, permanentId, spokenLines } from '../shared/published.js';
import { findEpisode, partAt } from './episodes.js';
import { Recording, SpokenSeconds, answerLive, formOf, hear, isGenuine } from './live.js';
import { sortQuestion } from './sorting.js';

const Question = v.strictObject({
  book: bookName,
  episode: v.pipe(v.string(), v.regex(/^\d{1,3}$/), v.transform(Number), episodeNumber),
  /** The listener's place: the furthest line heard. */
  line: permanentId,
  seconds: SpokenSeconds,
  recording: Recording,
});

/** @param {Request} request @param {WorkerEnv} env @param {import('@cloudflare/workers-types').ExecutionContext} context */
export async function askQuestion(request, env, context) {
  const taken = await formOf(request, Question);
  if ('refusal' in taken) return taken.refusal;
  const { book, episode, line, seconds, recording } = taken.form;
  if (!(await isGenuine(recording))) return new Response(null, { status: 415 });
  const found = await findEpisode(env, book, episode);
  if (!found) return new Response(null, { status: 404 });
  // Checked before anything is paid for. The phone may still have an older version of the episode.
  if (!spokenLines(found.episode).some(({ id }) => id === line)) return new Response(null, { status: 409 });

  return answerLive(request, env, context, async (sarvam, signal) => {
    const [question, answers] = await Promise.all([hear(sarvam, recording, seconds, signal), found.answers()]);
    if (!question) return { recording: 'not-heard' };
    const { told, later } = /** @type {NonNullable<ReturnType<typeof partAt>>} */ (partAt(found.episode, answers, line));
    const sort = await sortQuestion(sarvam, { question, woman: found.book.woman.kn, told, later }, signal);
    // Written answers come here, from `told` alone. Until then she says that she isn't sure.
    return { recording: sort === 'answerable' || sort === 'about-ajji' ? 'not-sure' : sort };
  });
}
