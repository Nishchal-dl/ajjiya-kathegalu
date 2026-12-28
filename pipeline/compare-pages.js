// What Claude is asked when it compares the cited passages with the printed pages, and how its answer is
// read. The words came from a machine that read a scan, or from a text somebody typed. Claude only
// reports what is different: a person decides, and only a person's correction changes a page.
import { BadLine } from './plain-lines.js';

/** @typedef {import('./books.js').Book} Book */
/** @typedef {import('./second-review.js').SecondReview} SecondReview */
/** @typedef {SecondReview['passages'][number]} Passage */
/** @typedef {{ sentence: string } & import('./second-review.js').Comparison} Compared */

/** English, which may name the Kannada letters it is about. @param {string} why */
const reason = (why) => {
  if (!/[a-z]{2}/i.test(why)) throw new BadLine('the reason must be in English');
  return why;
};
/** @param {string} kn */
const tidy = (kn) => kn.normalize('NFC').replace(/\s+/g, ' ').trim();

/** @param {Book} book @param {number} episode @param {import('./script.js').OpenScript} view @param {Passage[]} passages Those to compare. @returns {import('./claude-work.js').Work<Compared>} */
export function compareWork(book, episode, view, passages) {
  const { story } = view.open;
  const words = new Map(passages.map((p) => [p.sentence.id, p.sentence.kn]));
  const scans = [...new Set(passages.map((p) => p.sentence.scan))].sort((a, b) => a - b);
  /** @param {string} id */
  const given = (id) => {
    const kn = words.get(id);
    if (kn === undefined) throw new BadLine(`"${id}" is not a sentence in the input`);
    return kn;
  };
  /** @param {'spelling' | 'meaning'} verdict @returns {(id: string, kn: string, why: string) => Compared} */
  const different = (verdict) => (id, kn, why) => {
    const now = tidy(kn);
    if (!/\p{Script=Kannada}/u.test(now)) throw new BadLine('it needs the whole sentence as printed, in Kannada');
    if (now === tidy(given(id))) throw new BadLine('it changes nothing. If the page says the same, write SAME');
    return { sentence: id, verdict, kn: now, why: reason(why) };
  };
  /** A sentence that runs over the end of a page has a part on each. @param {string} id */
  const part = (id) => {
    const parts = story.whole([id]);
    const at = parts.indexOf(id);
    return parts.length === 1 ? '' : at === 0 ? ' [goes on on the next page]' : at === parts.length - 1 ? ' [began on the page before]' : ' [began on the page before and goes on on the next]';
  };
  return {
    name: 'passages',
    episode,
    title: `Passages of episode ${episode} of ${book.settings.title.en} against the printed pages`,
    load: `load-passages ${book.name} ${episode}`,
    hasPictures: true,
    instructions: `## Your task

Listeners who tap a line of the story see the book's own words. Make sure that they are what the page really says. For each page in the input, open its original with your own file reader (for a PDF, only the page named), find each sentence given under it, and compare them **letter by letter**.

Look hardest at what a machine gets wrong in Kannada: look-alike letters, a missing or added vowel sign, ಒತ್ತಕ್ಷರ, numbers, names, and a word or line that was skipped.

## Rules

1. **The page decides.** Give what is printed, even where the book itself has an old spelling or a misprint. Never improve it.
2. The line breaks of the page are taken out, and so is a hyphen that only breaks a word at the end of a line. That is no difference. Neither is the kind of quotation mark, or the space around punctuation.
3. A sentence marked as going on on another page has only its own page's part here.
4. If a page can't be opened, or you can't read the sentence well enough to be sure, say UNSURE. Never guess, and never say SAME without having looked.
5. Change nothing yourself. The project owner decides on every difference.

## The form of each line

One for every sentence, ${words.size} in all:

\`\`\`
SAME | ID
SPELLING | ID | the whole sentence as printed | in English, what is different
MEANING | ID | the whole sentence as printed | in English, what is different
UNSURE | ID | in English, what a person should look at
\`\`\`

- **SPELLING:** the sentence still says the same thing.
- **MEANING:** it says something else: another person, thing, number, time or action, a word more or less that matters, or yes for no. If in doubt between the two, write MEANING.`,
    input: scans.flatMap((scan) => {
      const here = passages.filter((p) => p.sentence.scan === scan);
      const { sentence, picture } = here[0];
      return [
        `=== PRINTED PAGE ${sentence.page}`,
        `Original: ${book.work(/** @type {import('./source.js').Picture} */ (picture).file)}${picture?.pdfPage ? `, page ${picture.pdfPage} of the PDF` : ''}`,
        ...story.inBookOrder(here.map((p) => p.sentence.id)).map((id) => `${id} | ${words.get(id)}${part(id)}`),
        '',
      ];
    }),
    kinds: {
      SAME: (id) => {
        given(id);
        return { sentence: id, verdict: 'same', kn: null, why: null };
      },
      SPELLING: different('spelling'),
      MEANING: different('meaning'),
      UNSURE: (id, why) => {
        given(id);
        return { sentence: id, verdict: 'unsure', kn: null, why: reason(why) };
      },
    },
    faults: (lines) =>
      [...words.keys()].flatMap((id) => {
        const count = lines.filter((l) => l.sentence === id).length;
        return count === 1 ? [] : [count ? `${id} has ${count} answers, and needs one` : `${id} has no good answer`];
      }),
  };
}
