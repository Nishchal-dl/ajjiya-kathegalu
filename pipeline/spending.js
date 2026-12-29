// `books/spending.jsonl`: every request that can cost money, and the limits it is checked against.
//
// Each request has two lines with the same `id`: `started`, counted at the most it can cost, then
// `finished` with what it did cost. A command that dies in between leaves its request counted in full.
// Requests with the same `once` are charged only once between them, so only the dearest counts.
import { randomUUID } from 'node:crypto';
import { appendFileSync, closeSync, mkdirSync, openSync, readFileSync, unlinkSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { round } from '../shared/prices.js';
import { Refusal } from './files.js';

/** In rupees. ₹200 more of the ₹1,000 is kept for live use and testing. */
export const LIMITS = { episode: 60, pipeline: 700 };
/** The whole budget. */
export const TOTAL = 1000;

/**
 * @typedef {object} Entry
 * @property {string} id
 * @property {string} [once]
 * @property {'started' | 'finished'} state
 * @property {string} at
 * @property {string} step
 * @property {string} book
 * @property {number | null} episode
 * @property {import('../shared/prices.js').Service} service
 * @property {import('../shared/prices.js').Usage} usage
 * @property {number} rupees
 * @property {string} [result]
 * @property {'yes' | 'no' | 'maybe'} [charged]
 * @property {number} [ms]
 */
/** @typedef {{ step: string, book: string, episode: number | null }} For */

export class LimitReached extends Refusal {}

/** @param {string} root */
export function spendingLog(root) {
  const path = join(root, 'books', 'spending.jsonl');
  const lock = `${path}.lock`;

  /** @returns {Entry[]} */
  function read() {
    let text = '';
    try {
      text = readFileSync(path, 'utf8');
    } catch (error) {
      if (/** @type {NodeJS.ErrnoException} */ (error).code !== 'ENOENT') throw error;
    }
    return text.split('\n').flatMap((line, i) => {
      if (!line.trim()) return [];
      try {
        return [JSON.parse(line)];
      } catch {
        throw new Refusal(`Line ${i + 1} of ${path} can't be read, so spending can't be counted. Correct or remove that line.`);
      }
    });
  }

  /**
   * Runs `work` while no other command can. It is over in one go, so the lock is held for milliseconds.
   * @template T @param {() => T} work @returns {Promise<T>}
   */
  async function alone(work) {
    mkdirSync(dirname(path), { recursive: true });
    const giveUp = Date.now() + 10_000;
    for (;;) {
      try {
        closeSync(openSync(lock, 'wx'));
        break;
      } catch (error) {
        const { code } = /** @type {NodeJS.ErrnoException} */ (error);
        if (!['EEXIST', 'EPERM', 'EBUSY', 'EACCES'].includes(code ?? '')) throw error;
        if (Date.now() > giveUp) throw new Refusal(`${lock} is in the way. If no other pipeline command is running, delete it and try again.`);
        await sleep(5 + Math.random() * 20);
      }
    }
    try {
      return work();
    } finally {
      unlinkSync(lock);
    }
  }

  /** @param {Entry} entry */
  const append = (entry) => appendFileSync(path, JSON.stringify(entry) + '\n', { flush: true });

  return {
    /** Rupees spent so far. @param {{ book?: string, episode?: number }} [only] */
    total: (only) => totalOf(read(), only),

    /**
     * Counts a request before it is sent, or throws if it would cross a limit. Nothing can be spent
     * between the check and the count, whatever other commands are running.
     * @param {For} work @param {import('../shared/sarvam.js').PaidRequest} request @returns {Promise<Entry>}
     */
    start: (work, { service, usage, rupees, once }) =>
      alone(() => {
        const entries = read();
        /** @type {Entry} */
        const entry = { id: randomUUID(), once, state: 'started', at: new Date().toISOString(), ...work, service, usage, rupees };
        const after = [...entries, entry];
        const { book, episode } = work;
        if (episode !== null && totalOf(after, { book, episode }) > LIMITS.episode) {
          throw new LimitReached(
            `Stopped before a request that could cross the limit of ₹${LIMITS.episode} for an episode: ${book} ${episode} has used ₹${totalOf(entries, { book, episode }).toFixed(2)}.`,
          );
        }
        if (totalOf(after) > LIMITS.pipeline) {
          throw new LimitReached(
            `Stopped before a request that could cross the pipeline's limit of ₹${LIMITS.pipeline}: it has used ₹${totalOf(entries).toFixed(2)}.`,
          );
        }
        append(entry);
        return entry;
      }),

    /** @param {Entry} started @param {import('../shared/sarvam.js').PaidResult} result */
    finish: (started, { result, charged, usage, rupees, ms }) =>
      alone(() => append({ ...started, state: 'finished', at: new Date().toISOString(), usage, rupees, result, charged, ms })),
  };
}

/** @param {Entry[]} entries @param {{ book?: string, episode?: number }} [only] */
function totalOf(entries, { book, episode } = {}) {
  /** @type {Map<string, Entry>} */
  const requests = new Map();
  for (const entry of entries) {
    if ((book === undefined || entry.book === book) && (episode === undefined || entry.episode === episode)) requests.set(entry.id, entry);
  }
  /** @type {Map<string, number>} */
  const charges = new Map();
  for (const { id, once = id, rupees } of requests.values()) charges.set(once, Math.max(rupees, charges.get(once) ?? 0));
  return round([...charges.values()].reduce((sum, rupees) => sum + rupees, 0));
}
