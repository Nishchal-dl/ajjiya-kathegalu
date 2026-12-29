// The review page's screens. A new one is a file beside this, a line here, and a component of the same
// name in `page/main.jsx`. That gives it these local addresses:
//
//   GET  /api/<screen>/<book>[/<episode>]            what `show` returns, and the state of each approval
//   POST /api/<screen>/<book>[/<episode>]/<action>   saves one decision, and answers like GET
//   POST /api/<screen>/<book>[/<episode>]/approve    { what, print } from the GET: approves what was shown
//   GET  /files/<screen>/<book>[/<episode>]/<name>   a file of the book's that `file` allows, such as a page's original
//
// A screen with a `home` is about no book, so its addresses have none in them.
import choose from './choose.js';
import compare from './compare.js';
import listen from './listen.js';
import plan from './plan.js';
import recordings from './recordings.js';
import script from './script.js';
import secondReview from './second-review.js';
import settle from './settle.js';

/** @typedef {import('../books.js').Book} Book */
/**
 * @template {import('valibot').GenericSchema} [S=any]
 * @typedef {object} Action
 * @property {S} input Checked before `run` sees it.
 * @property {(book: Book, input: import('valibot').InferOutput<S>, episode: number | null) => Promise<void>} run May throw a `Refusal`, which the page shows.
 */
/**
 * Something a person can approve by itself.
 * @typedef {object} Approvable
 * @property {unknown} content Exactly what the approval covers. Any change to it cancels the approval.
 * @property {string[]} problems What must be put right first.
 * @property {Record<string, unknown>} [parts] What is approved along with it under names of its own, such as `line:<id>`, so that a change to one part leaves the others approved.
 */
/**
 * @typedef {object} Screen
 * @property {string} name
 * @property {string} title
 * @property {(root: string) => Book} [home] Only for a screen that is about no book. Its address has no book in it, and this is what stands in its place.
 * @property {(book: Book) => Promise<number[]>} [episodes] Only for a screen about one episode: those it can show now.
 * @property {(book: Book, episode: number | null) => Promise<{ data: object, approvable: Record<string, Approvable> }>} show `approvable` is by the name each approval has in `approvals.json`.
 * @property {Record<string, Action>} actions
 * @property {(book: Book, episode: number | null, name: string) => Promise<string | null>} [file] The full path of a file that this screen shows. The name comes from the web address, so it must only ever choose among files that the book itself lists.
 */

/** @type {Screen[]} */
export const screens = [choose, plan, settle, script, secondReview, listen, compare, recordings];
