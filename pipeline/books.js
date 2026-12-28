// One book on the laptop: its settings, where its files are, and what has been done to it.
//
//   books/<book>/settings.json   written by the project owner, and the only file here at first
//   books/<book>/...             everything else, once `confirm-rights` has moved it here
//   work/<book>/unconfirmed/...  the same files, until then
//   work/<book>/source/          the scan or text the owner supplies
//   work/<book>/raw/             what Sarvam replied, so nothing is paid for twice
//   work/<book>/replaced/        old versions of files that a person had edited
//
// Git ignores `work/`. A step gets its paths from `at()` and never needs to know which side it is on.
import { existsSync } from 'node:fs';
import { mkdir, readdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import * as v from 'valibot';
import { bookName, Both, Edition } from '../shared/published.js';
import { fingerprint, moveTo, readJson, Refusal, writeJson } from './files.js';

/** @typedef {v.InferOutput<typeof Settings>} Settings */
/** @typedef {Awaited<ReturnType<typeof openBook>>} Book */
/** What a step wrote down when it finished. `inputs` is a fingerprint of everything it worked from. @typedef {{ inputs: string, at: string, [more: string]: any }} StepRecord */

const counting = v.pipe(v.number(), v.integer(), v.minValue(1));
/** First and last, both included. */
const span = v.pipe(
  v.strictTuple([counting, counting]),
  v.check(([first, last]) => first <= last, 'must go from the first to the last'),
);

const Settings = v.pipe(
  v.strictObject({
    title: Both,
    woman: Both,
    /** Whether the owner supplies images of the pages or their text. */
    source: v.picklist(['scan', 'text']),
    /** Name, author, translator, original language, and whether it is shortened. */
    edition: Edition,
    /** Which images are which printed pages. */
    ranges: v.pipe(v.array(v.strictObject({ images: span, pages: span })), v.minLength(1)),
    /** Images to leave out, singly or as first and last. */
    skip: v.optional(v.array(v.union([counting, span])), []),
  }),
  v.rawCheck(({ dataset, addIssue }) => {
    if (!dataset.typed) return;
    const { ranges } = dataset.value;
    for (const { images, pages } of ranges) {
      if (images[1] - images[0] !== pages[1] - pages[0]) {
        addIssue({ message: `ranges: images ${images.join('–')} and pages ${pages.join('–')} are not the same number of pages` });
      }
    }
    for (const kind of /** @type {const} */ (['images', 'pages'])) {
      const spans = ranges.map((r) => r[kind]).sort((a, b) => a[0] - b[0]);
      spans.forEach((s, i) => {
        if (i && s[0] <= spans[i - 1][1]) addIssue({ message: `ranges: ${kind} ${spans[i - 1].join('–')} and ${s.join('–')} overlap` });
      });
    }
  }),
);

const EXAMPLE = `{
  "title": { "kn": "…", "en": "…" },
  "woman": { "kn": "…", "en": "…" },
  "source": "scan",
  "edition": {
    "name": { "kn": "…", "en": "…" },
    "author": { "kn": "…", "en": "…" },
    "translation": { "translator": { "kn": "…", "en": "…" }, "from": { "kn": "…", "en": "…" } },
    "shortened": false
  },
  "ranges": [{ "images": [9, 136], "pages": [1, 128] }],
  "skip": [[1, 8]]
}
("source" is "scan" or "text"; "translation" is null for a book written in Kannada)`;

/** The names of every book that has settings. @param {string} root */
export async function bookNames(root) {
  const entries = await readdir(join(root, 'books'), { withFileTypes: true }).catch(() => []);
  return entries.filter((e) => e.isDirectory() && existsSync(join(root, 'books', e.name, 'settings.json'))).map((e) => e.name);
}

/** @param {string} root @param {string} name */
export async function openBook(root, name) {
  const named = v.safeParse(bookName, name);
  if (!named.success) throw new Refusal(`"${name}" can't be a book's name: it ${named.issues[0].message}.`);
  const kept = join(root, 'books', name);
  const work = join(root, 'work', name);
  const unconfirmed = join(work, 'unconfirmed');
  const settingsPath = join(kept, 'settings.json');

  const file = await readJson(settingsPath);
  if (!file) throw new Refusal(`There is no ${settingsPath}. Write it like this:\n${EXAMPLE}`);
  const checked = v.safeParse(Settings, file);
  if (!checked.success) {
    const problems = checked.issues.map((issue) => {
      const where = v.getDotPath(issue);
      return `  ${where ? `${where}: ` : ''}${issue.message}`;
    });
    throw new Refusal(`${settingsPath} needs correcting:\n${problems.join('\n')}`);
  }
  const settings = checked.output;

  const rights = await readJson(join(kept, 'rights.json'));
  // A move that was cut short is finished here, so a step never sees half of it.
  if (rights) await moveUnconfirmed();
  const home = () => (existsSync(join(kept, 'rights.json')) ? kept : unconfirmed);

  async function moveUnconfirmed() {
    if (!existsSync(unconfirmed)) return;
    for (const entry of await readdir(unconfirmed)) {
      const to = join(kept, entry);
      if (existsSync(to)) throw new Refusal(`Can't move ${join(unconfirmed, entry)}: there is already a ${to}. Remove one of them.`);
      await moveTo(join(unconfirmed, entry), to);
    }
    await rm(unconfirmed, { recursive: true });
  }

  /** @returns {Promise<Record<string, StepRecord>>} */
  const records = async () => (await readJson(join(home(), 'steps.json'))) ?? {};
  const rightsAreFor = { title: settings.title, edition: settings.edition };

  return {
    name,
    root,
    settings,
    settingsPath,
    /** A file or folder that belongs in the repo once the rights are confirmed. @param {string[]} path */
    at: (...path) => join(home(), ...path),
    /** A file or folder that never leaves the laptop. @param {string[]} path */
    work: (...path) => join(work, ...path),

    /** What a step wrote down when it last finished. @param {string} step @returns {Promise<StepRecord | undefined>} */
    record: async (step) => (await records())[step],
    /** @param {string} step @param {Omit<StepRecord, 'at'>} record */
    async saveRecord(step, record) {
      await writeJson(join(home(), 'steps.json'), { ...(await records()), [step]: { ...record, at: new Date().toISOString() } });
    },

    /** `changed` when the title or edition is no longer the one the rights were confirmed for. @type {'none' | 'confirmed' | 'changed'} */
    rights: !rights ? 'none' : fingerprint(rights.for) === fingerprint(rightsAreFor) ? 'confirmed' : 'changed',
    /** Only for `confirm-rights`: a person has just said yes. */
    async confirmRights() {
      await mkdir(kept, { recursive: true });
      await writeJson(join(kept, 'rights.json'), { confirmedAt: new Date().toISOString(), for: rightsAreFor });
      await moveUnconfirmed();
    },
  };
}

/** The pages the settings ask for, in the order of the images. @param {Settings} settings @returns {{ scan: number, page: number }[]} */
export function wantedPages({ ranges, skip }) {
  const skipped = (/** @type {number} */ n) => skip.some((s) => (typeof s === 'number' ? s === n : s[0] <= n && n <= s[1]));
  return ranges
    .flatMap(({ images, pages }) => Array.from({ length: images[1] - images[0] + 1 }, (_, i) => ({ scan: images[0] + i, page: pages[0] + i })))
    .filter(({ scan }) => !skipped(scan))
    .sort((a, b) => a.scan - b.scan);
}

/** "9–12, 14" @param {number[]} numbers In order. */
export function inWords(numbers) {
  /** @type {number[][]} */
  const runs = [];
  for (const n of numbers) {
    const run = runs.at(-1);
    if (run && n === run[1] + 1) run[1] = n;
    else runs.push([n, n]);
  }
  return runs.map(([first, last]) => (first === last ? first : `${first}–${last}`)).join(', ');
}
