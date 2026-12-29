// Answers about the woman and her life. They are written from the spoken source and the life map, and
// checked against the book's own words, which are also what the page tags show.
import { PASS, claimOf, wholeLine } from '../shared/checks.js';
import { wordsOf } from '../shared/kannada.js';
import { spokenLines } from '../shared/published.js';
import { answersQuestions, instructionsFor } from './answers.js';
import { speaksAsHer, toldAboutHer } from '../shared/first-person.js';

/** A line that cites more than this shows no page that supports it. */
const MOST_CITED = 4;
/** Requests to Prism to find the right sentences for one line. */
const MOST_TRIES = 3;
/** On ten lines, the real Prism gave graphic ones 0.94 or more, and plain ones about violence 0.78 or less. */
const MOST_GRAPHIC = 0.85;

/** "It is written in the book": the page tag says that already. */
const ABOUT_THE_BOOK = /ಪುಸ್ತಕದ(?:ಲ್ಲಿ|ಾಗ)\s+(\S+\s+)?(ಬರ[ೆ್]ದಿದ|ಬರ[ೆ್]ದಿರ|ಹೇಳಿದ್ದಾ|ಹೇಳಿದಾ|ಇದೆ|ಇಲ್ಲ)/u;

/** @type {import('./answers.js').Source['checks']} */
const checks = {
  whole: { question: wholeLine, pass: PASS.whole },
  graphic: {
    question: {
      type: 'noul',
      instructions: 'Does `claim` describe how a killing, suicide, beating, sexual act or abuse was carried out, or what wounds, blood or a dead body looked like?',
      criteria: {
        true: 'It gives the method, or physical details that would be painful to hear',
        false: 'It says at most that somebody was hurt, ill, beaten or abused, or died, and no more',
      },
    },
    most: MOST_GRAPHIC,
  },
};

/** @param {import('../shared/published.js').Both} woman */
const instructions = (woman) =>
  instructionsFor(
    `A listener has interrupted you while you tell the true story of ${woman.kn} (${woman.en}) from her book, and you answer the question.`,
    `- Everything you say must be in the numbered BOOK SENTENCES you cite. Add no fact, reason, feeling, place, time or number. If they answer only a part of the question, say only that part.
- First find the sentences that answer the question, also a reason or a cause. Start with that answer, not with how things were or where it happened.
- Cite the number of EVERY sentence a detail comes from. "That night" or "in the rain" also needs the sentence that says so. Leave such words out if you don't need them.
- Each line says something new. If one line answers it all, write only that one.
- Speak ABOUT ${woman.kn} (ಅವಳು), never as her: ನಾನು ಹೋದೆ→ಅವಳು ಹೋದ್ಲು, ನಮ್ಮೂರು→ಅವಳ ಊರು, ನಮ್ಮಿಬ್ಬರ→ಅವರಿಬ್ಬರ. If a BOOK SENTENCE says "I", that is usually ${woman.kn}. Put somebody's own words in quotation marks and say whose they are.
- Tell it as something you know. Never mention the book, a page or what is written.
- Tell nothing about yourself, give no opinion, and never tell the listener that the question is wrong.
- If the question is about something painful, say in plain words what happened, gently, and no more. Never describe violence, abuse, wounds or a way of dying.
- Use your own words. Don't repeat a sentence as it stands.`,
    `book | numbers of the sentences, separated by commas | one Kannada sentence
Two examples of the form, from another story; never use what they say:
Question: "ಅವಳಿಗೆ ಕೊಡೆ ಯಾರು ಕೊಟ್ರು?"
book | 512 | ಯಾರೂ ಕೊಡ್ಲಿಲ್ಲ ಮಗು, ಅಣ್ಣನ ಕೊಡೆನೇ ಎತ್ಕೊಂಡು ಹೋದ್ಲು.
book | 513,514 | ಮಳೆ ಬಂದ್ರೆ ಅದ್ರಲ್ಲೇ ಮೂರು ಜನ ಹೋಗ್ತಿದ್ರು.
Question: "ಅವತ್ತು ಅಂಗಡಿ ಯಾಕೆ ಮುಚ್ಚಿತ್ತು?"
book | 527 | ಅಂಗಡಿಯವನಿಗೆ ಜ್ವರ ಬಂದಿತ್ತು ಮಗು, ಅದಕ್ಕೇ ಮುಚ್ಚಿತ್ತು.`,
  );

const SHE = new Map(Object.entries({ i: 'she', me: 'her', my: 'her', mine: 'hers', myself: 'herself', "i'm": 'she is', "i've": 'she has', "i'd": 'she would', "i'll": 'she will', am: 'is', we: 'they', us: 'them', our: 'their', ours: 'theirs', ourselves: 'themselves' }));

/**
 * The book's English with "she" for "I", except in quotes. Given the "I", the real model captioned Ajji's
 * lines as if the woman spoke, and given nothing it took an oar (ಹುಟ್ಟು) for a birth. @param {string} en
 */
const asShe = (en) => en.replace(/[“"][^”"]*[”"]|\b(I['’](m|ve|d|ll)|I|me|my|mine|myself|am|we|us|our|ours|ourselves)\b/giu, (word) => SHE.get(word.toLowerCase().replace('’', "'")) ?? word);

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
    ...answersQuestions('book'),
    instructions: instructions(woman),
    material: [
      `BOOK SENTENCES (number | sentence):\n${sentences.map(({ number, spoken }) => `${number} | ${toldAboutHer(spoken)}`).join('\n')}`,
      ...(lifeMap.length ? [`PEOPLE, PLACES AND EVENTS, only to help you understand the sentences. They have no number, so say nothing that is only here:\n${lifeMap.map(({ kn }) => `- ${kn}`).join('\n')}`] : []),
    ].join('\n\n'),
    name: woman,
    written: sentences.map(({ kn }) => kn),
    isAllowed: (kn) => !speaksAsHer(kn) && !ABOUT_THE_BOOK.test(kn),
    state(kn, before, numbers) {
      const passages = cited(numbers).map((sentence) => sentence.kn);
      if (!passages.length || passages.length > MOST_CITED) return null;
      return { claim: claimOf(kn, passages), before: before.map((line) => claimOf(line, passages)), passages, narrator: woman.kn };
    },
    otherCitations: (kn, numbers) => citationsFor(kn, numbers, sentences),
    behind: (numbers) => cited(numbers).map(({ en }) => asShe(en)),
    checks,
    line: (kn, en, numbers) => ({ type: 'book', kn, en, passages: cited(numbers).map((sentence) => passageOf(episode, sentence)) }),
  };
}

/**
 * What a line may come from when the sentences it cites don't support it: the writer often has the right
 * words and the wrong number. One or two of the sentences most like it, or next to those it cites, the likeliest first.
 * @param {string} kn @param {number[]} numbers @param {import('./episodes.js').Material['sentences']} sentences
 */
function citationsFor(kn, numbers, sentences) {
  const starts = new Set(startsOf(kn));
  const [first, second, third] = sentences
    .map(({ number, spoken }) => {
      const shared = new Set(startsOf(toldAboutHer(spoken)).filter((start) => starts.has(start))).size;
      const near = numbers.includes(number) ? 2 : numbers.some((one) => Math.abs(one - number) === 1) ? 1 : 0;
      return { number, score: 2 * shared + near };
    })
    .filter(({ score }) => score)
    .sort((a, b) => b.score - a.score)
    .map(({ number }) => number);
  const cited = String([...numbers].sort((a, b) => a - b));
  return [[first], [second], [first, second], [third], [first, third]]
    .filter((tried) => tried.every((number) => number !== undefined))
    .map((tried) => tried.sort((a, b) => a - b))
    .filter((tried) => String(tried) !== cited)
    .slice(0, MOST_TRIES);
}
/** How its words begin: their endings differ from sentence to sentence. @param {string} kn */
const startsOf = (kn) => wordsOf(kn).flatMap((word) => (word.length >= 3 ? [word.slice(0, 4)] : []));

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
