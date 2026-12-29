// Cuts a book's events into the acts and scenes of one episode. The model has only scored the events;
// what gets in, and where the cuts fall, is decided here, so the same scores always give the same plan.
import { NEEDS } from './fit.js';

/** @typedef {import('./timeline.js').Story} Story */
/** An event as a scene uses it. @typedef {{ at: number, score: number, sentences: string[], ends?: true }} Piece `ends` on the one that holds the moment. */

/** Out of 10. An event that sets up one that matters scores this too. */
export const MATTERS = 5;
/** Scenes in an act. A target, not a quota. */
export const ACT = 4;
/** Events as close as this, in the order they happened, can share a scene. */
const NEAR = 3;

/**
 * Acts 1 to 3 lead to the moment and act 3 ends with it. Act 4 has only later events. Events keep the
 * order they happened in.
 * @param {Story} story @param {string} moment Its sentence. @param {(at: number) => number | null} scoreOf
 * @returns {string[][][]} The sentences of each scene of each act.
 */
export function cutIntoActs(story, moment, scoreOf) {
  const turn = story.eventAt(moment);
  /** @type {Piece[]} */
  const pieces = story.timeline.map((e, at) => ({ at, score: scoreOf(at) ?? 0, sentences: story.whole(e.sentences) }));

  // The moment ends its scene, so what its event tells after it stays out until a person adds it.
  const whole = story.whole([moment]);
  const told = turn < 0 ? [] : pieces[turn].sentences;
  const order = story.inBookOrder([...new Set([...told, ...whole])]);
  /** @type {Piece} */
  const ending = { at: turn, score: 10, sentences: order.slice(0, order.indexOf(whole[whole.length - 1]) + 1), ends: true };

  const before = bestScenes([...pieces.slice(0, Math.max(0, turn)), ending], NEEDS.before);
  const used = new Set([...before.flat(), ...order]);
  const later = pieces.slice(turn + 1).map((p) => ({ ...p, sentences: p.sentences.filter((id) => !used.has(id)) })).filter((p) => p.sentences.length);
  const after = bestScenes(later, ACT);

  const each = Math.floor(before.length / 3);
  const sizes = [each, each, each].map((n, act) => n + (act >= 3 - (before.length % 3) ? 1 : 0));
  let from = 0;
  return [...sizes.map((size) => before.slice(from, (from += size))), after];
}

/** The scenes of the events that matter most: at most `most`, and fewer rather than weak ones. @param {Piece[]} pieces @param {number} most */
function bestScenes(pieces, most) {
  /** @type {Piece[][]} */
  let scenes = [];
  for (let least = 10; least >= MATTERS && scenes.length < most; least--) scenes = inScenes(pieces.filter((p) => p.ends || p.score >= least));
  const worth = (/** @type {Piece[]} */ scene) => (scene.some((p) => p.ends) ? Infinity : Math.max(...scene.map((p) => p.score)));
  // Among equals, those nearest the moment stay: a story opens as late as it can.
  const nearest = pieces.some((p) => p.ends) ? scenes.toReversed() : scenes;
  const kept = new Set(nearest.toSorted((a, b) => worth(b) - worth(a)).slice(0, most));
  return scenes.filter((s) => kept.has(s)).map((scene) => scene.flatMap((p) => p.sentences));
}

/** An event told at length is a scene. Shorter ones that follow each other closely share one. @param {Piece[]} pieces */
function inScenes(pieces) {
  const taken = new Set(pieces.find((p) => p.ends)?.sentences);
  /** @type {Piece[][]} */
  const scenes = [];
  const isShort = (/** @type {Piece[]} */ scene) => scene.reduce((sum, p) => sum + p.sentences.length, 0) < NEEDS.sentences;
  const areNear = (/** @type {Piece[]} */ a, /** @type {Piece[]} */ b) => b[0].at - a[a.length - 1].at <= NEAR;
  for (const piece of pieces) {
    const sentences = piece.ends ? piece.sentences : piece.sentences.filter((id) => !taken.has(id));
    if (!sentences.length) continue;
    for (const id of sentences) taken.add(id);
    const scene = [{ ...piece, sentences }];
    const last = scenes.at(-1);
    if (last && isShort(last) && areNear(last, scene)) last.push(...scene);
    else scenes.push(scene);
  }
  // What is still short goes to the scene before it, if that is close.
  for (let i = scenes.length - 1; i > 0; i--) {
    if (isShort(scenes[i]) && areNear(scenes[i - 1], scenes[i])) scenes[i - 1].push(...scenes.splice(i, 1)[0]);
  }
  return scenes;
}
