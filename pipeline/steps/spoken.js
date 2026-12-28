// The spoken source: each sentence of an episode's plan in everyday spoken Kannada, for Ajji to answer
// from. Claude writes it in Claude Code: one command prepares the sentences, the other loads the answer.
import { readChoices } from '../choices.js';
import { loadWork, prepareWork, stateOf } from '../claude-work.js';
import { BadLine, inKannada } from '../plain-lines.js';
import { episodeSources, prepared, savePrepared } from '../sources.js';
import { readWordList } from '../word-list.js';

/** @typedef {import('../books.js').Book} Book */
/** @typedef {import('../life-map.js').BookSentence} BookSentence */
/** @typedef {import('../steps.js').Step} Step */
/** @typedef {import('../steps.js').Status} Status */
/** @typedef {NonNullable<Awaited<ReturnType<typeof openWork>>>} Open */

/** @type {Step} */
export const prepareSpoken = {
  name: 'prepare-spoken',
  needs: ['plan'],
  forEpisode: true,
  summary: "Prepare the sentences of an episode's plan for Claude to put into spoken Kannada",
  options: {},

  async run(context, book, episode) {
    const { work, sentences } = /** @type {Open} */ (await openWork(book, /** @type {number} */ (episode)));
    if (!work) return context.print(`All ${sentences.length} sentences already have a spoken source.`);
    await prepareWork(context, book, work);
  },

  status: (book) =>
    eachEpisode(book, async (episode, { work, left, sentences }) => {
      if (!work) return { episode, state: 'done' };
      if ((await stateOf(book, work)).isPrepared) return { episode, state: 'done', note: `${left.length} sentences are ready for Claude` };
      return { episode, state: 'to do', note: `${left.length} of ${sentences.length} sentences have no spoken source` };
    }),
};

/** @type {Step} */
export const loadSpoken = {
  name: 'load-spoken',
  needs: ['prepare-spoken'],
  forEpisode: true,
  summary: 'Check the spoken Kannada that Claude wrote, and load it',
  options: {},

  async run({ print }, book, episode) {
    const { work, left, sentences } = /** @type {Open} */ (await openWork(book, /** @type {number} */ (episode)));
    if (!work) return print(`All ${sentences.length} sentences already have a spoken source.`);
    const spoken = new Map((await loadWork(book, work)).map((line) => [line.id, line.spoken]));
    await savePrepared(book, 'spoken', left.map((sentence) => ({ sentence, words: /** @type {string} */ (spoken.get(sentence.id)) })));
    print(`The answer is loaded: ${left.length} sentences now have a spoken source. It is for Ajji's answers only, and is never shown or cited.`);
  },

  status: (book) =>
    eachEpisode(book, async (episode, { work, sentences }) => {
      if (!work) return { episode, state: 'done', note: `${sentences.length} sentences` };
      const { isPrepared, isAnswered, answer } = await stateOf(book, work);
      return { episode, state: 'to do', note: isAnswered ? `Claude has written ${answer}` : isPrepared ? `Claude Code must first write ${answer}` : undefined };
    }),
};

/** @param {Book} book @param {(episode: number, open: Open) => Promise<Status>} statusOf @returns {Promise<Status | Status[]>} */
async function eachEpisode(book, statusOf) {
  const { episodes } = await readChoices(book);
  if (!episodes.length) return { state: 'to do' };
  return Promise.all(
    episodes.map(async ({ episode }) => {
      const open = await openWork(book, episode);
      return open ? statusOf(episode, open) : { episode, state: /** @type {const} */ ('to do') };
    }),
  );
}

/** `work` is null when no sentence is left to do. Null until the plan is approved. @param {Book} book @param {number} episode */
async function openWork(book, episode) {
  const sources = await episodeSources(book, episode);
  if (!sources) return null;
  const there = await prepared(book, 'spoken', sources.used);
  const left = sources.used.filter((s) => !there.has(s.id));
  return { sentences: sources.used, left, work: left.length ? spokenWork(book, episode, left, sources.sceneOf, await readWordList(book.root)) : null };
}

/**
 * @param {Book} book @param {number} episode @param {BookSentence[]} left @param {(id: string) => string} sceneOf @param {{ say: string, not: string, en: string }[]} words
 * @returns {import('../claude-work.js').Work<{ id: string, spoken: string }>}
 */
function spokenWork({ name, settings: { title, woman } }, episode, left, sceneOf, words) {
  const ids = new Set(left.map((s) => s.id));
  return {
    name: 'spoken',
    episode,
    title: `Spoken source for episode ${episode} of ${title.en}`,
    load: `load-spoken ${name} ${episode}`,
    instructions: `## Your task

Put each sentence of the book into the Kannada that people speak at home. The book is "${title.kn}" (${title.en}). It tells the life of ${woman.kn} (${woman.en}), and "I" in it is normally her.

Ajji, a 72-year-old grandmother from Mysuru who tells this story aloud, will answer a listener's questions from your sentences. Nobody sees them, and they are never quoted as the book's words. A smaller model turns them into her answers, so any bookish word you leave in will come out of her mouth.

## Rules

1. **One line for each sentence, all ${left.length} of them.** Don't join, split or skip any, even one that repeats another.
2. **Say exactly what the sentence says.** Keep every person, place, number, reason and feeling. Add nothing, explain nothing, and leave nothing out.
3. **Keep who speaks.** "I" stays "I", and words in quotation marks stay that person's words.
4. **Speak, don't write.** Use the verb endings and short forms of everyday Mysuru speech, and ordinary words. Ask yourself: would someone at home say this?
5. **Kannada letters only.** Write an English word that people really use at home in Kannada letters.
6. A sentence can be split over two pages, and then its parts have two IDs. Keep them as two lines that read on.
7. Say painful things plainly and gently. Never add detail.

| The book writes | At home |
| --- | --- |
| ನಾನು ಮರುದಿನ ಶಾಲೆಗೆ ಹೋಗಲು ಪ್ರಾರಂಭಿಸಿದೆನು. | ನಾನು ಮಾರನೇ ದಿನಾನೇ ಸ್ಕೂಲಿಗೆ ಹೋಗೋಕೆ ಶುರು ಮಾಡ್ದೆ. |
| ಅವಳು ಪತ್ರವನ್ನು ಓದಿ ಮೌನವಾಗಿ ಕುಳಿತುಕೊಂಡಳು. | ಅವಳು ಪತ್ರ ಓದಿ ಸುಮ್ನೆ ಕೂತ್ಕೊಂಡ್ಲು. |
${words.length ? `\n## Word list\n\nAlways use the word on the left.\n\n| Say | Not | Meaning |\n| --- | --- | --- |\n${words.map((w) => `| ${w.say} | ${w.not} | ${w.en} |`).join('\n')}\n` : ''}
## The form of each line

The input gives \`ID | the book's sentence\`, in the order the story is told, with an empty line between scenes. For each, write:

\`\`\`
SPOKEN | ID | the sentence in spoken Kannada
\`\`\``,
    input: left.flatMap((s, i) => [...(i && sceneOf(s.id) !== sceneOf(left[i - 1].id) ? [''] : []), `${s.id} | ${s.kn}`]),
    kinds: {
      SPOKEN: (id, spoken) => {
        if (!ids.has(id)) throw new BadLine(`"${id}" is not a sentence in the input`);
        if (!spoken) throw new BadLine(`${id} is blank`);
        return { id, spoken: inKannada(spoken, 'the sentence') };
      },
    },
    faults(lines) {
      /** @type {Map<string, number>} */
      const times = new Map();
      for (const { id } of lines) times.set(id, (times.get(id) ?? 0) + 1);
      return left.flatMap(({ id }) => {
        const n = times.get(id) ?? 0;
        return n === 1 ? [] : [n ? `${id} has ${n} lines: keep one` : `${id} has no good line`];
      });
    },
  };
}
