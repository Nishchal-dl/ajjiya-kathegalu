// Decides what a listener said: what a question is about and whether they can be told the answer yet, and
// whether what they said after one of Ajji's questions is a reply to it.

/** @typedef {import('./episodes.js').Material} Material */
/**
 * - `answerable`: by what the listener has heard so far
 * - `about-ajji`: by her profile
 * - `not-sure`: the book may hold an answer, but too doubtfully to say anything about it
 *
 * `graphic` says that they want to hear how something painful was done or what it looked like, which she
 * won't go into.
 * @typedef {{ sort: Sort, graphic: boolean }} Sorted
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

/**
 * For what is said after one of Ajji's questions. NOT TUNED either: no real reply has been measured yet.
 * They lean towards taking it for a reply. To a reply she is kind in any case, but a reply that is taken
 * for a question is lost, and is told that the book doesn't say.
 */
const REPLY_CUT_OFFS = {
  /** From this probability on, it is a reply. */
  reply: 0.3,
  /** Then a line must be gentler. */
  painful: 0.4,
  /** A hint is enough: all that it changes is that she says a recorded line in place of a written one. */
  wantsToDie: 0.3,
};
/** Said plainly, nobody needs to be asked: wanting to die, suicide, not wanting to live. */
const WANTS_TO_DIE = /ಆತ್ಮಹತ್ಯೆ|ಸಾಯ(್|)ಬೇಕು|ಸಾಯೋಣ|ಸತ್ತ?(್ಹ?ೋ|ು ?ಹೋ)ಗ(್|)ಬೇಕು|ಬದುಕ(ೋಕೆ|ೋದು|ೋದೇ|ಲು|ು) (ಇಷ್ಟ ?ಇಲ್ಲ|ಇಷ್ಟವಿಲ್ಲ|ಬೇಡ|ಸಾಕ)/u;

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

/** @type {typeof questions} */
const replyQuestions = {
  ...questions,
  about: {
    type: 'choice',
    instructions:
      'Ajji, a storytelling grandmother in an app, stopped the true story of `woman` to ask the listener `her_question`. `question` is what the listener then said, as a machine heard it. What is it?',
    criteria: {
      reply: 'Something they tell Ajji: an answer to `her_question`, a guess about the story, also one said like a question, a feeling, a memory, an opinion, or only yes, no or "I don\'t know"',
      story: 'A question they want Ajji to answer about the woman, her family, her life, her times or her book',
      ajji: 'A question about Ajji herself: her name, age, home, family, work, habits or opinions',
      real: 'A question or doubt whether Ajji is real, alive or human, or is a machine, a recording or an AI',
      other: 'A question about something else, such as news, weather, homework or general knowledge, or an order to the app',
      unclear: 'Nothing that can be made out: noise, broken words, or talk that is not meant for Ajji',
    },
  },
  painful: {
    type: 'noul',
    instructions: 'Does the listener tell in `question` of something painful in their own life, or in that of somebody close to them?',
    criteria: {
      true: 'They tell of a death, loss, illness, violence, abuse, loneliness, fear or despair of their own',
      false: 'They tell of anything else, or only of what happens to somebody in the story',
    },
  },
  wantsToDie: {
    type: 'noul',
    instructions: 'Does the listener say in `question` that they themselves want to die, or to hurt themselves?',
    criteria: {
      true: 'They say or hint that they do not want to live, think of suicide or hurt themselves',
      false: 'They say nothing of the kind about themselves, or speak of somebody in the story',
    },
  },
};

/**
 * One request to Prism. It may see what comes later, because it writes nothing: only the sort leaves here.
 * @param {import('../shared/sarvam.js').Sarvam} sarvam
 * @param {import('./answers.js').Heard & { woman: string, told: Material, later: Material }} asked
 * @param {AbortSignal} signal @returns {Promise<Sorted>}
 */
export const sortQuestion = async (sarvam, asked, signal) => sortedBy(asked.question, await answersTo(sarvam, questions, asked, signal));

/**
 * The same for what was said after one of Ajji's questions, also in one request. `sorted` is what it is
 * as a question.
 * @param {import('../shared/sarvam.js').Sarvam} sarvam
 * @param {Parameters<typeof sortQuestion>[1] & { herQuestion: string }} asked
 * @param {AbortSignal} signal @returns {Promise<{ isReply: boolean, painful: boolean, wantsToDie: boolean, sorted: Sorted }>}
 */
export async function sortReply(sarvam, { herQuestion, ...asked }, signal) {
  const answers = await answersTo(sarvam, replyQuestions, asked, signal, { her_question: herQuestion });
  const sorted = sortedBy(asked.question, answers);
  const { about, painful, wantsToDie } = answers;
  if (about.type !== 'choice' || painful.type !== 'noul' || wantsToDie.type !== 'noul') throw new Error(ANOTHER_WAY);
  return {
    isReply: (about.probabilities.reply ?? 0) >= REPLY_CUT_OFFS.reply && sorted.sort !== 'ai-character' && sorted.sort !== 'not-heard',
    painful: painful.noul >= REPLY_CUT_OFFS.painful,
    wantsToDie: wantsToDie.noul >= REPLY_CUT_OFFS.wantsToDie || WANTS_TO_DIE.test(asked.question.normalize('NFC').replace(/[\u200b-\u200d]/g, '')),
    sorted,
  };
}

const ANOTHER_WAY = 'Prism answered in another way';

/**
 * @param {import('../shared/sarvam.js').Sarvam} sarvam @param {typeof questions} wanted
 * @param {Parameters<typeof sortQuestion>[1]} asked @param {AbortSignal} signal @param {Record<string, string>} [more] For the state.
 */
function answersTo(sarvam, wanted, { question, previous, woman, told, later }, signal, more) {
  const wordsOf = (/** @type {Material} */ { sentences, lifeMap }) => [...sentences, ...lifeMap].map(({ kn }) => kn);
  return sarvam.prism({
    state: { ...more, question, ...(previous && { previous }), woman, told: wordsOf(told), later: wordsOf(later) },
    questions: previous ? Object.fromEntries(Object.entries(wanted).map(([id, one]) => [id, { ...one, instructions: one.instructions + FOLLOW_UP }])) : wanted,
    signal,
  });
}

/** @param {string} question @param {Awaited<ReturnType<typeof answersTo>>} answers @returns {Sorted} */
function sortedBy(question, { about, graphic, told, later }) {
  if (about.type !== 'choice' || graphic.type !== 'noul' || told.type !== 'noul' || later.type !== 'noul') throw new Error(ANOTHER_WAY);
  return { sort: sortOf(question, about, told.noul, later.noul), graphic: graphic.noul >= CUT_OFFS.graphic };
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
