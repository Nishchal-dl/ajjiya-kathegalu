// Runs one pipeline command: `<step> <book> [episode] [--flags]`, a tool such as `spend`, or `status [book]`.
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { realClock, SARVAM_ADDRESS, SarvamError } from '../shared/sarvam.js';
import { bookNames, openBook } from './books.js';
import { Refusal } from './files.js';
import { openReview } from './review/server.js';
import { printSpending, printStatus, refuseUnlessReady } from './status.js';
import { steps as allSteps, tools } from './steps.js';
import { storageOf } from './storage.js';

/**
 * What a command is given. Everything outside the `root` folder comes in through here.
 * @typedef {object} Context
 * @property {string} root Holds `books/` and `work/`.
 * @property {Record<string, string | undefined>} env
 * @property {(line: string) => void} print
 * @property {(question: string) => Promise<string>} ask
 * @property {import('../shared/sarvam.js').Clock} clock
 * @property {Record<string, boolean | undefined>} flags
 * @property {Record<string, string | undefined>} values
 * @property {AbortSignal} [stop] Ends a command that would otherwise run until it is stopped, such as the review page.
 * @property {number} [port] Where the review page is served.
 * @property {(version: import('./storage.js').Version) => Promise<import('./storage.js').Storage>} openStorage Where published files go.
 * @property {Pick<Parameters<typeof import('../shared/sarvam.js').createSarvam>[0], 'timeouts' | 'retryWaits'>} sarvam
 */

/**
 * @param {string[]} args
 * @param {Pick<Context, 'root' | 'env' | 'print' | 'ask'> & Partial<Context> & { steps?: import('./steps.js').Step[], isProject?: boolean }} given
 *   `isProject` when `root` is the real project folder.
 * @returns {Promise<number>} The exit code
 */
export async function runPipeline(args, { steps = allSteps, isProject = false, clock = realClock, sarvam = {}, ...given }) {
  const { print, root, env, openStorage = storageOf(given.root, isProject) } = given;
  try {
    const [name, ...rest] = args;
    if (name === 'status') {
      if (rest.length > 1) throw new Refusal('Usage: node pipeline status [book]');
      const books = rest.length ? rest : await bookNames(root);
      if (!books.length) print(`There are no books in ${join(root, 'books')} yet.`);
      for (const book of books) await printStatus(print, await openBook(root, book), steps);
      printSpending(print, root);
      return 0;
    }
    if (name === 'review') {
      if (rest.length) throw new Refusal('Usage: node pipeline review');
      await openReview({ ...given, clock, sarvam, openStorage, flags: {}, values: {} });
      return 0;
    }
    const step = steps.find((s) => s.name === name);
    const tool = tools.find((t) => t.name === name);
    const command = step ?? tool;
    if (!command) {
      print(usage(steps));
      return name === undefined || name === 'help' || name === '--help' ? 0 : 1;
    }

    const { flags, values, positionals } = parse(command, rest);
    const [bookName, number, ...extra] = positionals;
    const episode = command.forEpisode ? Number(number) : null;
    const isUsed = tool && !tool.forBook ? !positionals.length : bookName && !extra.length && (episode === null ? number === undefined : Number.isInteger(episode) && episode > 0);
    if (!isUsed) throw new Refusal(`Usage: ${usageOf(command)}`);
    if (isProject && env.SARVAM_ADDRESS && env.SARVAM_ADDRESS !== SARVAM_ADDRESS) {
      throw new Refusal('SARVAM_ADDRESS points at a stand-in, whose invented replies must not mix with real books. Set PIPELINE_FOLDER to another folder as well.');
    }
    const context = { ...given, clock, sarvam, openStorage, flags, values };
    if (step) {
      const book = await openBook(root, bookName);
      await refuseUnlessReady(book, step, steps, episode);
      await step.run(context, book, episode);
    } else if (tool) {
      const book = tool.forBook ? await openBook(root, bookName) : null;
      const { needs = [] } = tool;
      await tool.run(context, book, episode, async () => {
        if (book) await refuseUnlessReady(book, { name: tool.name, needs, namesAll: true }, steps, episode);
      });
    }
    return 0;
  } catch (error) {
    if (error instanceof SarvamError) print(`STOPPED: ${explain(error)}`);
    else if (error instanceof Refusal) print(`STOPPED: ${error.message}`);
    else throw error;
    return 1;
  }
}

/** @typedef {import('./steps.js').Step | import('./steps.js').Tool} Command */

/** @param {Command} step @param {string[]} args */
function parse(step, args) {
  try {
    /** @param {'boolean' | 'string'} type @param {Record<string, string>} [named] */
    const typed = (type, named = {}) => Object.keys(named).map((name) => [name, { type }]);
    const { values, positionals } = parseArgs({ args, options: Object.fromEntries([...typed('boolean', step.options), ...typed('string', step.values)]), allowPositionals: true });
    const given = Object.entries(values);
    return {
      flags: /** @type {Record<string, boolean>} */ (Object.fromEntries(given.filter(([, value]) => typeof value === 'boolean'))),
      values: /** @type {Record<string, string>} */ (Object.fromEntries(given.filter(([, value]) => typeof value === 'string'))),
      positionals,
    };
  } catch (error) {
    throw new Refusal(`${/** @type {Error} */ (error).message}\nUsage: ${usageOf(step)}`);
  }
}

/** @param {Command} step */
const usageOf = (step) =>
  ['node pipeline', step.name, (!('forBook' in step) || step.forBook) && '<book>', step.forEpisode && '<episode>', ...Object.keys(step.values ?? {}).map((name) => `[--${name} …]`), ...Object.keys(step.options).map((name) => `[--${name}]`)].filter(Boolean).join(' ');

/** @param {import('./steps.js').Step[]} steps */
const usage = (steps) =>
  [
    ...[...steps, ...tools].flatMap((step) => [usageOf(step), `    ${step.summary}`, ...Object.entries({ ...step.values, ...step.options }).map(([name, does]) => `    --${name}: ${does}`)]),
    'node pipeline review',
    '    Open the review page for every book',
    'node pipeline status [book]',
    '    Show what is done, waiting for a person, out of date and next',
  ].join('\n');

/** @param {SarvamError} error */
function explain(error) {
  const again = 'What had arrived is saved, so running this again goes on from there.';
  const detail = error.detail ? ` Sarvam said: ${error.detail}` : '';
  switch (error.kind) {
    case 'no-credits':
      return `Sarvam's credits are used up (402). Add credits, then run this again. ${again}`;
    case 'bad-key':
      return `Sarvam refused the key in SARVAM_API_KEY (${error.status}).`;
    case 'refused':
    case 'unusable':
      return `${error.message}.${detail} ${again}`;
    default:
      return `Sarvam didn't answer properly, even after trying again: ${error.message}.${detail} ${again}`;
  }
}
