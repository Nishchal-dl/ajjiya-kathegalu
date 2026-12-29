// `POST /api/reply`: what a listener said after one of Ajji's questions in, and what she says back.
//
// Their exact words are saved as soon as they are known to be a reply, before anything is written, so
// nothing that fails after that loses them. A question asked in place of a reply is answered as any
// other, and never saved.
import * as v from 'valibot';
import { asks, permanentId, spokenLines } from '../shared/published.js';
import { SarvamError } from '../shared/sarvam.js';
import { writeAnswer } from './answers.js';
import { partAt } from './episodes.js';
import { saveReply } from './listeners.js';
import { answerLive, hear } from './live.js';
import { answerTo, previousOf, speechFields, takeSpeech } from './questions.js';
import { reactionTo } from './reactions.js';
import { sortReply } from './sorting.js';

const Reply = v.pipe(
  v.strictObject({
    ...speechFields,
    /** Which of Ajji's questions they reply to: its line. */
    replyTo: permanentId,
  }),
  v.check((form) => !form.previousQuestion === !form.previousAnswer, 'one needs the other'),
);

/** @param {Request} request @param {WorkerEnv} env @param {import('@cloudflare/workers-types').ExecutionContext} context */
export async function takeReply(request, env, context) {
  const taken = await takeSpeech(request, env, Reply);
  if ('refusal' in taken) return taken.refusal;
  const { form, found } = taken;
  const { book, episode, line, replyTo, seconds, recording } = form;
  // It must be a question that she asks in this episode, and that they have heard.
  const lines = spokenLines(found.episode);
  const place = lines.findIndex(({ id }) => id === replyTo);
  const herQuestion = lines[place];
  const which = asks(herQuestion);
  if (!which || place > lines.findIndex(({ id }) => id === line)) return new Response(null, { status: 409 });

  return answerLive(request, env, context, async (sarvam, time, headers) => {
    const [words, answers] = await Promise.all([hear(sarvam, recording, seconds, time.signal), found.answers()]);
    if (!words) return { recording: 'not-heard' };
    const { told, later, elsewhere } = /** @type {NonNullable<ReturnType<typeof partAt>>} */ (partAt(found.episode, answers, line));
    const heard = { question: words, previous: previousOf(form) };
    const { isReply, wantsToDie, painful, sorted } = await sortReply(sarvam, { ...heard, herQuestion: herQuestion.kn, beforeMoment: which === 'before-moment', woman: found.book.woman.kn, told, later, elsewhere }, time.signal);

    if (isReply) await saveReply(request, env, headers, { book, episode, question: which, words });
    // Nothing is made up on the spot for somebody who says this.
    if (wantsToDie) return { recording: 'reaction', replied: true };
    if (!isReply) return answerTo(sarvam, found, heard, sorted, told, time);

    // Not `told`: they may have heard the moment since, and come back to this question.
    const asked = /** @type {NonNullable<ReturnType<typeof partAt>>} */ (partAt(found.episode, answers, replyTo));
    const source = reactionTo({ woman: found.book.woman, herQuestion, reply: words, painful, told: asked.told });
    try {
      const reaction = await writeAnswer(sarvam, source, { question: words, previous: null, graphic: false }, time);
      if (reaction) return { lines: reaction, replied: true };
    } catch (error) {
      // She heard them and their words are saved, so she doesn't ask them to say it again.
      if (!(error instanceof SarvamError) || error.kind === 'no-credits') throw error;
    }
    return { recording: 'reaction', replied: true };
  });
}
