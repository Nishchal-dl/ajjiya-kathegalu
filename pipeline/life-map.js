// A book's life map, `life-map.json`: its people, places, timeline and possible moments, each with its
// pages, and passages that may need a content note. The words are machine-made English; the Kannada is
// always the book's own, found by sentence ID, so it is never retyped.
import * as v from 'valibot';
import { Both, contentSubjects } from '../shared/published.js';
import { readJson, Refusal } from './files.js';
import { readPages } from './steps/read.js';
import { sentencesIn } from './timeline.js';

/** @typedef {v.InferOutput<typeof LifeMap>} LifeMap */
/** @typedef {LifeMap['people'][number]} Named */
/** @typedef {LifeMap['timeline'][number]} Event */
/** A sentence and where it is. @typedef {{ id: string, kn: string, page: number, scan: number, kind: 'heading' | 'body' | 'note', starts: boolean }} BookSentence `starts` a paragraph. */

const text = v.pipe(v.string(), v.regex(/\S/, 'must not be blank'));
const sources = {
  sentences: v.pipe(v.array(v.string()), v.minLength(1)),
  /** The printed pages those sentences are on. */
  pages: v.pipe(v.array(v.number()), v.minLength(1)),
};
const Named = v.strictObject({
  id: text,
  /** As the book writes it. */
  kn: text,
  alsoCalled: v.array(text),
  /** Who or what it is. */
  en: text,
  ...sources,
});

const LifeMap = v.strictObject({
  people: v.array(Named),
  places: v.array(Named),
  /** In the order things happened, as far as the book says. */
  timeline: v.array(
    v.strictObject({
      id: text,
      en: text,
      /** The book's own words for the time, in English. Null when it gives none. */
      when: v.nullable(text),
      place: v.nullable(text),
      /** Its position when the events are read in the book's own order, from 1. */
      bookOrder: v.number(),
      /** The book doesn't make clear when this happened, so it stands where the book tells it. */
      orderUnclear: v.boolean(),
      ...sources,
    }),
  ),
  /** Suggestions only. A person's choices are in `episodes.json`. */
  moments: v.array(
    v.strictObject({ id: text, sentence: text, page: v.number(), en: text, before: text, after: text, question: text }),
  ),
  /** Suggestions only, in the book's order. */
  content: v.array(v.strictObject({ subject: v.picklist(contentSubjects), en: text, ...sources })),
  /** Suggested one-line hooks for the shelf. */
  hooks: v.optional(v.array(Both), []),
  /** Suggested words for a content note, one entry for each subject. */
  notes: v.optional(v.array(v.strictObject({ subject: v.picklist(contentSubjects), ...Both.entries })), []),
});

export const LIFE_MAP = 'life-map.json';

/** @param {import('./books.js').Book} book @returns {Promise<LifeMap>} */
export async function readLifeMap(book) {
  const file = await readJson(book.at(LIFE_MAP));
  if (!file) throw new Refusal(`${book.name} has no life map yet. Run: node pipeline map ${book.name}`);
  const checked = v.safeParse(LifeMap, file);
  if (checked.success) return checked.output;
  const problems = checked.issues.slice(0, 10).map((issue) => `  ${v.getDotPath(issue)}: ${issue.message}`);
  throw new Refusal(`${book.at(LIFE_MAP)} needs correcting:\n${problems.join('\n')}`);
}

/** Every sentence of the book, in order. @param {import('./books.js').Book} book */
export const bookSentences = async (book) => sentencesIn(await readPages(book));
