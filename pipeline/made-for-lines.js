// What is made for each line of a script: its score, caption, emotion tag and recording, one file for
// each kind in the episode's folder, by line ID.
//
// Every entry remembers what it was made from, so nothing ever has to mark one out of date: when the
// line changes, its entries no longer match, and those of other lines still do. A score depends on the
// words, the type and the passages. The others depend on the words alone, so citing another sentence
// doesn't cost a new recording.
import { join } from 'node:path';
import { printOf } from './approvals.js';
import { readJson, writeJson } from './files.js';

/** @typedef {keyof typeof KINDS} Kind */
/** @typedef {import('./books.js').Book} Book */
/** @typedef {Pick<import('./script.js').OpenScript, 'parts' | 'contentOf'>} Open */

export const KINDS = {
  score: { file: 'scores.json', fromPassages: true },
  caption: { file: 'captions.json', fromPassages: false },
  tag: { file: 'tags.json', fromPassages: false },
  recording: { file: 'recordings.json', fromPassages: false },
};

/** @param {Open} open @param {Kind} kind @param {import('./script.js').ScriptLine} line */
const madeFrom = ({ contentOf }, kind, line) => {
  const { type, kn, passages } = contentOf(line);
  return printOf(KINDS[kind].fromPassages ? { type, kn, passages } : { kn });
};
/** @param {Book} book @param {number} episode @param {Kind} kind */
const pathOf = (book, episode, kind) => book.at('episodes', String(episode), KINDS[kind].file);

/**
 * What was made for the lines of a script. `outdated` was made for other words.
 * @param {Book} book @param {number} episode @param {Open} open @param {Kind} kind
 */
export async function madeFor(book, episode, open, kind) {
  /** @type {Record<string, { from: string, made: any }>} */
  const all = (await readJson(pathOf(book, episode, kind))) ?? {};
  /** @type {Map<string, any>} */
  const ready = new Map();
  /** @type {string[]} */
  const outdated = [];
  for (const line of open.parts.flatMap((p) => p.lines)) {
    if (!Object.hasOwn(all, line.id)) continue;
    if (all[line.id].from === madeFrom(open, kind, line)) ready.set(line.id, all[line.id].made);
    else outdated.push(line.id);
  }
  return { ready, outdated };
}

/** Adds to what is there. @param {Book} book @param {number} episode @param {Open} open @param {Kind} kind @param {Map<string, unknown>} made By line ID. */
export async function saveMade(book, episode, open, kind, made) {
  const path = pathOf(book, episode, kind);
  const all = (await readJson(path)) ?? {};
  for (const line of open.parts.flatMap((p) => p.lines)) if (made.has(line.id)) all[line.id] = { from: madeFrom(open, kind, line), made: made.get(line.id) };
  await writeJson(path, all);
}
