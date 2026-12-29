// What is prepared for the book's sentences: `english.json` and `spoken-source.json`, by sentence ID,
// once for the whole book. Each entry remembers the words it was made from, so when the book's text is
// corrected only that sentence is out of date.
//
// The spoken source is for answers and never a passage. So passages are made in one place only,
// `passagesOf()`: it takes a sentence ID, never words, and copies the book's own words from the page.
// `spoken-source.json` has no page and no `kn`, so nothing in it has the shape of a passage either, and
// `isOnItsPage()` finds any passage whose words are not the book's.
import * as v from 'valibot';
import { Both } from '../shared/published.js';
import { fingerprint, readJson, Refusal, writeJson } from './files.js';
import { openPlan, planApproval, planSentences } from './plan.js';
import { readPages } from './steps/read.js';
import { sentencesIn } from './timeline.js';

/** @typedef {import('./books.js').Book} Book */
/** @typedef {import('./life-map.js').BookSentence} BookSentence */
/** @typedef {import('../shared/published.js').Passage} Passage */

const text = v.pipe(v.string(), v.regex(/\S/, 'must not be blank'));
const kinds = {
  english: { file: 'english.json', shape: v.record(v.string(), v.strictObject({ from: text, en: text })) },
  spoken: { file: 'spoken-source.json', shape: v.record(v.string(), v.strictObject({ from: text, spoken: text })) },
};
/** @typedef {{ english: { from: string, en: string }, spoken: { from: string, spoken: string } }} Entries */

/** @template {keyof Entries} K @param {Book} book @param {K} kind @returns {Promise<Record<string, Entries[K]>>} */
async function readAll(book, kind) {
  const { file, shape } = kinds[kind];
  const checked = v.safeParse(shape, (await readJson(book.at(file))) ?? {});
  if (checked.success) return /** @type {any} */ (checked.output);
  throw new Refusal(`${book.at(file)} needs correcting:\n${checked.issues.slice(0, 10).map((issue) => `  ${v.getDotPath(issue)}: ${issue.message}`).join('\n')}`);
}

/** What was prepared for these sentences, leaving out whatever was made from other words. @template {keyof Entries} K @param {Book} book @param {K} kind @param {Iterable<BookSentence>} sentences @returns {Promise<Map<string, Entries[K]>>} */
export async function prepared(book, kind, sentences) {
  const all = await readAll(book, kind);
  return new Map([...sentences].flatMap((s) => (Object.hasOwn(all, s.id) && all[s.id].from === fingerprint(s.kn) ? [[s.id, all[s.id]]] : [])));
}

/** Adds to what is there. @param {Book} book @param {keyof Entries} kind @param {{ sentence: BookSentence, words: string }[]} made */
export async function savePrepared(book, kind, made) {
  const all = await readAll(book, kind);
  for (const { sentence, words } of made) all[sentence.id] = /** @type {any} */ ({ from: fingerprint(sentence.kn), [kind === 'english' ? 'en' : 'spoken']: words });
  await writeJson(book.at(kinds[kind].file), all);
}

/**
 * The sentences an episode's approved plan uses, in the order they are told, each with its scene. Its
 * reading pages may hold more. Null until the plan is approved.
 * @param {Book} book @param {number} episode
 */
export async function episodeSources(book, episode) {
  const open = await openPlan(book, episode);
  if (!open || (await planApproval(book, episode, open)) !== 'approved') return null;
  /** @param {Iterable<string>} ids */
  const found = (ids) => [...ids].map((id) => /** @type {BookSentence} */ (open.story.sentences.get(id)));
  const scenes = planSentences(open.plan);
  const used = found(scenes.keys());
  const pages = found(open.stretch?.sentences ?? []);
  const inBook = [...open.story.sentences.values()];
  return {
    /** For answers: these need a spoken source too. */
    used,
    /** @param {string} id */
    sceneOf: (id) => /** @type {string} */ (scenes.get(id)),
    pages,
    /** Everything that needs English, in the book's order. */
    all: inBook.filter((s) => used.includes(s) || pages.includes(s)),
    inBook,
    story: open.story,
  };
}

const EDITION_NOTES = 'edition-notes.json';
const EditionNotes = v.record(v.string(), Both);
/** What a person wrote where this edition is known to differ from the original, by sentence. @param {Book} book @returns {Promise<v.InferOutput<typeof EditionNotes>>} */
export async function readEditionNotes(book) {
  const checked = v.safeParse(EditionNotes, (await readJson(book.at(EDITION_NOTES))) ?? {});
  if (checked.success) return checked.output;
  throw new Refusal(`${book.at(EDITION_NOTES)} needs correcting: each sentence needs a note with "kn" and "en".`);
}

/** @param {Book} book @param {string} sentence @param {import('../shared/published.js').Both | null} note Null takes it away. */
export async function saveEditionNote(book, sentence, note) {
  const { [sentence]: _, ...others } = await readEditionNotes(book);
  await writeJson(book.at(EDITION_NOTES), { ...others, ...(note && { [sentence]: note }) });
}

/** The only maker of passages. @param {Book} book */
export async function passagesOf(book) {
  const records = await readPages(book);
  const sentences = new Map(sentencesIn(records).map((s) => [s.id, s]));
  const [english, notes] = await Promise.all([prepared(book, 'english', sentences.values()), readEditionNotes(book)]);
  return {
    /** @param {string} id A sentence of the book. @returns {Passage} */
    cite(id) {
      const sentence = sentences.get(id);
      if (!sentence) throw new Refusal(`The book has no sentence ${id}.`);
      const en = english.get(id)?.en;
      if (!en) throw new Refusal(`Sentence ${id} has no English yet. Run translate for this episode again.`);
      return { page: sentence.page, scan: sentence.scan, kn: sentence.kn, en, editionNote: Object.hasOwn(notes, id) ? notes[id] : null };
    },
    /** Whether these are the book's own words, on the page they name. @param {Pick<Passage, 'page' | 'scan' | 'kn'>} passage */
    isOnItsPage: ({ page, scan, kn }) =>
      sentencesIn(records.filter((r) => r.scan === scan && r.page === page))
        .map((s) => s.kn)
        .join(' ')
        .includes(kn),
  };
}
