// The second review: what a person approves once the wording is final, and what is left of it. In the
// order that saves the most time, since a page that turns out to say something else sends its lines back:
//
//   passages   each cited sentence is what the printed page says    `passage:<sentence>`
//   pages      each reading page is what is printed                  `page:<scan>`
//   captions   the English of each line                              `caption:<line>`
//   tags       each emotion tag                                      `tag:<line>`
//
// Every approval is for one thing by itself, so a change to one line or sentence asks only about that.
import { existsSync } from 'node:fs';
import { PASS } from '../shared/checks.js';
import { saysI } from './caption-person.js';
import { madeFor } from './made-for-lines.js';
import { readPages } from './steps/read.js';
import { mostTags } from './tags.js';

/** @typedef {import('./books.js').Book} Book */
/** @typedef {import('./script.js').OpenScript} OpenScript */
/** @typedef {import('./script.js').ScriptLine} ScriptLine */
/** @typedef {import('./life-map.js').BookSentence} BookSentence */
/** @typedef {Awaited<ReturnType<typeof secondReviewOf>>} SecondReview */
/**
 * What came of comparing a sentence with its printed page. Claude says the first four.
 * - `same`: the page says exactly this
 * - `spelling`, `meaning`: `kn` is what the page says, and `why` what is different
 * - `unsure`: a person must look, for the reason in `why`
 * - `corrected`: a person has corrected it. `kn` is what it said before, and `why` whether that was `spelling` or `meaning`
 * @typedef {{ verdict: 'same' | 'spelling' | 'meaning' | 'unsure' | 'corrected', kn: string | null, why: string | null }} Comparison
 */
/**
 * A line's caption. `added` and `same` are what Prism thinks of it: that it adds nothing, and that it says
 * the same as the line. Both are null until it is asked, and for words that a person wrote.
 * @typedef {{ en: string, by: 'sarvam' | 'person', added: number | null, same: number | null }} Caption
 */
/** A line's emotion tag. `tag` is null when it was decided that the line has none. @typedef {{ tag: import('./tags.js').Tag | null, why: string | null, by: 'claude' | 'person' }} TagMade */

/** @param {string} sentence */
export const passageApproval = (sentence) => `passage:${sentence}`;
/** @param {number} scan */
export const pageApproval = (scan) => `page:${scan}`;
/** @param {string} line */
export const captionApproval = (line) => `caption:${line}`;
/** @param {string} line */
export const tagApproval = (line) => `tag:${line}`;

// Exactly what each approval covers.
/** @param {string} kn */
export const passageContent = (kn) => ({ kn });
/** @param {ReadingPage} page */
export const pageContent = ({ page, sentences }) => ({ page, sentences: sentences.map(({ id, kn }) => [id, kn]) });
/** @param {ScriptLine} line @param {string} en */
export const captionContent = ({ kn }, en) => ({ kn, en });
/** @param {ScriptLine} line @param {string} tag */
export const tagContent = ({ kn }, tag) => ({ kn, tag });

/** Every sentence that a line cites, once each, in the order they are spoken of. @param {OpenScript} view @returns {BookSentence[]} */
export const citedIn = ({ parts, open: { story } }) => [...new Set(parts.flatMap((p) => p.lines.flatMap((l) => l.sentences)))].flatMap((id) => story.sentences.get(id) ?? []);

/** @typedef {ReturnType<typeof readingPagesOf>[number]} ReadingPage */
/** The reading pages, with the sentences that listeners will read. @param {import('./plan.js').OpenPlan} plan */
export const readingPagesOf = ({ stretch, story }) =>
  (stretch?.scans ?? []).map((scan, i) => {
    const inside = new Set(stretch?.sentences);
    const all = [...story.sentences.values()].filter((s) => s.scan === scan);
    return { scan, page: /** @type {import('./reading-pages.js').Stretch} */ (stretch).pages[i], sentences: all.filter((s) => inside.has(s.id)), /** Parts of sentences that go on outside these pages. */ leftOut: all.filter((s) => !inside.has(s.id)) };
  });

/**
 * Where the original of each page is. `picture` is null for a book that came as text without images, and
 * `isHere` false when its file is not on this laptop.
 * @param {Book} book
 */
export async function originalsOf(book) {
  const pages = new Map((await readPages(book)).map((r) => [r.scan, r.picture]));
  return (/** @type {number} */ scan) => {
    const picture = pages.get(scan) ?? null;
    return { picture, isHere: picture !== null && existsSync(book.work(picture.file)) };
  };
}

/**
 * What speaks against a caption that no person wrote, so that a person decides on it by itself.
 * - `unchecked`: Prism has not been asked yet
 * - `speaker`: Ajji seems to speak as the woman
 * - `added`, `changed`: Prism doubts that it adds nothing, or that it means the same
 * @param {Caption} caption @param {ScriptLine['type']} type @returns {'unchecked' | 'speaker' | 'added' | 'changed' | null}
 */
export function doubtIn({ en, by, added, same }, type) {
  if (by === 'person') return null;
  if (added === null || same === null) return 'unchecked';
  if (type === 'book' && saysI(en)) return 'speaker';
  return added < PASS.whole ? 'added' : same < PASS.whole ? 'changed' : null;
}

/** Where all of it stands. @param {Book} book @param {number} episode @param {OpenScript} view */
export async function secondReviewOf(book, episode, view) {
  const lines = view.parts.flatMap((part) => part.lines.map((line) => ({ part, line })));
  const [compared, captioned, tagged, original] = await Promise.all([
    madeFor(book, episode, view, 'passages'),
    madeFor(book, episode, view, 'caption'),
    madeFor(book, episode, view, 'tag'),
    originalsOf(book),
  ]);
  /** @param {string} what @param {unknown} content */
  const isApproved = (what, content) => view.approvals.state(what, content) === 'approved';

  // One sentence can stand behind several lines, and is compared once.
  /** @type {Map<string, Comparison>} */
  const comparisons = new Map([...compared.ready.values()].flatMap((all) => Object.entries(all)));
  const passages = citedIn(view).map((sentence) => {
    const { picture, isHere } = original(sentence.scan);
    const comparison = comparisons.get(sentence.id) ?? null;
    return {
      sentence,
      picture,
      isHere,
      comparison,
      isApproved: isApproved(passageApproval(sentence.id), passageContent(sentence.kn)),
      /** Whether a person must decide on it by itself. */
      isDoubtful: comparison !== null && ['spelling', 'meaning', 'unsure'].includes(comparison.verdict),
      /** Whether Claude has still to compare it. */
      isUncompared: picture !== null && comparison === null,
    };
  });
  const pages = readingPagesOf(view.open).map((page) => ({ ...page, ...original(page.scan), isApproved: isApproved(pageApproval(page.scan), pageContent(page)) }));
  const captions = lines.map(({ part, line }) => {
    /** @type {Caption | null} */
    const caption = captioned.ready.get(line.id) ?? null;
    return { part, line, caption, isApproved: caption !== null && isApproved(captionApproval(line.id), captionContent(line, caption.en)), doubt: caption && doubtIn(caption, line.type) };
  });
  const tags = lines.map(({ part, line }) => {
    /** @type {TagMade | null} */
    const made = tagged.ready.get(line.id) ?? null;
    return { part, line, made, isApproved: made !== null && (made.tag === null || isApproved(tagApproval(line.id), tagContent(line, made.tag))) };
  });

  const most = mostTags(lines.length);
  const tooMany = Math.max(0, tags.filter((t) => t.made?.tag).length - most);
  const forClaude = passages.filter((p) => p.isUncompared && !p.isApproved);
  const uncaptioned = captions.filter((c) => !c.caption);
  const uncheckedCaptions = captions.filter((c) => c.doubt === 'unchecked' && !c.isApproved);
  const untagged = tags.filter((t) => !t.made);
  /** What is left, in the order to do it. `person`: how much waits for a person. `first`: a command that must run before the rest of it can. */
  const steps = [
    { key: /** @type {const} */ ('passages'), person: passages.filter((p) => !p.isApproved).length, first: forClaude.length ? 'prepare-passages' : null },
    { key: /** @type {const} */ ('pages'), person: pages.filter((p) => !p.isApproved).length, first: null },
    { key: /** @type {const} */ ('captions'), person: captions.filter((c) => c.caption && !c.isApproved).length, first: uncaptioned.length || uncheckedCaptions.length ? 'caption' : null },
    { key: /** @type {const} */ ('tags'), person: tags.filter((t) => t.made && !t.isApproved).length + tooMany, first: untagged.length ? 'prepare-tags' : null },
  ].map((step) => ({ ...step, isDone: !step.person && !step.first }));
  return { passages, pages, captions, tags, most, tooMany, forClaude, uncaptioned, uncheckedCaptions, untagged, steps, isComplete: steps.every((s) => s.isDone) };
}
