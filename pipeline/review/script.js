// The screen where a person reads an episode's script, one act at a time, rewords it and approves it.
import * as v from 'valibot';
import { checksOf, firstReview } from '../checks.js';
import { readChoices } from '../choices.js';
import { fingerprint, Refusal, writeJson } from '../files.js';
import { newId } from '../ids.js';
import { KINDS, madeFor } from '../made-for-lines.js';
import { inKannada } from '../plain-lines.js';
import { addReviewTime, reviewTime } from '../review-time.js';
import { actApproval, ASIDES, editsIn, jobs, JOBS, LINE_TYPES, lineApproval, openScript, readChanges, readScript, saveLine, scriptFile, TARGET } from '../script.js';
import { episodeSources } from '../sources.js';
import { addWord, Word as WordShape } from '../word-list.js';
import { action } from './action.js';

/** @typedef {import('../books.js').Book} Book */
/** @typedef {import('../script.js').Script} Script */
/** @typedef {import('../word-list.js').Word} Word */
/** @typedef {import('../script.js').ScriptLine} ScriptLine */
/** @typedef {import('../script.js').OpenScript} OpenScript */
/** @typedef {Awaited<ReturnType<typeof show>>['data']} ScriptData */
/** @typedef {ScriptData['parts'][number]} ShownPart */
/** @typedef {ShownPart['lines'][number]} ShownLine */

/** The page sends its time at least this often, in seconds. */
const MOST_AT_ONCE = 60;

/** @param {Book} book @param {number | null} number */
export async function open(book, number) {
  const episode = /** @type {number} */ (number);
  const view = await openScript(book, episode);
  if (!view) throw new Refusal(`The plan of episode ${episode} is not approved, or has changed since. Run: node pipeline plan ${book.name} ${episode}`);
  if (!(await readScript(book, episode))) throw new Refusal(`Episode ${episode} has no script yet. Run: node pipeline prepare-draft ${book.name} ${episode}`);
  return { episode, view };
}

/**
 * One or two words that a person last put in place of others in this line, which the word list could
 * hold for good. Putting right what the program flagged is no matter of taste, so that is none.
 * @param {string} id @param {import('../script.js').Change[]} changes @param {Word[]} list @returns {{ say: string, not: string } | null}
 */
function correctionOf(id, changes, list) {
  const last = changes.findLast((c) => c.what === 'line' && c.line === id);
  if (last?.what !== 'line' || last.by !== 'person' || !last.was || !last.now) return null;
  const words = (/** @type {string} */ kn) => kn.split(/\s+/).map((w) => w.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{M}\p{N}\u200C\u200D]+$/gu, '')).filter(Boolean);
  const [old, now] = [words(last.was.kn), words(last.now.kn)];
  while (old.length && now.length && old[0] === now[0]) [old.shift(), now.shift()];
  while (old.length && now.length && old.at(-1) === now.at(-1)) [old.pop(), now.pop()];
  if (!old.length || !now.length || old.length > 2 || now.length > 2) return null;
  const not = old.join(' ');
  return last.flagged.some((flagged) => flagged.includes(not)) || list.some((w) => w.not === not) ? null : { not, say: now.join(' ') };
}

/** Every sentence a line may cite: those that have English. @param {Book} book @param {number} episode */
export async function citable(book, episode) {
  const sources = await episodeSources(book, episode);
  return [...new Set([...(sources?.used ?? []), ...(sources?.pages ?? [])])].map(({ id, kn, page }) => ({ id, kn, page }));
}

/**
 * Lines that wait for a decision on the settle screen, as something found about them. They stand in the
 * way of approving their act, so approving it never passes over a doubt, and once settled there they
 * don't come up here again.
 * @param {import('../checks.js').CheckedLine[]} waiting @returns {import('../script.js').Notice[]}
 */
const doubts = (waiting) =>
  waiting.flatMap(({ line, part, fails, doubtful }) => {
    const text = !fails.length ? 'A dramatised line needs your decision.' : fails.includes('own') ? 'This may hold a fact of the book.' : 'Its passages may not support this.';
    return (doubtful.length ? doubtful : [null]).map((words) => ({ level: /** @type {const} */ ('decide'), part: part.key, line: line.id, text, words, key: null, accepted: false }));
  });

/** @param {Book} book @param {number | null} number */
async function show(book, number) {
  const { episode, view } = await open(book, number);
  const checks = await checksOf(book, episode, view);
  const { plan, chosen, moment } = view.open;
  // The second review says by itself which passages have not been compared with the page.
  const kinds = /** @type {import('../made-for-lines.js').Kind[]} */ (Object.keys(KINDS)).filter((kind) => kind !== 'passages');
  const [made, changes, time, sentences] = await Promise.all([Promise.all(kinds.map((kind) => madeFor(book, episode, view, kind))), readChanges(book, episode), reviewTime(book, episode), citable(book, episode)]);
  return {
    data: {
      acts: plan.acts.map(({ id, title }) => ({ id, title })),
      parts: view.parts.map(({ key, act, label, scene, jobs, isAdult, isOutdated, isWritten, lines }) => ({
        key,
        act,
        label,
        place: scene?.place.en ?? null,
        action: scene?.action.en ?? null,
        /** The sentences its plan gives it. */
        sentences: scene?.sentences ?? [],
        jobs,
        isAdult,
        isOutdated,
        isWritten,
        lines: lines.map((line) => ({
          ...line,
          state: view.stateOf(line),
          print: fingerprint(view.contentOf(line)),
          /** What was made for other words than it has now. */
          outdated: kinds.filter((_, i) => made[i].outdated.includes(line.id)),
          correction: correctionOf(line.id, changes, view.words),
        })),
      })),
      notices: [...view.notices, ...doubts(checks.waiting)],
      review: { ...firstReview(view, checks), unchecked: checks.unchecked, waiting: checks.waiting.length, isScored: checks.isScored, isChecked: checks.isChecked },
      isMarked: chosen.content?.note != null,
      moment: { sentences: moment, what: chosen.core?.what ?? '' },
      sentences,
      asides: { ...view.asides, ...ASIDES },
      target: TARGET,
      edits: editsIn(view, changes),
      time,
      words: view.words,
    },
    approvable: Object.fromEntries(
      plan.acts.map(({ id }, i) => {
        const act = view.approvableAct(i + 1);
        const waiting = checks.waiting.filter((l) => l.part.act === i + 1).length;
        return [actApproval(id), { ...act, problems: [...act.problems, ...(waiting ? [`Settle ${waiting} checked line${waiting === 1 ? '' : 's'} first.`] : [])] }];
      }),
    ),
  };
}

const text = v.pipe(v.string(), v.trim(), v.transform((kn) => kn.normalize('NFC')), v.minLength(1, 'must not be blank'));
const lineShape = { kn: text, type: v.picklist(LINE_TYPES), sentences: v.array(v.string()), job: v.nullable(v.picklist(JOBS)) };
/** @typedef {v.InferOutput<v.ObjectSchema<typeof lineShape, undefined>>} Given */

/**
 * What a person typed, as a line.
 * @param {Book} book @param {number} episode @param {OpenScript} view @param {Given} given @returns {Promise<Given>}
 */
async function checked(book, episode, view, { kn, type, sentences, job }) {
  try {
    inKannada(kn, 'The line');
  } catch (error) {
    throw new Refusal(`${/** @type {Error} */ (error).message}.`);
  }
  if (type !== 'book') return { kn, type, sentences: [], job: job && jobs[job].type === type ? job : null };
  const ids = view.open.story.inBookOrder(view.open.story.whole(sentences.filter((id) => view.open.story.sentences.has(id))));
  const known = new Set((await citable(book, episode)).map((s) => s.id));
  const strange = [...sentences.filter((id) => !view.open.story.sentences.has(id)), ...ids.filter((id) => !known.has(id))];
  if (strange.length) throw new Refusal(`This episode's plan does not have ${strange.join(', ')}. Add ${strange.length === 1 ? 'it' : 'them'} to the plan first.`);
  if (!ids.length) throw new Refusal('A book line must cite at least one sentence of the book.');
  return { kn, type, sentences: ids, job: job && jobs[job].type === type ? job : null };
}

/** Which part a line is in, and where. @param {Script} script @param {OpenScript} view @param {string} id */
function find(script, view, id) {
  for (const { key } of view.parts) {
    const lines = script.parts[key]?.lines ?? [];
    const at = lines.findIndex((l) => l.id === id);
    if (at >= 0) return { key, lines, at };
  }
  throw new Refusal('That line is no longer in the script.');
}

/**
 * An action that changes one line.
 * @template {v.GenericSchema} S @param {S} input
 * @param {(script: Script, view: OpenScript, given: v.InferOutput<S>, check: (given: Given) => Promise<Given>) => Promise<string> | string} change Returns the line's ID.
 */
const change = (input, change) =>
  action(input, async (book, given, number) => {
    const { episode, view } = await open(book, number);
    const after = structuredClone(view.script);
    const line = await change(after, view, given, (g) => checked(book, episode, view, g));
    // The record says what was doubted, so that putting it right is not taken for a matter of taste.
    const { waiting } = await checksOf(book, episode, view);
    const notices = [...view.notices, ...doubts(waiting.filter((l) => l.fails.length))];
    await saveLine(book, episode, { ...view, notices }, after, line, 'person');
  });

/** Saves what is not about one line. @param {Book} book @param {number | null} number @param {(script: Script, view: OpenScript) => void} change */
async function settle(book, number, change) {
  const { episode, view } = await open(book, number);
  const after = structuredClone(view.script);
  change(after, view);
  await writeJson(book.at(scriptFile(episode)), after);
}

/** @type {import('./screens.js').Screen} */
export default {
  name: 'script',
  title: 'Script of episode',
  async episodes(book) {
    const { episodes } = await readChoices(book);
    const written = await Promise.all(episodes.map(async ({ episode }) => ((await readScript(book, episode)) ? [episode] : [])));
    return written.flat();
  },
  show,
  actions: {
    edit: change(v.strictObject({ line: v.string(), ...lineShape }), async (script, view, { line, ...given }, check) => {
      const { lines, at } = find(script, view, line);
      Object.assign(lines[at], await check(given));
      return line;
    }),

    /** Adds a line after another, or at the start of the part. */
    add: change(v.strictObject({ part: v.string(), after: v.nullable(v.string()), ...lineShape }), async (script, view, { part, after, ...given }, check) => {
      const lines = script.parts[part]?.lines;
      if (!lines || !view.parts.some((p) => p.key === part)) throw new Refusal('That part of the script is not there.');
      const at = after === null ? 0 : lines.findIndex((l) => l.id === after) + 1;
      if (after !== null && !at) throw new Refusal('The line before it is no longer there.');
      const id = newId();
      lines.splice(at, 0, { id, ...(await check(given)), drafted: null });
      return id;
    }),

    remove: change(v.strictObject({ line: v.string() }), (script, view, { line }) => {
      const { lines, at } = find(script, view, line);
      lines.splice(at, 1);
      return line;
    }),

    /** Moves a line one place earlier or later, and at the end of its part into the next one of its act. */
    move: change(v.strictObject({ line: v.string(), by: v.picklist([-1, 1]) }), (script, view, { line, by }) => {
      const { key, lines, at } = find(script, view, line);
      const [moved] = lines.splice(at, 1);
      if (at + by >= 0 && at + by <= lines.length) lines.splice(at + by, 0, moved);
      else {
        const here = view.parts.findIndex((p) => p.key === key);
        const beside = view.parts[here + by];
        const others = beside && beside.act === view.parts[here].act ? script.parts[beside.key]?.lines : undefined;
        if (!others) throw new Refusal('It is already at the end of its act.');
        others.splice(by < 0 ? others.length : 0, 0, moved);
      }
      return line;
    }),

    /** Leaves flagged words as they are, or takes that back. */
    accept: action(v.strictObject({ key: v.string(), accepted: v.boolean() }), (book, { key, accepted }, number) =>
      settle(book, number, (script, view) => {
        const live = new Set(view.notices.flatMap((n) => n.key ?? []));
        if (!live.has(key)) throw new Refusal('That flag no longer applies.');
        script.accepted = [...script.accepted.filter((k) => k !== key && live.has(k)), ...(accepted ? [key] : [])];
      }),
    ),

    /** Says whether a scene of a marked episode has adult content. */
    adult: action(v.strictObject({ part: v.string(), isAdult: v.boolean() }), (book, { part, isAdult }, number) =>
      settle(book, number, (script, view) => {
        if (view.open.chosen.content?.note == null) throw new Refusal('This episode is not marked for adult content. That is decided where you chose its moment.');
        if (!view.parts.some((p) => p.key === part && p.scene)) throw new Refusal('That scene is no longer in the plan.');
        script.adult[part] = isAdult;
      }),
    ),

    /** Keeps a part as it is, though the plan has changed since it was written. */
    keep: action(v.strictObject({ part: v.string() }), (book, { part }, number) =>
      settle(book, number, (script, view) => {
        const found = view.parts.find((p) => p.key === part);
        if (!found?.isWritten) throw new Refusal('That part of the script is not there.');
        script.parts[part].from = found.from;
      }),
    ),

    word: action(WordShape, (book, word) => addWord(book.root, word)),

    /** Counts time spent reading an act. */
    time: action(v.strictObject({ act: v.string(), seconds: v.pipe(v.number(), v.integer(), v.minValue(1), v.maxValue(MOST_AT_ONCE)) }), async (book, { act, seconds }, number) => {
      const { episode, view } = await open(book, number);
      if (!view.open.plan.acts.some((a) => a.id === act)) throw new Refusal('There is no such act.');
      await addReviewTime(book, episode, act, seconds);
    }),
  },
};
