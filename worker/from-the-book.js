// Answers about the woman and her life. They are written from the spoken source and the life map, and
// checked against the book's own words, which are also what the page tags show.
import { PASS, wholeLine } from '../shared/checks.js';
import { QUOTED, wordsOf } from '../shared/kannada.js';
import { spokenLines } from '../shared/published.js';
import { instructionsFor } from './answers.js';

/** A line that cites more than this shows no page that supports it. */
const MOST_CITED = 4;
/** NOT TUNED: both questions are new, and were never tried on real lines. */
const PASS_MANNER = 0.5;

/** Words with which somebody speaks of themselves. In a line about the woman, they would be hers. */
const ONESELF = /^(ನಾನ[ುೂೇ]?|ನಾನ(ಾಗ|ಂತ)\p{Script=Kannada}*|ನನ್|ನ(ನ್ನ|ನಗ|ನ್ಗ|ಂಗ|ಮ್ಮ|ಮಗ|ಮ್ಗ)\p{Script=Kannada}*|ನಂದ[ುೂೇ]|ನಾವ[ುೂೇ])$/u;

/** Whether Ajji would speak as the woman, outside a quote. Verb endings alone are left to Prism. @param {string} kn */
function speaksAsHer(kn) {
  const outside = kn.split(QUOTED).flatMap(wordsOf);
  return (outside.length ? outside : wordsOf(kn)).some((word) => ONESELF.test(word));
}

/** @type {import('./answers.js').Source['checks']} */
const checks = {
  whole: { question: wholeLine, pass: PASS.whole },
  // The words of the passages are often "I", so the question above passes a line that is too.
  about: {
    question: {
      type: 'noul',
      instructions: '`claim` is said by a storytelling grandmother about somebody in a book. In `passages` that person may say "I". Does the grandmother speak ABOUT the people in the claim, and not as one of them?',
      criteria: {
        true: 'Everybody in the claim is spoken of as he, she, they or by name, or says "I" only inside a quote',
        false: 'The claim is told as "I" or "we", also if only the ending of its verb shows it',
      },
    },
    pass: PASS_MANNER,
  },
  plain: {
    question: {
      type: 'noul',
      instructions: 'Is `claim` free of graphic detail about violence, abuse, sex, injury or a way of dying?',
      criteria: {
        true: 'There is nothing of the kind in it, or it says in plain words that something happened and no more',
        false: 'It describes how it was done, what it looked like, wounds or bodies, or names a method of suicide',
      },
    },
    pass: PASS_MANNER,
  },
};

/** @param {import('../shared/published.js').Both} woman */
const instructions = (woman) =>
  instructionsFor(
    `A listener has interrupted you while you tell the true story of ${woman.kn} (${woman.en}) from her book, and you answer the question.`,
    `- Everything you say must be in the numbered BOOK SENTENCES you cite. Add no fact, reason, feeling, place, time or number. If they answer only a part of the question, say only that part.
- In the BOOK SENTENCES, "I" is usually ${woman.kn}. Speak ABOUT her (ಅವಳು), never as her: ನಾನು ಹೋದೆ→ಅವಳು ಹೋದ್ಲು. Put somebody's own words in quotation marks and say whose they are.
- Tell nothing about yourself, and give no opinion.
- If the question is about something painful, say in plain words what happened, gently, and no more. Never describe violence, abuse, wounds or a way of dying.
- Use your own words. Don't repeat a sentence as it stands.`,
    `book | numbers of the sentences, separated by commas | Kannada sentence
Example of the form, from another story; never use what it says:
Question: "ಅವಳಿಗೆ ಕೊಡೆ ಯಾರು ಕೊಟ್ರು?"
book | 512 | ಯಾರೂ ಕೊಡ್ಲಿಲ್ಲ ಮಗು, ಅಣ್ಣನ ಕೊಡೆನೇ ಎತ್ಕೊಂಡು ಹೋದ್ಲು.
book | 513,514 | ಮಳೆ ಬಂದ್ರೆ ಅದ್ರಲ್ಲೇ ಮೂರು ಜನ ಹೋಗ್ತಿದ್ರು.`,
  );

/**
 * @param {import('../shared/published.js').Both} woman @param {import('../shared/published.js').EpisodeFile} episode
 * @param {import('./episodes.js').Material} told Only what the listener may know by now. @returns {import('./answers.js').Source}
 */
export function fromTheBook(woman, episode, { sentences, lifeMap }) {
  const byNumber = new Map(sentences.map((sentence) => [sentence.number, sentence]));
  /** @param {number[]} numbers */
  const cited = (numbers) => numbers.flatMap((number) => byNumber.get(number) ?? []);
  return {
    type: 'book',
    instructions: instructions(woman),
    material: [
      `BOOK SENTENCES (number | sentence):\n${sentences.map(({ number, spoken }) => `${number} | ${spoken}`).join('\n')}`,
      ...(lifeMap.length ? [`PEOPLE, PLACES AND EVENTS, only to help you understand the sentences. They have no number, so say nothing that is only here:\n${lifeMap.map(({ kn }) => `- ${kn}`).join('\n')}`] : []),
    ].join('\n\n'),
    name: woman,
    written: sentences.map(({ kn }) => kn),
    isAllowed: (kn) => !speaksAsHer(kn),
    evidence(numbers) {
      const passages = cited(numbers).map(({ kn }) => kn);
      return passages.length && passages.length <= MOST_CITED ? { passages } : null;
    },
    checks,
    line: (kn, en, numbers) => ({ type: 'book', kn, en, passages: cited(numbers).map((sentence) => passageOf(episode, sentence)) }),
  };
}

/**
 * What a page tag opens. If a line of the episode shows the same sentence, its translation was approved
 * and it may have an edition note.
 * @param {import('../shared/published.js').EpisodeFile} episode @param {import('../shared/published.js').AnswerFile['sentences'][number]} sentence
 * @returns {import('../shared/live.js').AnswerPassage}
 */
function passageOf(episode, { page, scan, kn, en }) {
  const shown = spokenLines(episode)
    .flatMap((line) => (line.type === 'book' ? line.passages : []))
    .find((passage) => passage.scan === scan && passage.kn === kn);
  return shown ? { ...shown, unchecked: false } : { page, scan, kn, en, editionNote: null, unchecked: true };
}
