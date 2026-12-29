// Whether a reaction tells of Ajji's own past or family. The model invents such memories: "my mother used
// to say that too". Prism is asked about them as well, but it passed some, so the program looks at the
// words first. "I" may only say how she feels now. It would rather drop a good line than let one through.
import { isFirstPerson, saysWhatIDid } from '../shared/first-person.js';
import { wordsOf } from '../shared/kannada.js';

/** I or we, as the one who does something. */
const I = /^(ನಾನ[ುೂೇ]?|ನಾವ[ುೂೇ]?|ನಾನ(ಾಗ|ಂತ)\p{Script=Kannada}*)$/u;
/** You, as the one who does something. */
const YOU = /^ನೀ(ನ|ವ)[ುೂೇ]?$/u;
const YOU_OR_YOUR = /^(ನೀ(ನ|ವ)[ುೂೇ]?$|ನಿ(ನ್|ಮ್|ನಗ|ಮಗ|ಂಗ|ಂದ[ುೂೇ]$))/u;

/** My, our. Whatever is hers must be one of these: "my view", "my heart". */
const MY = /^ನ(ನ್ನ?|ಮ್ಮ?)$/u;
const HERS_NOW = /^(ಮನಸ|ಕಣ್ಣ|ಕಿವಿ|ಎದೆ|ಮಾತ|ಪ್ರಕಾರ|ಹತ್ರ|ಜೊತೆ|ಪ್ರೀತಿ)/u;
/** Mine, ours: "mine is the same story". */
const MINE = /^(ನಂದ[ುೂೇ]|ನ(ನ್ನ|ಮ್ಮ)ದ[ುೂೇ])$/u;
/** The forms of "my" and "our" that aren't joined to another word, as ನಮ್ಮಮ್ಮ (my mother) and ನಮ್ಮೂರು (my village) are. */
const NOT_JOINED = /^ನ(ನ್ನ|ಮ್ಮ)(ನ್ನ[ುೂ]?|ಿಂದ|ಲ್ಲಿ|ದ[ುೂೇ])?$|^ನ(ನ್|ಮ್)(ಗ[ೊೇ])?$/u;
/** Me too, I too: she shares only a feeling, never an experience. */
const ME_TOO = /^(ನಾನೂ|ನಾವೂ|ನ(ಂ|ನ|ಮ|ನ್|ಮ್)ಗೂ)$/u;
const FEELING = /^(ಖುಷಿ|ಸಂತೋಷ|ಬೇಜಾರ|ಇಷ್ಟ|ನೋವ|ಹೆಮ್ಮೆ|ಸಮಾಧಾನ)/u;

/** Relatives, also without "my". Not words that only start alike: ಮಗು, ಮಾವು (mango), ಅಕ್ಕರೆ (affection), ಅಕ್ಕಿ (rice), ಗಂಡು. */
const RELATIVE =
  /^(ಅಮ್ಮ|ಅಪ್ಪ(?!ಿ|ು)|ತಾಯಿ|ತಂದೆ|ಗಂಡ(?!ು|ಸ|ಾ)|ಯಜಮಾನ|ಹೆಂಡ್ತಿ|ಅಣ್ಣ|ಅಕ್ಕ(?!ರ|ಿ|ಪ)|ತಂಗಿ|ತಮ್ಮ|ಅತ್ತೆ|ಅತ್ತಿಗೆ|ನಾದಿನಿ|ಮಾವ(?!ಿ|ು)|ಅಜ್ಜ(?!ಿ)|ತಾತ|ಮಗ(?!ು|ೂ)|ಮೊಮ್ಮ|ಸೊಸೆ|ಅಳಿಯ|ಚಿಕ್ಕ(ಮ್ಮ|ಪ್ಪ)|ದೊಡ್ಡ(ಮ್ಮ|ಪ್ಪ)|ಸೋದರ)/u;
/** Places of her life. */
const HER_PLACES = /^(ನಂಜನಗೂಡ|ಮೈಸೂರ|ಬೆಂಗಳೂರ)/u;

/** How something was, or used to be: ಇತ್ತು, ಹೇಳ್ತಿದ್ರು. Not ಇದ್ರೆ (if it is) or ಇದ್ರಲ್ಲಿ (in this). */
const WAS = /((^ಇ|ಿ)ದ್(ರ|ಲ)(ು|ಲ್ಲ$)|(^ಇ|ತಿ)ದ್(ವಿ|ದ$|ದ[ೆಳರ])|ಿದ್ವಿ|(^ಇ|ಿ)ತ್ತ[ುಲಾ])/u;
/** Those days, childhood, and at an age. */
const LONG_AGO = /^(ಚಿಕ್ಕ(ವ|ೋ|ಂದಿ)|ಬಾಲ್ಯ|ವಯಸ್ಸ|ಆಗಿನ|ಆಗೆಲ್ಲ|ಹಿಂದೆಲ್ಲ|ಕಾಲದ|ಒಂದ್ಸಲ|ಒಮ್ಮೆ)/u;
/** I have seen, I have cried. Not ಕೇಳ್ತಿದೀನಿ (I am listening) or ಇದೀನಿ (I am here). */
const HAVE_DONE = /(?<!(?<!ತ್)ತ)ಿದ(ೀನಿ|ೀವಿ|್ದೇನೆ|್ದೇವೆ)$/u;
const REMINDED = /^(ನೆನಪಾ|ನೆನಪಿಗೆ|ನೆನಪಿದೆ|ನೆನಪಿಸ)/u;
/** When somebody did or was something. */
const WHEN = /([ದತ]|ುವ|ೋವ)ಾಗ$/u;
/** They or she did something, which with "to me" is a memory. */
const THEY_DID = /್(ರ|ಲ)(ು|ಲ್ಲ)$/u;

/**
 * @param {string} kn
 * @param {string} reply What the listener said. People and places that they brought up may be spoken of.
 * @param {string} woman Whose story it is: "our Tungavva" is no relative.
 */
export function tellsOfHerPast(kn, reply, woman) {
  const words = wordsOf(kn);
  const theirs = wordsOf(reply);
  const names = wordsOf(woman);
  /** @param {RegExp} pattern */
  const has = (pattern) => words.some((word) => pattern.test(word));
  /** @param {RegExp} pattern @param {string} word Whether the listener spoke of the same. */
  const theySaid = (pattern, word) => theirs.some((one) => pattern.exec(one)?.[0] === pattern.exec(word)?.[0]);

  const mine = words.some((word, i) => {
    if (MINE.test(word) || (/^ನ(ನ್|ಮ್)/u.test(word) && isFirstPerson(word) && !NOT_JOINED.test(word))) return true;
    const next = words[i + 1] ?? '';
    return MY.test(word) && !HERS_NOW.test(next) && !names.some((name) => next.startsWith(name));
  });
  const aboutOthers = words.some(
    (word, i) => (RELATIVE.test(word) && !/^ನಿ(ನ್|ಮ್)/u.test(words[i - 1] ?? '') && !theySaid(RELATIVE, word)) || (HER_PLACES.test(word) && !theySaid(HER_PLACES, word)),
  );
  if (mine || aboutOthers || has(HAVE_DONE) || (has(ME_TOO) && !has(FEELING))) return true;

  const ofHerself = words.some(isFirstPerson);
  // "You did" sounds like "I did", so it must say "you", and then not "I".
  if (saysWhatIDid(kn) && (!has(YOU) || has(I))) return true;
  if ((has(WAS) || has(LONG_AGO) || has(REMINDED)) && (!has(YOU_OR_YOUR) || ofHerself)) return true;
  return (has(WHEN) && (has(I) || (ofHerself && !has(YOU_OR_YOUR)))) || (ofHerself && has(THEY_DID));
}
