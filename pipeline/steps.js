// The pipeline's steps, in order. A new step is a file in `steps/` and a line here: that gives it a
// command, its place in `status`, and the refusal to start before the steps it needs are done.
import caption from './steps/caption.js';
import checkPages from './steps/check-pages.js';
import choose from './steps/choose.js';
import compare from './steps/compare.js';
import confirmRights from './steps/confirm-rights.js';
import { loadDraft, prepareDraft } from './steps/draft.js';
import listen from './steps/listen.js';
import map from './steps/map.js';
import { loadPassages, preparePassages } from './steps/passages.js';
import plan from './steps/plan.js';
import publish, { putBack } from './steps/publish.js';
import read from './steps/read.js';
import record from './steps/record.js';
import { publishRecordings, recordings, voiceRecordings } from './steps/recordings.js';
import { loadRecheck, prepareRecheck } from './steps/recheck.js';
import score from './steps/score.js';
import script from './steps/script.js';
import secondReview from './steps/second-review.js';
import settle from './steps/settle.js';
import spend from './steps/spend.js';
import { loadSpoken, prepareSpoken } from './steps/spoken.js';
import { loadTags, prepareTags } from './steps/tags.js';
import translate from './steps/translate.js';

/**
 * - `done`
 * - `waiting`: for a person
 * - `out of date`: what it worked from has changed since
 * - `to do`
 * @typedef {'done' | 'waiting' | 'out of date' | 'to do'} State
 */
/** @typedef {{ state: State, note?: string, episode?: number }} Status */
/**
 * @typedef {object} Step
 * @property {string} name The command.
 * @property {string} summary
 * @property {string[]} needs Steps that must be done first, for the same episode if they have one.
 * @property {boolean} [namesAll] A refusal names everything that isn't done, and not only the first.
 * @property {boolean} [forEpisode] The command also takes an episode number.
 * @property {Record<string, string>} options Its flags, each with what it does.
 * @property {Record<string, string>} [values] Its options that take a value, such as `--only 2.3`, each with what it does.
 * @property {(context: import('./run.js').Context, book: import('./books.js').Book, episode: number | null) => Promise<void> | void} run
 * @property {(book: import('./books.js').Book) => Promise<Status | Status[]> | Status | Status[]} status One for the book, or one for each episode.
 */
/**
 * A command that is no step in making an episode, so it has no place in `status`.
 * @typedef {object} Tool
 * @property {string} name
 * @property {string} summary
 * @property {boolean} forBook Whether it takes a book.
 * @property {boolean} [forEpisode] Whether it also takes an episode number.
 * @property {string[]} [needs] Steps that must be done when the tool asks with `ready`.
 * @property {Record<string, string>} options
 * @property {Record<string, string>} [values]
 * @property {(context: import('./run.js').Context, book: import('./books.js').Book | null, episode: number | null, ready: () => Promise<void>) => Promise<void> | void} run `ready` refuses unless everything in `needs` is done.
 */

/** @type {Step[]} */
export const steps = [
  ...[read, checkPages, confirmRights, map, choose, plan, translate, prepareSpoken, loadSpoken],
  ...[prepareDraft, loadDraft, score, prepareRecheck, loadRecheck, settle, script],
  // The passages first: a page that says something else sends its lines back, before their captions are paid for.
  ...[preparePassages, loadPassages, caption, prepareTags, loadTags, secondReview, record, listen, publish],
];

/** @type {Tool[]} */
export const tools = [putBack, compare, recordings, voiceRecordings, publishRecordings, spend];
