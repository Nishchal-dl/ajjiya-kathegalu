// The first review: a person reads the script one act at a time, rewords it, and approves each act. It is
// done only when, besides that, every line has been checked as it now stands and none waits for a
// decision. So a step that needs a complete first review, such as recording, needs `script`.
import { checksOf, firstReview } from '../checks.js';
import { readChoices } from '../choices.js';
import { inMinutes, reviewTime } from '../review-time.js';
import { openReview } from '../review/server.js';
import { editsIn, openScript, readChanges } from '../script.js';

/** @type {import('../steps.js').Step} */
export default {
  name: 'script',
  needs: ['load-draft'],
  forEpisode: true,
  summary: 'Open the review page, where you read the script, reword it and approve each act',
  options: {},

  run: (context, book, episode) => openReview(context, `script/${book.name}/${episode}`),

  async status(book) {
    const { episodes } = await readChoices(book);
    if (!episodes.length) return { state: 'to do' };
    return Promise.all(
      episodes.map(async ({ episode }) => {
        const view = await openScript(book, episode);
        if (!view || !view.parts.some((p) => p.isWritten)) return { episode, state: /** @type {const} */ ('to do') };
        const checks = await checksOf(book, episode, view);
        const { isComplete, acts } = firstReview(view, checks);
        if (acts.length) return { episode, state: /** @type {const} */ ('waiting'), note: `approve act${acts.length === 1 ? '' : 's'} ${acts.join(', ')}` };
        if (checks.waiting.length) return { episode, state: /** @type {const} */ ('waiting'), note: `every act is approved, but settle has ${checks.waiting.length} line${checks.waiting.length === 1 ? '' : 's'} to decide on` };
        if (!isComplete) return { episode, state: /** @type {const} */ ('to do'), note: 'every act is approved, but score has not checked every line as it is now' };
        const [{ total }, { lines, reworded }] = [await reviewTime(book, episode), editsIn(view, await readChanges(book, episode))];
        return { episode, state: /** @type {const} */ ('done'), note: `${lines} lines, ${reworded} reworded, reviewed in ${inMinutes(total)}` };
      }),
    );
  },
};
