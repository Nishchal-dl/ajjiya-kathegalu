// What a person has approved, for a book or for one episode: `approvals.json` in its folder.
//
// An approval holds a fingerprint of exactly what was approved. Nothing ever has to cancel one: when the
// content changes, its approval no longer matches, and no other approval is touched. So approve things
// separately when they should be cancelled separately, such as `plan`, `act:<id>` or `caption:<line id>`.
import { join } from 'node:path';
import { fingerprint, readJson, writeJson } from './files.js';

/** @typedef {'approved' | 'changed' | 'none'} ApprovalState `changed`: something else was approved. */
/** @typedef {Awaited<ReturnType<typeof approvalsOf>>} Approvals */

/** @param {import('./books.js').Book} book @param {number | null} [episode] */
export async function approvalsOf(book, episode = null) {
  const path = book.at(...(episode === null ? [] : ['episodes', String(episode)]), 'approvals.json');
  /** @type {Record<string, { print: string, at: string }>} */
  const all = (await readJson(path)) ?? {};
  return {
    /** @param {string} what @param {unknown} content @returns {ApprovalState} */
    state: (what, content) => (!Object.hasOwn(all, what) ? 'none' : all[what].print === printOf(content) ? 'approved' : 'changed'),
    /** When this was last approved, whether or not it has changed since. @param {string} what @returns {string | null} */
    at: (what) => (Object.hasOwn(all, what) ? all[what].at : null),
    /** Only when a person has just said so. `parts` are approved with it, each by its own name. @param {string} what @param {unknown} content @param {Record<string, unknown>} [parts] */
    async approve(what, content, parts = {}) {
      const at = new Date().toISOString();
      all[what] = { print: printOf(content), at };
      for (const [part, own] of Object.entries(parts)) if (all[part]?.print !== printOf(own)) all[part] = { print: printOf(own), at };
      await writeJson(path, all);
    },
    /**
     * Keeps an approval, and its date, though the content is written differently now. Only for a change that
     * a person has just made and that takes nothing back of what was approved. See `corrections.js`.
     * @param {Map<string, unknown>} contents By name.
     */
    async carry(contents) {
      for (const [what, content] of contents) if (Object.hasOwn(all, what)) all[what] = { ...all[what], print: printOf(content) };
      await writeJson(path, all);
    },
    /** Forgets approvals, and keeps the old file in `folder`. @param {string[]} whats @param {string} folder */
    async forget(whats, folder) {
      if (!whats.some((what) => Object.hasOwn(all, what))) return;
      await writeJson(join(folder, 'approvals.json'), all);
      for (const what of whats) delete all[what];
      await writeJson(path, all);
    },
  };
}

/** The same content gives the same fingerprint, whatever order its keys are in. @param {unknown} content */
export const printOf = (content) =>
  fingerprint(JSON.stringify(content, (_, value) => (value && typeof value === 'object' && !Array.isArray(value) ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => (a < b ? -1 : 1))) : value)));
