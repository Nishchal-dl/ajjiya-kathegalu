// Emotion tags. One command prepares the approved script for Claude, and the other loads its few
// suggestions. A person approves each in the second review.
import { finishWork, loadWork, prepareWork, stateOf } from '../claude-work.js';
import { saveMade } from '../made-for-lines.js';
import { openScript } from '../script.js';
import { secondReviewOf } from '../second-review.js';
import { tagsWork } from '../tags.js';
import { eachReviewed, lines } from './second-review.js';

/** @typedef {import('../script.js').OpenScript} OpenScript */

const NOTHING = 'Claude has nothing to suggest: every line has its tag, or none, as it now stands.';

/** @type {import('../steps.js').Step} */
export const prepareTags = {
  name: 'prepare-tags',
  needs: ['script'],
  forEpisode: true,
  summary: 'Prepare the approved script for Claude to suggest emotion tags',
  options: {},

  async run(context, book, number) {
    const episode = /** @type {number} */ (number);
    const view = /** @type {OpenScript} */ (await openScript(book, episode));
    const { tags, untagged } = await secondReviewOf(book, episode, view);
    if (!untagged.length) return context.print(NOTHING);
    await prepareWork(context, book, tagsWork(book, episode, view, tags));
    context.print(`It covers ${lines(untagged.length)}.`);
  },

  status: (book) =>
    eachReviewed(book, async (episode, { tags, untagged }, view) => {
      if (!untagged.length) return { episode, state: 'done' };
      const { isPrepared } = await stateOf(book, tagsWork(book, episode, view, tags));
      return isPrepared ? { episode, state: 'done', note: `${lines(untagged.length)} ready for Claude` } : { episode, state: 'to do' };
    }),
};

/** @type {import('../steps.js').Step} */
export const loadTags = {
  name: 'load-tags',
  needs: ['script'],
  forEpisode: true,
  summary: 'Check the emotion tags that Claude suggested, and load them',
  options: {},

  async run({ print }, book, number) {
    const episode = /** @type {number} */ (number);
    const view = /** @type {OpenScript} */ (await openScript(book, episode));
    const { tags, untagged } = await secondReviewOf(book, episode, view);
    if (!untagged.length) return print(NOTHING);
    const work = tagsWork(book, episode, view, tags);
    const suggested = new Map((await loadWork(book, work)).flatMap((s) => ('tag' in s ? [[s.line.id, s]] : [])));
    /** @param {string} id @returns {import('../second-review.js').TagMade} */
    const madeOf = (id) => ({ tag: suggested.get(id)?.tag ?? null, why: suggested.get(id)?.why ?? null, by: 'claude' });
    await saveMade(book, episode, view, 'tag', new Map(untagged.map(({ line }) => [line.id, madeOf(line.id)])));
    await finishWork(book, work);
    print(`Claude suggests a tag for ${suggested.size} of ${lines(untagged.length)}.`);
    print(`Next, approve them: node pipeline second-review ${book.name} ${episode}`);
  },

  status: (book) =>
    eachReviewed(book, async (episode, { tags, untagged }, view) => {
      if (!untagged.length) return { episode, state: 'done', note: `${tags.filter((t) => t.made?.tag).length} of ${lines(tags.length)}` };
      const { isPrepared, isAnswered, answer } = await stateOf(book, tagsWork(book, episode, view, tags));
      return { episode, state: 'to do', ...(isPrepared ? { note: isAnswered ? `Claude has written ${answer}` : `Claude Code must first write ${answer}` } : {}) };
    }),
};
