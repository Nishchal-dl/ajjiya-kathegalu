// An episode's plan: `episodes/<n>/plan.json`. Its acts and scenes hold sentence IDs, never the book's
// words, and everything else about them (pages, times, warnings) is worked out from the book each time.
//
// `plan-suggestions.json` beside it holds what the model said: a score and reason for every event, and
// suggested titles. A suggestion only shows in the review page's forms, until a person confirms it.
import { join } from 'node:path';
import * as v from 'valibot';
import { Both } from '../shared/published.js';
import { approvalsOf } from './approvals.js';
import { listApproval, readChoices } from './choices.js';
import { fingerprint, readJson, Refusal } from './files.js';
import { fitCheck, NEEDS } from './fit.js';
import { newId } from './ids.js';
import { readLifeMap } from './life-map.js';
import { readingOptions } from './reading-pages.js';
import { readPages } from './steps/read.js';
import { movedEvents, storyOf, timeIn } from './timeline.js';

/** @typedef {v.InferOutput<typeof Plan>} Plan */
/** @typedef {Plan['acts'][number]} Act */
/** @typedef {Act['scenes'][number]} Scene */
/** @typedef {v.InferOutput<typeof Shown>} PlaceOrAction */
/** @typedef {v.InferOutput<typeof Suggestions>} Suggestions */
/** @typedef {import('./timeline.js').Story} Story */
/** @typedef {import('./books.js').Book} Book */
/** @typedef {NonNullable<Awaited<ReturnType<typeof openPlan>>>} OpenPlan */
/**
 * Something for a person to look at. A warning can be accepted, and then stays accepted until what it
 * is about changes. A fault must be put right.
 * @typedef {{ scene: string, text: string, key: string | null, accepted: boolean }} Notice `key` is null for a fault.
 */

const id = v.pipe(v.string(), v.regex(/^[a-z0-9]{12}$/, 'must be a random ID of 12 letters or digits'));
/** Words in English, and the sentences of the scene that show it. */
export const Shown = v.strictObject({ en: v.pipe(v.string(), v.trim()), sentences: v.array(v.string()) });
const Scene = v.strictObject({
  id,
  place: Shown,
  action: Shown,
  /** In the order they are told. */
  sentences: v.array(v.string()),
});
const Plan = v.strictObject({
  /** Null until a person confirms it. */
  title: v.nullable(Both),
  acts: v.pipe(v.array(v.strictObject({ id, title: v.nullable(Both), scenes: v.array(Scene) })), v.length(4, 'an episode has four acts')),
  /** The scan numbers of the reading pages. Null when the program found none that can be used. */
  readingPages: v.nullable(v.array(v.number())),
  /** The warnings a person has accepted. */
  accepted: v.array(v.string()),
});

const Suggestions = v.strictObject({
  /** By the event's sentences, since a new life map numbers its events again. A score is null if it never came. */
  scores: v.array(v.strictObject({ sentences: v.array(v.string()), score: v.nullable(v.number()), why: v.string() })),
  titles: v.nullable(v.strictObject({ title: v.nullable(Both), acts: v.array(v.nullable(Both)) })),
});

/** What the approval is called in the episode's `approvals.json`. It covers the titles and reading pages too. */
export const PLAN = 'plan';
/** @param {number} episode */
export const planFile = (episode) => join('episodes', String(episode), 'plan.json');
/** @param {number} episode */
export const suggestionsFile = (episode) => join('episodes', String(episode), 'plan-suggestions.json');

/** @template {v.GenericSchema} S @param {string} path @param {S} shape @returns {Promise<v.InferOutput<S> | null>} */
async function readChecked(path, shape) {
  const file = await readJson(path);
  if (!file) return null;
  const checked = v.safeParse(shape, file);
  if (checked.success) return checked.output;
  throw new Refusal(`${path} needs correcting:\n${checked.issues.slice(0, 10).map((issue) => `  ${v.getDotPath(issue)}: ${issue.message}`).join('\n')}`);
}
/** @param {Book} book @param {number} episode */
export const readPlan = (book, episode) => readChecked(book.at(planFile(episode)), Plan);
/** @param {Book} book @param {number} episode */
export const readSuggestions = (book, episode) => readChecked(book.at(suggestionsFile(episode)), Suggestions);

/** Everything a plan is made from. @param {Book} book @param {number} episode */
export async function openStory(book, episode) {
  const [lifeMap, records, choices] = await Promise.all([readLifeMap(book), readPages(book), readChoices(book)]);
  const chosen = choices.episodes.find((e) => e.episode === episode);
  if (!chosen) throw new Refusal(`Episode ${episode} is not in the list of episodes. Run: node pipeline choose ${book.name}`);
  return { lifeMap, choices, chosen, story: storyOf(lifeMap.timeline, records) };
}

/** Changes when the scores would. @param {Awaited<ReturnType<typeof openStory>>} opened */
export const inputsOf = ({ lifeMap, chosen, story }) => fingerprint([chosen.moment, chosen.core, lifeMap.timeline, [...story.sentences.values()]]);

/**
 * A plan as a person needs to see it, with what stands in the way of approving it. Null when there is none.
 * @param {Book} book @param {number} episode
 */
export async function openPlan(book, episode) {
  const plan = await readPlan(book, episode);
  if (!plan) return null;
  const [opened, suggestions] = await Promise.all([openStory(book, episode), readSuggestions(book, episode)]);
  const { lifeMap, choices, chosen, story } = opened;
  const words = new Map([...story.sentences].map(([id, s]) => [id, s.kn]));
  const moment = story.sentences.has(chosen.moment.sentence) ? story.whole([chosen.moment.sentence]) : [chosen.moment.sentence];

  const notices = noticesOf(plan, story, chosen.moment.sentence);
  const reading = readingOptions(story.records, moment);
  const stretch = reading.options.find((o) => o.scans.join() === plan.readingPages?.join()) ?? null;
  /** @param {number} n */
  const scenesIn = (n) => plan.acts[n - 1].scenes.length;
  const tooFew = scenesIn(4) < NEEDS.after;

  const problems = [];
  if ((await listApproval(book, choices, words)) !== 'approved') problems.push('The episode list is not approved.');
  if (!endsWithMoment(plan, moment)) problems.push(`Act 3 must end with the moment, on page ${chosen.moment.page}. Put its sentence in the last scene of act 3, or run plan again with --replace.`);
  for (const n of [1, 2, 3]) if (!scenesIn(n)) problems.push(`Act ${n} has no scenes.`);
  if (tooFew) problems.push(`Act 4 has ${scenesIn(4) || 'no'} scene${scenesIn(4) === 1 ? '' : 's'}, and needs at least ${NEEDS.after}.`);
  const faults = notices.filter((n) => n.key === null).length;
  if (faults) problems.push(`${faults} thing${faults === 1 ? '' : 's'} in the scenes must be put right.`);
  const open = notices.filter((n) => n.key !== null && !n.accepted).length;
  if (open) problems.push(`Put right or accept ${open} warning${open === 1 ? '' : 's'}.`);
  if (!plan.title || plan.acts.some((a) => !a.title)) problems.push('Confirm the titles of the episode and its acts.');
  if (!stretch) problems.push(reading.options.length ? 'Choose the reading pages.' : 'There are no reading pages that can be used.');

  const used = [...new Set([...plan.acts.flatMap((a) => a.scenes.flatMap((s) => s.sentences)), ...(stretch?.sentences ?? [])])];
  return {
    ...opened,
    plan,
    suggestions,
    moment,
    notices,
    reading,
    stretch,
    /** When act 4 can't be filled: moments that may do better. */
    otherMoments: tooFew ? otherMoments(lifeMap, choices, story, chosen.moment.sentence) : null,
    problems,
    /** Exactly what an approval covers: the heart of the episode, the plan, and the book's words it uses. */
    content: { moment: chosen.moment, core: chosen.core, plan, words: used.map((id) => [id, words.get(id) ?? null]) },
  };
}

/** @param {Book} book @param {number} episode @param {OpenPlan} open */
export const planApproval = async (book, episode, { content }) => (await approvalsOf(book, episode)).state(PLAN, content);

/** Every source sentence of a plan, with the scene it is in. @param {Plan} plan */
export const planSentences = ({ acts }) => new Map(acts.flatMap((a) => a.scenes.flatMap((s) => s.sentences.map((sentence) => [sentence, s.id]))));

/** Whether act 3 ends with the moment. @param {Plan} plan @param {string[]} moment */
export const endsWithMoment = (plan, moment) => moment.every((id) => plan.acts[2].scenes.at(-1)?.sentences.includes(id));

/** Suggested moments that still have enough scenes on both sides, those with the most after them first. @param {import('./life-map.js').LifeMap} lifeMap @param {import('./choices.js').Choices} choices @param {Story} story @param {string} current */
function otherMoments(lifeMap, choices, story, current) {
  const chosen = new Set([current, ...choices.episodes.map((e) => e.moment.sentence)]);
  const free = lifeMap.moments.filter((m) => !chosen.has(m.sentence) && story.sentences.has(m.sentence));
  return free
    .map(({ sentence, page, en }) => ({ ...fitCheck(lifeMap.timeline, [sentence], [...story.sentences.keys()]).moments[0], page, en }))
    .filter((m) => m.verdict === 'counts')
    .sort((a, b) => b.after - a.after)
    .slice(0, 3)
    .map(({ sentence, page, en, before, after }) => ({ sentence, page, en, before, after }));
}

// ---------- what a person should look at

/** Years between two scenes that a listener would notice. */
const JUMP = 3;

/** @param {Plan} plan @param {Story} story @param {string} moment @returns {Notice[]} */
function noticesOf(plan, story, moment) {
  /** @type {Notice[]} */
  const notices = [];
  const turn = story.eventAt(moment);
  const moved = movedEvents(story.timeline);
  /** @param {Scene} scene @param {string} kind @param {string} text */
  const warn = (scene, kind, text) => {
    const key = `${kind}-${scene.id}-${fingerprint(text)}`;
    notices.push({ scene: scene.id, text, key, accepted: plan.accepted.includes(key) });
  };
  /** @param {Scene} scene @param {string} text */
  const fault = (scene, text) => notices.push({ scene: scene.id, text, key: null, accepted: false });

  /** The latest event so far, and the last time the book gave. */
  let latest = -1;
  /** @type {{ time: NonNullable<ReturnType<typeof timeIn>>, when: string } | null} */
  let clock = null;
  plan.acts.forEach((act, a) =>
    act.scenes.forEach((scene) => {
      const there = scene.sentences.filter((id) => story.sentences.has(id));
      if (there.length < scene.sentences.length) fault(scene, `${scene.sentences.length - there.length} of its sentences are no longer in the book. Take them out.`);
      for (const [what, { en, sentences }] of /** @type {[string, PlaceOrAction][]} */ ([['place', scene.place], ['action', scene.action]])) {
        if (!en) fault(scene, `It has no ${what}. Write it, and mark the sentence that shows it.`);
        else if (!sentences.some((id) => there.includes(id))) fault(scene, `No sentence shows its ${what}. Mark the one that does, or drop the scene.`);
      }

      const events = story.eventsOf(there);
      for (const e of events) {
        if (e.orderUnclear) warn(scene, 'unclear', `The book doesn't make clear when this happened: “${e.en}”. If you keep it here, Ajji will not say that it came before or after anything.`);
        if (moved.has(e.id)) warn(scene, 'moved', `The book tells this out of order, on ${pages(e.pages)}: “${e.en}”. Check that it happened here.`);
      }
      const positions = story.positions(there);
      if (positions.length) {
        const first = story.timeline[Math.min(...positions)];
        const last = story.timeline[Math.max(...positions)];
        if (a < 3 && Math.max(...positions) > turn) warn(scene, 'side', `This seems to have happened after the moment, but act ${a + 1} comes before it: “${last.en}”.`);
        else if (a === 3 && Math.min(...positions) < turn) warn(scene, 'side', `This seems to have happened before the moment, but act 4 only tells what came after it: “${first.en}”.`);
        else if (Math.min(...positions) < latest) warn(scene, 'order', `This seems to have happened before “${story.timeline[latest].en}”, which is told in an earlier scene.`);
        latest = Math.max(latest, ...positions);
      }
      for (const { when, orderUnclear } of events) {
        const time = timeIn(when);
        if (!time || !when || orderUnclear) continue;
        if (clock?.time.kind === time.kind) {
          const years = time.value - clock.time.value;
          if (years < 0) warn(scene, 'time', `The times run backwards here, from “${clock.when}” to “${when}”.`);
          else if (years >= JUMP) warn(scene, 'time', `The story jumps ${years} years here, from “${clock.when}” to “${when}”.`);
        }
        clock = { time, when };
      }
    }),
  );
  return notices;
}

/** @param {number[]} numbers */
const pages = (numbers) => `page${numbers.length === 1 ? '' : 's'} ${numbers.length > 3 ? `${numbers[0]}–${numbers.at(-1)}` : numbers.join(', ')}`;

// ---------- making one

/** @param {string[]} sentences @returns {Scene} */
export const newScene = (sentences) => ({ id: newId(), place: { en: '', sentences: [] }, action: { en: '', sentences: [] }, sentences });

/**
 * Gives a new plan the IDs of the old one: each act by its place, and each scene by the sentences they
 * share. So a listener's saved place survives a new plan too.
 * @param {Plan} plan @param {Plan | null} old
 */
export function keepIds(plan, old) {
  if (!old) return;
  plan.acts.forEach((act, i) => (act.id = old.acts[i].id));
  const scenes = plan.acts.flatMap((a) => a.scenes);
  const shared = scenes.flatMap((scene) =>
    old.acts.flatMap((a) => a.scenes).map((before) => ({ scene, before, count: before.sentences.filter((id) => scene.sentences.includes(id)).length })),
  );
  const done = new Set();
  for (const { scene, before, count } of shared.sort((a, b) => b.count - a.count)) {
    if (!count || done.has(scene) || done.has(before)) continue;
    scene.id = before.id;
    done.add(scene).add(before);
  }
}
