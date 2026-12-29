// The book says "I", and Ajji must say "she". Prism can't be asked whether a line does: it passed lines
// spoken as the woman and failed true ones about her. So the program looks at the words themselves. It
// would rather drop a good line than let Ajji speak as somebody else.
import { QUOTED, wordsOf } from '../shared/kannada.js';

const LETTERS = '\\p{Script=Kannada}*';
/** I, we, my, our, to me and so on, but not ನಾನಾ (various), ನಮ್ರ (humble) or ನಾವೆ (boat). */
const PRONOUN = new RegExp(`^(ನಾನ[ುೂೇ]?|ನಾನ(ಾಗ|ಂತ)${LETTERS}|ನನ್${LETTERS}|ನನಗ${LETTERS}|ನಂಗ${LETTERS}|ನಂದ[ುೂೇ]|ನಾವ[ುೂೇ]|ನಮ್(?!ರ)${LETTERS}|ನಮಗ${LETTERS})$`, 'u');

/** @param {string} endings Those of a verb. @param {string} words Whole ones. */
const verb = (endings, words) => new RegExp(`(${endings})$|^(${words})$`, 'u');
/** I do, we do; and as they are written. */
const DO = 'ತ[ೀಿ]ನಿ|ದೀನಿ|ತ[ೀಿ]ವಿ|ದೀವಿ|ತೇನೆ|ದ್ದೇನೆ|ತೇವೆ|ದ್ದೇವೆ|ತೀನಂತ';
/** What I and we did. */
const DONE = [
  // As they are written.
  '[ದಡಟತನ]್ವಿ|[ದಡಟತ]ೆವು|[ದಡಟತ]ೆನು',
  // As they are spoken.
  'ದ್ದೆ|[ಕಗ]ೊ?ಂಡೆ|ಿಟ್ಟೆ|ಇಟ್ಟೆ|ಕೊಟ್ಟೆ|ತೊಟ್ಟೆ|ಉಟ್ಟೆ|ಸುಟ್ಟೆ|ನೆಟ್ಟೆ|ಪಟ್ಟೆ|ಹೋದೆ|ಬಂದೆ|ತಿಂದೆ|ನೊಂದೆ|ಕೂತೆ|ನಿಂತೆ|ಕುಳಿತೆ|ಕಲಿತೆ|ಮರೆತೆ|ಸೋತೆ|ಹೊರಟೆ|[ರಡಳಗ]ೆದೆ',
].join('|');
const DONE_WORDS = 'ಅಂದೆ|ಆದೆ|ಸತ್ತೆ|ಹೊತ್ತೆ|ಕಿತ್ತೆ|ನಕ್ಕೆ';
/** Endings that only "I" and "we" have, wherever they come. */
const VERB = verb(`${DO}|${DONE}`, DONE_WORDS);
const PAST = verb(DONE, DONE_WORDS);
/** Things that end alike, also at the end of a longer word: sleep, field, ball of ragi, post, wet, butterfly. */
const THING = /(ನಿದ್ದೆ|ಗದ್ದೆ|ಮುದ್ದೆ|ಹುದ್ದೆ|ಒದ್ದೆ|ಚಿಟ್ಟೆ)$/u;

/**
 * "I did" in the endings that also mean "without doing" (ಮಾತಾಡ್ದೆ) or "it has done" (ಬಂದಿದೆ). Only at the
 * end of what is said, where "without doing" can't stand.
 */
const DID = /(\p{Script=Kannada}್|ಿ)ದೆ$/u;
const IT_HAS = /^ಇದೆ$|[^ತ]್ತಿದೆ$|ುತ್ತಿದೆ$|[ಆಾೋ]ಗಿದೆ$|(ಂದಿ|ಬಿಟ್ಟಿ|ಕೊಟ್ಟಿ|ಇಟ್ಟಿ|ಳಿದಿ|ತುಂಬಿ)ದೆ$/u;
/** What may follow the end: a stop, the listener, or ಅಂತ. */
const END = /[.,;!?…]+|\s+(?=(?:ಮಗ[ುೂ]|ಅಂತ)(?!\p{Script=Kannada}))/u;

/** What is said outside quotation marks, or everything when there is nothing outside. @param {string} kn */
function outsideQuotes(kn) {
  const outside = kn.split(QUOTED);
  return outside.some((part) => wordsOf(part).length) ? outside : [kn];
}

/** @param {string} kn */
const endsWithDid = (kn) =>
  kn.split(END).some((said) => {
    const last = wordsOf(said).at(-1) ?? '';
    return DID.test(last) && !IT_HAS.test(last);
  });

/** Whether a line says "I" or "we" outside a quote. @param {string} kn */
export const speaksAsHer = (kn) =>
  outsideQuotes(kn).some((part) => wordsOf(part).some((word) => isFirstPerson(word) || (VERB.test(word) && !THING.test(word))) || endsWithDid(part));

/** I, we, my, our, to me and so on. @param {string} word */
export const isFirstPerson = (word) => PRONOUN.test(word);

/** Whether a line has a verb for what "I" or "we" did. In the spoken language "you did" ends the same. @param {string} kn */
export const saysWhatIDid = (kn) => wordsOf(kn).some((word) => PAST.test(word) && !THING.test(word)) || endsWithDid(kn);

/** From "I" to "she", and from "we" to "they". The first that fits a word is used. @type {[RegExp, string][]} */
const CHANGES = [
  [/^ನಾನ(?=[ುೂೇ]$|ಾಗ|ಂತ)/u, 'ಅವಳ'],
  [/^(ನನಗ|ನಂಗ|ನನ್ಗ)/u, 'ಅವಳಿಗ'],
  [/^ನನ್ನ/u, 'ಅವಳ'],
  [/^ನಂದ(?=[ುೂೇ]$)/u, 'ಅವಳದ'],
  [/^ನಾವ(?=[ುೂೇ]$)/u, 'ಅವರ'],
  [/^(ನಮಗ|ನಮ್ಗ)/u, 'ಅವರಿಗ'],
  [/^ನಮ್ಮ/u, 'ಅವರ'],
  [/ತಿದ್ದೆ$/u, 'ತಿದ್ಲು'],
  [/([ಕಗ]ೊಂಡ)ೆ$/u, '$1್ಲು'],
  [/(?<!ಚ)(ಿ|ಕೊ)ಟ್ಟೆ$/u, '$1ಟ್ಲು'],
  [/([ದಡಟತ])್ವಿ$/u, '$1್ರು'],
];

/** @param {string} starts Whether a word starts like one of these. */
const wordLike = (starts) => new RegExp(`(?<!\\p{Script=Kannada})(?:${starts})`, 'u');
/** Words for others, which would then mean two people. @type {[RegExp, RegExp][]} */
const MIXED = [
  [wordLike('ಅವಳ'), wordLike('ನಾನ|ನನ್|ನನಗ|ನಂಗ|ನಂದ')],
  [wordLike('ಅವರ'), wordLike('ನಾವ|ನಮ್|ನಮಗ')],
];
/** Somebody's "I" before ಅಂತ or ಅಂದ್ರು may be another person's, though there are no quotation marks. */
const REPORTED = new RegExp(`${wordLike('ನಾನ|ನನ್|ನನಗ|ನಂಗ|ನಂದ|ನಾವ|ನಮ್|ನಮಗ').source}.*\\sಅಂ[ತದ]`, 'u');

/**
 * A sentence of the spoken source, told about her: the writer copies any "I" it is given. It stays as it
 * is where that isn't sure to come out right.
 * @param {string} spoken
 */
export function toldAboutHer(spoken) {
  if (REPORTED.test(spoken) || MIXED.some((both) => both.every((words) => words.test(spoken)))) return spoken;
  const told = spoken
    .split(new RegExp(`(${QUOTED.source})`, 'u'))
    .map((part, i) => (i % 2 ? part : part.replace(/\p{Script=Kannada}+/gu, inThirdPerson)))
    .join('');
  return speaksAsHer(told) ? spoken : told;
}

/** @param {string} word */
function inThirdPerson(word) {
  const [from, to] = CHANGES.find(([one]) => one.test(word)) ?? [];
  return from && to ? word.replace(from, to) : word;
}
