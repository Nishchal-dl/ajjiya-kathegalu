// The second review: a person approves the passages, reading pages, captions and emotion tags on the
// review page. A step that needs a complete second review, such as recording, needs `second-review`.
import { readChoices } from '../choices.js';
import { openReview } from '../review/server.js';
import { openScript } from '../script.js';
import { secondReviewOf } from '../second-review.js';

/** @typedef {import('../steps.js').Status} Status */

/** What each part of it is called. */
const names = { passages: 'passage', pages: 'reading page', captions: 'caption', tags: 'emotion tag' };

/** @type {import('../steps.js').Step} */
export default {
  name: 'second-review',
  needs: ['script'],
  forEpisode: true,
  summary: 'Open the review page, where you approve the passages, reading pages, captions and emotion tags',
  options: {},

  run: (context, book, episode) => openReview(context, `second-review/${book.name}/${episode}`),

  status: (book) =>
    eachReviewed(book, (episode, { steps, isComplete }) => {
      if (isComplete) return { episode, state: 'done' };
      const left = steps.filter((s) => s.person);
      if (!left.length) return { episode, state: 'to do', note: `run ${steps.flatMap((s) => s.first ?? []).join(', ')} first` };
      return { episode, state: 'waiting', note: `approve ${left.map(({ key, person }) => `${person} ${names[key]}${person === 1 ? '' : 's'}`).join(', ')}` };
    }),
};

/** The status of a step that is about each episode's second review. @param {import('../books.js').Book} book @param {(episode: number, review: import('../second-review.js').SecondReview, view: import('../script.js').OpenScript) => Status | Promise<Status>} statusOf @returns {Promise<Status | Status[]>} */
export async function eachReviewed(book, statusOf) {
  const { episodes } = await readChoices(book);
  if (!episodes.length) return { state: 'to do' };
  return Promise.all(
    episodes.map(async ({ episode }) => {
      const view = await openScript(book, episode);
      if (!view?.parts.every((p) => p.isWritten)) return { episode, state: /** @type {const} */ ('to do') };
      return statusOf(episode, await secondReviewOf(book, episode, view), view);
    }),
  );
}

/** @param {number} n */
export const lines = (n) => `${n} line${n === 1 ? '' : 's'}`;
