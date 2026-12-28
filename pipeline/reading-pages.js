// An episode's reading pages: two or three printed pages in one unbroken stretch, with the moment's page
// among them. A page often ends in the middle of a sentence. So the stretch begins at the first sentence
// that starts on its first page, and stops at the last one that ends on its last page.
import { isFinished } from './page-text.js';
import { runningText } from './timeline.js';

/** @typedef {import('./page-text.js').PageRecord} PageRecord */
/**
 * @typedef {object} Stretch
 * @property {number[]} scans What a plan stores.
 * @property {number[]} pages
 * @property {string[]} sentences Every sentence in it, footnotes included.
 * @property {string[]} leftOut Parts of sentences at the two ends, which began before it or go on after it.
 * @property {string[]} notes What a person should know about it.
 */

/**
 * Every stretch that can be used, the best first.
 * @param {PageRecord[]} records @param {string[]} moment The moment's sentence, in both its parts if it runs over a page.
 * @returns {{ options: Stretch[], limits: string[] }} `limits` says why there is no choice, or less than usual.
 */
export function readingOptions(records, moment) {
  const at = records.findIndex((r) => runningText(r).includes(moment[0]) || r.paragraphs.some((p) => p.sentences.some((s) => s.id === moment[0])));
  if (at < 0) return { options: [], limits: ["The moment's sentence is no longer in the book."] };

  /** @type {{ stretch: Stretch, rank: number }[]} */
  const found = [];
  let tried = 0;
  for (const length of [3, 2]) {
    for (let start = at - length + 1; start <= at; start++) {
      const some = records.slice(Math.max(0, start), start + length);
      if (start < 0 || some.length < length || !some.every((r, i) => i === 0 || r.page === some[i - 1].page + 1)) continue;
      tried++;
      const stretch = stretchFrom(records, start, some, moment);
      // Best with nothing left out, then with a page on each side of the moment, then the longer.
      if (stretch) found.push({ stretch, rank: stretch.leftOut.length * 10 + (length === 3 && start === at - 1 ? 0 : length === 3 ? 1 : 2) });
    }
  }

  const { page } = records[at];
  const missing = [page > 1 && records[at - 1]?.page !== page - 1 && page - 1, at < records.length - 1 && records[at + 1].page !== page + 1 && page + 1].filter((p) => p !== false);
  const limits = missing.map((p) => `Page ${p} is not loaded, because the settings skip it or leave it out. So the reading pages can't go ${p < page ? 'back' : 'on'} past page ${page}.`);
  if (at === 0 && page === 1) limits.push(`Page ${page} is the first page of the book.`);
  if (at === records.length - 1) limits.push(`Page ${page} is the last page that is loaded.`);
  if (!found.length) {
    limits.push(
      tried
        ? `No two or three pages around page ${page} begin and end on full sentences with the moment inside them. Choose another moment, or check the text of these pages.`
        : `So page ${page} stands alone, and reading pages need at least two in a row. Load a page beside it by changing "ranges" or "skip" in the book's settings, or choose another moment.`,
    );
  }
  return { options: found.sort((a, b) => a.rank - b.rank).map((f) => f.stretch), limits };
}

/** @param {PageRecord[]} records @param {number} start @param {PageRecord[]} some @param {string[]} moment @returns {Stretch | null} */
function stretchFrom(records, start, some, moment) {
  const [first, last] = [some[0], some[some.length - 1]];
  const [before, after] = [records[start - 1], records[start + some.length]];
  const isAfterMissing = after !== undefined && after.page !== last.page + 1;
  const ends = runningText(last).at(-1);
  const endsBody = last.paragraphs.findLast((p) => p.kind !== 'note');

  /** @type {string[]} */
  const leftOut = [];
  /** @type {string[]} */
  const notes = [];
  const begun = before?.page === first.page - 1 && before.runsOn ? runningText(first)[0] : undefined;
  if (begun) {
    leftOut.push(begun);
    notes.push(`The first words of page ${first.page} finish a sentence from page ${first.page - 1}, so they are left out.`);
  } else if (first.page > 1 && before?.page !== first.page - 1 && first.paragraphs.find((p) => p.kind !== 'note')?.kind === 'body') {
    notes.push(`Page ${first.page - 1} is not loaded. Check that page ${first.page} doesn't begin in the middle of a sentence.`);
  }
  const isCut = last.runsOn || (isAfterMissing && endsBody?.kind === 'body' && !isFinished(endsBody.sentences.at(-1)?.kn ?? ''));
  if (isCut && ends) {
    leftOut.push(ends);
    notes.push(`The last sentence of page ${last.page} goes on on page ${last.page + 1}, so its beginning is left out.`);
  }

  const isOut = (/** @type {string} */ id) => leftOut.includes(id);
  const sentences = some.flatMap((r) => r.paragraphs.flatMap((p) => p.sentences.map((s) => s.id))).filter((id) => !isOut(id));
  const holdsMoment = moment.every((id) => sentences.includes(id));
  if (!holdsMoment || some.some((r) => runningText(r).every(isOut))) return null;
  return { scans: some.map((r) => r.scan), pages: some.map((r) => r.page), sentences, leftOut, notes };
}
