// Questions about the story's order: which event a sentence tells, and what the book tells out of order.
// The review page's own code uses this too, so nothing here may need Node.
import { eventOf } from './fit.js';

/** @typedef {import('./life-map.js').Event} Event */
/** @typedef {import('./life-map.js').BookSentence} BookSentence */
/** @typedef {import('./page-text.js').PageRecord} PageRecord */
/** @typedef {ReturnType<typeof storyOf>} Story */

/**
 * The events told out of order: all but the longest run that keeps the book's own order.
 * @param {Event[]} timeline
 */
export function movedEvents(timeline) {
  /** The longest run ending at each event: its length, and the event before. @type {{ length: number, before: number }[]} */
  const runs = [];
  timeline.forEach((event, i) => {
    let best = { length: 1, before: -1 };
    for (let j = 0; j < i; j++) if (timeline[j].bookOrder < event.bookOrder && runs[j].length >= best.length) best = { length: runs[j].length + 1, before: j };
    runs.push(best);
  });
  const moved = new Set(timeline.map((e) => e.id));
  for (let i = runs.findIndex((r) => r.length === Math.max(...runs.map((x) => x.length))); i >= 0; i = runs[i].before) moved.delete(timeline[i].id);
  return moved;
}

/** Every sentence of the book, in order. @param {PageRecord[]} records @returns {BookSentence[]} */
export const sentencesIn = (records) =>
  records.flatMap(({ page, scan, paragraphs }) => paragraphs.flatMap(({ kind, sentences }) => sentences.map(({ id, kn }, i) => ({ id, kn, page, scan, kind, starts: i === 0 }))));

/** The page's own text, without footnotes and picture captions. @param {PageRecord} record */
export const runningText = (record) => record.paragraphs.flatMap((p) => (p.kind === 'note' ? [] : p.sentences.map((s) => s.id)));

/** The book's sentences, and where each belongs in the order things happened. @param {Event[]} timeline @param {PageRecord[]} records */
export function storyOf(timeline, records) {
  const sentences = sentencesIn(records);
  const ids = sentences.map((s) => s.id);
  const inBook = new Map(ids.map((id, i) => [id, i]));

  /** @type {Map<string, number>} */
  const events = new Map();
  timeline.forEach((e, i) => e.sentences.forEach((id) => events.has(id) || events.set(id, i)));
  /** The position of the event a sentence tells, or of the one it belongs with. @param {string} id */
  const eventAt = (id) => {
    const known = events.get(id);
    if (known !== undefined) return known;
    const nearest = eventOf(id, timeline, ids);
    events.set(id, nearest);
    return nearest;
  };

  /** The parts of each sentence that runs over the end of a page. @type {Map<string, string[]>} */
  const parts = new Map();
  records.forEach((record, i) => {
    const [first, second] = [runningText(record).at(-1), records[i + 1] && runningText(records[i + 1])[0]];
    if (!record.runsOn || !first || !second) return;
    const all = [...(parts.get(first) ?? [first]), second];
    for (const id of all) parts.set(id, all);
  });

  /**
   * Leaves out a part of a split sentence that is only here to complete the other part, when the two were
   * listed under different events. Otherwise the scene would seem to tell both.
   * @param {string[]} some
   */
  const telling = (some) => {
    const told = (/** @type {string} */ id) => some.filter((other) => eventAt(other) === eventAt(id)).length;
    return some.filter((id) => !parts.get(id)?.some((other) => other !== id && some.includes(other) && eventAt(other) !== eventAt(id) && told(other) > told(id)));
  };

  return {
    timeline,
    records,
    sentences: new Map(sentences.map((s) => [s.id, s])),
    eventAt,
    /** Adds the rest of any sentence that runs over a page. @param {string[]} some */
    whole: (some) => [...new Set(some.flatMap((id) => parts.get(id) ?? [id]))],
    /** In the order things happened, and within an event in the book's order. @param {string[]} some */
    inOrder: (some) => some.toSorted((a, b) => eventAt(a) - eventAt(b) || (inBook.get(a) ?? 0) - (inBook.get(b) ?? 0)),
    /** @param {string[]} some */
    inBookOrder: (some) => some.toSorted((a, b) => (inBook.get(a) ?? 0) - (inBook.get(b) ?? 0)),
    /** The positions of the events these sentences belong with, in order. @param {string[]} some */
    positions: (some) => [...new Set(telling(some).map(eventAt))].filter((i) => i >= 0).sort((a, b) => a - b),
    /** The events these sentences tell. A sentence in none tells none. @param {string[]} some */
    eventsOf: (some) => {
      const ids = telling(some);
      return [...new Set(ids.map(eventAt))].filter((i) => i >= 0 && ids.some((id) => timeline[i].sentences.includes(id))).sort((a, b) => a - b).map((i) => timeline[i]);
    },
  };
}

/** A year, or her age, when the words give one. @param {string | null} when @returns {{ kind: 'year' | 'age', value: number } | null} */
export function timeIn(when) {
  if (!when) return null;
  const year = /\b(1[5-9]\d\d|20\d\d)\b/.exec(when);
  if (year) return { kind: 'year', value: Number(year[1]) };
  const number = `(\\d{1,2}|${NUMBERS.slice(1).join('|')})`;
  const age = new RegExp(`\\b(?:she (?:was|is|turned|turns)|her age|aged?|at|at the age of)\\s+(?:about |around |only |just )?${number}\\b(?!\\s*(?:o'clock|am|pm|in the|days?|weeks?|months?))|\\b${number}[- ]years?[- ]old`, 'i').exec(when);
  if (!age) return null;
  const said = (age[1] ?? age[2]).toLowerCase();
  return { kind: 'age', value: NUMBERS.includes(said) ? NUMBERS.indexOf(said) : Number(said) };
}
const NUMBERS = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty'.split(' ');
