// Asks Prism about every line and scene of a script that has not been checked as it now stands. It only
// keeps the scores: a line that fails is flagged for Claude and then a person, and never rewritten here.
import { oneWord, onlyHerOwn, wholeLine } from '../../shared/checks.js';
import { usageOf } from '../../shared/sarvam.js';
import { printOf } from '../approvals.js';
import { aroundOf, checksOf, contrastState, failuresOf, keepRun, saveScenes, sceneState } from '../checks.js';
import { readChoices } from '../choices.js';
import { fingerprint } from '../files.js';
import { saveMade } from '../made-for-lines.js';
import { paidRun } from '../paid.js';
import { contrast, onlyImagined, sceneQuestions } from '../prism-questions.js';
import { openScript } from '../script.js';
import { passagesOf } from '../sources.js';

/** @typedef {import('../../shared/sarvam.js').PrismQuestion} PrismQuestion */
/** @typedef {import('../checks.js').CheckedLine} CheckedLine */
/** @typedef {import('../checks.js').Scores} Scores */
/** @typedef {import('../script.js').OpenScript} OpenScript */

/** @type {import('../steps.js').Step} */
export default {
  name: 'score',
  needs: ['load-draft'],
  forEpisode: true,
  summary: 'Check every line against its passages, and every scene. Paid for',
  options: { yes: 'Spend the estimate without asking' },

  async run(context, book, number) {
    const { print } = context;
    const episode = /** @type {number} */ (number);
    const view = /** @type {OpenScript} */ (await openScript(book, episode));
    const checks = await checksOf(book, episode, view);
    if (checks.isChecked) print(`All ${checks.lines.length} lines have been checked as they are now.`);
    else {
      const { cite } = await passagesOf(book);
      /** One request each. The same question about the same words is asked once. @type {Map<string, import('../paid.js').Job>} */
      const jobs = new Map();
      /** @param {string} name @param {unknown} state @param {Record<string, PrismQuestion>} questions @returns {(found: Map<string, any>) => Record<string, number>} */
      const ask = (name, state, questions) => {
        const key = `${name}-${fingerprint([state, questions])}`;
        jobs.set(key, {
          key,
          estimate: [['sarvam-prism', usageOf.prism(state, questions)]],
          async run({ sarvam }) {
            const answers = await sarvam.prism({ state, questions });
            return Object.fromEntries(Object.entries(answers).map(([id, answer]) => [id, /** @type {{ noul: number }} */ (answer).noul]));
          },
        });
        return (found) => found.get(key);
      };

      const lines = checks.lines.filter((l) => !l.isCurrent).map((checked) => ({ checked, scoresIn: askAbout(checked, cite, ask) }));
      const scenes = checks.scenes.filter((s) => !s.scores).map(({ part }) => ({ part, state: sceneState(part), found: ask('scene', sceneState(part), sceneQuestions) }));
      const ends = contrastState(view.parts);
      const contrasts = checks.contrast === null ? ask('contrast', ends, { contrast }) : null;

      const found = await paidRun(context, { step: 'score', book, episode, doing: `Check ${count(lines.length, 'line')} and ${count(scenes.length, 'scene')}`, jobs: [...jobs.values()] });

      const scored = new Map(lines.map(({ checked, scoresIn }) => [checked.line.id, scoresIn(found)]));
      const run = {
        lines: lines.map(({ checked: { line: { id, type, kn, sentences }, part } }) => {
          const scores = /** @type {Scores} */ (scored.get(id));
          return { line: id, part: part.key, type, kn, sentences, scores, fails: failuresOf(scores) };
        }),
        scenes: scenes.map(({ part, found: of }) => ({ part: part.key, .../** @type {import('../checks.js').SceneScores} */ (of(found)) })),
        contrast: contrasts ? contrasts(found).contrast : null,
      };
      // The record first: if this is cut short, the next run finds the answers saved and goes on.
      await keepRun(book, episode, run);
      await saveScenes(book, episode, {
        ...Object.fromEntries(scenes.map(({ part, state, found: of }) => [part.key, { from: printOf(state), made: of(found) }])),
        ...(contrasts ? { contrast: { from: printOf(ends), made: run.contrast } } : {}),
      });
      await saveMade(book, episode, view, 'score', scored);
    }

    const now = checks.isChecked ? checks : await checksOf(book, episode, view);
    const failing = now.lines.filter((l) => l.fails.length);
    print(`${failing.length} of ${count(now.lines.length, 'line')} ${failing.length === 1 ? 'is' : 'are'} flagged, and ${now.waiting.length} ${now.waiting.length === 1 ? 'waits' : 'wait'} for a person's decision.`);
    for (const { part, lacks, isTooMany } of now.scenes) {
      if (lacks.length) print(`Scene ${part.label} may have no ${lacks.join(' and no ')}.`);
      if (isTooMany) print(`More than a third of scene ${part.label} is flagged. Think about drafting it again, or changing the plan.`);
    }
    if (now.hasContrast === false) print('The opening may not contrast with the ending.');
    if (now.forClaude.length) print(`Next, let Claude compare the flagged lines with the page: node pipeline prepare-recheck ${book.name} ${episode}`);
    else if (now.waiting.length) print(`Next, decide on them: node pipeline settle ${book.name} ${episode}`);
  },

  status: (book) =>
    eachChecked(book, (episode, { lines, unchecked, isChecked, isScored }) => {
      if (isChecked) return { episode, state: 'done', note: `${lines.length} lines, ${lines.filter((l) => l.fails.length).length} flagged` };
      if (!isScored) return { episode, state: 'to do' };
      return { episode, state: 'out of date', note: unchecked ? `${count(unchecked, 'line')} changed, or came just after a change` : 'some scenes have changed' };
    }),
};

/**
 * What to ask about one line, leaving out what is still known. Its words go together in one request.
 * @param {CheckedLine} checked @param {(id: string) => import('../../shared/published.js').Passage} cite
 * @param {(name: string, state: unknown, questions: Record<string, PrismQuestion>) => (found: Map<string, any>) => Record<string, number>} ask
 * @returns {(found: Map<string, any>) => Scores}
 */
function askAbout({ line: { type, kn, sentences, job }, asked, scores }, cite, ask) {
  const { claim, before, narrator } = asked;
  // She must say who translated the book, which is a fact. The real Prism gave such a line 0.13.
  if (job === 'translated') return () => ({ whole: null, words: null, own: null, around: null });
  if (type !== 'book') {
    const own = ask('own', { line: kn }, { own: type === 'aside' ? onlyHerOwn : onlyImagined });
    return (found) => ({ whole: null, words: null, own: own(found).own, around: null });
  }
  const passages = sentences.map((id) => cite(id).kn);
  const whole = ask('whole', { narrator, before, passages, claim }, { whole: wholeLine });
  const words = wordsToAsk(claim);
  const each = scores?.words || !words.length ? null : ask('words', { passages, claim }, Object.fromEntries(words.map((word, i) => [`w${i + 1}`, oneWord(word)])));
  return (found) => ({
    whole: whole(found).whole,
    words: scores?.words ?? words.map((word, i) => [word, /** @type {any} */ (each)(found)[`w${i + 1}`]]),
    own: null,
    around: aroundOf(asked),
  });
}

/** "She", "to him", "theirs" and so on, but not "her brother", which names somebody. */
const PRONOUN = /^[ಅಇ]ವ[ಳನರ](್ನ|ನ್ನ?[ುೂೇ]?|[ುೂೇ]|ಿಗ(ೆ|ೇ|ೂ|ೋಸ್ಕರ|ಾಗಿ)|ಿಂದ[ುೂೇ]?|ಲ್ಲಿ|ದ[ುೂೇ])?$/u;
/**
 * Each word once, exactly as the line has it, so that it can be marked there. A single letter says nothing
 * by itself. Neither does a pronoun: the page says "I" or a name where she says "she", so the real Prism
 * gave ಅವಳಿಗೇ 0.08 in a true line. Whom it means is for the whole-line check. @param {string} claim
 */
const wordsToAsk = (claim) => [...new Set(claim.match(/[\p{L}\p{M}\p{N}\u200B-\u200D]+/gu) ?? [])].filter((word) => [...word].length > 1 && !PRONOUN.test(word));

/** @param {number} n @param {string} what */
const count = (n, what) => `${n} ${what}${n === 1 ? '' : 's'}`;

/** The status of a step about each episode's checks. @param {import('../books.js').Book} book @param {(episode: number, checks: import('../checks.js').Checks, view: OpenScript) => import('../steps.js').Status | Promise<import('../steps.js').Status>} statusOf @returns {Promise<import('../steps.js').Status | import('../steps.js').Status[]>} */
export async function eachChecked(book, statusOf) {
  const { episodes } = await readChoices(book);
  if (!episodes.length) return { state: 'to do' };
  return Promise.all(
    episodes.map(async ({ episode }) => {
      const view = await openScript(book, episode);
      if (!view?.parts.some((p) => p.isWritten)) return { episode, state: /** @type {const} */ ('to do') };
      return statusOf(episode, await checksOf(book, episode, view), view);
    }),
  );
}
