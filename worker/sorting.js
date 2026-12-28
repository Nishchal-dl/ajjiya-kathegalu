// Decides what a question is about, and whether the listener can be told the answer yet.

/** @typedef {import('./episodes.js').Material} Material */
/**
 * - `answerable`: by what the listener has heard so far
 * - `about-ajji`: by her profile
 * - `not-sure`: the book may hold an answer, but too doubtfully to say anything about it
 *
 * `graphic` says that they want to hear how something painful was done or what it looked like, which she
 * won't go into.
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
  /** With "you" in the question, a hint that it is about Ajji is enough: one about her father scored 0.08, and ones about the story 0.02 or less. */
  hers: 0.05,
  /** Asking to say it again costs little. */
  unclear: 0.4,
  /** Both scores below this: the book is silent. */
  silent: 0.1,
  /** From here on, an answer is there. */
  found: 0.2,
  /** Answered so far this clearly, it doesn't matter that more comes later. */
  sure: 0.5,
  /** From here on, they want graphic detail. Real questions that did scored 0.90 or more, and others 0.26 or less. */
  graphic: 0.5,
};

/** Said only when there was an exchange before this question. */
const FOLLOW_UP = ' `previous` is what the listener asked just before, and what she said. It only shows what `question` refers to.';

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
  graphic: {
    type: 'noul',
    instructions: 'Does the `question` ask to hear how a death, beating, abuse or injury was carried out, or what the wounds or body looked like?',
    criteria: {
      true: 'It asks for the method or the physical details of something violent or deadly',
      false: 'It asks about anything else, or only whether, when or why something painful happened',
    },
  },
  later: { type: 'noul', instructions: 'Do the sentences in `later` answer the `question`, at least in part?' },
};

/**
 * One request to Prism. It may see what comes later, because it writes nothing: only the sort leaves here.
 * @param {import('../shared/sarvam.js').Sarvam} sarvam
 * @param {import('./answers.js').Heard & { woman: string, told: Material, later: Material }} asked
 * @param {AbortSignal} signal @returns {Promise<{ sort: Sort, graphic: boolean }>}
 */
export async function sortQuestion(sarvam, { question, previous, woman, told, later }, signal) {
  const wordsOf = (/** @type {Material} */ { sentences, lifeMap }) => [...sentences, ...lifeMap].map(({ kn }) => kn);
  const answers = await sarvam.prism({
    state: { question, ...(previous && { previous }), woman, told: wordsOf(told), later: wordsOf(later) },
    questions: previous ? Object.fromEntries(Object.entries(questions).map(([id, one]) => [id, { ...one, instructions: one.instructions + FOLLOW_UP }])) : questions,
    signal,
  });
  const { about, graphic } = answers;
  if (about.type !== 'choice' || graphic.type !== 'noul' || answers.told.type !== 'noul' || answers.later.type !== 'noul') throw new Error('Prism answered in another way');
  return { sort: sortOf(question, about, answers.told.noul, answers.later.noul), graphic: graphic.noul >= CUT_OFFS.graphic };
}

/** "You" and "your", which only Ajji can be. */
const YOU = /(?<!\p{Script=Kannada})(ನೀ(ವು|ನು|ವೇ|ನೇ|ವ್|ನ್)|ನಿ(ಮ್ಮ|ನ್ನ|ಮಗ|ನಗ|ಮ್ಗ|ಂಗ|ನ್ಗ|ಮ್))/u;

/** @param {string} question @param {Extract<import('../shared/sarvam.js').PrismAnswer, { type: 'choice' }>} about @param {number} before @param {number} after @returns {Sort} */
function sortOf(question, about, before, after) {
  if ((about.probabilities.real ?? 0) >= CUT_OFFS.real) return 'ai-character';
  if ((about.probabilities.unclear ?? 0) >= CUT_OFFS.unclear) return 'not-heard';
  if (about.choice === 'ajji') return 'about-ajji';
  // "What did your father do?" was taken for one about the story, and answered with the woman's uncle.
  if (YOU.test(question) && (about.probabilities.ajji ?? 0) >= CUT_OFFS.hers && before < CUT_OFFS.sure) return 'about-ajji';
  if (about.choice === 'other' && Math.max(before, after) < CUT_OFFS.found) return 'off-topic';
  if (Math.max(before, after) < CUT_OFFS.silent) return 'not-in-book';
  if (before >= CUT_OFFS.sure || before >= after) return before >= CUT_OFFS.found ? 'answerable' : 'not-sure';
  return after >= CUT_OFFS.found ? 'coming-later' : 'not-sure';
}
