// Puts every sentence an episode uses into English, with Sarvam 105B: those of its plan, for passages
// and answers, and those of its reading pages. Nobody checks this English, and listeners are told so.
import { readChoices } from '../choices.js';
import { Refusal } from '../files.js';
import { oneForEach } from '../one-each.js';
import { BadLine, inEnglish } from '../plain-lines.js';
import { episodeSources, prepared, savePrepared } from '../sources.js';

/** @typedef {import('../life-map.js').BookSentence} BookSentence */

/** @type {import('../steps.js').Step} */
export default {
  name: 'translate',
  needs: ['plan'],
  forEpisode: true,
  summary: "Put the sentences of an episode's plan and reading pages into English. Paid for",
  options: { yes: 'Spend the estimate without asking' },

  async run(context, book, number) {
    const episode = /** @type {number} */ (number);
    const { all, inBook, story } = /** @type {NonNullable<Awaited<ReturnType<typeof episodeSources>>>} */ (await episodeSources(book, episode));
    const there = await prepared(book, 'english', all);
    const items = all.filter((s) => !there.has(s.id));
    if (!items.length) return context.print(`All ${all.length} sentences are already in English.`);
    if (there.size) context.print(`${there.size} of ${all.length} sentences are already in English.`);

    const { lines, missing } = await oneForEach(context, {
      step: 'translate',
      book,
      episode,
      name: 'english',
      doing: `Put ${items.length} sentences into English`,
      items,
      sizes: [30, 8, 1],
      request: (some) => request(book, some, inBook, story),
    });
    await savePrepared(book, 'english', items.flatMap((sentence) => (lines.has(sentence.id) ? [{ sentence, words: /** @type {{ en: string }} */ (lines.get(sentence.id)).en }] : [])));
    if (missing.length) {
      throw new Refusal(`Sarvam never gave the English of ${missing.length} sentences: ${missing.map((s) => s.id).join(', ')}. The others are saved. Check the text of these on their pages, or take them out of the plan.`);
    }
    context.print(`All ${all.length} sentences are in English, in ${book.at('english.json')}. Nobody has checked it.`);
  },

  async status(book) {
    const { episodes } = await readChoices(book);
    if (!episodes.length) return { state: 'to do' };
    return Promise.all(
      episodes.map(async ({ episode }) => {
        const sources = await episodeSources(book, episode);
        if (!sources) return { episode, state: /** @type {const} */ ('to do') };
        const { size } = await prepared(book, 'english', sources.all);
        const left = sources.all.length - size;
        return left ? { episode, state: /** @type {const} */ ('to do'), note: `${left} of ${sources.all.length} sentences have no English` } : { episode, state: /** @type {const} */ ('done'), note: `${size} sentences` };
      }),
    );
  },
};

/**
 * @param {import('../books.js').Book} book @param {BookSentence[]} some In the book's order. @param {BookSentence[]} inBook @param {import('../timeline.js').Story} story
 * @returns {import('../plain-lines.js').Request<{ id: string, en: string }>}
 */
function request({ settings: { title, woman } }, some, inBook, story) {
  const wanted = new Map(some.map((s) => [s.id, s]));
  /** The sentences around each one, which the model may read but not translate. @type {Set<BookSentence>} */
  const shown = new Set();
  inBook.forEach((s, i) => wanted.has(s.id) && inBook.slice(Math.max(0, i - 2), i + 2).forEach((near) => shown.add(near)));
  /** @param {BookSentence} s */
  const part = (s) => {
    const parts = story.whole([s.id]);
    const at = parts.indexOf(s.id);
    return parts.length === 1 ? '' : at === 0 ? ' [goes on in the next sentence]' : at === parts.length - 1 ? ' [the rest of the sentence before]' : ' [the middle of a sentence]';
  };
  return {
    system: `You translate sentences of a Kannada book into English. The book is "${title.kn}" (${title.en}). It tells the life of ${woman.kn} (${woman.en}), and "I" in it is normally her.
Translate faithfully, in plain, natural English. Add nothing, leave nothing out, soften nothing, explain nothing. Keep who speaks: "I" stays "I". Spell names as they are said.
Answer only with lines in the form asked for, one for each sentence. Nothing before or after.`,
    prompt: `SENTENCES (ID | text). Those marked * are only there to help you understand the others: never translate them.
${inBook.filter((s) => shown.has(s)).map((s) => `${wanted.has(s.id) ? '' : '* '}${s.id} | ${s.kn}${part(s)}`).join('\n')}

Where a sentence is split in two, translate each part by itself, so that the two read on from one to the other.

Write one line for every sentence without a *, all ${some.length} of them, in the same order:
EN | ID | the sentence in English`,
    example: 'EN | 41.2 | The lamp had gone out.\nEN | 41.7 | I asked him where the key was.',
    maxTokens: 6_000,
    kinds: {
      EN: (id, en) => {
        const sentence = wanted.get(id);
        if (!sentence) throw new BadLine(`${id} is not a sentence to translate`);
        // A year or a row of stars has no letters to translate.
        if (!/\p{L}/u.test(sentence.kn)) return { id, en: en || sentence.kn };
        return { id, en: inEnglish(en, 'the translation') };
      },
    },
  };
}
