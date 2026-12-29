// The script: Claude writes everything Ajji speaks in an episode, once, from the approved plan and the
// book's own sentences. One command prepares the material, for the episode or for one part of it, and the
// other checks the answer and loads it. The program never rewrites a line.
import { readFile } from 'node:fs/promises';
import { readChoices } from '../choices.js';
import { finishWork, loadWork, prepareWork, stateOf } from '../claude-work.js';
import { byPart, draftWork } from '../draft.js';
import { setAside } from '../edits.js';
import { Refusal } from '../files.js';
import { keepDraft, openScript, saveDraft, scriptFile, viewOf, withDraft } from '../script.js';
import { passagesOf } from '../sources.js';

/** @typedef {import('../books.js').Book} Book */
/** @typedef {import('../steps.js').Step} Step */
/** @typedef {import('../steps.js').Status} Status */
/** @typedef {import('../script.js').OpenScript} OpenScript */
/** @typedef {{ only?: string, replace?: boolean }} Asked */

const values = { only: 'Just one part: opening, 2.3 (act 2, scene 3), closing or ending' };
const options = { replace: 'Write afresh what a person has edited or approved too; the old script is kept' };

/** @type {Step} */
export const prepareDraft = {
  name: 'prepare-draft',
  needs: ['plan', 'translate'],
  forEpisode: true,
  summary: "Prepare the approved plan and its sentences for Claude to write an episode's script",
  values,
  options,

  async run(context, book, number) {
    const { view, chosen, kept, work } = await openWork(book, /** @type {number} */ (number), askedIn(context));
    sayKept(context, kept);
    if (!work) return context.print(`Nothing needs drafting: all ${view.parts.length} parts are written.`);
    await prepareWork(context, book, work);
    context.print(`It covers ${chosen.map((p) => p.label).join(', ')}.`);
  },

  status: (book) =>
    eachEpisode(book, async (episode, { chosen, work, view }) => {
      if (!work) return { episode, state: 'done' };
      if ((await stateOf(book, work)).isPrepared) return { episode, state: 'done', note: `${chosen.length} parts are ready for Claude` };
      return toWrite(episode, chosen, view);
    }),
};

/** @type {Step} */
export const loadDraft = {
  name: 'load-draft',
  needs: ['plan', 'translate'],
  forEpisode: true,
  summary: 'Check the script that Claude wrote, and load it',
  values,
  options,

  async run(context, book, number) {
    const { print } = context;
    const episode = /** @type {number} */ (number);
    const { view, chosen, kept, work } = await openWork(book, episode, askedIn(context));
    sayKept(context, kept);
    if (!work) return print(`Nothing is waiting to be loaded: all ${view.parts.length} parts are written.`);
    const { isAnswered, answer } = await stateOf(book, work);
    const text = isAnswered ? await readFile(answer, 'utf8') : '';
    const parts = chosen.map((p) => p.key);
    /** @type {ReturnType<typeof byPart>} */
    let drafted;
    try {
      drafted = byPart(await loadWork(book, work));
      const cited = new Set([...drafted.values()].flatMap((lines) => lines.flatMap((l) => l.sentences)));
      const { cite, isOnItsPage } = await passagesOf(book);
      const strays = [...cited].filter((id) => !isOnItsPage(cite(id)));
      if (strays.length) throw new Refusal(`Nothing was loaded. The words of these are not on the page they name: ${strays.join(', ')}.`);
    } catch (error) {
      // Kept as well: the results document tells what was wrong with first drafts.
      if (isAnswered && error instanceof Refusal) await keepDraft(book, episode, { answer: text, parts, refused: error.message, lines: null });
      throw error;
    }

    const script = withDraft(view, drafted);
    const draft = await keepDraft(book, episode, { answer: text, parts, refused: null, lines: Object.fromEntries(parts.map((key) => [key, script.parts[key].lines])) });
    if (chosen.some((p) => p.isKept)) {
      const folder = await setAside(book, [scriptFile(episode)]);
      print(`The old script is in ${folder}.`);
    }
    await saveDraft(book, episode, script, draft, parts);
    await finishWork(book, work);

    const now = viewOf(book, view.open, script, view.approvals, view.words);
    const lines = now.parts.flatMap((p) => p.lines).length;
    const flagged = new Set(now.notices.filter((n) => n.level === 'decide' && !n.accepted).map((n) => n.line)).size;
    print(`Loaded ${parts.length === now.parts.length ? 'the whole script' : chosen.map((p) => p.label).join(', ')}, as draft ${draft}. The episode now has ${lines} lines, and ${flagged} of them ${flagged === 1 ? 'is' : 'are'} flagged for you.`);
    for (const n of now.notices) if (n.level === 'fault' && !chosen.some((p) => p.key === n.part)) print(`WARNING: ${n.text}`);
  },

  status: (book) =>
    eachEpisode(book, async (episode, { view, chosen, kept, work }) => {
      if (!work) {
        const lines = view.parts.flatMap((p) => p.lines).length;
        return { episode, state: 'done', note: `${lines} lines${kept.length ? `; the plan has changed for ${kept.map((p) => p.label).join(', ')}, which you had edited or approved` : ''}` };
      }
      const { isAnswered, isPrepared, answer } = await stateOf(book, work);
      if (isPrepared) return { episode, state: 'to do', note: isAnswered ? `Claude has written ${answer}` : `Claude Code must first write ${answer}` };
      return toWrite(episode, chosen, view);
    }),
};

/** @param {import('../run.js').Context} context @returns {Asked} */
const askedIn = ({ flags, values }) => ({ only: values.only, replace: flags.replace });

/** @param {import('../run.js').Context} context @param {OpenScript['parts']} kept */
function sayKept({ print }, kept) {
  if (kept.length) print(`Kept ${kept.map((p) => p.label).join(', ')}, because a person has edited or approved lines there. Use --replace to have them written afresh.`);
}

/** @param {number} episode @param {OpenScript['parts']} chosen @param {OpenScript} view @returns {Status} */
function toWrite(episode, chosen, { parts }) {
  const unwritten = chosen.filter((p) => !p.isWritten).length;
  if (unwritten) return { episode, state: 'to do', note: `${unwritten} of ${parts.length} parts are not written` };
  return { episode, state: 'out of date', note: `the plan has changed for ${chosen.map((p) => p.label).join(', ')}` };
}

/** @param {Book} book @param {(episode: number, open: Awaited<ReturnType<typeof openWork>>) => Promise<Status>} statusOf @returns {Promise<Status | Status[]>} */
async function eachEpisode(book, statusOf) {
  const { episodes } = await readChoices(book);
  if (!episodes.length) return { state: 'to do' };
  return Promise.all(
    episodes.map(async ({ episode }) => {
      const view = await openScript(book, episode);
      return view ? statusOf(episode, workOn(book, episode, view, {})) : { episode, state: /** @type {const} */ ('to do') };
    }),
  );
}

/** @param {Book} book @param {number} episode @param {Asked} asked */
async function openWork(book, episode, asked) {
  return workOn(book, episode, /** @type {OpenScript} */ (await openScript(book, episode)), asked);
}

/**
 * What is to be written. Without `only`, that is whatever is missing or was written from another plan.
 * `work` is null when there is nothing. `kept`: parts that would be, but a person has worked on them.
 * @param {Book} book @param {number} episode @param {OpenScript} view @param {Asked} asked
 */
function workOn(book, episode, view, { only, replace }) {
  const named = view.parts.filter((p) => p.label === only || p.key === only);
  if (only && !named.length) throw new Refusal(`There is no part "${only}". This episode has: ${view.parts.map((p) => p.label).join(', ')}.`);
  const wanted = only ? named : view.parts.filter((p) => replace || !p.isWritten || p.isOutdated);
  const chosen = wanted.filter((p) => replace || !p.isKept);
  const work = chosen.length ? draftWork(book, episode, view, chosen, { only: only && named[0].label, replace }) : null;
  return { view, chosen, kept: wanted.filter((p) => !chosen.includes(p)), work };
}
