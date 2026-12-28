// The screen where a person chooses the moments of a book's episodes.
import * as v from 'valibot';
import { approvalsOf } from '../approvals.js';
import { Core, EPISODE_LIST, episodeListContent, markedSubjects, problemsIn, readChoices, saveChoices, Words } from '../choices.js';
import { Refusal } from '../files.js';
import { eventOf, fitCheck } from '../fit.js';
import { bookSentences, readLifeMap } from '../life-map.js';
import { fitOf } from '../steps/map.js';
import { action } from './action.js';
import { Both, ContentNote } from '../../shared/published.js';

/** @typedef {import('../books.js').Book} Book */
/** @typedef {import('../choices.js').Choices} Choices */
/** @typedef {import('../choices.js').ChosenEpisode} ChosenEpisode */
/** @typedef {Awaited<ReturnType<typeof show>>['data']} ChooseData */

const episode = v.number();

/** @param {Book} book */
async function show(book) {
  const [lifeMap, sentences, choices] = await Promise.all([readLifeMap(book), bookSentences(book), readChoices(book)]);
  const words = new Map(sentences.map((s) => [s.id, s.kn]));
  const fit = await fitOf(book, lifeMap, sentences);
  const chosen = choices.episodes.map((e) => e.moment.sentence).filter((id) => words.has(id));
  return {
    data: {
      lifeMap,
      sentences,
      choices,
      /** What the book's content note must name. */
      marked: markedSubjects(choices),
      fit,
      /** The same check on the chosen moments alone: do they get in each other's way? */
      chosenFit: fitCheck(lifeMap.timeline, chosen, [...words.keys()]),
    },
    approvable: { [EPISODE_LIST]: { content: episodeListContent(choices, words), problems: problemsIn(choices, words, fit) } },
  };
}

/** @type {import('./screens.js').Screen} */
export default {
  name: 'choose',
  title: 'Choose the moments',
  show,
  actions: {
    /** Makes a sentence the moment of a new episode, or of the one given. */
    moment: action(v.strictObject({ sentence: v.string(), episode: v.nullable(episode) }), async (book, { sentence, episode: number }) => {
      const sentences = await bookSentences(book);
      const found = sentences.find((s) => s.id === sentence);
      if (!found) throw new Refusal(`The book has no sentence ${sentence}.`);
      const choices = await readChoices(book);
      if (choices.episodes.some((e) => e.moment.sentence === sentence && e.episode !== number)) throw new Refusal('That sentence is already the moment of another episode.');
      /** Another moment needs its own before and after, question and content note. @type {Omit<ChosenEpisode, 'episode'>} */
      const fresh = { moment: { sentence, page: found.page, kn: found.kn }, core: null, content: null };
      if (number === null) choices.episodes.push({ episode: Math.max(0, ...choices.episodes.map((e) => e.episode)) + 1, ...fresh });
      else Object.assign(chosen(choices, number), fresh);
      await save(book, choices);
    }),

    remove: action(v.strictObject({ episode }), async (book, { episode: number }) => {
      const choices = await readChoices(book);
      chosen(choices, number);
      await save(book, { ...choices, episodes: choices.episodes.filter((e) => e.episode !== number) });
    }),

    /** Confirms what happens, the before and after, and the big question. */
    core: action(v.strictObject({ episode, core: Core }), async (book, { episode: number, core }) => {
      const choices = await readChoices(book);
      chosen(choices, number).core = core;
      await saveChoices(book, choices);
    }),

    /** Decides the content note. Null means that the episode needs none. */
    content: action(v.strictObject({ episode, note: v.nullable(ContentNote) }), async (book, { episode: number, note }) => {
      const choices = await readChoices(book);
      chosen(choices, number).content = { note };
      await saveChoices(book, choices);
    }),

    /** The one line about the book on the shelf. */
    hook: action(v.strictObject({ hook: Words }), async (book, { hook }) => {
      await saveChoices(book, { ...(await readChoices(book)), hook });
    }),

    /** The words of the book's content note. Its subjects are always those of its marked episodes. */
    'content-note': action(v.strictObject({ text: Words }), async (book, { text }) => {
      const choices = await readChoices(book);
      const subjects = markedSubjects(choices);
      if (!subjects.length) throw new Refusal('No episode has a content note, so the book needs none.');
      await saveChoices(book, { ...choices, contentNote: { text, subjects } });
    }),

    excuse: action(v.strictObject({ excuse: v.nullable(Both) }), async (book, { excuse }) => {
      await saveChoices(book, { ...(await readChoices(book)), excuse });
    }),
  },
};

/** @param {Choices} choices @param {number} number */
function chosen({ episodes }, number) {
  const found = episodes.find((e) => e.episode === number);
  if (!found) throw new Refusal(`There is no episode ${number} in the list.`);
  return found;
}

/**
 * Until the list is first approved, episodes are numbered in the order their moments happened. After
 * that a number may already name a plan, so it stays, and a new episode goes to the end.
 * @param {Book} book @param {Choices} choices
 */
async function save(book, choices) {
  if ((await approvalsOf(book)).at(EPISODE_LIST) === null) {
    const { timeline } = await readLifeMap(book);
    const ids = (await bookSentences(book)).map((s) => s.id);
    const at = new Map(choices.episodes.map((e) => [e, [eventOf(e.moment.sentence, timeline, ids), ids.indexOf(e.moment.sentence)]]));
    const place = (/** @type {ChosenEpisode} */ e) => /** @type {number[]} */ (at.get(e));
    choices.episodes.sort((a, b) => place(a)[0] - place(b)[0] || place(a)[1] - place(b)[1]);
    choices.episodes.forEach((e, i) => (e.episode = i + 1));
  }
  await saveChoices(book, choices);
}
