// An invented episode with an approved plan or a script, and what tests do with one.
import { expect } from 'vitest';
import { asAnswer, goodScript } from '../invented-books/long-life-script.js';
import { longLife, modelReplies, usualReplies } from '../invented-books/long-life.js';
import { clip, reviewPage, scanImage } from './workshop.js';

/** @typedef {import('./workshop.js').ReviewPage} ReviewPage */
/** @typedef {import('../invented-books/long-life-script.js').AnswerLine} AnswerLine */

export const EPISODE = 'work/life/unconfirmed/episodes/1';
export const WORK = 'work/life/claude/draft/1';
export const note = { text: { kn: 'ಮನೆಯೊಳಗಿನ ಹಿಂಸೆ', en: 'Violence at home' }, subjects: ['domestic-violence'] };
const words = { kn: 'ಹೊಳೆಯ ಹುಡುಗಿ', en: 'The girl by the river' };
const translation = { translator: { kn: 'ವನಮಾಲಾ ಕಡಲೂರು', en: 'Vanamala Kadaluru' }, from: { kn: 'ಇಂಗ್ಲಿಷ್', en: 'English' } };

/** @param {ReviewPage} page @param {string} what */
export const approve = async (page, what) => page.save('approve', { what, print: (await page.look()).approvals[what].print });

/** @param {() => import('./workshop.js').Workshop} shop The workshop of the test that is running. */
export function scripting(shop) {
  /** What the model says, in every test. @param {{ marked?: boolean }} [given] */
  function answers({ marked = false } = {}) {
    shop().sarvam.reply('chat', modelReplies({ part: (scans) => [...usualReplies.part(scans), ...(marked && scans.includes(14) ? ['CONTENT | 14.2-14.3 | domestic-violence | He beats her'] : [])] }), { always: true });
  }

  /**
   * A book whose first episode has an approved plan and its sentences in English.
   * @param {{ marked?: boolean, translated?: boolean, moments?: string[], pictures?: boolean, excuse?: import('../../shared/published.js').Both | null }} [given]
   */
  async function planned(given = {}) {
    answers(given);
    await shop().startFrom(`planned ${JSON.stringify(given)}`, () => makePlanned(given));
  }

  /** The same book, with a script that has nothing wrong with it. */
  async function drafted() {
    answers();
    await shop().startFrom('drafted', async () => {
      await planned();
      expect(await draft()).toMatchObject({ code: 0 });
    });
  }

  /** @param {NonNullable<Parameters<typeof planned>[0]>} given */
  async function makePlanned({ marked = false, translated = false, moments = ['26.4'], pictures = false, excuse = null }) {
    const { settings, text } = longLife(45);
    await shop().put('books/life/settings.json', { ...settings, edition: { ...settings.edition, translation: translated ? translation : null, shortened: translated } });
    await shop().put('books/word-list.json', { words: [{ say: 'ನರ್ಸ್', not: 'ದಾದಿ', en: 'nurse' }] });
    await shop().put('work/life/source/life.txt', text);
    for (let n = 1; pictures && n <= 45; n++) await shop().put(`work/life/source/page-${n}.png`, scanImage(n));
    await shop().run('read life');
    await shop().run('check-pages life', { answers: ['yes'] });
    await shop().run('map life --yes');
    const list = await reviewPage(shop(), 'review', 'choose/life');
    for (const sentence of moments) await list.save('moment', { sentence, episode: null });
    for (const { episode } of (await list.look()).data.choices.episodes) {
      await list.save('core', { episode, core: { what: episode === 1 ? 'She takes the oar' : 'She lights the lamp', before: 'She obeys', after: 'She decides', question: 'Will she cross?' } });
      await list.save('content', { episode, note: marked && episode === 1 ? note : null });
    }
    await list.save('hook', { hook: words });
    if (marked) await list.save('content-note', { text: note.text });
    await list.save('excuse', { excuse });
    await approve(list, 'episode-list');
    await shop().run('plan life 1 --yes', { stop: AbortSignal.abort(), port: 0 });
    await settlePlan();
    const { code, said } = await shop().run('translate life 1 --yes');
    expect({ code, said }).toMatchObject({ code: 0 });
  }

  /** Accepts what the plan points out, and approves it. */
  async function settlePlan() {
    const page = await reviewPage(shop(), 'review', 'plan/life/1');
    for (const { key, accepted } of (await page.look()).data.notices) if (key && !accepted) await page.save('accept', { key, accepted: true });
    await page.save('titles', { title: words, acts: [words, words, words, words] });
    expect((await approve(page, 'plan')).approvals.plan.state).toBe('approved');
    return page;
  }

  /** What Claude is given. @param {string} [work] */
  const material = async (work = WORK) => ({ input: await shop().text(`${work}/input.txt`), instructions: await shop().text(`${work}/instructions.md`) });

  /** Prepares, answers and loads. @param {{ change?: (lines: AnswerLine[]) => AnswerLine[], options?: string, work?: string, given?: Parameters<typeof goodScript>[1] }} [how] */
  async function draft({ change = (l) => l, options = '', work = WORK, given } = {}) {
    const prepared = await shop().run(`prepare-draft life 1${options}`);
    expect(prepared).toMatchObject({ code: 0 });
    // With an episode to come, it ends with a teaser.
    const isLast = (await material(work)).instructions.includes('STOPS |');
    await shop().put(`${work}/answer.txt`, asAnswer(change(goodScript((await material(work)).input, given)).map((l) => (l.kind === 'STOPS' && !isLast ? { ...l, kind: 'ASIDE' } : l))));
    return shop().run(`load-draft life 1${options}`);
  }
  /**
   * A short script whose first review is complete: every line checked, every act approved.
   * @param {{ pictures?: boolean, moments?: string[], corrected?: boolean }} [given] `corrected`: see `correct()`.
   */
  async function firstReviewed({ corrected = false, ...given } = {}) {
    answers();
    await shop().startFrom(`first reviewed ${JSON.stringify([given, corrected])}`, async () => {
      await planned(given);
      expect(await draft({ change: shortest })).toMatchObject({ code: 0 });
      if (corrected) await correct();
      expect(await shop().run('score life 1 --yes')).toMatchObject({ code: 0 });
      await approveActs();
    });
  }
  /**
   * Prism doubts the first line of five scenes. Claude fixes four and keeps the fifth, which a person
   * passes. The person also rewrites the second that Claude fixed.
   */
  async function correct() {
    for (const label of ['1.1', '1.2', '1.3', '2.1', '2.2']) shop().sarvam.reply('prism', { value: { whole: 0.21 } }, { when: `"claim":"ಅವಳು ${label} ನೇ ಜಾಗದಲ್ಲಿ ನಿಂತು ರಂಗಜ್ಜನ್ನ 1 ಸಲ ` });
    expect(await shop().run('score life 1 --yes')).toMatchObject({ code: 0 });
    await shop().run('prepare-recheck life 1');
    const work = 'work/life/claude/recheck/1';
    const asked = [...(await shop().text(`${work}/input.txt`)).matchAll(/^(L\d+) \| BOOK \| ([^|]+) \| (.*)$/gm)];
    await shop().put(`${work}/answer.txt`, asked.map(([, label, ids, kn], i) => (i < 4 ? `FIX | ${label} | ${ids} | ${kn.replace('ಕೂಗ್ತಾಳೆ', 'ಕರೀತಾಳೆ')} | She calls, and does not shout (${i + 1})` : `KEEP | ${label} | The page says the same`)).join('\n'));
    expect(await shop().run('load-recheck life 1')).toMatchObject({ code: 0, said: expect.stringContaining('fixed 4') });
    const page = await review();
    const [line] = linesOf((await page.look()).data, '1.2');
    await page.save('edit', edited(line, { kn: 'ಅವಳು ರಂಗಜ್ಜನ್ನ ಮೆಲ್ಲಗೆ ಕರೀತಾಳೆ.' }));
    const settling = await reviewPage(shop(), 'settle life 1', 'settle/life/1');
    const kept = (await settling.look()).data.scenes.flatMap((/** @type {any} */ s) => s.lines).find((/** @type {any} */ l) => l.claude?.verdict === 'keep');
    expect(await settling.save('pass', { line: kept.id, print: kept.print, reason: 'The page says so' })).toMatchObject({ status: 200 });
  }
  /** Approves every act that is not approved. */
  async function approveActs() {
    const page = await review();
    const { data, approvals } = await page.look();
    for (const n of [1, 2, 3, 4]) if (approvals[act(data, n)].state !== 'approved') expect((await approve(page, act(data, n))).approvals[act(data, n)].state).toBe('approved');
  }

  /** The same script with its second review complete too: captions, and the tags given, by line number from 1. @param {Record<number, string>} [tags] @param {Parameters<typeof firstReviewed>[0]} [given] */
  async function secondReviewed(tags = {}, given = {}) {
    answers();
    await shop().startFrom(`second reviewed ${JSON.stringify([tags, given])}`, async () => {
      await firstReviewed(given);
      expect(await shop().run('caption life 1 --yes')).toMatchObject({ code: 0 });
      await shop().run('prepare-tags life 1');
      const all = Object.entries(tags);
      await shop().put('work/life/claude/tags/1/answer.txt', [...all.map(([n, tag]) => `TAG | L${n} | ${tag} | It helps here`), `DONE | ${all.length}`].join('\n'));
      expect(await shop().run('load-tags life 1')).toMatchObject({ code: 0 });
      const page = await reviewPage(shop(), 'second-review life 1', 'second-review/life/1');
      const { data, approvals } = await page.look();
      const waiting = ['passages', ...data.pages.map((/** @type {any} */ p) => `page:${p.scan}`), ...data.acts.map((/** @type {any} */ a) => `captions:${a.id}`), ...Object.keys(approvals).filter((what) => what.startsWith('tag:'))];
      for (const what of waiting) await approve(page, what);
      expect((await page.look()).data.isComplete).toBe(true);
    });
  }

  /** Short clips, since a long recording takes long to encode. */
  const voice = () => shop().sarvam.reply('speak', () => ({ value: clip({ before: 0, sound: length, after: 0 }) }), { always: true });
  let length = 0.2;
  /** Makes every clip from now on this many seconds long. @param {number} seconds */
  const speakFor = (seconds) => void (length = seconds);

  /** The same episode with everything approved, its recording too, ready to publish. Its files are in `books/life/`. @param {Parameters<typeof firstReviewed>[0]} [given] */
  async function approved(given = {}) {
    answers();
    length = 0.2;
    voice();
    await shop().startFrom(`approved ${JSON.stringify(given)}`, async () => {
      await secondReviewed({}, given);
      await shop().run('prepare-spoken life 1');
      const ids = (await shop().text('work/life/claude/spoken/1/input.txt')).split('\n').filter(Boolean).map((line) => line.split(' | ')[0]);
      await shop().put('work/life/claude/spoken/1/answer.txt', ids.map((id) => `SPOKEN | ${id} | ಅವತ್ತು ನಾನು ಹೋಗಿ ಮಾತಾಡ್ದೆ, ${id}.`).join('\n'));
      expect(await shop().run('load-spoken life 1')).toMatchObject({ code: 0 });
      expect(await shop().run('confirm-rights life', { answers: ['yes'] })).toMatchObject({ code: 0 });
      await recordAndApprove();
    });
  }
  /** Records what has no clip yet, and approves the recording. */
  async function recordAndApprove() {
    expect(await shop().run('record life 1 --yes')).toMatchObject({ code: 0 });
    await approve(await reviewPage(shop(), 'listen life 1', 'listen/life/1'), 'recording');
  }
  const script = () => shop().json(`${EPISODE}/script.json`);
  const review = () => reviewPage(shop(), 'script life 1', 'script/life/1');

  return { answers, planned, drafted, firstReviewed, approveActs, secondReviewed, approved, recordAndApprove, speakFor, settlePlan, material, draft, script, review };
}

/** The lines of a part, by its label. @param {any} data @param {string} label */
export const linesOf = (data, label) => data.parts.find((/** @type {any} */ p) => p.label === label).lines;
/** What was found about a line. @param {any} data @param {string} line @param {string} [level] */
export const found = (data, line, level) => data.notices.filter((/** @type {any} */ n) => n.line === line && (!level || n.level === level)).map((/** @type {any} */ n) => n.text);
/** @param {any} data @param {number} n */
export const act = (data, n) => `act:${data.acts[n - 1].id}`;
/** @param {any} line @param {object} [now] */
export const edited = ({ id, kn, type, sentences, job }, now) => ({ line: id, kn, type, sentences, job, ...now });
/** Replaces one line of a part, or adds after its last book line. @param {string} part @param {number} at @param {Partial<AnswerLine>} now */
export const swap = (part, at, now) => (/** @type {AnswerLine[]} */ lines) => {
  const start = lines.findIndex((l) => l.part === part);
  return lines.map((l, i) => (i === start + at ? { ...l, ...now } : l));
};
/** Several changes, one after another. @param {((lines: AnswerLine[]) => AnswerLine[])[]} changes */
export const all = (...changes) => (/** @type {AnswerLine[]} */ lines) => changes.reduce((now, change) => change(now), lines);
/** Fewer lines in every scene but 2.3, since each costs two requests. @param {AnswerLine[]} lines */
export const shorter = (lines) => lines.filter((l, i) => l.kind !== 'BOOK' || l.part === '2.3' || !/^\d/.test(l.part) || lines.slice(0, i).filter((o) => o.part === l.part).length < 4);
/** Two book lines in every scene, for tests that ask, voice and join every line. @param {AnswerLine[]} lines */
const shortest = (lines) => lines.filter((l, i) => l.kind !== 'BOOK' || lines.slice(0, i).filter((o) => o.kind === 'BOOK' && o.part === l.part).length < 2);
