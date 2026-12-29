// What Ajji may call a listener, as far as the program can tell, and how she greets them.
import { lengthOf } from '../shared/kannada.js';

/** A name and one more word, such as a second name. */
const MOST_WORDS = 2;
/** Letters and signs. ವೆಂಕಟಸುಬ್ರಮಣಿಯನ್ has 17. */
const LONGEST_NAME = 24;
/** Fewer could be the start of nearly any word. */
export const SHORTEST_NAME = 2;

/** Marks that only shape the letters around them. A name keeps them, but they are not compared. */
const JOINERS = /[\u200c\u200d]/g;
/** Kannada letters and their signs, no digits, with joining marks between them. */
const WORD = /^(?=\p{L})(?:(?=\p{Script=Kannada})[\p{L}\p{M}]|[\u200c\u200d](?!$))+$/u;

/**
 * Words around a name that a model may take for it, and what she calls everybody or is called herself.
 * Then plain abuse. A word that is also a real surname is left to Prism and to the listener.
 */
const NO_NAME = new Set(
  [
    'ನಾನು ನಾನ್ ನನ್ನ ನನ್ ನನ್ನನ್ನ ನಂಗೆ ನನಗೆ ನಂದು ನೀನು ನೀವು ನಿನ್ನ ನಿಮ್ಮ ಹೆಸರು ಹೆಸ್ರು ಅಂತ ಅಂತಾರೆ ಎಂದು ಕರಿ ಕರೀರಿ ಕರೀತಾರೆ ಅಜ್ಜಿ ಅಜ್ಜಿಗೆ ಮಗು ಮಗೂ',
    'ಹೌದು ಇಲ್ಲ ಅಲ್ಲ ಬೇಡ ಸರಿ ಗೊತ್ತಿಲ್ಲ ಏನು ಯಾರು ಯಾಕೆ ಹೇಳು ಹೇಳಲ್ಲ ಎಲ್ರೂ ಎಲ್ಲರೂ ಎಲ್ಲಾ ಮನೇಲಿ ಹಲೋ ನಮಸ್ಕಾರ ನಮಸ್ತೆ ಮೈ ನೇಮ್ ಈಸ್ ಕಥೆ',
    'ಮುಂಡೆ ಮುಂಡೇದೆ ಸೂಳೆ ಸೂಳೆಮಗ ಬೋಳಿಮಗ ಬೋಸುಡಿ ಹಲ್ಕಾ ಹಲ್ಕ ಲೋಫರ್ ಬೇವರ್ಸಿ ನಾಯಿ ಕತ್ತೆ ಹಂದಿ ದರಿದ್ರ ಈಡಿಯಟ್ ಸ್ಟುಪಿಡ್',
  ].flatMap((words) => words.normalize('NFC').split(' ')),
);

/** @param {string} word */
export const bare = (word) => word.normalize('NFC').replace(JOINERS, '');

/** The model once answered "everybody Putti" for "everybody calls me Putti". Anything longer than a name stays as it is. @param {string} words */
export function withoutFiller(words) {
  const parts = words.normalize('NFC').split(/\s+/u);
  return parts.length > MOST_WORDS ? words : parts.filter((word) => !NO_NAME.has(bare(word))).join(' ');
}

/**
 * The words as a name that she can say, or null when they can't be one.
 * @param {string} words
 */
export function asName(words) {
  const parts = words.normalize('NFC').trim().split(/\s+/u);
  const length = lengthOf(parts.join(''));
  if (parts.length > MOST_WORDS || length < SHORTEST_NAME || length > LONGEST_NAME) return null;
  return parts.every((part) => WORD.test(part) && !NO_NAME.has(bare(part))) ? parts.join(' ') : null;
}

/**
 * How every personal opening begins. It fits anybody: "you came" is the same for a man and a woman, and
 * has no respect form. The caption leaves the name out, which is known only in Kannada letters.
 * @param {string | null} name @returns {import('../shared/published.js').Both}
 */
export const greeting = (name) => (name ? { kn: `ಬಂದ್ಯಾ ${name}, ಖುಷಿ ಆಯ್ತು!`, en: "You came, I'm so glad!" } : { kn: 'ಬಂದ್ಯಾ ಮಗು, ಖುಷಿ ಆಯ್ತು!', en: "You came, child, I'm so glad!" });
