// An episode's script: everything Ajji speaks in it, in `episodes/<n>/script.json`.
//
// Its lines are kept by part: `opening`, each scene of the plan by its ID, `closing` and `ending`. The
// acts, and the order of the scenes, always come from the plan. So a scene that moves in the plan takes
// its lines along, and one that is dropped only stops being spoken.
//
// Beside it:
//   script-changes.json   every change since the first draft: who made it, and the line before and after
//   drafts/<n>.json       everything Claude ever answered, unedited, loaded or refused
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import * as v from 'valibot';
import { bookishWords, childAfterName, copiedRun, genderedAddress, lengthOf } from '../shared/kannada.js';
import { namesHerFather } from '../shared/ajji.js';
import { speaksAsHer } from '../shared/first-person.js';
import { permanentId } from '../shared/published.js';
import { approvalsOf } from './approvals.js';
import { fingerprint, readJson, Refusal, writeJson } from './files.js';
import { newId } from './ids.js';
import { openPlan, planApproval } from './plan.js';
import { readWordList } from './word-list.js';

/** @typedef {import('./books.js').Book} Book */
/** @typedef {v.InferOutput<typeof Script>} Script */
/** @typedef {v.InferOutput<typeof ScriptLine>} ScriptLine */
/** @typedef {typeof JOBS[number]} Job */
/** @typedef {ReturnType<typeof placesOf>[number]} Place */
/** @typedef {NonNullable<Awaited<ReturnType<typeof openScript>>>} OpenScript */
/**
 * Something the program found.
 * - `fault`: must be put right. A draft with one is not loaded, and its act can't be approved.
 * - `decide`: a draft is loaded, but its act can't be approved until a person rewords the line or accepts it.
 * - `note`: only pointed out.
 * @typedef {{ level: 'fault' | 'decide' | 'note', part: string | null, line: string | null, text: string, words: string | null, key: string | null, accepted: boolean }} Notice
 *   `part` and `line` are null for what is about more than one. `words`: those to mark. `key`: accepts a `decide`.
 */

/**
 * What a line does that the episode can't do without. Each belongs in one place.
 * - `translated`: says aloud that the book is a translation
 * - `heavy`: says aloud that this part is heavy
 * - `act-1`, `before-moment`, `closing`: Ajji's three questions
 * - `moment`: the moment itself
 * - `book-stops`: says where the book stops
 */
export const JOBS = /** @type {const} */ (['translated', 'heavy', 'act-1', 'before-moment', 'moment', 'closing', 'book-stops']);
export const LINE_TYPES = /** @type {const} */ (['book', 'dramatised', 'aside']);

/** Asides in the scenes, as a share of the scenes' Kannada: what to aim for, and "about" that. */
export const ASIDES = { aim: 0.2, most: 0.22 };
/** Bulbul takes 500 characters at a time, emotion tags included. */
export const LONGEST = 400;
/** What an episode of about 20 minutes holds. */
export const TARGET = { lines: 185, letters: 10_400, scene: [10, 12] };

const ScriptLine = v.strictObject({
  id: permanentId,
  type: v.picklist(LINE_TYPES),
  kn: v.pipe(v.string(), v.regex(/\S/, 'must not be blank')),
  /** The book's sentences behind a book line. */
  sentences: v.array(v.string()),
  job: v.nullable(v.picklist(JOBS)),
  /** The words Claude last gave it. Null for a line that a person added. */
  drafted: v.nullable(v.string()),
});
const Script = v.strictObject({
  parts: v.record(
    v.string(),
    v.strictObject({
      /** A fingerprint of what it was written from. */
      from: v.string(),
      /** Whether a person has changed it since it was drafted. */
      edited: v.boolean(),
      lines: v.array(ScriptLine),
    }),
  ),
  /** Where a person has decided whether a scene has adult content. */
  adult: v.record(v.string(), v.boolean()),
  /** The keys of what a person has accepted. */
  accepted: v.array(v.string()),
});

/** @param {number} episode @param {string} name */
const fileOf = (episode, name) => join('episodes', String(episode), name);
/** @param {number} episode */
export const scriptFile = (episode) => fileOf(episode, 'script.json');

/** @param {Book} book @param {number} episode @returns {Promise<Script | null>} */
export async function readScript(book, episode) {
  const path = book.at(scriptFile(episode));
  const file = await readJson(path);
  if (!file) return null;
  const checked = v.safeParse(Script, file);
  if (checked.success) return checked.output;
  throw new Refusal(`${path} needs correcting:\n${checked.issues.slice(0, 10).map((issue) => `  ${v.getDotPath(issue)}: ${issue.message}`).join('\n')}`);
}

/**
 * The places of an episode's script, in the order they are spoken, with what each is written from.
 * @param {import('./plan.js').OpenPlan} open @param {Record<string, boolean>} decided @param {import('./books.js').Settings} settings
 */
function placesOf({ plan, lifeMap, choices, chosen, moment, story }, decided, { edition }) {
  const numbers = choices.episodes.map((e) => e.episode).sort((a, b) => a - b);
  const next = choices.episodes.find((e) => e.episode === numbers[numbers.indexOf(chosen.episode) + 1]) ?? null;
  const isTranslated = edition.translation !== null && chosen.episode === numbers[0];
  const note = chosen.content?.note ?? null;

  const all = plan.acts.flatMap((a) => a.scenes);
  // The person marks an episode, and the life map suggests where in it. If it doesn't say, any scene may be meant.
  const suggested = new Set(lifeMap.content.filter((c) => note?.subjects.includes(c.subject)).flatMap((c) => c.sentences));
  const isNamed = all.some((s) => s.sentences.some((id) => suggested.has(id)));
  /** @param {import('./plan.js').Scene} scene */
  const isAdult = (scene) => note !== null && (decided[scene.id] ?? (!isNamed || scene.sentences.some((id) => suggested.has(id))));

  const everything = all.flatMap((s) => s.sentences);
  /** @param {string} key @param {number} act @param {string} label @param {Job[]} jobs @param {unknown} from */
  const other = (key, act, label, jobs, from) => ({ key, act, label, scene: /** @type {import('./plan.js').Scene | null} */ (null), sentences: everything, jobs, isAdult: false, from: fingerprint(from) });
  return [
    other('opening', 1, 'opening', [...(isTranslated ? [/** @type {const} */ ('translated')] : []), ...(note ? [/** @type {const} */ ('heavy')] : [])], [chosen.core, note?.subjects, isTranslated && edition]),
    ...plan.acts.flatMap((a, i) =>
      a.scenes.map((scene, j) => {
        const isLast = j === a.scenes.length - 1;
        /** @type {Job[]} */
        const jobs = isLast && i === 0 ? ['act-1'] : isLast && i === 2 ? ['before-moment', 'moment'] : [];
        const from = [scene.sentences.map((id) => [id, story.sentences.get(id)?.kn]), jobs.includes('moment') && moment];
        return { key: scene.id, act: i + 1, label: `${i + 1}.${j + 1}`, scene: /** @type {import('./plan.js').Scene | null} */ (scene), sentences: scene.sentences, jobs, isAdult: isAdult(scene), from: fingerprint(from) };
      }),
    ),
    other('closing', 4, 'closing', ['closing'], [chosen.core, note?.subjects]),
    other('ending', 4, 'ending', next ? [] : ['book-stops'], next && [next.core, next.moment, next.content]),
  ];
}

/** An episode's script on its approved plan, whether or not all of it is written. Null until the plan is approved. @param {Book} book @param {number} episode */
export async function openScript(book, episode) {
  const open = await openPlan(book, episode);
  if (!open || (await planApproval(book, episode, open)) !== 'approved') return null;
  const [script, approvals, words] = await Promise.all([readScript(book, episode), approvalsOf(book, episode), readWordList(book.root)]);
  return viewOf(book, open, script ?? { parts: {}, adult: {}, accepted: [] }, approvals, words);
}

/** @param {Book} book @param {import('./plan.js').OpenPlan} open @param {Script} script @param {import('./approvals.js').Approvals} approvals @param {import('./word-list.js').Word[]} words */
export function viewOf(book, open, script, approvals, words) {
  const places = placesOf(open, script.adult, book.settings);
  /** @param {string} key */
  const linesOf = (key) => script.parts[key]?.lines ?? [];
  /** @param {ScriptLine} line */
  const stateOf = (line) => approvals.state(lineApproval(line.id), contentOf(line));
  /** Exactly what a line's approval covers: what is said, and what stands behind it. @param {ScriptLine} line */
  const contentOf = ({ type, kn, sentences, job }) => ({ type, kn, job, passages: sentences.map((id) => [id, open.story.sentences.get(id)?.kn ?? null]) });

  const parts = places.map((place) => {
    const part = script.parts[place.key];
    return {
      ...place,
      lines: linesOf(place.key),
      isWritten: part !== undefined,
      /** What it was written from has changed since. */
      isOutdated: part !== undefined && part.from !== place.from,
      /** A person has edited it, or approved some of it. */
      isKept: part !== undefined && (part.edited || part.lines.some((line) => stateOf(line) === 'approved')),
    };
  });
  const { notices, asides } = noticesOf(book, open, script, parts, words);
  return {
    open,
    script,
    approvals,
    words,
    parts,
    notices,
    asides,
    stateOf,
    contentOf,
    /** What an act's approval covers, and what stands in its way. @param {number} act */
    approvableAct(act) {
      const mine = parts.filter((p) => p.act === act);
      const lines = mine.flatMap((p) => p.lines);
      const about = notices.filter((n) => n.part === null || mine.some((p) => p.key === n.part));
      const faults = about.filter((n) => n.level === 'fault');
      const undecided = about.filter((n) => n.level === 'decide' && !n.accepted).length;
      const unwritten = mine.filter((p) => !p.isWritten).map((p) => p.label);
      const outdated = mine.filter((p) => p.isOutdated).map((p) => p.label);
      return {
        content: mine.map((p) => ({ part: p.key, isAdult: p.isAdult, lines: p.lines.map((line) => ({ id: line.id, ...contentOf(line) })) })),
        parts: Object.fromEntries(lines.map((line) => [lineApproval(line.id), contentOf(line)])),
        problems: [
          ...(unwritten.length ? [`Not written yet: ${unwritten.join(', ')}.`] : []),
          ...(outdated.length ? [`The plan has changed since these were written: ${outdated.join(', ')}. Draft them again, or keep them as they are.`] : []),
          ...faults.map((n) => n.text),
          ...(undecided ? [`Reword or accept ${undecided} flagged line${undecided === 1 ? '' : 's'}.`] : []),
        ],
      };
    },
  };
}

/** What an approval is called in the episode's `approvals.json`. @param {string} id */
export const actApproval = (id) => `act:${id}`;
/** @param {string} id */
export const lineApproval = (id) => `line:${id}`;

// ---------- what the program checks

/** @type {Record<Job, { type: ScriptLine['type'], where: string }>} */
export const jobs = {
  translated: { type: 'aside', where: 'The opening must say aloud that the book is a translation, by whom and from which language, and whether it is shortened' },
  heavy: { type: 'aside', where: 'The opening must say in one sentence that this part is heavy' },
  'act-1': { type: 'aside', where: "Act 1 must end with one of Ajji's questions" },
  'before-moment': { type: 'aside', where: "One of Ajji's questions must come just before the moment" },
  moment: { type: 'book', where: 'Act 3 must end with the moment' },
  closing: { type: 'aside', where: 'The closing must end with the closing question' },
  'book-stops': { type: 'aside', where: 'The farewell must say that the book stops here' },
};
const questions = /** @type {Job[]} */ (['act-1', 'before-moment', 'closing']);

/** @param {Book} book @param {import('./plan.js').OpenPlan} open @param {Script} script @param {(Place & { lines: ScriptLine[], isWritten: boolean })[]} parts @param {import('./word-list.js').Word[]} wordList */
function noticesOf({ settings }, { story, moment, lifeMap, chosen, content }, script, parts, wordList) {
  /** @type {Notice[]} */
  const notices = [];
  /** @param {string | null} part @param {ScriptLine | null} line @param {string} text */
  const fault = (part, line, text) => notices.push({ level: 'fault', part, line: line?.id ?? null, text, words: null, key: null, accepted: false });
  /** @param {string} part @param {ScriptLine} line @param {string} text @param {string | null} [words] */
  const note = (part, line, text, words = null) => notices.push({ level: 'note', part, line: line.id, text, words, key: null, accepted: false });
  /** @param {string} part @param {ScriptLine} line @param {string} kind @param {string} text @param {string | null} words */
  const decide = (part, line, kind, text, words) => {
    // For these words only: rewording the line asks again.
    const key = `${kind}-${line.id}-${fingerprint([line.kn, line.sentences])}`;
    notices.push({ level: 'decide', part, line: line.id, text, words, key, accepted: script.accepted.includes(key) });
  };

  const names = [settings.woman.kn, ...lifeMap.people.flatMap((p) => [p.kn, ...p.alsoCalled])];
  const planned = content.words.flatMap(([, kn]) => (kn === null ? [] : [kn]));
  const isMarked = (chosen.content?.note ?? null) !== null;

  for (const { key: part, scene, lines, jobs: needed, isAdult, isWritten } of parts) {
    if (!isWritten) continue;
    if (!lines.length) fault(part, null, scene ? 'A scene has no lines. Write some, or drop it from the plan.' : `The ${part} has no lines.`);
    for (const line of lines) {
      const { type, kn, sentences, job } = line;
      if (type === 'book') {
        if (!sentences.length) fault(part, line, 'This book line cites no sentence of the book.');
        const gone = sentences.filter((id) => !story.sentences.has(id));
        if (gone.length) fault(part, line, `This line cites ${gone.join(', ')}, which ${gone.length === 1 ? 'is' : 'are'} no longer in the book.`);
      }
      if (type === 'dramatised' && !scene) fault(part, line, 'Dramatised lines belong only in scenes.');
      if (type === 'dramatised' && isAdult) fault(part, line, 'A scene with adult content has no dramatised lines.');
      if (job && jobs[job].type !== type) fault(part, line, `This line must be ${jobs[job].type === 'book' ? 'a book line' : 'an aside'} for what it does.`);
      if (job && !needed.includes(job)) fault(part, line, `This line is marked "${job}", which doesn't belong here.`);
      if (kn.length > LONGEST) fault(part, line, `This line has ${kn.length} characters, and at most ${LONGEST} can be voiced.`);

      const copied = copiedRun(kn, planned) ?? copiedRun(kn, sentences.flatMap((id) => story.sentences.get(id)?.kn ?? []));
      // Prism passes a line that says "I", since the book says the same.
      const asHer = type === 'book' && speaksAsHer(kn) ? 'Speaks as the woman. Ajji tells about her, as "she".' : null;
      if (copied) decide(part, line, 'copied', `Copies the book's own words. Say it her way, or put a real quote in quotation marks and introduce it.${asHer ? ` ${asHer}` : ''}`, copied);
      else if (asHer) decide(part, line, 'speaker', asHer, null);
      const [gendered] = genderedAddress(kn);
      if (gendered) decide(part, line, 'gendered', 'Calls the listener a man or a woman.', gendered);
      const name = childAfterName(kn, names);
      if (name) decide(part, line, 'child', `"ಮಗು" straight after "${name}" sounds like ${name}'s child.`, `${name} ಮಗು`);
      if (type === 'aside' && namesHerFather(kn)) decide(part, line, 'father', 'Ajji never mentions her father.', null);
      for (const { word, say } of bookishWords(kn, wordList)) note(part, line, say ? `The word list says ${say}.` : 'Sounds written, not spoken.', word);
      if (isAdult && type === 'aside') note(part, line, 'This scene has adult content. Check that this is no joke.');
      if (isMarked && job && questions.includes(job)) note(part, line, 'Marked episode. She may ask about the choice or the courage, never about suffering or anything like it.');
    }

    // What this part must hold, and at its end when it ends the act.
    const atEnd = needed.filter((job) => job === 'moment' || questions.includes(job));
    const last = lines.slice(-atEnd.length);
    if (lines.length) for (const [i, job] of atEnd.entries()) if (last.length < atEnd.length || last[i].job !== job) fault(part, null, `${jobs[job].where}.`);
    for (const job of needed) {
      const doing = lines.filter((l) => l.job === job);
      if (!doing.length && lines.length && !atEnd.includes(job)) fault(part, null, `${jobs[job].where}.`);
      if (doing.length > 1) fault(part, doing[1], `Two lines are marked "${job}".`);
    }
    const told = lines.find((l) => l.job === 'moment');
    if (told && !told.sentences.some((id) => moment.includes(id))) fault(part, told, `The moment must cite its own sentence, ${moment.join(' or ')}, on page ${chosen.moment.page}.`);
  }

  for (const act of [1, 2, 3, 4]) {
    const imagined = parts.filter((p) => p.act === act && p.scene).flatMap((p) => p.lines.filter((l) => l.type === 'dramatised').map((line) => ({ part: p.key, line })));
    if (imagined.length > 1) for (const { part, line } of imagined) fault(part, line, `Act ${act} has ${imagined.length} dramatised lines, and may have one.`);
  }

  const asides = asidesIn(parts.filter((p) => p.scene).flatMap((p) => p.lines));
  if (asides.share > ASIDES.most) fault(null, null, `Asides fill ${percent(asides.share)} of the scenes, and may fill about ${percent(ASIDES.aim)}. Cut ${asides.over} letters of them, in any act.`);
  return { notices, asides };
}

/** @param {ScriptLine[]} lines */
export function asidesIn(lines) {
  const all = lines.reduce((sum, l) => sum + lengthOf(l.kn), 0);
  const asides = lines.filter((l) => l.type === 'aside').reduce((sum, l) => sum + lengthOf(l.kn), 0);
  return {
    share: all ? asides / all : 0,
    /** How much to cut to come down to the aim, since cutting makes the whole shorter too. */
    over: Math.max(0, Math.ceil((asides - ASIDES.aim * all) / (1 - ASIDES.aim))),
  };
}
/** @param {number} share */
export const percent = (share) => `${Math.round(share * 100)}%`;

// ---------- changes

const Said = v.nullable(v.strictObject({ part: v.string(), at: v.number(), type: v.picklist(LINE_TYPES), kn: v.string(), sentences: v.array(v.string()), job: v.nullable(v.picklist(JOBS)) }));
/** @typedef {v.InferOutput<typeof Changes>[number]} Change */
const Changes = v.array(
  v.variant('what', [
    /** Claude drafted these parts. `draft` is the number of its file. */
    v.strictObject({ what: v.literal('draft'), at: v.string(), by: v.literal('claude'), draft: v.number(), parts: v.array(v.string()) }),
    /** One line was changed, added (`was` is null) or taken out (`now` is null). */
    // `flagged`: the words in `was` that were waiting to be reworded or accepted.
    v.strictObject({ what: v.literal('line'), at: v.string(), by: v.picklist(['claude', 'person']), line: permanentId, was: Said, now: Said, flagged: v.array(v.string()) }),
  ]),
);

/** @param {Book} book @param {number} episode @returns {Promise<Change[]>} */
export const readChanges = async (book, episode) => v.parse(Changes, (await readJson(book.at(fileOf(episode, 'script-changes.json')))) ?? []);

/** @param {Script} script @param {string} id */
function saidIn(script, id) {
  for (const [part, { lines }] of Object.entries(script.parts)) {
    const at = lines.findIndex((l) => l.id === id);
    if (at < 0) continue;
    const { type, kn, sentences, job } = lines[at];
    return { part, at, type, kn, sentences, job };
  }
  return null;
}

/**
 * Saves a script in which one line was changed, and writes down by whom.
 * @param {Book} book @param {number} episode @param {OpenScript} open The script before. @param {Script} after @param {string} line @param {'claude' | 'person'} by
 */
export async function saveLine(book, episode, { script: before, notices }, after, line, by) {
  const [was, now] = [saidIn(before, line), saidIn(after, line)];
  if (JSON.stringify(was) === JSON.stringify(now)) return;
  if (by === 'person') for (const side of [was, now]) if (side && after.parts[side.part]) after.parts[side.part].edited = true;
  // The record first: a script never holds a change that nobody is down for.
  const flagged = notices.filter((n) => n.line === line && n.level === 'decide' && !n.accepted).map((n) => n.words ?? was?.kn ?? '');
  await addChange(book, episode, { what: 'line', at: new Date().toISOString(), by, line, was, now, flagged });
  await writeJson(book.at(scriptFile(episode)), after);
}

/** @param {Book} book @param {number} episode @param {Change} change */
async function addChange(book, episode, change) {
  await writeJson(book.at(fileOf(episode, 'script-changes.json')), [...(await readChanges(book, episode)), change]);
}

/** How much of what Claude wrote a person has changed. @param {OpenScript} open @param {Change[]} changes */
export function editsIn({ parts }, changes) {
  const lines = parts.flatMap((p) => p.lines);
  /** Lines a person took out of the draft that is there now, with their parts. @type {Map<string, string>} */
  const gone = new Map();
  for (const change of changes) {
    if (change.what === 'draft') for (const [line, part] of gone) change.parts.includes(part) && gone.delete(line);
    else if (change.by === 'person' && change.was && !change.now) gone.set(change.line, change.was.part);
  }
  return {
    lines: lines.length,
    letters: lines.reduce((sum, l) => sum + lengthOf(l.kn), 0),
    reworded: lines.filter((l) => l.drafted !== null && l.drafted !== l.kn).length,
    added: lines.filter((l) => l.drafted === null).length,
    removed: gone.size,
  };
}

// ---------- drafts

/** One line as Claude wrote it. @typedef {Pick<ScriptLine, 'type' | 'kn' | 'sentences' | 'job'>} Drafted */

/**
 * Keeps an answer of Claude's exactly as it came. The same words are kept once.
 * @param {Book} book @param {number} episode @param {{ answer: string, parts: string[], refused: string | null, lines: Record<string, ScriptLine[]> | null }} draft
 * @returns {Promise<number>} Its number.
 */
export async function keepDraft(book, episode, draft) {
  /** @param {number} n */
  const path = (n) => book.at(fileOf(episode, 'drafts'), `${n}.json`);
  let n = 1;
  while (existsSync(path(n))) n++;
  const last = n > 1 ? await readJson(path(n - 1)) : null;
  if (last && draft.refused && last.answer === draft.answer && last.refused === draft.refused) return n - 1;
  await writeJson(path(n), { at: new Date().toISOString(), ...draft });
  return n;
}

/**
 * The script with these parts drafted. A line that says the same as before keeps its ID.
 * @param {OpenScript} open @param {Map<string, Drafted[]>} drafted By part.
 * @returns {Script}
 */
export function withDraft({ script, parts }, drafted) {
  const now = structuredClone(script);
  for (const [key, lines] of drafted) {
    const free = [...(script.parts[key]?.lines ?? [])];
    now.parts[key] = {
      from: /** @type {Place} */ (parts.find((p) => p.key === key)).from,
      edited: false,
      lines: lines.map((line) => {
        const at = free.findIndex((l) => l.kn === line.kn);
        return { id: at < 0 ? newId() : free.splice(at, 1)[0].id, ...line, drafted: line.kn };
      }),
    };
  }
  return now;
}

/** @param {Book} book @param {number} episode @param {Script} script @param {number} draft @param {string[]} parts */
export async function saveDraft(book, episode, script, draft, parts) {
  await addChange(book, episode, { what: 'draft', at: new Date().toISOString(), by: 'claude', draft, parts });
  await writeJson(book.at(scriptFile(episode)), script);
}
