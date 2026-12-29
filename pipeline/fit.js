// The fit check: can this book fill at least three episodes? The program counts; no model is asked.
//
// - An episode has four acts of about four scenes, and act 4 may have two. Act 3 ends with the moment.
//   So a moment needs 12 scenes up to and including its own, and 2 after it, from anywhere later.
// - A scene has 10 to 12 lines, of which up to a fifth are asides. So it needs 8 sentences of the book:
//   one event, or a few that follow each other, holding at least that many between them.
// - Two episodes can't fill their first three acts with the same scenes, so scenes that led up to one
//   counted moment are not counted again for the next.
export const NEEDS = { moments: 3, before: 12, after: 2, sentences: 8 };

/** @typedef {import('./life-map.js').Event} Event */
/**
 * - `counts`
 * - `few-before`, `few-after`: too few scenes in the whole book before or after it
 * - `shared`: enough, but too many of them lead up to an earlier moment that is counted
 * @typedef {'counts' | 'few-before' | 'few-after' | 'shared'} Verdict
 */
/** @typedef {{ sentence: string, before: number, after: number, verdict: Verdict }} MomentFit `before` includes the moment's own scene. */

/**
 * @param {Event[]} timeline In the order things happened.
 * @param {string[]} moments Their sentences.
 * @param {string[]} sentences Every sentence of the book, in order.
 */
export function fitCheck(timeline, moments, sentences) {
  /** The first event not yet used to lead up to a counted moment. */
  let free = 0;
  /** @type {MomentFit[]} */
  const results = [];
  const placed = [...new Set(moments)].map((sentence) => ({ sentence, at: eventOf(sentence, timeline, sentences) })).sort((a, b) => a.at - b.at);
  // Taking the earliest that fits each time gives the greatest number that fit together.
  for (const { sentence, at } of placed) {
    const before = scenesIn(timeline.slice(0, at + 1));
    const after = scenesIn(timeline.slice(at + 1));
    /** @type {Verdict} */
    let verdict = 'counts';
    if (before < NEEDS.before) verdict = 'few-before';
    else if (after < NEEDS.after) verdict = 'few-after';
    else if (scenesIn(timeline.slice(free, at + 1)) < NEEDS.before) verdict = 'shared';
    else free = at + 1;
    results.push({ sentence, before, after, verdict });
  }
  const count = results.filter((r) => r.verdict === 'counts').length;
  return { fits: count >= NEEDS.moments, count, scenes: scenesIn(timeline), needs: NEEDS, moments: results };
}

/** How many scenes these events can fill. @param {Event[]} events */
function scenesIn(events) {
  const counted = new Set();
  let scenes = 0;
  let waiting = 0;
  for (const { sentences } of events) {
    for (const id of sentences) if (!counted.has(id)) waiting += counted.add(id) && 1;
    if (waiting < NEEDS.sentences) continue;
    scenes++;
    waiting = 0;
  }
  return scenes;
}

/**
 * The position of the event a sentence belongs to. A sentence in no event belongs with the last one the
 * book began before it; -1 when it comes before them all.
 * @param {string} sentence @param {Event[]} timeline @param {string[]} sentences
 */
export function eventOf(sentence, timeline, sentences) {
  const inside = timeline.findIndex((e) => e.sentences.includes(sentence));
  if (inside >= 0) return inside;
  const order = new Map(sentences.map((id, i) => [id, i]));
  const at = order.get(sentence) ?? -1;
  let nearest = -1;
  let start = -1;
  timeline.forEach((e, i) => {
    const from = order.get(e.sentences[0]) ?? Infinity;
    if (from <= at && from > start) [nearest, start] = [i, from];
  });
  return nearest;
}
