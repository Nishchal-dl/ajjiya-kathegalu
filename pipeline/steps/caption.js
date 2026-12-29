// Writes the English caption of every line, with Sarvam 105B, from the Kannada that a person approved.
// Then Prism is asked whether each caption adds nothing and means the same. It only flags: a person
// decides on every caption in the second review.
import { AJJI } from '../../shared/ajji.js';
import { usageOf } from '../../shared/sarvam.js';
import { asShe } from '../../shared/caption-person.js';
import { fingerprint, Refusal } from '../files.js';
import { saveMade } from '../made-for-lines.js';
import { oneForEach } from '../one-each.js';
import { paidRun } from '../paid.js';
import { BadLine, inEnglish } from '../plain-lines.js';
import { captionQuestions } from '../prism-questions.js';
import { openScript } from '../script.js';
import { secondReviewOf } from '../second-review.js';
import { passagesOf } from '../sources.js';
import { eachReviewed, lines } from './second-review.js';

/** @typedef {import('../script.js').OpenScript} OpenScript */
/** @typedef {import('../script.js').ScriptLine} ScriptLine */
/** @typedef {import('../second-review.js').Caption} Caption */
/** `id` is its place among the lines asked about, since a model copies a number better than a random ID. @typedef {{ id: string, line: ScriptLine, part: OpenScript['parts'][number] }} Item */

/** How many lines before it the check sees. */
const BEFORE = 3;

/** @type {import('../steps.js').Step} */
export default {
  name: 'caption',
  needs: ['script'],
  forEpisode: true,
  summary: 'Write the English caption of every line, and check that it adds nothing. Paid for',
  options: { yes: 'Spend the estimates without asking' },

  async run(context, book, number) {
    const episode = /** @type {number} */ (number);
    const { print } = context;
    const view = /** @type {OpenScript} */ (await openScript(book, episode));
    const { uncaptioned } = await secondReviewOf(book, episode, view);
    /** @type {Item[]} */
    let missing = [];
    if (uncaptioned.length) {
      const { cite } = await passagesOf(book);
      const items = uncaptioned.map(({ line, part }, i) => ({ id: String(i + 1), line, part }));
      const found = await oneForEach(context, {
        step: 'caption',
        book,
        episode,
        name: 'captions',
        doing: `Write the captions of ${lines(items.length)}`,
        items,
        sizes: [30, 6, 1],
        groupOf: ({ part }) => part.key,
        request: (some) => request(book, view, some, cite),
      });
      missing = found.missing;
      /** @param {string} en @returns {Caption} */
      const written = (en) => ({ en, by: 'sarvam', added: null, wrong: null });
      await saveMade(book, episode, view, 'caption', new Map(items.flatMap(({ id, line }) => (found.lines.has(id) ? [[line.id, written(/** @type {{ en: string }} */ (found.lines.get(id)).en)]] : []))));
    }

    const { captions, uncheckedCaptions } = await secondReviewOf(book, episode, view);
    if (uncheckedCaptions.length) {
      const jobs = uncheckedCaptions.map(({ line, caption }) => {
        const at = captions.findIndex((c) => c.line === line);
        const state = {
          speaker: line.type === 'book' ? `the storyteller, ${AJJI.calledBy.en}, who tells the life of ${book.settings.woman.en}` : `the storyteller, ${AJJI.calledBy.en}`,
          before: captions.slice(Math.max(0, at - BEFORE), at).map((c) => c.line.kn),
          line: line.kn,
          caption: /** @type {Caption} */ (caption).en,
        };
        return { line: line.id, caption: /** @type {Caption} */ (caption), state, key: `check-${fingerprint([state, captionQuestions])}` };
      });
      const answers = await paidRun(context, {
        step: 'caption',
        book,
        episode,
        doing: `Check ${jobs.length} caption${jobs.length === 1 ? '' : 's'}`,
        jobs: [...new Map(jobs.map((job) => [job.key, job])).values()].map(({ key, state }) => ({
          key,
          estimate: [['sarvam-prism', usageOf.prism(state, captionQuestions)]],
          async run({ sarvam }) {
            const { added, wrong } = /** @type {Record<string, { noul: number }>} */ (/** @type {unknown} */ (await sarvam.prism({ state, questions: captionQuestions })));
            return { added: added.noul, wrong: wrong.noul };
          },
        })),
      });
      await saveMade(book, episode, view, 'caption', new Map(jobs.map(({ line, caption, key }) => [line, { ...caption, ...answers.get(key) }])));
    }
    if (missing.length) throw new Refusal(`Sarvam never gave the captions of ${lines(missing.length)}. The others are saved. Run this again, or write them yourself on the review page.`);

    const now = await secondReviewOf(book, episode, view);
    const doubts = now.captions.filter((c) => c.doubt && !c.isApproved).length;
    print(`All ${lines(now.captions.length)} have a caption. ${doubts} may be wrong, and wait${doubts === 1 ? 's' : ''} for your decision one by one.`);
    print(`Next, approve them: node pipeline second-review ${book.name} ${episode}`);
  },

  status: (book) =>
    eachReviewed(book, (episode, { captions, uncaptioned, uncheckedCaptions }) => {
      if (uncaptioned.length) return { episode, state: 'to do', ...(uncaptioned.length < captions.length ? { note: `${lines(uncaptioned.length)} without one` } : {}) };
      if (uncheckedCaptions.length) return { episode, state: 'to do', note: `${lines(uncheckedCaptions.length)} not checked` };
      return { episode, state: 'done', note: lines(captions.length) };
    }),
};

const kinds = {
  book: 'BOOK',
  aside: 'ASIDE',
  dramatised: 'IMAGINED',
};

/**
 * @param {import('../books.js').Book} book @param {OpenScript} view @param {Item[]} some Lines of one part. @param {(id: string) => import('../../shared/published.js').Passage} cite
 * @returns {import('../plain-lines.js').Request<{ id: string, en: string }>}
 */
function request({ settings: { woman } }, view, some, cite) {
  const [{ part }] = some;
  const wanted = new Map(some.map((item) => [item.line.id, item]));
  const byId = new Map(some.map((item) => [item.id, item.line]));
  const all = view.parts.flatMap((p) => p.lines);
  const start = all.indexOf(part.lines[0]);
  return {
    system: `You write English subtitles for a story told aloud in everyday spoken Kannada. The storyteller is ${AJJI.calledBy.en}, a grandmother of 72. She tells one listener, whom she calls ಮಗು ("child"), the true life of ${woman.kn} (${woman.en}).
A subtitle says in plain, natural, spoken English exactly what the line says. Add nothing: no detail, reason, feeling or explanation that is not in the line, even if it is true or stands in the book. Leave nothing out, and soften nothing.
Answer only with lines in the form asked for. Nothing before or after.`,
    prompt: `Each line is one of three kinds:
- BOOK: ಅವಳು is "she". ${AJJI.calledBy.en} tells of ${woman.en}, and never speaks as her. Only words that somebody is quoted as saying may have "I" or "my".
- ASIDE: ${AJJI.calledBy.en} speaks of herself or to the listener, so ನಾನು is "I" and ನನ್ನ is "my".
- IMAGINED: a small detail that she says she is imagining. Keep the words that say so.

Under a BOOK line, "from" is what the line was made from. Use it only to choose the right meaning of her words. The book says more than she does: never put anything into the subtitle that is only there.

${start > 0 ? `JUST BEFORE\n${all.slice(Math.max(0, start - 3), start).map((l) => `* ${l.kn}`).join('\n')}\n\n` : ''}THE WHOLE ${part.scene ? `SCENE. Where: ${part.scene.place.en}. What she does: ${part.scene.action.en}` : part.label.toUpperCase()}
${part.lines
  .flatMap((line) => [
    // No "|" here: the real model copied the form of this list into its answer.
    `${wanted.has(line.id) ? `Line ${wanted.get(line.id)?.id}` : '*'} (${kinds[line.type]}): ${line.kn}`,
    ...(wanted.has(line.id) ? line.sentences.map((id) => `    from: ${asShe(cite(id).en)}`) : []),
  ])
  .join('\n')}

Take care with these:
- ಒಬ್ಬಳೇ and ಒಬ್ಬನೇ mostly mean "alone", not "the only one": ನಾನು ಮನೇಲಿ ಒಬ್ಬಳೇ ಇರೋದು is "I live alone at home".
- Keep who does what, "not", numbers and times exactly, and a question a question.
- Keep the tense of the line, even when "from" has another: ನೋಡ್ತಾಳೆ is "watches", not "watched".
- When the line doesn't say who does it, don't name anybody: ನೀರು ತರ್ಬೇಕು is "Water has to be fetched", not "She has to fetch water".
- Spell each name the same way everywhere.

Write one line for every numbered line, all ${some.length} of them, in the same order. Lines marked * are only there to be read:
CAPTION | number | the line in English
For example, for a line 41 and a line 42 of another story:
CAPTION | 41 | She shuts the door.
CAPTION | 42 | Were you ever afraid of the dark, child?`,
    maxTokens: 200 + some.length * 120,
    kinds: {
      CAPTION: (id, en) => {
        const line = byId.get(id);
        if (!line) throw new BadLine(`${id} is not a line to caption`);
        inEnglish(en, 'the caption');
        if (/[([]/.test(en) && !/[([]/.test(line.kn)) throw new BadLine('it explains something in brackets. Say only what the line says');
        const other = /[^\p{Script=Latin}\p{Script=Common}\p{Script=Inherited}]/u.exec(en)?.[0];
        if (other) throw new BadLine(`"${other}" is not an English letter`);
        return { id, en };
      },
    },
  };
}
