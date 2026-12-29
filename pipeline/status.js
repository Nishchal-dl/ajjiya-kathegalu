// `pipeline status`: where a book stands, and what to do next.
import { Refusal } from './files.js';
import { LIMITS, spendingLog } from './spending.js';

/** @typedef {import('./books.js').Book} Book */
/** @typedef {import('./steps.js').Step} Step */
/** @typedef {import('./steps.js').Status} Status */

/** @param {Book} book @param {Step} step @returns {Promise<Status[]>} */
async function statusOf(book, step) {
  const status = await step.status(book);
  return Array.isArray(status) ? status : [status];
}

/** @param {Status[]} statuses @param {number | null | undefined} episode */
const isDone = (statuses, episode) => {
  const that = statuses.filter((s) => s.episode === undefined || episode == null || s.episode === episode);
  return that.length > 0 && that.every((s) => s.state === 'done');
};

/** Refuses unless everything this step needs is done, and says what isn't. @param {Book} book @param {Pick<Step, 'name' | 'needs' | 'namesAll'>} step @param {Step[]} steps @param {number | null} episode */
export async function refuseUnlessReady(book, step, steps, episode) {
  /** @type {string[]} */
  const blockers = [];
  for (const name of step.needs) {
    const needed = /** @type {Step} */ (steps.find((s) => s.name === name));
    const statuses = await statusOf(book, needed);
    if (isDone(statuses, episode)) continue;
    if (episode !== null && statuses.some((s) => s.episode !== undefined) && !statuses.some((s) => s.episode === undefined || s.episode === episode)) {
      throw new Refusal(`${step.name} can't start: there is no episode ${episode} in the list of episodes. Run: node pipeline choose ${book.name}`);
    }
    const { state, note } = statuses.find((s) => s.state !== 'done' && (episode === null || s.episode === undefined || s.episode === episode)) ?? { state: 'to do', note: undefined };
    blockers.push(`${name} is ${inWords(state)}${note ? ` (${note})` : ''}. Run: ${command(needed, book, episode)}`);
    // The others mostly wait for this one, except before publishing, where the owner wants to see all of it.
    if (!step.namesAll) break;
  }
  if (blockers.length === 1) throw new Refusal(`${step.name} can't start: ${blockers[0]}`);
  if (blockers.length) throw new Refusal(`${step.name} can't start. In this order:\n${blockers.map((b) => `  - ${b}`).join('\n')}`);
}

/** @param {(line: string) => void} print @param {Book} book @param {Step[]} steps */
export async function printStatus(print, book, steps) {
  print(`${book.name}: ${book.settings.title.en}`);
  /** @type {Map<string, Status[]>} */
  const all = new Map();
  /** @type {string | undefined} */
  let next;
  for (const step of steps) {
    const statuses = await statusOf(book, step);
    all.set(step.name, statuses);
    for (const { state, note, episode } of statuses) {
      print(`  ${[step.name, episode].filter(Boolean).join(' ').padEnd(20)}${inWords(state)}${note ? `: ${note}` : ''}`);
      const ready = step.needs.every((name) => isDone(all.get(name) ?? [], episode));
      if (state !== 'done' && ready) next ??= command(step, book, episode);
    }
  }
  print(`  Next: ${next ?? 'nothing, everything is done'}`);
}

/** @param {(line: string) => void} print @param {string} root */
export const printSpending = (print, root) => print(`The pipeline has used ₹${spendingLog(root).total().toFixed(2)} of ₹${LIMITS.pipeline}.`);

/** @param {import('./steps.js').State} state */
const inWords = (state) => (state === 'waiting' ? 'waiting for a person' : state);

/** @param {Step} step @param {Book} book @param {number | null} [episode] */
const command = (step, book, episode) => ['node pipeline', step.name, book.name, step.forEpisode ? episode : null].filter(Boolean).join(' ');
