// Checks of Kannada that Ajji is to speak, for scripts and for live answers. They only look at the
// words they are given: what to do about what they find is the caller's decision. Everyday English
// words written in Kannada letters are fine.

/** As many of the book's words in a row, outside a quote, is copying. */
export const COPIED_RUN = 4;

/** The words, without punctuation or joining marks. @param {string} kn @returns {string[]} */
export const wordsOf = (kn) => kn.normalize('NFC').replace(/[\u200B-\u200D]/g, '').match(/[\p{Script=Kannada}\p{L}\p{M}\p{N}]+/gu) ?? [];

/** How long it is, in Kannada letters and signs. @param {string} kn */
export const lengthOf = (kn) => kn.match(/\p{Script=Kannada}/gu)?.length ?? 0;

/** The first word with letters of another script, or null. @param {string} kn */
export const otherLetters = (kn) => /(?=\p{L})[^\p{Script=Kannada}]\S*/u.exec(kn)?.[0] ?? null;

const GENDERED = /^(ಮಗ[ಳನ][ೇೆ]|ಕಣ(ೋ|ೇ|ಮ್ಮಾ?|ಪ್ಪಾ?|ಯ್ಯಾ?)|ಬಾರ[ೋೇ]|ಅಲ್ವೇನ[ೋೇ])$/u;

/** Words that call the listener a man or a woman. ಮಗಳೇ can also mean "the daughter herself", which only a person can tell. @param {string} kn */
export const genderedAddress = (kn) => wordsOf(kn).filter((word) => GENDERED.test(word));

/** The name that ಮಗು comes straight after, where it would sound like that person's child, or null. @param {string} kn @param {Iterable<string>} names */
export function childAfterName(kn, names) {
  // She may use any part of a name.
  const parts = new Set([...names].flatMap(wordsOf));
  const words = wordsOf(kn);
  return words.find((word, i) => /^ಮಗ[ುೂ]$/u.test(words[i + 1] ?? '') && parts.has(word)) ?? null;
}

/** Many lines are compared with the same sources, so their words are joined once: one source on each line. @type {WeakMap<string[], string>} */
const spaced = new WeakMap();
/** Words in quotation marks. */
export const QUOTED = /“[^”]*”|"[^"]*"|‘[^’]*’/u;

/**
 * The longest run of words that is also in one of the sources, or null when it is shorter than `limit`.
 * Words in quotation marks don't count, if the line has other words that introduce them.
 * @param {string} kn @param {string[]} sources @param {number} [limit]
 */
export function copiedRun(kn, sources, limit = COPIED_RUN) {
  const outside = kn.split(QUOTED).map(wordsOf);
  const pieces = outside.some((words) => words.length) ? outside : [wordsOf(kn)];
  if (pieces.every((words) => words.length < limit)) return null;
  const text = spaced.get(sources) ?? sources.map((source) => ` ${wordsOf(source).join(' ')} `).join('\n');
  spaced.set(sources, text);
  let best = '';
  let most = limit - 1;
  for (const words of pieces) {
    for (let start = 0; start + most < words.length; start++) {
      while (start + most < words.length) {
        const run = words.slice(start, start + most + 1).join(' ');
        if (!text.includes(` ${run} `)) break;
        best = run;
        most++;
      }
    }
  }
  return best || null;
}

/** Written verb and case endings. Spoken forms with the same ending are left alone. */
const WRITTEN = /(ನ್ನು|ುತ್ತಾಳೆ|ುತ್ತಾರೆ|ುತ್ತಾನೆ|ುತ್ತಿದ್ದ[\p{Script=Kannada}]*|ಿದಳು|ಿದರು|ಿದನು|ದ್ದಳು|ಲ್ಪಟ್ಟ[\p{Script=Kannada}]*|ಲ್ಪಡ[\p{Script=Kannada}]*|ಲಿಲ್ಲ|ಗಾಗಿ)$/u;
const SPOKEN = /್ಲಿಲ್ಲ$|^(ಬೆನ್ನು|ಹೆಣ್ಣನ್ನು|ಇನ್ನು)$/u;
const ONLY_WRITTEN = new Set(['ಮತ್ತು', 'ಹಾಗೂ', 'ಎಂದು', 'ಎಂಬ', 'ಎಂಬುದು', 'ಆದರೆ']);

/**
 * Words that sound like a book: those the word list replaces, with what to say, and written forms.
 * @param {string} kn @param {{ say: string, not: string }[]} list
 * @returns {{ word: string, say: string | null }[]}
 */
export function bookishWords(kn, list) {
  const words = wordsOf(kn);
  // A word's endings follow it, and replace a last ು.
  const wanted = list.map(({ say, not }) => ({ say, not: wordsOf(not).map((word, i, all) => (i === all.length - 1 ? word.replace(/ು$/u, '') : word)) }));
  return words.flatMap((word, i) => /** @type {{ word: string, say: string | null }[]} */ (found(word, i)));

  /** @param {string} word @param {number} i */
  function found(word, i) {
    const listed = wanted.find(({ not }) => not.length && not.every((part, j) => (j === not.length - 1 ? words[i + j]?.startsWith(part) : words[i + j] === part)));
    if (listed) return [{ word: words.slice(i, i + listed.not.length).join(' '), say: listed.say }];
    return ONLY_WRITTEN.has(word) || (WRITTEN.test(word) && !SPOKEN.test(word)) ? [{ word, say: null }] : [];
  }
}
