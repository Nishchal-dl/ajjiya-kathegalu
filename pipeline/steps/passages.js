// Claude compares every passage a script cites with the original of its page. One command prepares the
// sentences and says where each page is, and the other loads the answer. It changes no page: a person
// decides on every difference in the second review.
import { finishWork, loadWork, prepareWork, stateOf } from '../claude-work.js';
import { compareWork } from '../compare-pages.js';
import { Refusal } from '../files.js';
import { madeFor, saveMade } from '../made-for-lines.js';
import { openScript } from '../script.js';
import { secondReviewOf } from '../second-review.js';
import { eachReviewed } from './second-review.js';

/** @typedef {import('../books.js').Book} Book */
/** @typedef {import('../second-review.js').SecondReview} SecondReview */

/** @type {import('../steps.js').Step} */
export const preparePassages = {
  name: 'prepare-passages',
  needs: ['script'],
  forEpisode: true,
  summary: 'Prepare the cited passages for Claude to compare with the original of each page',
  options: {},

  async run(context, book, number) {
    const { episode, view, review } = await openWork(book, number);
    if (!review.forClaude.length) return context.print(nothing(review));
    const gone = [...new Set(review.forClaude.filter((p) => !p.isHere).map((p) => p.picture?.file))];
    if (gone.length) throw new Refusal(`The original is not on this laptop. Put it back first: ${gone.map((file) => book.work(/** @type {string} */ (file))).join(', ')}`);
    await prepareWork(context, book, compareWork(book, episode, view, review.forClaude));
    context.print(`It covers ${sentences(review.forClaude.length)}.`);
    const without = review.passages.filter((p) => !p.picture).length;
    if (without) context.print(`${sentences(without)} ${without === 1 ? 'is' : 'are'} on pages without a picture, so there is nothing to compare ${without === 1 ? 'it' : 'them'} with. You confirm ${without === 1 ? 'it' : 'them'} in the second review.`);
  },

  status: (book) =>
    eachReviewed(book, async (episode, review, view) => {
      if (!review.forClaude.length) return { episode, state: 'done', ...(review.passages.every((p) => !p.picture) ? { note: 'the book has no pictures to compare with' } : {}) };
      const { isPrepared } = await stateOf(book, compareWork(book, episode, view, review.forClaude));
      return { episode, state: isPrepared ? 'done' : 'to do', note: `${sentences(review.forClaude.length)} ${isPrepared ? 'ready for Claude' : 'to compare with the page'}` };
    }),
};

/** @type {import('../steps.js').Step} */
export const loadPassages = {
  name: 'load-passages',
  needs: ['script'],
  forEpisode: true,
  summary: 'Check what Claude found when it compared the passages, and load it',
  options: {},

  async run({ print }, book, number) {
    const { episode, view, review } = await openWork(book, number);
    if (!review.forClaude.length) return print(nothing(review));
    const work = compareWork(book, episode, view, review.forClaude);
    const compared = await loadWork(book, work);
    const found = new Map(compared.map(({ sentence, ...comparison }) => [sentence, comparison]));
    const { ready } = await madeFor(book, episode, view, 'passages');
    const lines = view.parts.flatMap((p) => p.lines).filter((l) => l.sentences.some((id) => found.has(id)));
    await saveMade(book, episode, view, 'passages', new Map(lines.map((l) => [l.id, { ...ready.get(l.id), ...Object.fromEntries(l.sentences.flatMap((id) => (found.has(id) ? [[id, found.get(id)]] : []))) }])));
    await finishWork(book, work);

    const of = (/** @type {string[]} */ ...verdicts) => compared.filter((c) => verdicts.includes(c.verdict)).length;
    print(`Of ${sentences(compared.length)}, ${of('same')} match the page, ${of('spelling', 'meaning')} differ (${of('meaning')} in meaning), and Claude is unsure about ${of('unsure')}.`);
    print(`Next, decide on them: node pipeline second-review ${book.name} ${episode}`);
  },

  status: (book) =>
    eachReviewed(book, async (episode, review, view) => {
      if (!review.forClaude.length) return { episode, state: 'done', note: sentences(review.passages.length) };
      const { isPrepared, isAnswered, answer } = await stateOf(book, compareWork(book, episode, view, review.forClaude));
      return { episode, state: 'to do', ...(isPrepared ? { note: isAnswered ? `Claude has written ${answer}` : `Claude Code must first write ${answer}` } : {}) };
    }),
};

/** @param {Book} book @param {number | null} number */
async function openWork(book, number) {
  const episode = /** @type {number} */ (number);
  const view = /** @type {import('../script.js').OpenScript} */ (await openScript(book, episode));
  return { episode, view, review: await secondReviewOf(book, episode, view) };
}

/** @param {SecondReview} review */
const nothing = ({ passages }) =>
  passages.every((p) => !p.picture)
    ? 'Claude has nothing to compare: this book came as text, without pictures of its pages. You confirm its passages in the second review.'
    : 'Claude has nothing to compare: it has seen every cited sentence on its page.';

/** @param {number} n */
const sentences = (n) => `${n} sentence${n === 1 ? '' : 's'}`;
