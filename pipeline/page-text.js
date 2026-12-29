// Turns what is on each page into page records. A scan and a text both arrive here as blocks, so every
// later step sees the same thing whichever it was.
//
// The words stay as the book prints them, Kannada digits included. Only the layout goes: line breaks,
// words broken over two lines, page numbers, and headers repeated from page to page.

/** @typedef {{ tag: string, text: string, height?: number }} Block `height` as a share of the page. */
/** @typedef {{ scan: number, page: number, blocks: Block[] }} BlockPage */
/**
 * One page of the book.
 * @typedef {object} PageRecord
 * @property {number} scan The image number.
 * @property {number} page The printed number, always worked out from the settings.
 * @property {import('./source.js').Picture | null} picture Where to see the printed page.
 * @property {boolean} runsOn Whether the last sentence goes on at the start of the next page. Each page keeps only its own words.
 * @property {Paragraph[]} paragraphs
 */
/** `note` is a footnote, picture caption or table: words of the book that aren't part of its running text. @typedef {{ kind: 'heading' | 'body' | 'note', sentences: Sentence[] }} Paragraph */
/** `id` is the image number and the sentence's place on that page, such as `60.3`, so it is unique in the book. @typedef {{ id: string, kn: string }} Sentence */

/**
 * @param {BlockPage[]} pages In order.
 * @returns {{ records: Omit<PageRecord, 'picture'>[], warnings: string[] }}
 */
export function pageRecords(pages) {
  /** @type {string[]} */
  const warnings = [];
  const parts = withoutLayout(pages, warnings);
  const words = wordsOf(parts.flatMap(({ paragraphs }) => paragraphs.map((p) => p.text)));

  const records = parts.map(({ scan, page, paragraphs }) => {
    let number = 0;
    const joined = paragraphs
      .map(({ kind, text }) => ({ kind, text: joinLines(text, words) }))
      .filter(({ text }) => text)
      .map(({ kind, text }) => ({ kind, sentences: sentencesOf(text).map((kn) => ({ id: `${scan}.${++number}`, kn })) }));
    if (!joined.length) warnings.push(`Image ${scan} (page ${page}) has no text.`);
    else if (!/\p{Script=Kannada}/u.test(paragraphs.map((p) => p.text).join())) warnings.push(`Image ${scan} (page ${page}) has no Kannada letters.`);
    return { scan, page, runsOn: false, paragraphs: joined };
  });
  records.forEach((record, i) => {
    const next = records[i + 1];
    const last = record.paragraphs.findLast((p) => p.kind !== 'note');
    record.runsOn =
      next?.page === record.page + 1 &&
      last?.kind === 'body' &&
      !isFinished(last.sentences.at(-1)?.kn ?? '') &&
      next.paragraphs.find((p) => p.kind !== 'note')?.kind === 'body';
  });
  return { records, warnings };
}

/** Whether these words end a sentence. @param {string} kn */
export const isFinished = (kn) => /[.?!।॥…][\p{Pe}\p{Pf}"']*$/u.test(kn);

// ---------- layout

/** Sorts blocks into paragraphs, and leaves out page numbers, running headers and descriptions of pictures. @param {BlockPage[]} pages @param {string[]} warnings */
function withoutLayout(pages, warnings) {
  const kept = pages.map(({ scan, page, blocks }) => {
    /** @type {number | undefined} */
    let printed;
    const rest = blocks.filter(({ tag, text }, i) => {
      const number = numberIn(text);
      const isEdge = i === 0 || i === blocks.length - 1;
      if (number === null || !(isMargin(tag) || (isEdge && number === page))) return true;
      printed = number;
      return false;
    });
    return { scan, page, printed, blocks: rest };
  });

  // The same words at the top or bottom of several pages are a running header, not part of the text.
  // A number beside them must go up with the pages: "Chapter 1" and "Chapter 2" are titles.
  /** @type {Map<string, { scan: number, height: number, shift: number | null }[]>} */
  const seen = new Map();
  for (const { scan, page, blocks } of kept) {
    for (const { tag, text, height = 0 } of blocks) {
      if (!isMargin(tag) && !isHeading(tag)) continue;
      const { words, number } = splitNumber(text);
      seen.set(words, [...(seen.get(words) ?? []), { scan, height, shift: number === undefined ? null : number - page }]);
    }
  }
  /** @param {number} scan @param {Block} block */
  const isRunning = (scan, { tag, text, height = 0 }) => {
    const places = seen.get(splitNumber(text).words) ?? [];
    const repeated = places.some((a) => places.some((b) => a.scan !== b.scan && a.shift === b.shift));
    if (!isMargin(tag) || !repeated) return false;
    // A chapter's title is often its running header too. The title itself comes first and is larger.
    const isTitle = places[0].scan === scan && height >= 1.5 * Math.min(...places.map((p) => p.height)) && height > 0;
    return !isTitle;
  };

  return kept.map(({ scan, page, printed, blocks }) => {
    let machine = printed;
    /** @type {{ kind: Paragraph['kind'], text: string }[]} */
    const paragraphs = [];
    for (const block of blocks) {
      const { tag, text } = block;
      if (isRunning(scan, block)) machine ??= splitNumber(text).number;
      else if (/caption|footnote/.test(tag) || tag === 'footer') paragraphs.push({ kind: 'note', text });
      // Vision describes these in its own words, which are not the book's.
      else if (/image|picture|photo|figure|illustration|chart|signature|logo|stamp/.test(tag)) {
        warnings.push(`Image ${scan} (page ${page}) has a picture, whose description was left out.`);
      } else if (/table/.test(tag)) {
        warnings.push(`Image ${scan} (page ${page}) has a table. Check its words.`);
        paragraphs.push({ kind: 'note', text: text.replace(/<[^>]*>/g, ' ') });
      } else paragraphs.push({ kind: tag === 'header' || isHeading(tag) ? 'heading' : 'body', text });
    }
    if (machine !== undefined && machine !== page) {
      warnings.push(`Image ${scan}: the settings say page ${page}, but ${machine} seems to be printed on it.`);
    }
    return { scan, page, paragraphs };
  });
}

/** @param {string} tag */
const isMargin = (tag) => /^(header|footer|page[-_ ]?(number|header|footer))$/.test(tag);
/** @param {string} tag */
const isHeading = (tag) => /title|head(ing|line)/.test(tag);

/** The number, if the text is nothing else: "೧೨", "12", "- ೧೨ -". @param {string} text */
function numberIn(text) {
  const digits = /^[\s\p{P}]*([0-9೦-೯]{1,4})[\s\p{P}]*$/u.exec(text)?.[1];
  return digits ? toNumber(digits) : null;
}

/** Parts "೧೨ ಹೊಸ ಶಾಲೆ" or "ಹೊಸ ಶಾಲೆ 12". @param {string} text @returns {{ words: string, number?: number }} */
function splitNumber(text) {
  const flat = text.replace(/\s+/g, ' ').trim();
  const found = /^([0-9೦-೯]{1,4})[\s\p{P}]+(.+)$/u.exec(flat) ?? /^(?<words>.+?)[\s\p{P}]+(?<digits>[0-9೦-೯]{1,4})$/u.exec(flat);
  if (!found) return { words: flat };
  const { words, digits } = found.groups?.digits ? found.groups : { words: found[2], digits: found[1] };
  return { words, number: toNumber(digits) };
}

/** @param {string} digits Kannada or European. */
const toNumber = (digits) => Number(digits.replace(/[೦-೯]/g, (d) => String(d.charCodeAt(0) - 0x0ce6)));

// ---------- lines

const WORD = '[\\p{L}\\p{M}\\u200c\\u200d]+';
const BROKEN = new RegExp(`(${WORD})([-\\u2010\\u00ad])$`, 'u');
const FIRST = new RegExp(`^${WORD}`, 'u');

/** @param {string} text */
const linesOf = (text) =>
  text
    .normalize('NFC')
    .replace(/[\u200b\ufeff]/g, '')
    .split('\n')
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter(Boolean);

/** Every whole word in the book, and every pair joined by a hyphen inside a line. @param {string[]} texts */
function wordsOf(texts) {
  /** @type {Set<string>} */
  const words = new Set();
  for (const lines of texts.map(linesOf)) {
    lines.forEach((line, i) => {
      const cut = BROKEN.test(lines[i - 1] ?? '') ? line.replace(FIRST, '') : line;
      for (const [word] of cut.replace(BROKEN, '').matchAll(new RegExp(`${WORD}(-${WORD})*`, 'gu'))) words.add(word);
    });
  }
  return words;
}

/**
 * Joins printed lines. A hyphen at the end of a line is dropped, unless the book shows that it belongs
 * to the word, as in "ತಂದೆ-ತಾಯಿ".
 * @param {string} text @param {Set<string>} words
 */
function joinLines(text, words) {
  return linesOf(text).reduce((joined, line) => {
    const [, before, hyphen] = BROKEN.exec(joined) ?? [];
    const [after] = FIRST.exec(line) ?? [];
    if (before && after) {
      const belongs =
        hyphen !== '\u00ad' && (words.has(`${before}-${after}`) || (!words.has(before + after) && words.has(before) && words.has(after)));
      return (belongs ? joined : joined.slice(0, -1)) + line;
    }
    // A vowel sign can't start a word, so the word was cut without a hyphen.
    return joined + (!joined || /^\p{M}/u.test(line) ? '' : ' ') + line;
  }, '');
}

// ---------- sentences

/** Words of one syllable that do end sentences. Any other is taken for an initial or a short form, such as "ಡಾ." or "ಕೆ." */
const SHORT_WORDS = ['ಬಾ', 'ತಾ', 'ಹೋ', 'ಹಾಂ', 'ಹೂಂ', 'ಸೈ', 'ಛೀ', 'ಛೇ'];
const SHORT_FORMS = ['ಉದಾ', 'ಶ್ರೀಮ', 'ಕುಮಾ', 'ಚಿರಂ'];
/** "…" ಎಂದಳು: the sentence goes on after the quoted words. */
const SAID = /^(ಎಂದ|ಎಂಬ|ಎನ್ನ|ಎನ್ನು|ಅಂದ|ಅಂತ|ಅನ್ನ)/;

/** @param {string} text One paragraph on one line. */
function sentencesOf(text) {
  /** @type {string[]} */
  const sentences = [];
  let start = 0;
  for (const found of text.matchAll(/([.?!।॥…]+)([\p{Pe}\p{Pf}"']*)\s+/gu)) {
    const [whole, mark, quote] = found;
    const next = found.index + whole.length;
    const after = text.slice(next);
    if (/^(\.{2,}|…+)$/.test(mark) || ((quote || /[?!]/.test(mark)) && SAID.test(after))) continue;
    if (mark === '.' && !quote && isShortForm(text.slice(start, found.index))) continue;
    sentences.push(text.slice(start, next).trim());
    start = next;
  }
  return [...sentences, text.slice(start).trim()].filter(Boolean);
}

/** @param {string} before The sentence so far, without its full stop. */
function isShortForm(before) {
  // "೧. ಮೊದಲನೆಯದು"
  if (/^[0-9೦-೯]+$/.test(before)) return true;
  const word = before.split(/[\s.\p{Ps}\p{Pi}"'-]/u).at(-1) ?? '';
  if (SHORT_FORMS.includes(word) || /^[A-Za-z]$/.test(word)) return true;
  // A letter after a virama belongs to the same syllable.
  const syllables = [...word.matchAll(/(?<!\u0ccd[\u200c\u200d]?)\p{Script=Kannada}/gu)].filter(([c]) => /\p{L}/u.test(c)).length;
  return syllables === 1 && /^\p{Script=Kannada}/u.test(word) && !SHORT_WORDS.includes(word);
}
