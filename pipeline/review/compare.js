// The screen of a comparison. First a person decides on the claims that failed, from both versions in one
// mixed list. Until that is finished, nothing this screen sends tells which version a claim is from: no
// line's ID, type, citation or place, and no sound. Only then does it name the versions, for the clips.
import * as v from 'valibot';
import { readChoices } from '../choices.js';
import { isChecked, itemsOf, VERSIONS } from '../comparison/claims.js';
import { chosen, openComparison, save } from '../comparison/files.js';
import { checkClip, heardIn } from '../comparison/sound.js';
import { fingerprint, Refusal } from '../files.js';
import { inEnglish } from '../plain-lines.js';
import { action } from './action.js';

/** @typedef {import('../books.js').Book} Book */
/** @typedef {Awaited<ReturnType<typeof show>>['data']} CompareData */
/** @typedef {Extract<CompareData, { phase: 'check' }>} CheckData */
/** @typedef {Extract<CompareData, { phase: 'clips' }>} ClipsData */

/** @param {Book} book @param {number | null} episode */
async function open(book, episode) {
  const found = chosen(await openComparison(book, /** @type {number} */ (episode)));
  if (!found.claims || !found.audio) throw new Refusal(`There is nothing to check yet. Run: node pipeline compare ${book.name} ${episode}`);
  return found;
}
/** @param {{ id: string, kn: string }} item */
const printOf = ({ id, kn }) => fingerprint([id, kn]);

/** @param {Book} book @param {number | null} episode */
async function show(book, episode) {
  const now = await open(book, episode);
  if (!isChecked(now)) {
    const items = itemsOf(now).map((item) => ({ id: item.id, kn: item.kn, before: item.before, print: printOf(item), verdict: item.verdict }));
    return {
      data: { phase: /** @type {const} */ ('check'), items, left: items.filter((i) => !i.verdict).length, sentences: now.choice.sentences.map(({ page, kn }) => ({ page, kn })) },
      approvable: {},
    };
  }
  return {
    data: {
      phase: /** @type {const} */ ('clips'),
      command: `node pipeline compare ${book.name} ${episode}`,
      versions: VERSIONS.map((version) => ({
        version,
        lines: heardIn(now, version).map(({ kn, en, half, start, end }) => ({ kn, en, half, start, end })),
        clip: now.clips.clips[version] ?? null,
      })),
    },
    approvable: {},
  };
}

/** @type {import('./screens.js').Screen} */
export default {
  name: 'compare',
  title: 'Claims to check of episode',
  async episodes(book) {
    const { episodes } = await readChoices(book);
    const all = await Promise.all(episodes.map(async ({ episode }) => openComparison(book, episode)));
    return all.filter((c) => c.claims && c.audio).map((c) => c.episode);
  },
  show,

  async file(book, episode, name) {
    const now = await open(book, episode);
    if (!isChecked(now) || !now.audio) return null;
    const files = { 'plain.mp3': now.audio.file, 'main.mp3': now.choice.harness.main.file, 'ending.mp3': now.choice.harness.ending.file };
    return Object.hasOwn(files, name) ? book.work(files[/** @type {keyof typeof files} */ (name)]) : null;
  },

  actions: {
    decide: action(v.strictObject({ item: v.string(), print: v.string(), verdict: v.picklist(['supported', 'unsupported', 'no-claim']) }), async (book, { item, print, verdict }, episode) => {
      const now = await open(book, episode);
      if (isChecked(now)) throw new Refusal('This check is finished, so its decisions stand.');
      const found = itemsOf(now).find((i) => i.id === item);
      if (!found || printOf(found) !== print) throw new Refusal('This line has changed since the page showed it. Load the page again.');
      const { decisions } = now.decisions;
      await save(book, now.episode, 'decisions', { decisions: { ...decisions, [item]: { kn: found.kn, verdict, at: new Date().toISOString() } }, finishedAt: null });
    }),
    /** Closes the check. Then the versions are named, so no decision can be changed any more. */
    finish: action(v.strictObject({}), async (book, _, episode) => {
      const now = await open(book, episode);
      const left = itemsOf(now).filter((i) => !i.verdict).length;
      if (left) throw new Refusal(`${left} still ${left === 1 ? 'waits' : 'wait'} for your decision.`);
      if (!isChecked(now)) await save(book, now.episode, 'decisions', { ...now.decisions, finishedAt: new Date().toISOString() });
    }),
    clip: action(v.strictObject({ version: v.picklist(VERSIONS), from: v.pipe(v.number(), v.integer()), to: v.pipe(v.number(), v.integer()) }), async (book, { version, from, to }, episode) => {
      const now = await open(book, episode);
      if (!isChecked(now)) throw new Refusal('Finish the check first.');
      checkClip(now, version, from, to);
      await save(book, now.episode, 'clips', { ...now.clips, clips: { ...now.clips.clips, [version]: { from, to, at: new Date().toISOString() } } });
    }),
    /** The caption of a line of the plain version, put right by a person. */
    caption: action(v.strictObject({ line: v.pipe(v.number(), v.integer()), en: v.pipe(v.string(), v.trim(), v.nonEmpty()) }), async (book, { line, en }, episode) => {
      const now = await open(book, episode);
      if (!isChecked(now)) throw new Refusal('Finish the check first.');
      if (!now.plain?.lines[line - 1]) throw new Refusal('There is no such line.');
      inEnglish(en, 'the caption');
      await save(book, now.episode, 'clips', { ...now.clips, captions: { ...now.clips.captions, [line]: { en, by: 'person' } } });
    }),
  },
};
