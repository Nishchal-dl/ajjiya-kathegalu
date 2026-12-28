// What Prism thinks of an episode's script, and what a person has decided about the lines it doubts.
// In the episode's folder:
//
//   scores.json         the scores each line has now (see `made-for-lines.js`)
//   scene-scores.json   the same for each scene, and for the opening against the ending
//   scores/<n>.json     everything one run of `score` found, with the words it was about. Never changed
//   rechecks/<n>.json   everything Claude said about flagged lines, one file for each answer
//   passes.json         every flagged or dramatised line that a person passed, and why
//
// A score only flags. Nothing here changes a line.
//
// What a check depends on: the word check and the checks of asides and dramatised lines depend on the
// line and its passages, and the whole-line check also on the woman's name and on the lines just before
// it. So after an edit the next few lines are asked about again too. A person's pass is about the line and its passages alone,
// like an approval, and so is not lost when only the line before it changes.
import { join } from 'node:path';
import * as v from 'valibot';
import { claimOf, PASS } from '../shared/checks.js';
import { printOf } from './approvals.js';
import { readJson, writeJson } from './files.js';
import { madeFor } from './made-for-lines.js';
import { actApproval, readChanges } from './script.js';

/** @typedef {import('./books.js').Book} Book */
/** @typedef {import('./script.js').OpenScript} OpenScript */
/** @typedef {import('./script.js').ScriptLine} ScriptLine */
/** @typedef {import('./script.js').Change} Change */
/** @typedef {OpenScript['parts'][number]} Part */
/**
 * `whole` and `words` are for a book line, and `own` for any other: whether it holds no fact of the book.
 * @typedef {{ whole: number | null, words: [word: string, score: number][] | null, own: number | null, around: string | null }} Scores
 *   `around` is a fingerprint of what else the whole-line check saw: the lines before it, and whose book it is.
 */
/** @typedef {'whole' | 'word' | 'own'} Failure */
/** @typedef {{ place: number, action: number }} SceneScores */
/**
 * One line in one answer of Claude's. `now` is null unless it was fixed.
 * @typedef {{ line: string, verdict: 'keep' | 'fix' | 'unsure', why: string, was: Said, now: Said | null }} Verdict
 */
/** @typedef {Pick<ScriptLine, 'type' | 'kn' | 'sentences'>} Said */
/** @typedef {{ line: string, part: string, scores: Scores, fails: Failure[] } & Said} Scored */
/** @typedef {{ at: string, lines: Scored[], scenes: ({ part: string } & SceneScores)[], contrast: number | null }} Run */
/** @typedef {Awaited<ReturnType<typeof checksOf>>} Checks */
/** @typedef {Checks['lines'][number]} CheckedLine */
/**
 * - `unchecked`: it, or a line just before it, has changed since it was checked
 * - `clear`: nothing to decide
 * - `waiting`: for a person's decision
 * - `settled`: a person has decided
 * @typedef {'unchecked' | 'clear' | 'waiting' | 'settled'} LineState
 */

/** How many lines just before it the whole-line check sees, as in the prototype. */
const BEFORE = 3;
/** More than this share of a scene failing, and it is the scene that needs work, not its lines. */
export const TOO_MANY = 1 / 3;

const Pass = v.strictObject({
  line: v.string(),
  /** A fingerprint of the line and its passages, which the pass is for. */
  from: v.string(),
  kn: v.string(),
  type: v.string(),
  /** Which checks it had failed. None for a dramatised line that Prism was happy with. */
  fails: v.array(v.picklist(['whole', 'word', 'own'])),
  reason: v.string(),
  at: v.string(),
  /** When a person took it back. */
  undone: v.nullable(v.string()),
});
/** @typedef {v.InferOutput<typeof Pass>} Pass */

/** @param {Book} book @param {number} episode @param {string[]} path */
const at = (book, episode, ...path) => book.at('episodes', String(episode), ...path);

// ---------- what is kept

/** Every file of a numbered folder, oldest first. @param {Book} book @param {number} episode @param {'scores' | 'rechecks'} folder @returns {Promise<any[]>} */
async function readNumbered(book, episode, folder) {
  const all = [];
  for (let n = 1, file; (file = await readJson(at(book, episode, folder, `${n}.json`))); n++) all.push(file);
  return all;
}
/** @param {Book} book @param {number} episode @param {'scores' | 'rechecks'} folder @param {object} data @returns {Promise<number>} Its number. */
async function keepNumbered(book, episode, folder, data) {
  const n = (await readNumbered(book, episode, folder)).length + 1;
  await writeJson(at(book, episode, folder, `${n}.json`), { at: new Date().toISOString(), ...data });
  return n;
}
/** Everything each run of `score` found. @param {Book} book @param {number} episode @returns {Promise<Run[]>} */
export const readRuns = (book, episode) => readNumbered(book, episode, 'scores');
/** @param {Book} book @param {number} episode @param {Omit<Run, 'at'>} run */
export const keepRun = (book, episode, run) => keepNumbered(book, episode, 'scores', run);
/** @param {Book} book @param {number} episode @returns {Promise<{ at: string, answer: string, lines: Verdict[] }[]>} */
export const readRechecks = (book, episode) => readNumbered(book, episode, 'rechecks');
/** @param {Book} book @param {number} episode @param {{ answer: string, lines: Verdict[] }} recheck */
export const keepRecheck = (book, episode, recheck) => keepNumbered(book, episode, 'rechecks', recheck);

/** @param {Book} book @param {number} episode @returns {Promise<Pass[]>} */
export const readPasses = async (book, episode) => v.parse(v.array(Pass), (await readJson(at(book, episode, 'passes.json'))) ?? []);
/** @param {Book} book @param {number} episode @param {Pass[]} passes */
export const writePasses = (book, episode, passes) => writeJson(at(book, episode, 'passes.json'), passes);

/** By scene ID, and `contrast`. @typedef {Record<string, { from: string, made: any }>} SceneFile */
/** @param {Book} book @param {number} episode @returns {Promise<SceneFile>} */
const readScenes = async (book, episode) => (await readJson(at(book, episode, 'scene-scores.json'))) ?? {};
/** Adds to what is there. @param {Book} book @param {number} episode @param {SceneFile} made */
export const saveScenes = async (book, episode, made) => writeJson(at(book, episode, 'scene-scores.json'), { ...(await readScenes(book, episode)), ...made });

// ---------- what they mean

/** Which checks these scores fail. @param {Pick<Scores, 'whole' | 'words' | 'own'>} scores @returns {Failure[]} */
export const failuresOf = ({ whole, words, own }) => [
  ...(whole !== null && whole < PASS.whole ? [/** @type {const} */ ('whole')] : []),
  ...(words?.some(([, score]) => score < PASS.word) ? [/** @type {const} */ ('word')] : []),
  ...(own !== null && own < PASS.whole ? [/** @type {const} */ ('own')] : []),
];

/** The words to look at in a flagged line: those that failed, or else the weakest. @param {Scores['words']} words */
const doubtfulIn = (words) => {
  const weakest = [...(words ?? [])].sort((a, b) => a[1] - b[1]);
  const failed = weakest.filter(([, score]) => score < PASS.word);
  return (failed.length ? failed : weakest.slice(0, 1)).map(([word]) => word);
};

/** @param {{ before: string[], narrator: string }} asked */
export const aroundOf = ({ before, narrator }) => printOf([before, narrator]);

/** What the check of a scene sees. @param {Part} part */
export const sceneState = ({ lines }) => ({ scene: lines.map((l) => l.kn) });
/** What the check of the opening against the ending sees. @param {Part[]} parts */
export const contrastState = (parts) => ({
  opening: parts.filter((p) => p.key === 'opening').flatMap((p) => p.lines.map((l) => l.kn)),
  ending: parts.filter((p) => p.scene).at(-1)?.lines.map((l) => l.kn) ?? [],
});

/** Who gave a line the words and type it has now. @param {ScriptLine} line @param {Change[]} changes */
function wordedBy({ id, kn, type }, changes) {
  const last = changes.findLast((c) => c.what === 'line' && c.line === id && c.now && (c.was?.kn !== c.now.kn || c.was.type !== c.now.type));
  return last?.what === 'line' && last.now?.kn === kn && last.now.type === type ? last.by : 'claude';
}

/**
 * Where every line and scene of a script stands.
 * @param {Book} book @param {number} episode @param {OpenScript} view
 */
export async function checksOf(book, episode, view) {
  const [{ ready }, scenes, passes, rechecks, changes, runs] = await Promise.all([
    madeFor(book, episode, view, 'score'),
    readScenes(book, episode),
    readPasses(book, episode),
    readRechecks(book, episode),
    readChanges(book, episode),
    readRuns(book, episode),
  ]);
  const verdicts = rechecks.flatMap((r) => r.lines);
  const narrator = book.settings.woman.kn;
  /** @param {ScriptLine} line */
  const passagesIn = ({ sentences }) => sentences.flatMap((id) => view.open.story.sentences.get(id)?.kn ?? []);
  const spoken = view.parts.flatMap((part) => part.lines.map((line) => ({ part, line })));

  const lines = spoken.map(({ part, line }, i) => {
    const before = spoken.slice(Math.max(0, i - BEFORE), i).map((s) => s.line);
    const passages = passagesIn(line);
    // As the questions see them, without the ಮಗು that is the listener. A line before this one may be
    // about a child of its own passages, or of this line's.
    const asked = { claim: claimOf(line.kn, passages), before: before.map((b) => claimOf(b.kn, [...passagesIn(b), ...passages])), narrator };
    /** @type {Scores | null} */
    const scores = ready.get(line.id) ?? null;
    const isCurrent = scores !== null && (line.type !== 'book' || scores.around === aroundOf(asked));
    const from = printOf(view.contentOf(line));
    // Only the lines before it may have changed since. A doubt stands until it is checked again, so that
    // rewriting one line doesn't keep a person from deciding on the next.
    const fails = scores ? failuresOf(scores) : [];
    const pass = passes.findLast((p) => p.line === line.id && p.from === from && !p.undone) ?? null;
    const by = wordedBy(line, changes);
    // Claude's word is about the line as it was then, or as Claude left it.
    const claude = verdicts.findLast((c) => c.line === line.id && isSame(c.now ?? c.was, line)) ?? null;
    const isDecided = pass !== null || (line.type === 'dramatised' && !fails.length && by === 'person');
    const needsDecision = fails.length > 0 || line.type === 'dramatised';
    /** @type {LineState} */
    const state = !scores ? 'unchecked' : needsDecision ? (isDecided ? 'settled' : 'waiting') : isCurrent ? 'clear' : 'unchecked';
    return {
      line,
      part,
      /** The lines just before it, as they are written. */
      before: before.map((b) => b.kn),
      asked,
      from,
      scores,
      /** Whether nothing its scores depend on has changed since, the lines before it included. */
      isCurrent,
      fails,
      doubtful: fails.length ? doubtfulIn(scores?.words ?? null) : [],
      pass,
      by,
      claude,
      state,
      /** What a person wrote or approved is not Claude's to change, and Claude is asked about a line once. */
      isForClaude: state === 'waiting' && fails.length > 0 && !claude && by !== 'person' && view.stateOf(line) !== 'approved',
    };
  });

  const checkedScenes = view.parts.filter((p) => p.scene && p.lines.length).map((part) => {
    const mine = lines.filter((l) => l.part === part);
    // Lines that a person found true after all say nothing against the scene.
    const failing = mine.filter((l) => l.fails.length && !l.pass).length;
    /** @type {SceneScores | null} */
    const scores = scenes[part.key]?.from === printOf(sceneState(part)) ? scenes[part.key].made : null;
    return {
      part,
      scores,
      /** What it lacks. */
      lacks: scores ? /** @type {const} */ (['place', 'action']).filter((what) => scores[what] < PASS.whole) : [],
      failing,
      isTooMany: failing > mine.length * TOO_MANY,
    };
  });
  /** @type {number | null} */
  const contrast = scenes.contrast?.from === printOf(contrastState(view.parts)) ? scenes.contrast.made : null;

  const unchecked = lines.filter((l) => !l.isCurrent).length;
  const waiting = lines.filter((l) => l.state === 'waiting');
  return {
    lines,
    scenes: checkedScenes,
    contrast,
    hasContrast: contrast === null ? null : contrast >= PASS.whole,
    isScored: runs.length > 0,
    /** Lines that `score` must ask about again, whatever their state. */
    unchecked,
    /** Whether `score` has nothing left to ask. */
    isChecked: !unchecked && contrast !== null && checkedScenes.every((s) => s.scores),
    waiting,
    forClaude: lines.filter((l) => l.isForClaude),
    counts: countsOf(runs, changes, passes),
  };
}

/** @param {Said} a @param {Said} b */
const isSame = (a, b) => a.kn === b.kn && a.type === b.type && a.sentences.join() === b.sentences.join();

/**
 * How the flagged lines fared, for the record. A line is counted as flagged if it failed the first time
 * it was checked, so that nobody's later edit adds to what was wrong with the draft. One line can be in
 * several of the other counts: fixed by Claude, and then changed by a person as well.
 * @param {Run[]} runs @param {Change[]} changes @param {Pass[]} passes
 */
function countsOf(runs, changes, passes) {
  /** @type {Map<string, Scored>} */
  const first = new Map();
  for (const scored of runs.flatMap((r) => r.lines)) if (!first.has(scored.line)) first.set(scored.line, scored);
  const flagged = [...first.values()].filter((l) => l.fails.length).map((l) => l.line);
  /** @param {'claude' | 'person'} by */
  const changedBy = (by) => {
    const theirs = new Set(changes.flatMap((c) => (c.what === 'line' && c.by === by && c.was && (!c.now || !isSame(c.was, c.now)) ? [c.line] : [])));
    return flagged.filter((id) => theirs.has(id)).length;
  };
  return {
    checked: first.size,
    flagged: flagged.length,
    fixedByClaude: changedBy('claude'),
    /** Rewritten or cut. */
    changedByPerson: changedBy('person'),
    passedByPerson: flagged.filter((id) => passes.some((p) => p.line === id && !p.undone)).length,
  };
}

/**
 * The first review is complete when a person has approved every act and no line is waiting: each has been
 * checked as it now stands, and whatever was doubtful has been decided. Later steps require it by needing
 * the step `script`, whose status this is.
 * @param {OpenScript} view @param {Checks} checks
 */
export function firstReview(view, checks) {
  const acts = view.open.plan.acts.flatMap(({ id }, i) => (view.approvals.state(actApproval(id), view.approvableAct(i + 1).content) === 'approved' ? [] : [i + 1]));
  return { isComplete: !acts.length && checks.isChecked && !checks.waiting.length, /** Those not approved. */ acts };
}
