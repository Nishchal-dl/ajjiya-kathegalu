// The first review: a person reads the script one act at a time, rewords it, and approves each act.
import { readChoices } from '../choices.js';
import { inMinutes, reviewTime } from '../review-time.js';
import { openReview } from '../review/server.js';
import { actApproval, editsIn, openScript, readChanges } from '../script.js';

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
        const left = view.open.plan.acts.flatMap(({ id }, i) => (view.approvals.state(actApproval(id), view.approvableAct(i + 1).content) === 'approved' ? [] : [i + 1]));
        if (left.length) return { episode, state: /** @type {const} */ ('waiting'), note: `approve act${left.length === 1 ? '' : 's'} ${left.join(', ')}` };
        const [{ total }, { lines, reworded }] = [await reviewTime(book, episode), editsIn(view, await readChanges(book, episode))];
        return { episode, state: /** @type {const} */ ('done'), note: `${lines} lines, ${reworded} reworded, reviewed in ${inMinutes(total)}` };
      }),
    );
  },
};
