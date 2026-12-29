// The one way a step spends money. It shows an estimate and waits for a yes, stops before a limit,
// logs every request, and saves each result as it arrives so that a rerun doesn't pay again.
import { existsSync } from 'node:fs';
import { mkdir, open, readdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { cost, priceWarnings, round } from '../shared/prices.js';
import { createSarvam, SARVAM_ADDRESS } from '../shared/sarvam.js';
import { readJson, Refusal, writeJson } from './files.js';
import { LIMITS, spendingLog } from './spending.js';

/** @typedef {import('../shared/prices.js').Service} Service */
/** @typedef {import('../shared/prices.js').Usage} Usage */
/**
 * One piece of work whose result is saved whole. It may make several requests.
 * @typedef {object} Job
 * @property {string} key Names its saved result. Put a fingerprint of the input in it, so that changed input is new work.
 * @property {[Service, Usage][]} estimate The most each of its requests can use: see `usageOf` in `shared/sarvam.js`.
 * @property {(tools: { sarvam: import('../shared/sarvam.js').Sarvam, notes: Notes }) => Promise<unknown>} run
 */
/**
 * Something a job must remember if it is cut short, such as the ID of work Sarvam has started.
 * The notes go when the job's result is saved.
 * @typedef {{ value: any, save(value: unknown): Promise<void>, drop(): Promise<void> }} Notes
 */
/** @typedef {Awaited<ReturnType<typeof openSaved>>} Saved */

/**
 * Runs the jobs that have no saved result yet, a few at a time, and returns every job's result by key.
 * If one fails, those under way are finished and saved, and then its error is thrown.
 * @param {import('./run.js').Context} context
 * @param {object} work
 * @param {string} work.step
 * @param {import('./books.js').Book} work.book
 * @param {number | null} [work.episode]
 * @param {string} work.doing Shown with the estimate, such as "Read 47 pages".
 * @param {Job[] | ((saved: Saved) => Promise<Job[]>)} work.jobs
 * @param {number} [work.together]
 * @returns {Promise<Map<string, any>>}
 */
export async function paidRun(context, { step, book, episode = null, doing, jobs, together = 3 }) {
  const { print, ask, clock, env, flags, root } = context;
  const folder = savedFolder(book, step, episode);
  const release = await holdAlone(folder, `${step} ${book.name}`);
  try {
    const saved = await openSaved(folder);
    const all = typeof jobs === 'function' ? await jobs(saved) : jobs;
    const left = all.filter((job) => !saved.results.has(job.key));
    const spending = spendingLog(root);

    if (left.length) {
      const requests = left.flatMap((job) => job.estimate);
      const estimate = round(requests.reduce((sum, [service, usage]) => sum + cost(service, usage), 0));
      const key = env.SARVAM_API_KEY;
      if (!key) throw new Refusal(`SARVAM_API_KEY is not set. Put SARVAM_API_KEY=… in ${join(root, '.env')}, which git ignores.`);

      if (estimate > 0) {
        print(`${doing}: about ₹${estimate.toFixed(2)}, without tax.`);
        if (all.length > left.length) print(`${all.length - left.length} of ${all.length} parts are already saved and cost nothing.`);
        for (const warning of priceWarnings(requests.map(([service]) => service), clock.now())) print(`WARNING: ${warning}`);
        const soFar = { pipeline: spending.total(), episode: episode === null ? 0 : spending.total({ book: book.name, episode }) };
        if (episode !== null) print(`This episode has used ₹${soFar.episode.toFixed(2)} of ₹${LIMITS.episode}.`);
        print(`The pipeline has used ₹${soFar.pipeline.toFixed(2)} of ₹${LIMITS.pipeline}.`);
        if (soFar.pipeline + estimate > LIMITS.pipeline || (episode !== null && soFar.episode + estimate > LIMITS.episode)) {
          print('WARNING: that may cross a limit, so this would stop before it is finished.');
        }
        if (!flags.yes && !saysYes(await ask('Type "yes" to spend this: '))) throw new Refusal('Nothing was sent and nothing was spent.');
      }

      const sarvam = createSarvam({
        ...context.sarvam,
        key,
        address: env.SARVAM_ADDRESS || SARVAM_ADDRESS,
        clock,
        meter: {
          before: (request) => spending.start({ step, book: book.name, episode }, request),
          after: (result) => spending.finish(/** @type {import('./spending.js').Entry} */ (result.ticket), result),
        },
      });

      const waiting = [...left];
      let done = 0;
      /** @type {unknown[]} */
      const failures = [];
      await Promise.all(
        Array.from({ length: together }, async () => {
          for (let job; !failures.length && (job = waiting.shift()); ) {
            try {
              await saved.save(job.key, await job.run({ sarvam, notes: saved.notes(job.key) }));
              if (left.length > 1) print(`  saved ${job.key} (${++done} of ${left.length})`);
            } catch (error) {
              failures.push(error);
            }
          }
        }),
      );
      if (failures.length) throw failures[0];
    }
    return new Map(all.map((job) => [job.key, saved.results.get(job.key)]));
  } finally {
    await release();
  }
}

/** Only the whole word counts. @param {string} answer */
export const saysYes = (answer) => answer.trim().toLowerCase() === 'yes';

/** @param {import('./books.js').Book} book @param {string} step @param {number | null} [episode] */
const savedFolder = (book, step, episode = null) => book.work('raw', step, ...(episode === null ? [] : [String(episode)]));

/** The saved results of a step, without running anything. @param {import('./books.js').Book} book @param {string} step @param {number | null} [episode] */
export const savedResults = (book, step, episode) => openSaved(savedFolder(book, step, episode));

/** @param {string} folder */
async function openSaved(folder) {
  const RESULT = '.json';
  const NOTES = '.notes.json';
  /** @type {Map<string, any>} */
  const results = new Map();
  /** @type {Map<string, any>} */
  const unfinished = new Map();
  if (existsSync(folder)) {
    for (const name of (await readdir(folder)).sort()) {
      if (name === LOCK) continue;
      if (name.endsWith(NOTES)) unfinished.set(name.slice(0, -NOTES.length), await readJson(join(folder, name)));
      else if (name.endsWith(RESULT)) results.set(name.slice(0, -RESULT.length), await readJson(join(folder, name)));
    }
  }
  for (const key of results.keys()) unfinished.delete(key);
  return {
    results,
    /** The notes of jobs that were cut short, by key. */
    unfinished,
    /** @param {string} key @param {unknown} result */
    async save(key, result) {
      await writeJson(join(folder, key + RESULT), result);
      results.set(key, result);
      await rm(join(folder, key + NOTES), { force: true });
    },
    /** @param {string} key @returns {Notes} */
    notes: (key) => ({
      value: unfinished.get(key),
      save: (value) => writeJson(join(folder, key + NOTES), value),
      drop: () => rm(join(folder, key + NOTES), { force: true }),
    }),
  };
}

const LOCK = 'running.json';

/** Two commands doing the same work would both pay for it. @param {string} folder @param {string} what @returns {Promise<() => Promise<void>>} */
async function holdAlone(folder, what) {
  await mkdir(folder, { recursive: true });
  const path = join(folder, LOCK);
  for (let tries = 0; ; tries++) {
    try {
      const file = await open(path, 'wx');
      await file.writeFile(JSON.stringify({ process: process.pid }));
      await file.close();
      return () => rm(path, { force: true });
    } catch (error) {
      if (/** @type {NodeJS.ErrnoException} */ (error).code !== 'EEXIST') throw error;
      const holder = await readJson(path).catch(() => null);
      if (tries || !holder || isRunning(holder.process)) {
        throw new Refusal(`"${what}" is already running. If it isn't, delete ${path}.`);
      }
      // Its command was stopped without a chance to tidy up.
      await rm(path, { force: true });
    }
  }
}

/** @param {number} id */
function isRunning(id) {
  try {
    process.kill(id, 0);
    return true;
  } catch (error) {
    return /** @type {NodeJS.ErrnoException} */ (error).code === 'EPERM';
  }
}
