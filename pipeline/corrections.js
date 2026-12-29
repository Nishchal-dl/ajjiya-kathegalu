// A person corrects a sentence on a page, after comparing it with the original. The page's own file is
// changed, which `read` never writes over, and `page-corrections.json` keeps what it said before.
//
// Approvals and scores are for the exact words of a page. So without this, one wrong letter would undo
// the episode list, the plans and every script. Whatever the correction takes nothing back of is carried
// over to the new words, in every episode:
//
// | | Spelling only | Another meaning |
// | --- | --- | --- |
// | Lines that cite it | stay checked and approved | lose their score and approval, and so does their act |
// | Its English and spoken source | stay | are made again |
// | Everything else | stays | stays |
import * as v from 'valibot';
import { approvalsOf } from './approvals.js';
import { openBook } from './books.js';
import { checksOf, readPasses, writePasses } from './checks.js';
import { EPISODE_LIST, episodeListContent, readChoices, saveChoices } from './choices.js';
import { fingerprint, readJson, Refusal, writeJson } from './files.js';
import { bookSentences } from './life-map.js';
import { madeFor, saveMade } from './made-for-lines.js';
import { inputsOf as planInputs, openPlan, PLAN } from './plan.js';
import { actApproval, lineApproval, openScript, scriptFile } from './script.js';
import { citedIn, pageApproval, pageContent, passageApproval, passageContent, readingPagesOf } from './second-review.js';
import { prepared, savePrepared } from './sources.js';
import { inputsOf as mapInputs } from './steps/map.js';
import { pageFile, readPages } from './steps/read.js';

/** @typedef {import('./books.js').Book} Book */
/** @typedef {'spelling' | 'meaning'} Correction */

const CORRECTIONS = 'page-corrections.json';
const Corrections = v.array(
  v.strictObject({ at: v.string(), sentence: v.string(), page: v.number(), was: v.string(), now: v.string(), change: v.picklist(['spelling', 'meaning']) }),
);

/** Every correction a person has made to the book's pages. @param {Book} book */
export const readCorrections = async (book) => v.parse(Corrections, (await readJson(book.at(CORRECTIONS))) ?? []);

/**
 * @param {Book} book @param {{ sentence: string, was: string, now: string, change: Correction }} correction `was`: the words the person was shown.
 * @returns {Promise<Book>} The book with the correction in it. The one given still holds the old words.
 */
export async function correctPage(book, { sentence, was, now, change }) {
  const record = (await readPages(book)).find((r) => r.paragraphs.some((p) => p.sentences.some((s) => s.id === sentence)));
  if (!record) throw new Refusal(`The book has no sentence ${sentence}.`);
  const corrected = structuredClone(record);
  const found = corrected.paragraphs.flatMap((p) => p.sentences).find((s) => s.id === sentence);
  if (!found || found.kn !== was) throw new Refusal('This sentence has changed since the page showed it. Look at it again, then correct it.');
  if (now === was) throw new Refusal('Nothing in the sentence has changed.');

  const before = await stateOf(book);
  // The record first: the book never holds a correction that is not written down.
  await writeJson(book.at(CORRECTIONS), [...(await readCorrections(book)), { at: new Date().toISOString(), sentence, page: record.page, was, now, change }]);
  found.kn = now;
  await writeJson(book.at(pageFile(record.scan)), corrected);
  const after = await openBook(book.root, book.name);
  await carry(before, after, sentence, change);
  return after;
}

/** What an episode's approvals are for now, by their names: only those that hold words of the book. @param {import('./plan.js').OpenPlan} plan @param {import('./script.js').OpenScript | null} view */
function contentsOf(plan, view) {
  /** @type {Map<string, unknown>} */
  const contents = new Map([[PLAN, plan.content]]);
  for (const page of readingPagesOf(plan)) contents.set(pageApproval(page.scan), pageContent(page));
  if (!view) return contents;
  for (const line of view.parts.flatMap((p) => p.lines)) contents.set(lineApproval(line.id), view.contentOf(line));
  plan.plan.acts.forEach(({ id }, i) => contents.set(actApproval(id), view.approvableAct(i + 1).content));
  for (const { id, kn } of citedIn(view)) contents.set(passageApproval(id), passageContent(kn));
  return contents;
}

/** Everything that depends on the words of the pages, before one of them changes. @param {Book} book */
async function stateOf(book) {
  const [choices, sentences, map] = await Promise.all([readChoices(book), bookSentences(book), book.record('map')]);
  const words = new Map(sentences.map((s) => [s.id, s.kn]));
  const episodes = [];
  for (const { episode } of choices.episodes) {
    const plan = await openPlan(book, episode);
    if (!plan) continue;
    const view = await openScript(book, episode);
    const approvals = await approvalsOf(book, episode);
    const contents = contentsOf(plan, view);
    episodes.push({
      episode,
      view,
      isPlanCurrent: (await book.record(`plan-${episode}`))?.inputs === planInputs(plan),
      approved: [...contents].filter(([what, content]) => approvals.state(what, content) === 'approved').map(([what]) => what),
      scores: view && (await madeFor(book, episode, view, 'score')).ready,
      comparisons: view && (await madeFor(book, episode, view, 'passages')).ready,
      /** What each pass that holds is for, by line. */
      passed: new Map(view ? (await checksOf(book, episode, view)).lines.flatMap((l) => (l.pass ? [[l.line.id, l.from]] : [])) : []),
    });
  }
  return {
    isListApproved: (await approvalsOf(book)).state(EPISODE_LIST, episodeListContent(choices, words)) === 'approved',
    isMapCurrent: map !== undefined && map.inputs === (await mapInputs(book, sentences)),
    english: await prepared(book, 'english', sentences),
    spoken: await prepared(book, 'spoken', sentences),
    words,
    episodes,
  };
}

/** @param {Awaited<ReturnType<typeof stateOf>>} before @param {Book} book With the correction in it. @param {string} id @param {Correction} change */
async function carry(before, book, id, change) {
  const isSpelling = change === 'spelling';
  const sentences = await bookSentences(book);
  const sentence = /** @type {import('./life-map.js').BookSentence} */ (sentences.find((s) => s.id === id));

  const choices = await readChoices(book);
  const chosen = choices.episodes.filter((e) => e.moment.sentence === id && e.moment.kn === before.words.get(id));
  for (const { moment } of chosen) moment.kn = sentence.kn;
  if (chosen.length) await saveChoices(book, choices);
  if (before.isListApproved) await (await approvalsOf(book)).carry(new Map([[EPISODE_LIST, episodeListContent(choices, new Map(sentences.map((s) => [s.id, s.kn])))]]));
  if (before.isMapCurrent) await book.saveRecord('map', { ...(await book.record('map')), inputs: await mapInputs(book, sentences) });
  if (isSpelling) {
    const [english, spoken] = [before.english.get(id), before.spoken.get(id)];
    if (english) await savePrepared(book, 'english', [{ sentence, words: english.en }]);
    if (spoken) await savePrepared(book, 'spoken', [{ sentence, words: spoken.spoken }]);
  }

  for (const { episode, view: old, isPlanCurrent, approved, scores, comparisons, passed } of before.episodes) {
    const plan = /** @type {import('./plan.js').OpenPlan} */ (await openPlan(book, episode));
    if (isPlanCurrent) await book.saveRecord(`plan-${episode}`, { ...(await book.record(`plan-${episode}`)), inputs: planInputs(plan) });
    const approvals = await approvalsOf(book, episode);
    // The plan first: without its approval there is no script to look at.
    if (approved.includes(PLAN)) await approvals.carry(new Map([[PLAN, plan.content]]));
    const view = await openScript(book, episode);
    if (old && view) {
      // The scenes are not to be drafted again for this. Their lines are looked at one by one.
      const script = structuredClone(view.script);
      for (const part of old.parts) if (part.isWritten && !part.isOutdated) script.parts[part.key].from = view.parts.find((p) => p.key === part.key)?.from ?? part.from;
      if (fingerprint(script) !== fingerprint(view.script)) await writeJson(book.at(scriptFile(episode)), script);
    }
    const citing = new Set(view?.parts.flatMap((p) => p.lines).flatMap((l) => (l.sentences.includes(id) ? [l.id] : [])));
    const sentBack = new Set(isSpelling || !view ? [] : [...[...citing].map(lineApproval), ...plan.plan.acts.flatMap((a, i) => (view.parts.some((p) => p.act === i + 1 && p.lines.some((l) => citing.has(l.id))) ? [actApproval(a.id)] : []))]);
    const contents = contentsOf(plan, view);
    await approvals.carry(new Map(approved.flatMap((what) => (contents.has(what) && !sentBack.has(what) ? [[what, contents.get(what)]] : []))));
    if (!view || !citing.size) continue;

    /** @param {Map<string, any> | null} made */
    const ofCiting = (made) => new Map([...(made ?? [])].filter(([line]) => citing.has(line)));
    /** @type {import('./second-review.js').Comparison} */
    const settled = { verdict: 'corrected', kn: before.words.get(id) ?? null, why: change };
    await saveMade(book, episode, view, 'passages', new Map([...ofCiting(comparisons)].map(([line, all]) => [line, { ...all, [id]: settled }])));
    if (!isSpelling) continue;
    await saveMade(book, episode, view, 'score', ofCiting(scores));
    if (![...passed.keys()].some((line) => citing.has(line))) continue;
    const prints = new Map((await checksOf(book, episode, view)).lines.map((l) => [l.line.id, l.from]));
    await writePasses(
      book,
      episode,
      (await readPasses(book, episode)).map((p) => (citing.has(p.line) && passed.get(p.line) === p.from ? { ...p, from: prints.get(p.line) ?? p.from } : p)),
    );
  }
}
