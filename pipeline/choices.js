// What a person has chosen for a book: `episodes.json`. Nothing here is ever filled in by a program. A
// suggestion only shows in the review page's forms, until a person confirms it.
import * as v from 'valibot';
import { Both, ContentNote, contentSubjects } from '../shared/published.js';
import { approvalsOf } from './approvals.js';
import { readJson, Refusal, writeJson } from './files.js';

/** @typedef {v.InferOutput<typeof Choices>} Choices */
/** @typedef {Choices['episodes'][number]} ChosenEpisode */

const text = v.pipe(v.string(), v.trim(), v.minLength(1, 'must not be blank'));
/** Words that listeners see: a title, hook or note. */
export const Words = v.strictObject({ kn: v.pipe(text, v.regex(/\p{Script=Kannada}/u, 'must be in Kannada')), en: text });

/** The heart of an episode, in English: what its plan is built from. */
export const Core = v.strictObject({
  /** What happens at the moment. */
  what: text,
  /** How she is before it. */
  before: text,
  /** The opposite, after it. */
  after: text,
  /** The big question that keeps the listener wondering. */
  question: text,
});

const Choices = v.strictObject({
  episodes: v.array(
    v.strictObject({
      episode: v.pipe(v.number(), v.integer(), v.minValue(1)),
      /** The sentence in which it happens, with the words it had when it was chosen. */
      moment: v.strictObject({ sentence: text, page: v.number(), kn: text }),
      /** Null until a person confirms it. */
      core: v.nullable(Core),
      /** Null until a person decides. `note` is null when the episode needs none. */
      content: v.nullable(v.strictObject({ note: v.nullable(ContentNote) })),
    }),
  ),
  /** The excuse of Ajji's that this book weakens, in her words. Null when it touches none. */
  excuse: v.nullable(Both),
  /** The one line about the book on the shelf. Null until a person confirms it. */
  hook: v.optional(v.nullable(Both), null),
  /** The book's own content note, for all its marked episodes. Null until a person confirms it. */
  contentNote: v.optional(v.nullable(ContentNote), null),
});

export const CHOICES = 'episodes.json';
/** What the approval of the whole list is called in `approvals.json`. */
export const EPISODE_LIST = 'episode-list';

/** @param {import('./books.js').Book} book @returns {Promise<Choices>} */
export async function readChoices(book) {
  const file = await readJson(book.at(CHOICES));
  if (!file) return { episodes: [], excuse: null, hook: null, contentNote: null };
  const checked = v.safeParse(Choices, file);
  if (checked.success) return checked.output;
  throw new Refusal(`${book.at(CHOICES)} needs correcting:\n${checked.issues.map((issue) => `  ${v.getDotPath(issue)}: ${issue.message}`).join('\n')}`);
}

/** @param {import('./books.js').Book} book @param {Choices} choices */
export const saveChoices = (book, choices) => writeJson(book.at(CHOICES), choices);

/** The subjects of every marked episode, which the book's content note must name. @param {Choices} choices */
export const markedSubjects = ({ episodes }) => contentSubjects.filter((s) => episodes.some((e) => e.content?.note?.subjects.includes(s)));

/** The words on the shelf, as they are published. A book with no marked episode has no note. @param {Choices} choices */
export const shelfWords = (choices) => ({ hook: choices.hook, contentNote: markedSubjects(choices).length ? choices.contentNote : null });

/** The sentences a person has chosen. @param {import('./books.js').Book} book */
export const chosenMoments = async (book) => (await readChoices(book)).episodes.map((e) => e.moment.sentence);

/**
 * What approving the list approves: every choice, and the words each moment has in the book now.
 * @param {Choices} choices @param {Map<string, string>} words By sentence ID.
 */
export const episodeListContent = (choices, words) => ({
  episodes: choices.episodes.map((e) => ({ ...e, words: words.get(e.moment.sentence) ?? null })),
  excuse: choices.excuse,
  ...shelfWords(choices),
});

/** What still stands in the way of approving the list. @param {Choices} choices @param {Map<string, string>} words @param {{ fits: boolean }} fit */
export function problemsIn(choices, words, fit) {
  const { episodes, hook, contentNote } = choices;
  const problems = [];
  if (!fit.fits) problems.push('The book does not fit: too few moments have enough scenes around them.');
  if (!episodes.length) problems.push('Choose at least one moment.');
  for (const { episode, moment, core, content } of episodes) {
    if (words.get(moment.sentence) !== moment.kn) problems.push(`Episode ${episode}: the book's text has changed since its moment was chosen. Choose the moment again.`);
    if (!core) problems.push(`Episode ${episode}: confirm the before and after and the big question.`);
    if (!content) problems.push(`Episode ${episode}: decide the content note.`);
  }
  if (episodes.length && !hook) problems.push('Confirm the one line for the shelf.');
  const marked = markedSubjects(choices);
  if (marked.length && !contentNote) problems.push("Confirm the book's content note.");
  else if (marked.length && contentNote?.subjects.join() !== marked.join()) problems.push("The book's content note was written for other subjects than its episodes have now. Confirm it again.");
  return problems;
}

/** @param {import('./books.js').Book} book @param {Choices} choices @param {Map<string, string>} words */
export const listApproval = async (book, choices, words) => (await approvalsOf(book)).state(EPISODE_LIST, episodeListContent(choices, words));
