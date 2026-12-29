// A person decides on every line still flagged, and on every dramatised line, on the review page.
import { checksOf } from '../checks.js';
import { Refusal } from '../files.js';
import { openReview } from '../review/server.js';
import { openScript } from '../script.js';
import { eachChecked } from './score.js';

/** @type {import('../steps.js').Step} */
export default {
  name: 'settle',
  // Not `score`: a person who has just rewritten a line must be able to go on with the others.
  needs: ['load-draft'],
  forEpisode: true,
  summary: 'Open the review page, where you rewrite, cut or pass each flagged or dramatised line',
  options: {},

  async run(context, book, number) {
    const episode = /** @type {number} */ (number);
    const view = /** @type {import('../script.js').OpenScript} */ (await openScript(book, episode));
    if (!(await checksOf(book, episode, view)).isScored) throw new Refusal(`No line of episode ${episode} has been checked yet. Run: node pipeline score ${book.name} ${episode}`);
    await openReview(context, `settle/${book.name}/${episode}`);
  },

  status: (book) =>
    eachChecked(book, (episode, { waiting, isChecked, counts }) => {
      if (waiting.length) return { episode, state: 'waiting', note: `${waiting.length} line${waiting.length === 1 ? '' : 's'} to decide on` };
      if (!isChecked) return { episode, state: 'to do' };
      return { episode, state: 'done', note: `${counts.flagged} flagged at first, ${counts.fixedByClaude} fixed by Claude, ${counts.changedByPerson} changed and ${counts.passedByPerson} passed by you` };
    }),
};
