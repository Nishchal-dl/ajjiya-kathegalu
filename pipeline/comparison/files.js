// A comparison of an approved episode with a plain version of the same story, in the episode's folder:
//
//   comparison/choice.json         the choice and its time, with the harness version exactly as it was then.
//                                  Written once, before anything of the plain version is asked for
//   comparison/first-answer.json   what Claude first wrote, when its line breaks had to be put right
//   comparison/plain.json          the plain version as it came, and its lines
//   comparison/claims.json         what Prism said about every line of both, and the order for the person's check
//   comparison/audio.json          the clips and the recording of the plain version
//   comparison/decisions.json      what the person decided on each failed claim
//   comparison/clips.json          the matching clips the owner picked, and the captions of the plain one
//   comparison/uploads.json        where the recordings are
//   comparison/document.json       when it first stood in the results document
//
// Each file is there once its part is done, so a command that was cut short goes on where it stopped.
// There is one comparison of an episode and one plain version in it. Sound is in `work/<book>/comparison/`.
import { existsSync } from 'node:fs';
import { readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { bookNames, openBook } from '../books.js';
import { readJson, Refusal, writeJson } from '../files.js';

/** @typedef {import('../books.js').Book} Book */
/** @typedef {'harness' | 'plain'} Version */
/** @typedef {{ id: string, type: string, kn: string, en: string | null, clip: string, model: string, pause: number, half: 'main' | 'ending', start: number, end: number }} HarnessLine */
/** @typedef {{ was: string, now: string, final: string | null, finalEn: string | null, why: string, fails: string[], passage: { page: number, kn: string, en: string }[] }} Example */
/**
 * How the first draft was put right. Every count but the first two is of flagged lines.
 * @typedef {{ lines: number, flagged: number, fixedByClaude: number, changedByPerson: number, passedByPerson: number, writtenAgain: number, refused: number, examples: Example[] }} FirstDraft
 */
/**
 * @typedef {object} Choice
 * @property {string} at
 * @property {import('../../shared/published.js').Both} title
 * @property {'scan' | 'text'} source
 * @property {{ id: string, page: number, kn: string }[]} sentences All of the episode's source sentences, in the book's order.
 * @property {{ run: number, seconds: number, main: { file: string, print: string }, ending: { file: string, print: string }, lines: HarnessLine[], edits: { reworded: number, added: number, removed: number } }} harness
 * @property {FirstDraft} firstDraft
 */
/** @typedef {{ kn: string }} PlainLine */
/** @typedef {{ at: string, answer: string, lines: PlainLine[], leftOut: string[], tags: string[], isRebroken: boolean }} Plain */
/** `claim`: how likely it is to be a claim. `support`: how well each part of the sentences supports it, or null for a line that is no claim. @typedef {{ claim: number, support: number[] | null }} Judged */
/** `items` are the failed claims of both versions, in the order the person sees them. @typedef {{ at: string, parts: number, versions: Record<Version, Judged[]>, items: { id: string, version: Version, line: number }[] }} Claims */
/** @typedef {{ at: string, seconds: number, file: string, print: string, lines: { file: string, model: string, start: number, end: number }[] }} Audio */
/** - `supported`: the book says it - `unsupported`: the book doesn't - `no-claim`: it says nothing about her, her life or her times @typedef {'supported' | 'unsupported' | 'no-claim'} Verdict */
/** By item. `kn` is the exact line that was decided on. @typedef {{ decisions: Record<string, { kn: string, verdict: Verdict, at: string }>, finishedAt: string | null }} Decisions */
/** First and last line, from 1. @typedef {{ from: number, to: number, at: string }} Clip */
/** Captions are of lines of the plain version, by number from 1. @typedef {{ clips: Partial<Record<Version, Clip>>, captions: Record<string, { en: string, by: 'sarvam' | 'person' }> }} Clips */
/** `from` is a fingerprint of the clips. @typedef {{ address: string, at: string, from: string, files: Record<'harness' | 'plain' | 'clipHarness' | 'clipPlain', string> }} Uploaded */
/** @typedef {Partial<Record<import('../storage.js').Version, Uploaded>>} Uploads */
/** @typedef {Awaited<ReturnType<typeof openComparison>>} Comparison */

const FOLDER = 'comparison';
/** @typedef {{ choice: Choice, 'first-answer': { at: string, answer: string }, plain: Plain, claims: Claims, audio: Audio, decisions: Decisions, clips: Clips, uploads: Uploads, document: { at: string } }} Files */

/** @param {Book} book @param {number} episode */
const folderOf = (book, episode) => book.at('episodes', String(episode), FOLDER);

/** @template {keyof Files} K @param {Book} book @param {number} episode @param {K} name @param {Files[K]} data */
export const save = (book, episode, name, data) => writeJson(join(folderOf(book, episode), `${name}.json`), data);

/** Everything there is of an episode's comparison. @param {Book} book @param {number} episode */
export async function openComparison(book, episode) {
  /** @template {keyof Files} K @param {K} name @returns {Promise<Files[K] | null>} */
  const read = (name) => readJson(join(folderOf(book, episode), `${name}.json`));
  const [choice, first, plain, claims, audio, decisions, clips, uploads, document] = await Promise.all([
    read('choice'), read('first-answer'), read('plain'), read('claims'), read('audio'), read('decisions'), read('clips'), read('uploads'), read('document'),
  ]);
  return {
    book,
    episode,
    /** What it is called in the results document. */
    name: nameOf(book, episode),
    folder: folderOf(book, episode),
    choice,
    first,
    plain,
    claims,
    audio,
    decisions: decisions ?? { decisions: {}, finishedAt: null },
    clips: clips ?? { clips: {}, captions: {} },
    uploads: uploads ?? {},
    document,
  };
}
/** @param {Book} book @param {number} episode */
export const nameOf = (book, episode) => `${book.name}/${episode}`;

/** A comparison whose episode has been chosen. @param {Comparison} open */
export function chosen(open) {
  if (!open.choice) throw new Refusal(`Episode ${open.episode} has not been chosen for a comparison. Run: node pipeline compare ${open.book.name} ${open.episode}`);
  return { ...open, choice: open.choice };
}

/** Every comparison of every book, in the order they were chosen. @param {string} root */
export async function allComparisons(root) {
  const all = [];
  for (const name of await bookNames(root)) {
    const book = await openBook(root, name);
    const episodes = existsSync(book.at('episodes')) ? await readdir(book.at('episodes')) : [];
    for (const episode of episodes.filter((one) => /^[1-9]\d*$/.test(one)).map(Number)) {
      const open = await openComparison(book, episode);
      if (open.choice) all.push(chosen(open));
    }
  }
  return all.sort((a, b) => (a.choice.at < b.choice.at ? -1 : 1));
}
/** @typedef {ReturnType<typeof chosen>} Chosen */
