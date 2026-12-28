// An invented episode with an approved plan or a script, and what tests do with one.
import { expect } from 'vitest';
import { asAnswer, goodScript } from '../invented-books/long-life-script.js';
import { longLife, modelReplies, usualReplies } from '../invented-books/long-life.js';
import { reviewPage } from './workshop.js';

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
   * @param {{ marked?: boolean, translated?: boolean, moments?: string[], excuse?: import('../../shared/published.js').Both | null }} [given]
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
  async function makePlanned({ marked = false, translated = false, moments = ['26.4'], excuse = null }) {
    const { settings, text } = longLife(45);
    await shop().put('books/life/settings.json', { ...settings, edition: { ...settings.edition, translation: translated ? translation : null, shortened: translated } });
    await shop().put('books/word-list.json', { words: [{ say: 'ನರ್ಸ್', not: 'ದಾದಿ', en: 'nurse' }] });
    await shop().put('work/life/source/life.txt', text);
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
    await shop().put(`${work}/answer.txt`, asAnswer(change(goodScript((await material(work)).input, given))));
    return shop().run(`load-draft life 1${options}`);
  }
  const script = () => shop().json(`${EPISODE}/script.json`);
  const review = () => reviewPage(shop(), 'script life 1', 'script/life/1');

  return { answers, planned, drafted, settlePlan, material, draft, script, review };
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
