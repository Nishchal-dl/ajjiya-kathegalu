// Decides what a question is about, and whether the listener can be told the answer yet.

/** @typedef {import('./episodes.js').Material} Material */
/**
 * - `answerable`: by what the listener has heard so far
 * - `about-ajji`: by her profile
 * - `not-sure`: the book may hold an answer, but too doubtfully to say anything about it
 * @typedef {'answerable' | 'about-ajji' | 'not-sure' | 'not-in-book' | 'coming-later' | 'off-topic' | 'ai-character' | 'not-heard'} Sort
 */

/**
 * NOT TUNED: chosen from about 25 questions typed on a laptop, and to be looked at again with real ones.
 * There, an answer that is in the text scored 0.19 to 0.92, one that comes later only 0.25 to 0.43, and
 * one that isn't there 0.07 or less.
 *
 * They lean away from the worst mistakes. Nothing after the listener's place can be given away, because
 * only this verdict leaves here. Saying that the book is silent when it isn't is a false claim about the
 * book, so both scores must be very low for that, and between that and a clear score she isn't sure.
 */
const CUT_OFFS = {
  /** She must never leave it open whether she is real, so a hint is enough. */
  real: 0.3,
  /** Asking to say it again costs little. */
  unclear: 0.4,
  /** Both scores below this: the book is silent. */
  silent: 0.1,
  /** From here on, an answer is there. */
  found: 0.2,
  /** Answered so far this clearly, it doesn't matter that more comes later. */
  sure: 0.5,
};

/** @type {Record<string, import('../shared/sarvam.js').PrismQuestion>} */
const questions = {
  about: {
    type: 'choice',
    instructions:
      'A listener interrupted Ajji, a storytelling grandmother in an app, while she told the true story of `woman` from her book. `question` is what they said, as a machine heard it. What is it about?',
    criteria: {
      story: "The woman, her family, her life, her times, her book, or anything that happens in the story",
      ajji: 'Ajji herself: her name, age, home, family, work, habits or opinions',
      real: 'Whether Ajji is real, alive or human, or is a machine, a recording or an AI',
      other: 'Something else: news, weather, homework, general knowledge, or an order to the app',
      unclear: 'Nothing that can be made out: noise, stray words, or talk that is not meant for Ajji',
    },
  },
  told: { type: 'noul', instructions: 'Do the sentences in `told` answer the `question`, at least in part?' },
  later: { type: 'noul', instructions: 'Do the sentences in `later` answer the `question`, at least in part?' },
};

/**
 * One request to Prism. It may see what comes later, because it writes nothing: only the sort leaves here.
 * @param {import('../shared/sarvam.js').Sarvam} sarvam
 * @param {{ question: string, woman: string, told: Material, later: Material }} asked
 * @param {AbortSignal} signal @returns {Promise<Sort>}
 */
export async function sortQuestion(sarvam, { question, woman, told, later }, signal) {
  const wordsOf = (/** @type {Material} */ { sentences, lifeMap }) => [...sentences, ...lifeMap].map(({ kn }) => kn);
  const answers = await sarvam.prism({ state: { question, woman, told: wordsOf(told), later: wordsOf(later) }, questions, signal });
  const { about } = answers;
  if (about.type !== 'choice' || answers.told.type !== 'noul' || answers.later.type !== 'noul') throw new Error('Prism answered in another way');
  const before = answers.told.noul;
  const after = answers.later.noul;

  if ((about.probabilities.real ?? 0) >= CUT_OFFS.real) return 'ai-character';
  if ((about.probabilities.unclear ?? 0) >= CUT_OFFS.unclear) return 'not-heard';
  if (about.choice === 'ajji') return 'about-ajji';
  if (about.choice === 'other' && Math.max(before, after) < CUT_OFFS.found) return 'off-topic';
  if (Math.max(before, after) < CUT_OFFS.silent) return 'not-in-book';
  if (before >= CUT_OFFS.sure || before >= after) return 'answerable';
  return after >= CUT_OFFS.found ? 'coming-later' : 'not-sure';
}
