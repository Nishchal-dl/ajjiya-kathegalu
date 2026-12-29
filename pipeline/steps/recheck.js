// The recheck: Claude compares each flagged line with the book and fixes only those that are wrong. One
// command prepares the lines and the other loads the answer. A line that Claude changed has no score
// any more, so nobody can rely on it before `score` has checked it again.
import { readFile } from 'node:fs/promises';
import { finishWork, loadWork, prepareWork, stateOf } from '../claude-work.js';
import { checksOf, keepRecheck } from '../checks.js';
import { Refusal } from '../files.js';
import { recheckWork, withFixes } from '../recheck.js';
import { openScript, saveLine } from '../script.js';
import { passagesOf } from '../sources.js';
import { eachChecked } from './score.js';

/** @typedef {import('../books.js').Book} Book */
/** @typedef {import('../script.js').OpenScript} OpenScript */

const NOTHING = 'Claude has nothing to recheck: it has seen every flagged line that you have not changed, passed or approved.';

/** @type {import('../steps.js').Step} */
export const prepareRecheck = {
  name: 'prepare-recheck',
  needs: ['score'],
  forEpisode: true,
  summary: 'Prepare the flagged lines and their passages for Claude to compare',
  options: {},

  async run(context, book, number) {
    const { flagged, work } = await openWork(book, /** @type {number} */ (number));
    if (!work) return context.print(NOTHING);
    await prepareWork(context, book, work);
    context.print(`It covers ${lines(flagged.length)}.`);
  },

  status: (book) =>
    eachChecked(book, async (episode, checks, view) => {
      if (!checks.isChecked) return { episode, state: 'to do' };
      if (!checks.forClaude.length) return { episode, state: 'done' };
      const { isPrepared } = await stateOf(book, recheckWork(book, episode, view, checks.forClaude));
      return isPrepared ? { episode, state: 'done', note: `${lines(checks.forClaude.length)} ready for Claude` } : { episode, state: 'to do', note: `${lines(checks.forClaude.length)} to compare with the page` };
    }),
};

/** @type {import('../steps.js').Step} */
export const loadRecheck = {
  name: 'load-recheck',
  needs: ['score'],
  forEpisode: true,
  summary: 'Check what Claude said about the flagged lines, and load its fixes',
  options: {},

  async run({ print }, book, number) {
    const episode = /** @type {number} */ (number);
    const { view, work } = await openWork(book, episode);
    if (!work) return print(NOTHING);
    const judged = await loadWork(book, work);
    const { cite, isOnItsPage } = await passagesOf(book);
    const strays = judged.flatMap((j) => j.now?.sentences ?? []).filter((id) => !isOnItsPage(cite(id)));
    if (strays.length) throw new Refusal(`Nothing was loaded. The words of these are not on the page they name: ${strays.join(', ')}.`);

    const answer = await readFile((await stateOf(book, work)).answer, 'utf8');
    await keepRecheck(book, episode, {
      answer,
      lines: judged.map(({ flagged: { line: { id, type, kn, sentences } }, verdict, why, now }) => ({ line: id, verdict, why, was: { type, kn, sentences }, now })),
    });
    const fixes = judged.filter((j) => j.now);
    let { script } = view;
    for (const fix of fixes) {
      const after = withFixes(script, [fix]);
      await saveLine(book, episode, { ...view, script }, after, fix.flagged.line.id, 'claude');
      script = after;
    }
    await finishWork(book, work);

    const of = (/** @type {string} */ verdict) => judged.filter((j) => j.verdict === verdict).length;
    print(`Claude kept ${of('keep')} of ${lines(judged.length)}, fixed ${of('fix')}, and is unsure about ${of('unsure')}.`);
    if (fixes.length) print(`What it fixed has not been checked yet. Run: node pipeline score ${book.name} ${episode}`);
    else print(`Next, decide on them: node pipeline settle ${book.name} ${episode}`);
  },

  status: (book) =>
    eachChecked(book, async (episode, checks, view) => {
      if (!checks.isChecked) return { episode, state: 'to do' };
      if (!checks.forClaude.length) return { episode, state: 'done', note: checks.counts.flagged ? `${checks.counts.fixedByClaude} of ${checks.counts.flagged} flagged lines fixed` : 'nothing was flagged' };
      const { isPrepared, isAnswered, answer } = await stateOf(book, recheckWork(book, episode, view, checks.forClaude));
      return { episode, state: 'to do', ...(isPrepared ? { note: isAnswered ? `Claude has written ${answer}` : `Claude Code must first write ${answer}` } : {}) };
    }),
};

/** What Claude has not judged yet. `work` is null when there is nothing. @param {Book} book @param {number} episode */
async function openWork(book, episode) {
  const view = /** @type {OpenScript} */ (await openScript(book, episode));
  const { forClaude } = await checksOf(book, episode, view);
  return { view, flagged: forClaude, work: forClaude.length ? recheckWork(book, episode, view, forClaude) : null };
}

/** @param {number} n */
const lines = (n) => `${n} line${n === 1 ? '' : 's'}`;
