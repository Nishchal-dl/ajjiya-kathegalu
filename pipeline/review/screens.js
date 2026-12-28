// The review page's screens. A new one is a file beside this, a line here, and a component of the same
// name in `page/main.jsx`. That gives it these local addresses:
//
//   GET  /api/<screen>/<book>[/<episode>]            what `show` returns, and the state of each approval
//   POST /api/<screen>/<book>[/<episode>]/<action>   saves one decision, and answers like GET
//   POST /api/<screen>/<book>[/<episode>]/approve    { what, print } from the GET: approves what was shown
import choose from './choose.js';
import plan from './plan.js';
import script from './script.js';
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
 * @property {(book: Book) => Promise<number[]>} [episodes] Only for a screen about one episode: those it can show now.
 * @property {(book: Book, episode: number | null) => Promise<{ data: object, approvable: Record<string, Approvable> }>} show `approvable` is by the name each approval has in `approvals.json`.
 * @property {Record<string, Action>} actions
 */

/** @type {Screen[]} */
export const screens = [choose, plan, settle, script];
