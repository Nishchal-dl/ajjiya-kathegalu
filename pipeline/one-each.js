// Asks Sarvam 105B for one line about each of many things, and makes sure that every one of them came.
// Whatever a reply left out is asked for again, by itself and in smaller parts.
import { paidRun } from './paid.js';
import { linesJob } from './plain-lines.js';

/**
 * @template {{ id: string }} Item @template {{ id: string }} Line
 * @param {import('./run.js').Context} context
 * @param {object} work
 * @param {string} work.step
 * @param {import('./books.js').Book} work.book
 * @param {number} work.episode
 * @param {string} work.name Names the saved results.
 * @param {string} work.doing
 * @param {Item[]} work.items
 * @param {number[]} work.sizes How many to ask about at once, each time round.
 * @param {(item: Item) => unknown} [work.groupOf] Items of different groups are never asked about together.
 * @param {(some: Item[]) => import('./plain-lines.js').Request<Line>} work.request
 * @returns {Promise<{ lines: Map<string, Line>, missing: Item[] }>} `missing` never came, however often they were asked for.
 */
export async function oneForEach(context, { step, book, episode, name, doing, items, sizes, groupOf = () => 0, request }) {
  /** @type {Map<string, Line>} */
  const lines = new Map();
  const missing = () => items.filter((item) => !lines.has(item.id));
  for (const [round, size] of sizes.entries()) {
    const left = missing();
    if (!left.length) break;
    const groups = [...new Set(left.map(groupOf))].map((group) => left.filter((item) => groupOf(item) === group));
    const parts = groups.flatMap((group) => Array.from({ length: Math.ceil(group.length / size) }, (_, i) => group.slice(i * size, (i + 1) * size)));
    const jobs = parts.map((some, i) =>
      linesJob(`${name}-${round + 1}-${String(i + 1).padStart(3, '0')}`, {
        ...request(some),
        missing(found) {
          const there = new Set(found.map((line) => line.id));
          return some.filter((item) => !there.has(item.id)).map((item) => `${item.id} has no line`);
        },
      }),
    );
    const replies = await paidRun(context, { step, book, episode, doing: round ? `Ask again for ${left.length} that did not come` : doing, jobs });
    for (const job of jobs) for (const line of /** @type {Line[]} */ (replies.get(job.key).lines)) if (!lines.has(line.id)) lines.set(line.id, line);
  }
  return { lines, missing: missing() };
}
