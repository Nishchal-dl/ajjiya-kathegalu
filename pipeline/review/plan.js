// The screen where a person shapes an episode's plan and approves it.
import * as v from 'valibot';
import { readChoices, Words } from '../choices.js';
import { Refusal, writeJson } from '../files.js';
import { endsWithMoment, newScene, openPlan, PLAN, planFile, readPlan } from '../plan.js';
import { action } from './action.js';

/** @typedef {import('../books.js').Book} Book */
/** @typedef {import('../plan.js').Plan} Plan */
/** @typedef {import('../plan.js').Scene} Scene */
/** @typedef {import('../plan.js').OpenPlan} OpenPlan */
/** @typedef {Awaited<ReturnType<typeof show>>['data']} PlanData */

const scene = v.string();
const act = v.picklist([1, 2, 3, 4]);
const sentences = v.pipe(v.array(v.string()), v.minLength(1, 'choose at least one sentence'));

/** @param {Book} book @param {number | null} number */
async function show(book, number) {
  const episode = /** @type {number} */ (number);
  const open = await openPlan(book, episode);
  if (!open) throw new Refusal(`Episode ${episode} has no plan yet. Run: node pipeline plan ${book.name} ${episode}`);
  const { plan, story, chosen, moment, notices, reading, stretch, otherMoments, suggestions, content, problems } = open;
  const scores = new Map(suggestions?.scores.map((s) => [s.sentences.join(), s]));
  const placed = new Set(plan.acts.flatMap((a) => a.scenes.flatMap((s) => s.sentences)));
  const turn = story.eventAt(moment[0]);
  return {
    data: {
      plan,
      moment: { ...chosen.moment, sentences: moment, isLast: endsWithMoment(plan, moment) },
      core: chosen.core,
      notices,
      /** Every event of the book, in the order they happened. `left`: what no scene uses. */
      events: story.timeline.map((e, at) => ({
        ...e,
        score: scores.get(e.sentences.join())?.score ?? null,
        why: scores.get(e.sentences.join())?.why ?? '',
        side: /** @type {'before' | 'moment' | 'after'} */ (at < turn ? 'before' : at === turn ? 'moment' : 'after'),
        left: e.sentences.filter((id) => !placed.has(id)),
      })),
      sentences: [...story.sentences.values()],
      /** The IDs of the events each scene tells. */
      told: Object.fromEntries(plan.acts.flatMap((a) => a.scenes.map((s) => [s.id, story.eventsOf(s.sentences).map((e) => e.id)]))),
      titles: suggestions?.titles ?? null,
      reading: { ...reading, chosen: stretch },
      otherMoments,
    },
    approvable: { [PLAN]: { content, problems } },
  };
}

/**
 * An action that changes the plan. Afterwards, accepted warnings that no longer apply are forgotten, so
 * that nothing stays accepted unseen.
 * @template {v.GenericSchema} S @param {S} input
 * @param {(open: OpenPlan, input: v.InferOutput<S>) => void} change
 */
const change = (input, change) =>
  action(input, async (book, given, number) => {
    const episode = /** @type {number} */ (number);
    const open = await openPlan(book, episode);
    if (!open) throw new Refusal(`Episode ${episode} has no plan yet.`);
    const path = book.at(planFile(episode));
    const before = structuredClone(open.plan);
    change(open, given);
    await writeJson(path, open.plan);
    try {
      const after = /** @type {OpenPlan} */ (await openPlan(book, episode));
      const live = new Set(after.notices.map((n) => n.key));
      const accepted = after.plan.accepted.filter((key) => live.has(key));
      if (accepted.length < after.plan.accepted.length) await writeJson(path, { ...after.plan, accepted });
    } catch (error) {
      await writeJson(path, before);
      throw error;
    }
  });

/** @type {import('./screens.js').Screen} */
export default {
  name: 'plan',
  title: 'Plan episode',
  async episodes(book) {
    const { episodes } = await readChoices(book);
    const planned = await Promise.all(episodes.map(async ({ episode }) => ((await readPlan(book, episode)) ? [episode] : [])));
    return planned.flat();
  },
  show,
  actions: {
    /** Moves a scene to a place in an act, or to where it happened when `at` is null. */
    move: change(v.strictObject({ scene, act, at: v.nullable(v.pipe(v.number(), v.integer(), v.minValue(0))) }), (open, { scene: id, act, at }) => {
      const found = findScene(open.plan, id);
      refuseMoment(open, found);
      take(open.plan, id);
      place(open, found, act, at);
    }),

    drop: change(v.strictObject({ scene }), (open, { scene: id }) => {
      refuseMoment(open, findScene(open.plan, id));
      take(open.plan, id);
    }),

    /** Makes a new scene of these sentences, wherever they were, where it happened in that act. */
    add: change(v.strictObject({ act, sentences }), (open, { act, sentences }) => {
      const ids = known(open, sentences);
      leaveScenes(open, ids, null);
      const made = newScene(open.story.inOrder(ids));
      const events = open.story.eventsOf(ids);
      made.place.en = events.find((e) => e.place)?.place ?? '';
      made.action.en = events.map((e) => e.en).join('. ');
      place(open, made, act, null);
    }),

    /** Puts sentences into a scene, wherever they were, or leaves them out when `to` is null. */
    sentences: change(v.strictObject({ sentences, to: v.nullable(scene) }), (open, { sentences, to }) => {
      const ids = known(open, sentences);
      const target = to === null ? null : findScene(open.plan, to);
      leaveScenes(open, ids, target);
      if (target) target.sentences = open.story.inOrder([...new Set([...target.sentences, ...ids])]);
    }),

    /** Corrects the words for a scene's place and action. */
    card: change(v.strictObject({ scene, place: v.pipe(v.string(), v.trim()), action: v.pipe(v.string(), v.trim()) }), ({ plan }, { scene: id, place, action }) => {
      const found = findScene(plan, id);
      found.place.en = place;
      found.action.en = action;
    }),

    /** Says whether a sentence shows its scene's place or action. */
    source: change(v.strictObject({ scene, of: v.picklist(['place', 'action']), sentence: v.string(), shows: v.boolean() }), ({ plan }, { scene: id, of, sentence, shows }) => {
      const found = findScene(plan, id);
      if (!found.sentences.includes(sentence)) throw new Refusal(`Sentence ${sentence} is not in this scene.`);
      found[of].sentences = found.sentences.filter((s) => (s === sentence ? shows : found[of].sentences.includes(s)));
    }),

    titles: change(v.strictObject({ title: Words, acts: v.pipe(v.array(Words), v.length(4)) }), ({ plan }, { title, acts }) => {
      plan.title = title;
      plan.acts.forEach((a, i) => (a.title = acts[i]));
    }),

    'reading-pages': change(v.strictObject({ scans: v.array(v.number()) }), ({ plan, reading }, { scans }) => {
      if (!reading.options.some((o) => o.scans.join() === scans.join())) throw new Refusal("Reading pages are two or three pages in a row, with the moment's page among them, that begin and end on full sentences.");
      plan.readingPages = scans;
    }),

    /** Accepts a warning, or takes that back. */
    accept: change(v.strictObject({ key: v.string(), accepted: v.boolean() }), ({ plan, notices }, { key, accepted }) => {
      if (!notices.some((n) => n.key === key)) throw new Refusal('That warning no longer applies.');
      plan.accepted = [...plan.accepted.filter((k) => k !== key), ...(accepted ? [key] : [])];
    }),
  },
};

/** @param {Plan} plan @param {string} id */
function findScene(plan, id) {
  const found = plan.acts.flatMap((a) => a.scenes).find((s) => s.id === id);
  if (!found) throw new Refusal('That scene is no longer in the plan.');
  return found;
}

/** @param {Plan} plan @param {string} id */
function take(plan, id) {
  for (const a of plan.acts) a.scenes = a.scenes.filter((s) => s.id !== id);
}

/** @param {OpenPlan} open @param {Scene} scene */
function refuseMoment({ plan, moment }, scene) {
  if (endsWithMoment(plan, moment) && plan.acts[2].scenes.at(-1) === scene) throw new Refusal('This scene holds the moment, and act 3 ends with it. To build the episode around another moment, change it where you chose it.');
}

/** @param {OpenPlan} open @param {Scene} scene @param {1 | 2 | 3 | 4} act @param {number | null} at */
function place({ plan, moment, story }, scene, act, at) {
  const { scenes } = plan.acts[act - 1];
  // Nothing in act 3 comes after the moment.
  const last = act === 3 && endsWithMoment(plan, moment) ? scenes.length - 1 : scenes.length;
  const start = (/** @type {Scene} */ s) => story.positions(s.sentences)[0] ?? -1;
  const later = scenes.findIndex((s) => start(s) > start(scene));
  scenes.splice(Math.min(at ?? (later < 0 ? last : later), last), 0, scene);
}

/** @param {OpenPlan} open @param {string[]} ids */
function known({ story }, ids) {
  const missing = ids.find((id) => !story.sentences.has(id));
  if (missing) throw new Refusal(`The book has no sentence ${missing}.`);
  return story.whole(ids);
}

/** Takes sentences out of every scene but one. A scene left with none goes. @param {OpenPlan} open @param {string[]} ids @param {Scene | null} stay */
function leaveScenes({ plan, moment }, ids, stay) {
  const ending = plan.acts[2].scenes.at(-1);
  if (endsWithMoment(plan, moment) && stay !== ending && ids.some((id) => moment.includes(id))) {
    throw new Refusal('That sentence is the moment, so it stays in the last scene of act 3. To build the episode around another moment, change it where you chose it.');
  }
  const stays = (/** @type {string} */ id) => !ids.includes(id);
  for (const a of plan.acts) {
    for (const s of a.scenes) {
      if (s === stay) continue;
      s.sentences = s.sentences.filter(stays);
      s.place.sentences = s.place.sentences.filter(stays);
      s.action.sentences = s.action.sentences.filter(stays);
    }
    a.scenes = a.scenes.filter((s) => s === stay || s.sentences.length);
  }
}
