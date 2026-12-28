import { beforeEach, describe, expect, test } from 'vitest';
import { madeFor, saveMade } from '../../pipeline/made-for-lines.js';
import { openScript } from '../../pipeline/script.js';
import { passagesOf } from '../../pipeline/sources.js';
import { steps } from '../../pipeline/steps.js';
import { published } from '../../shared/published.js';
import { asAnswer, goodScript } from '../invented-books/long-life-script.js';
import { longLife, modelReplies, usualReplies } from '../invented-books/long-life.js';
import { reviewPage, workshop } from './workshop.js';

/** @typedef {import('./workshop.js').ReviewPage} ReviewPage */
/** @typedef {import('../invented-books/long-life-script.js').AnswerLine} AnswerLine */
/** @type {import('./workshop.js').Workshop} */
let shop;
beforeEach(async () => {
  shop = await workshop();
});

const EPISODE = 'work/life/unconfirmed/episodes/1';
const WORK = 'work/life/claude/draft/1';
const note = { text: { kn: 'ಮನೆಯೊಳಗಿನ ಹಿಂಸೆ', en: 'Violence at home' }, subjects: ['domestic-violence'] };
const words = { kn: 'ಹೊಳೆಯ ಹುಡುಗಿ', en: 'The girl by the river' };
const translation = { translator: { kn: 'ವನಮಾಲಾ ಕಡಲೂರು', en: 'Vanamala Kadaluru' }, from: { kn: 'ಇಂಗ್ಲಿಷ್', en: 'English' } };

/** What the model says, in every test. @param {{ marked?: boolean }} [given] */
function answers({ marked = false } = {}) {
  shop.sarvam.reply('chat', modelReplies({ part: (scans) => [...usualReplies.part(scans), ...(marked && scans.includes(14) ? ['CONTENT | 14.2-14.3 | domestic-violence | He beats her'] : [])] }), { always: true });
}

/**
 * A book whose first episode has an approved plan and its sentences in English.
 * @param {{ marked?: boolean, translated?: boolean, moments?: string[], excuse?: import('../../shared/published.js').Both | null }} [given]
 */
async function planned(given = {}) {
  answers(given);
  await shop.startFrom(`planned ${JSON.stringify(given)}`, () => makePlanned(given));
}

/** The same book, with a script that has nothing wrong with it. */
async function drafted() {
  answers();
  await shop.startFrom('drafted', async () => {
    await planned();
    expect(await draft()).toMatchObject({ code: 0 });
  });
}

/** @param {NonNullable<Parameters<typeof planned>[0]>} given */
async function makePlanned({ marked = false, translated = false, moments = ['26.4'], excuse = null }) {
  const { settings, text } = longLife(45);
  await shop.put('books/life/settings.json', { ...settings, edition: { ...settings.edition, translation: translated ? translation : null, shortened: translated } });
  await shop.put('books/word-list.json', { words: [{ say: 'ನರ್ಸ್', not: 'ದಾದಿ', en: 'nurse' }] });
  await shop.put('work/life/source/life.txt', text);
  await shop.run('read life');
  await shop.run('check-pages life', { answers: ['yes'] });
  await shop.run('map life --yes');
  const list = await reviewPage(shop, 'review', 'choose/life');
  for (const sentence of moments) await list.save('moment', { sentence, episode: null });
  for (const { episode } of (await list.look()).data.choices.episodes) {
    await list.save('core', { episode, core: { what: episode === 1 ? 'She takes the oar' : 'She lights the lamp', before: 'She obeys', after: 'She decides', question: 'Will she cross?' } });
    await list.save('content', { episode, note: marked && episode === 1 ? note : null });
  }
  await list.save('hook', { hook: words });
  if (marked) await list.save('content-note', { text: note.text });
  await list.save('excuse', { excuse });
  await approve(list, 'episode-list');
  await shop.run('plan life 1 --yes', { stop: AbortSignal.abort(), port: 0 });
  await settlePlan();
  const { code, said } = await shop.run('translate life 1 --yes');
  expect({ code, said }).toMatchObject({ code: 0 });
}

/** @param {ReviewPage} page @param {string} what */
const approve = async (page, what) => page.save('approve', { what, print: (await page.look()).approvals[what].print });

/** Accepts what the plan points out, and approves it. */
async function settlePlan() {
  const page = await reviewPage(shop, 'review', 'plan/life/1');
  for (const { key, accepted } of (await page.look()).data.notices) if (key && !accepted) await page.save('accept', { key, accepted: true });
  await page.save('titles', { title: words, acts: [words, words, words, words] });
  expect((await approve(page, 'plan')).approvals.plan.state).toBe('approved');
  return page;
}

/** What Claude is given. @param {string} [work] */
const material = async (work = WORK) => ({ input: await shop.text(`${work}/input.txt`), instructions: await shop.text(`${work}/instructions.md`) });

/** Prepares, answers and loads. @param {{ change?: (lines: AnswerLine[]) => AnswerLine[], options?: string, work?: string, given?: Parameters<typeof goodScript>[1] }} [how] */
async function draft({ change = (l) => l, options = '', work = WORK, given } = {}) {
  const prepared = await shop.run(`prepare-draft life 1${options}`);
  expect(prepared).toMatchObject({ code: 0 });
  await shop.put(`${work}/answer.txt`, asAnswer(change(goodScript((await material(work)).input, given))));
  return shop.run(`load-draft life 1${options}`);
}
const script = () => shop.json(`${EPISODE}/script.json`);
const review = () => reviewPage(shop, 'script life 1', 'script/life/1');

/** The lines of a part, by its label. @param {any} data @param {string} label */
const linesOf = (data, label) => data.parts.find((/** @type {any} */ p) => p.label === label).lines;
/** What was found about a line. @param {any} data @param {string} line @param {string} [level] */
const found = (data, line, level) => data.notices.filter((/** @type {any} */ n) => n.line === line && (!level || n.level === level)).map((/** @type {any} */ n) => n.text);
/** @param {any} data @param {number} n */
const act = (data, n) => `act:${data.acts[n - 1].id}`;
/** @param {any} line @param {object} [now] */
const edited = ({ id, kn, type, sentences, job }, now) => ({ line: id, kn, type, sentences, job, ...now });
/** Replaces one line of a part, or adds after its last book line. @param {string} part @param {number} at @param {Partial<AnswerLine>} now */
const swap = (part, at, now) => (/** @type {AnswerLine[]} */ lines) => {
  const start = lines.findIndex((l) => l.part === part);
  return lines.map((l, i) => (i === start + at ? { ...l, ...now } : l));
};
/** Several changes, one after another. @param {((lines: AnswerLine[]) => AnswerLine[])[]} changes */
const all = (...changes) => (/** @type {AnswerLine[]} */ lines) => changes.reduce((now, change) => change(now), lines);

describe('preparing the material', () => {
  test('waits for an approved plan and its English', async () => {
    await planned();
    const page = await reviewPage(shop, 'review', 'plan/life/1');
    const { data } = await page.look();
    await page.save('drop', { scene: data.plan.acts[0].scenes[0].id });
    expect(await shop.run('prepare-draft life 1')).toMatchObject({ code: 1, said: expect.stringContaining("prepare-draft can't start: plan is waiting") });
    await page.save('sentences', { sentences: ['9.1'], to: data.plan.acts[0].scenes[1].id });
    await settlePlan();
    expect(await shop.run('prepare-draft life 1')).toMatchObject({ code: 1, said: expect.stringContaining("prepare-draft can't start: translate is to do") });
  });

  test('holds the plan, the numbered sentences, who Ajji is, how she sounds, the line rules and the word list', async () => {
    await planned();
    const { code, said } = await shop.run('prepare-draft life 1');
    expect({ code, said }).toMatchObject({ code: 0, said: expect.stringContaining('It covers opening, 1.1, 1.2') });
    const { input, instructions } = await material();
    for (const part of ['Will she cross?', 'She obeys', '=== PART opening', '=== PART 1.1', '=== PART 4.4', '=== PART closing', '=== PART ending', 'Where: by the lamp', 'She talks with the old neighbour (8.1)', 'This scene ends act 3']) expect(input).toContain(part);
    // Every sentence of the plan, in the book's own words, and only once.
    expect(input.match(/^\d+\.\d+ \| /gm)).toHaveLength(132);
    const [record] = (await shop.pages('work/life/unconfirmed/pages')).filter((r) => r.scan === 8);
    expect(input).toContain(`8.2 | ${record.paragraphs[0].sentences[1].kn}`);
    for (const part of ['node pipeline load-draft life 1', 'ಕಾವೇರಿ', 'Nanjangud', 'ಬಾ ಮಗು, ಕೂತ್ಕೋ. ಕಾಫಿ ಆಯ್ತಾ?', 'BOOK | part |', 'IMAGINED | part |', 'about 20%', '| ನರ್ಸ್ | ದಾದಿ | nurse |', 'STOPS | ending |']) expect(instructions).toContain(part);
    // Only what this episode needs.
    for (const part of ['TRANSLATED |', 'HEAVY |', 'marked for adult content']) expect(instructions).not.toContain(part);
    expect((await shop.run('status life')).said).toMatch(/load-draft 1 +to do: Claude Code must first write/);
  });

  test('a translated book, a marked episode, the next episode and her excuse each bring their own rules', async () => {
    await planned({ marked: true, translated: true, moments: ['26.4', '39.4'], excuse: { kn: 'ನನ್ನ ಕಥೆ ಯಾರಿಗೆ ಬೇಕು?', en: 'Who wants my story?' } });
    await shop.run('prepare-draft life 1');
    const { input, instructions } = await material();
    for (const part of ['TRANSLATED | opening', 'ವನಮಾಲಾ ಕಡಲೂರು', 'shortened it', 'HEAVY | opening', 'never the method of a suicide', 'questions never ask about suffering', 'a teaser of 2 to 4 lines', 'Who wants my story?', 'This is episode 1 of 2']) expect(instructions).toContain(part);
    expect(instructions).not.toContain('STOPS |');
    expect(input).toContain('NEVER to be revealed or hinted at: She lights the lamp');
    // The scene the life map names, and no other.
    expect(input.split('=== PART ').filter((p) => p.includes('ADULT CONTENT')).map((p) => p.split('\n')[0])).toEqual(['2.1']);
  });

  test('says where the book leaves the order unclear', async () => {
    await planned();
    const map = await shop.json('work/life/unconfirmed/life-map.json');
    map.timeline.find((/** @type {any} */ e) => e.pages[0] === 26).orderUnclear = true;
    await shop.put('work/life/unconfirmed/life-map.json', map);
    await settlePlan();
    await shop.run('prepare-draft life 1');
    expect((await material()).input.split('=== PART ').filter((p) => p.includes('ORDER UNCLEAR')).map((p) => p.split('\n')[0])).toEqual(['2.2']);
  });
});

describe('loading a draft', () => {
  test('gives every line a permanent ID in the scenes of the plan, and keeps the draft as it was written', async () => {
    await planned();
    const { code, said } = await draft();
    expect({ code, said }).toMatchObject({ code: 0, said: expect.stringContaining('Loaded the whole script, as draft 1') });
    const { data } = await (await review()).look();
    const plan = await shop.json(`${EPISODE}/plan.json`);
    expect(data.parts.map((/** @type {any} */ p) => p.key)).toEqual(['opening', ...plan.acts.flatMap((/** @type {any} */ a) => a.scenes.map((/** @type {any} */ s) => s.id)), 'closing', 'ending']);
    const lines = data.parts.flatMap((/** @type {any} */ p) => p.lines);
    expect(new Set(lines.map((/** @type {any} */ l) => l.id)).size).toBe(lines.length);
    for (const { id } of lines) expect(id).toMatch(/^[a-z0-9]{12}$/);
    expect(linesOf(data, '3.4').at(-1)).toMatchObject({ type: 'book', job: 'moment', sentences: ['26.4'], kn: 'ಅವಳೇ ಹುಟ್ಟು ಹಿಡೀತಾಳೆ.' });
    expect(linesOf(data, '1.4').at(-1)).toMatchObject({ type: 'aside', job: 'act-1' });

    const kept = await shop.json(`${EPISODE}/drafts/1.json`);
    expect(kept).toMatchObject({ refused: null, answer: expect.stringContaining('MOMENT | 3.4 | 26.4 |') });
    expect(kept.lines.opening).toEqual((await script()).parts.opening.lines);
    expect(await shop.json(`${EPISODE}/script-changes.json`)).toEqual([expect.objectContaining({ what: 'draft', by: 'claude', draft: 1 })]);
    expect((await shop.run('load-draft life 1')).said).toContain('Nothing is waiting');
  });

  test('an answer that breaks a rule is refused as a whole, with every fault, and is kept too', async () => {
    await planned();
    const { code, said } = await draft({
      change: (lines) => [
        ...all(swap('1.1', 0, { ids: '9.9' }), swap('1.1', 1, { ids: '10.1' }), swap('1.2', 0, { kn: 'ಅವಳು nurse ಆಗ್ತಾಳೆ.' }), swap('1.2', 1, { kn: '' }))(lines).filter((l) => l.kind !== 'QUESTION' || l.part !== '1.4'),
        { kind: 'SONG', part: '2.1', kn: 'ಹಾಡು.' },
        { kind: 'ASIDE', part: '9.9', kn: 'ಎಲ್ಲಿ?' },
        { kind: 'QUESTION', part: '2.2', kn: 'ಹೌದಾ?' },
      ],
    });
    expect(code).toBe(1);
    for (const fault of ['cites 9.9, which was not given', 'cites 10.1, which was not given', '"nurse" is not in Kannada letters', 'the line is blank', 'does not start with BOOK', '"9.9" is not a part to write', '2.2 has no QUESTION line', "1.4: Act 1 must end with one of Ajji's questions"]) expect(said).toContain(fault);
    expect(await shop.files(EPISODE)).not.toContain(`${EPISODE}/script.json`);
    expect(await shop.json(`${EPISODE}/drafts/1.json`)).toMatchObject({ lines: null, refused: expect.stringContaining('nurse'), answer: expect.stringContaining('nurse') });
    // The same answer again is no new draft, and the corrected one is.
    await shop.run('load-draft life 1');
    expect((await draft()).said).toContain('as draft 2');
  });

  test('nothing is loaded when the words it cites are no longer on their page', async () => {
    await planned();
    await shop.run('prepare-draft life 1');
    await shop.put(`${WORK}/answer.txt`, asAnswer(goodScript((await material()).input)));
    const page = 'work/life/unconfirmed/pages/0010.json';
    const record = await shop.json(page);
    record.paragraphs[0].sentences[1].kn = 'ಈ ಮಾತನ್ನು ಒಬ್ಬರು ತಿದ್ದಿದ್ದಾರೆ.';
    await shop.put(page, record);
    expect(await shop.run('load-draft life 1')).toMatchObject({ code: 1, said: expect.stringContaining("load-draft can't start: plan is out of date") });
    // Planning again and approving that does not make the answer true to the new words.
    await shop.run('plan life 1 --yes --replace', { stop: AbortSignal.abort(), port: 0 });
    await settlePlan();
    expect(await shop.run('translate life 1 --yes')).toMatchObject({ code: 0 });
    const { code, said } = await shop.run('load-draft life 1');
    expect({ code, said }).toMatchObject({ code: 1, said: expect.stringContaining('has not been prepared, or has changed since') });
    expect(await shop.files(EPISODE)).not.toContain(`${EPISODE}/script.json`);
    await shop.run('prepare-draft life 1');
    expect((await material()).input).toContain('10.2 | ಈ ಮಾತನ್ನು ಒಬ್ಬರು ತಿದ್ದಿದ್ದಾರೆ.');
  });

  test('the moment must cite its own sentence, and each part must hold what the episode needs', async () => {
    await planned({ marked: true, translated: true });
    const { said } = await draft({ given: { moment: '26.3' }, change: (lines) => lines.filter((l) => l.kind !== 'STOPS') });
    for (const fault of ['The moment must cite its own sentence, 26.4, on page 36', 'opening: The opening must say aloud that the book is a translation', 'opening: The opening must say in one sentence that this part is heavy', 'ending: The farewell must say that the book stops here']) expect(said).toContain(fault);
    const special = [{ kind: 'TRANSLATED', part: 'opening', kn: 'ಇದು ಇಂಗ್ಲಿಷಿಂದ ಬಂದ ಪುಸ್ತಕ.' }, { kind: 'HEAVY', part: 'opening', kn: 'ಇವತ್ತಿನ ಕಥೆ ಸ್ವಲ್ಪ ಭಾರ.' }];
    expect(await draft({ given: { special } })).toMatchObject({ code: 0 });
  });

  test('an act has one dramatised line at most, and a scene with adult content none', async () => {
    await planned({ marked: true });
    const special = [{ kind: 'HEAVY', part: 'opening', kn: 'ಇವತ್ತಿನ ಕಥೆ ಸ್ವಲ್ಪ ಭಾರ.' }];
    const imagined = { kind: 'IMAGINED', ids: undefined, kn: 'ನನಗನ್ಸುತ್ತೆ, ಆಗ ಗಾಳಿ ತಣ್ಣಗಿತ್ತೇನೋ.' };
    const two = await draft({ given: { special }, change: all(swap('1.1', 1, imagined), swap('1.3', 1, { ...imagined, kn: 'ಊಹೆ ಮಾಡ್ಕೋ, ಮಣ್ಣಿನ ವಾಸನೆ.' }), swap('2.1', 1, { ...imagined, kn: 'ನನಗನ್ಸುತ್ತೆ, ಮಳೆ ಬಂದಿತ್ತೇನೋ.' })) });
    expect(two).toMatchObject({ code: 1, said: expect.stringContaining('1.1: Act 1 has 2 dramatised lines, and may have one') });
    expect(two.said).toContain('2.1: A scene with adult content has no dramatised lines');
    expect(await draft({ given: { special }, change: swap('1.1', 1, imagined) })).toMatchObject({ code: 0 });
    const page = await review();
    const { data, approvals } = await page.look();
    expect(approvals[act(data, 1)].problems).toEqual([]);
    // A person knows better than the life map which scenes are meant.
    const scene = data.parts.find((/** @type {any} */ p) => p.label === '1.1');
    const now = await page.save('adult', { part: scene.key, isAdult: true });
    expect(now.approvals[act(data, 1)].problems).toEqual(['A scene with adult content has no dramatised lines.']);
  });

  test('asides fill about a fifth of the scenes at most', async () => {
    await planned();
    const talk = (/** @type {AnswerLine[]} */ lines) => lines.map((l, i) => (l.kind === 'BOOK' && /^\d/.test(l.part) && i % 3 === 0 ? { kind: 'ASIDE', part: l.part, kn: `${l.kn.replace('.', ',')} ಅಲ್ವಾ ಮಗು?` } : l));
    expect(await draft({ change: talk })).toMatchObject({ code: 1, said: expect.stringMatching(/Asides fill 3\d% of the scenes, and may fill about 20%/) });
    await draft();
    const page = await review();
    const { data } = await page.look();
    const long = `${'ಅಯ್ಯೋ ನೋಡು ಮಗು, ಹಾಗೇ ಹೇಳ್ತೀನಿ, '.repeat(12)}ಅಷ್ಟೇ.`;
    let now = await page.look();
    for (const line of linesOf(data, '1.1').slice(0, 5)) now = await page.save('edit', edited(line, { kn: long, type: 'aside', sentences: [] }));
    expect(now.approvals[act(data, 4)].problems).toEqual([expect.stringContaining('may fill about 20%')]);
  });
});

describe('what the program flags', () => {
  test('copied runs unless quoted, gendered address, a name before ಮಗು, and bookish words', async () => {
    await planned();
    const { said } = await draft({
      change: all(
        swap('1.1', 0, { kn: 'ಅವಳು ಬಹಳ ಹೊತ್ತು ಮಾತನಾಡಿದೆ ಅಂತಾಳೆ.' }),
        swap('1.1', 1, { kn: 'ಅಂದು ನಾವು ಮಾಡಿದ ಕೆಲಸವನ್ನು ಅಂತ ಹೇಳ್ತಾಳೆ.' }),
        swap('1.1', 2, { kn: 'ಅವಳು ಬರೀತಾಳೆ, “ಅಂದು ನಾವು ಮಾಡಿದ ಕೆಲಸವನ್ನು ಇದು”.' }),
        swap('1.1', 3, { kn: '“ಅಂದು ನಾವು ಮಾಡಿದ ಕೆಲಸವನ್ನು ಇದು.”' }),
        swap('1.2', 0, { kn: 'ಕೇಳು ಮಗಳೇ, ಅವಳು ಹೊರಟೇ ಬಿಟ್ಲು.' }),
        swap('1.2', 1, { kn: 'ರಂಗಜ್ಜ ಮಗು ಅಂತ ಕರೀತಾನೆ.' }),
        swap('1.2', 2, { kn: 'ಅಲ್ಲಿ ದಾದಿಯರು ಬರ್ತಾರೆ.' }),
        swap('1.2', 3, { kn: 'ಅವಳು ಕಾಲೇಜ್ ಬಸ್ ಹತ್ತಿ ಟೆನ್ಷನ್ ಮಾಡ್ಕೋತಾಳೆ.' }),
      ),
    });
    expect(said).toContain('4 of them are flagged for you');
    const page = await review();
    const { data, approvals } = await page.look();
    const [three, four, quoted, whole] = linesOf(data, '1.1');
    // Three words in a row are fine, four are not, and quotation marks count only with an introduction.
    expect([three, four, quoted, whole].map((l) => found(data, l.id, 'decide').length)).toEqual([0, 1, 0, 1]);
    expect(data.notices.find((/** @type {any} */ n) => n.line === four.id && n.key).words).toBe('ಅಂದು ನಾವು ಮಾಡಿದ ಕೆಲಸವನ್ನು');
    const [gendered, child, bookish, english] = linesOf(data, '1.2');
    expect(found(data, gendered.id)).toEqual(['Calls the listener a man or a woman.']);
    expect(found(data, child.id)).toEqual([expect.stringContaining('ರಂಗಜ್ಜ')]);
    expect(found(data, bookish.id, 'note')).toEqual(['The word list says ನರ್ಸ್.']);
    expect(found(data, english.id)).toEqual([]);

    // They wait for a person, who rewords the line or leaves it. Bookish words are only pointed out.
    expect(approvals[act(data, 1)].problems).toEqual(['Reword or accept 4 flagged lines.']);
    const key = data.notices.find((/** @type {any} */ n) => n.line === four.id && n.key).key;
    expect((await page.save('accept', { key, accepted: true })).approvals[act(data, 1)].problems).toEqual(['Reword or accept 3 flagged lines.']);
    let now = await page.save('edit', edited(gendered, { kn: 'ಕೇಳು ಮಗು, ಅವಳು ಹೊರಟೇ ಬಿಟ್ಲು.' }));
    expect(now.approvals[act(data, 1)].problems).toEqual(['Reword or accept 2 flagged lines.']);
    // Accepting covers these words only.
    now = await page.save('edit', edited(four, { kn: 'ಅಂದು ನಾವು ಮಾಡಿದ ಕೆಲಸವನ್ನು ನೋಡು.' }));
    expect(now.approvals[act(data, 1)].problems).toEqual(['Reword or accept 3 flagged lines.']);
    expect(await page.save('edit', edited(four, { kn: 'ಅವಳು school ಗೆ ಹೋದ್ಲು.' }))).toMatchObject({ status: 409, error: expect.stringContaining('"school" is not in Kannada letters') });
  });
});

describe('her father', () => {
  test('Ajji mentioning him waits for a person, and a book line about somebody\'s father does not', async () => {
    await planned();
    await draft({ change: all(swap('1.1', 0, { kn: 'ಅವಳು ಬರೀತಾಳೆ, “ನನ್ನ ಅಪ್ಪ ಊರಲ್ಲಿಲ್ಲ”.' }), swap('1.1', 1, { kind: 'ASIDE', ids: undefined, kn: 'ನಮ್ಮಪ್ಪನೂ ಹೀಗೇ ಇದ್ರು, ಮಗು.' })) });
    const page = await review();
    const { data, approvals } = await page.look();
    const [quote, aside] = linesOf(data, '1.1');
    expect(found(data, aside.id, 'decide')).toEqual(['Ajji never mentions her father.']);
    expect(found(data, quote.id, 'decide')).toEqual([]);
    expect(approvals[act(data, 1)].problems).toEqual(['Reword or accept 1 flagged line.']);
    const now = await page.save('edit', edited(aside, { kn: 'ನಮ್ಮೂರಲ್ಲೂ ಹೀಗೇ ಇದ್ರು, ಮಗು.' }));
    expect(now.approvals[act(data, 1)].problems).toEqual([]);
  });
});

describe('drafting again', () => {
  test('one scene, with the lines around it, leaves every other line and ID alone', async () => {
    await drafted();
    const before = await script();
    const { data } = await (await review()).look();
    expect(await shop.run('prepare-draft life 1 --only 2.9')).toMatchObject({ code: 1, said: expect.stringContaining('There is no part "2.9"') });
    const { said } = await draft({ options: ' --only 2.3', work: 'work/life/claude/draft/2.3/1', given: { says: 'ಹುಡುಕ್ತಾಳೆ' } });
    expect(said).toContain('Loaded 2.3, as draft 2');
    const { input, instructions } = await material('work/life/claude/draft/2.3/1');
    expect(input.match(/^=== .*/gm)).toEqual(['=== PART 2.3']);
    expect(input).toContain(`ALREADY WRITTEN, just before: ${linesOf(data, '2.2').at(-1).kn}`);
    expect(instructions).toContain('node pipeline load-draft life 1 --only 2.3');
    const after = await script();
    const { key } = data.parts.find((/** @type {any} */ p) => p.label === '2.3');
    expect(after.parts[key].lines[0].kn).toContain('ಹುಡುಕ್ತಾಳೆ');
    expect({ ...after.parts, [key]: null }).toEqual({ ...before.parts, [key]: null });
    expect(await shop.files(`${EPISODE}/drafts`)).toHaveLength(2);
  });

  test('edits and approved acts survive a rerun, and --replace keeps the old script', async () => {
    await drafted();
    const page = await review();
    const { data } = await page.look();
    const [line] = linesOf(data, '2.3');
    await page.save('edit', edited(line, { kn: 'ಅವಳು ಅಲ್ಲೇ ನಿಂತ್ಕೋತಾಳೆ.' }));
    await approve(page, act(data, 1));
    const before = await script();
    for (const options of ['', ' --only 2.3', ' --only 1.2']) {
      const { code, said } = await shop.run(`prepare-draft life 1${options}`);
      expect({ code, said }).toMatchObject({ code: 0, said: expect.stringContaining('Nothing needs drafting') });
      await shop.run(`load-draft life 1${options}`);
    }
    expect((await shop.run('prepare-draft life 1 --only 1.2')).said).toContain('Kept 1.2, because a person has edited or approved lines there');
    expect(await script()).toEqual(before);

    const { said } = await draft({ options: ' --replace', given: { says: 'ಹುಡುಕ್ತಾಳೆ' } });
    expect(said).toContain('The old script is in');
    const after = await script();
    // What it says in the same words as before keeps its ID.
    expect(after.parts.closing.lines[0].id).toBe(before.parts.closing.lines[0].id);
    expect((await page.look()).approvals[act(data, 1)].state).toBe('changed');
    const [old] = (await shop.files('work/life/replaced')).filter((f) => f.endsWith('script.json'));
    expect(await shop.json(old)).toEqual(before);
  });

  test('when the plan changes, only the scenes it changed are out of date', async () => {
    await drafted();
    const before = await script();
    const plan = await reviewPage(shop, 'review', 'plan/life/1');
    const { data } = await plan.look();
    const [first, second, third] = data.plan.acts[0].scenes;
    const page = await review();
    await page.save('edit', edited(before.parts[second.id].lines[0], { kn: 'ಅವಳು ಅಲ್ಲೇ ನಿಂತ್ಕೋತಾಳೆ.' }));
    await plan.save('sentences', { sentences: [first.sentences.at(-1)], to: null });
    await plan.save('sentences', { sentences: [second.sentences.at(-1)], to: null });
    await plan.save('move', { scene: third.id, act: 2, at: 0 });
    expect(await page.look()).toMatchObject({ status: 409, error: expect.stringContaining('The plan of episode 1 is not approved') });
    await settlePlan();
    expect((await shop.run('status life')).said).toMatch(/load-draft 1 +out of date: the plan has changed for 1\.1/);

    const { said } = await shop.run('prepare-draft life 1');
    expect(said).toContain('It covers 1.1.');
    expect(said).toContain('Kept 1.2');
    const now = await page.look();
    // The scene that moved took its lines along.
    expect(linesOf(now.data, '2.1')).toMatchObject(before.parts[third.id].lines);
    expect(now.approvals[act(now.data, 1)].problems).toEqual([expect.stringContaining('The plan has changed since these were written: 1.1, 1.2')]);
    expect((await page.save('keep', { part: second.id })).approvals[act(now.data, 1)].problems).toEqual([expect.stringContaining('were written: 1.1. Draft')]);
  });
});

describe('reviewing', () => {
  /** @type {ReviewPage} */
  let page;
  /** @type {any} */
  let data;
  beforeEach(async () => {
    await drafted();
    page = await review();
    data = (await page.look()).data;
  });

  test('acts are approved one at a time, and an edit cancels the approval of that line only', async () => {
    expect((await shop.run('status life')).said).toMatch(/script 1 +waiting for a person: approve acts 1, 2, 3, 4/);
    let now = await approve(page, act(data, 1));
    now = await approve(page, act(data, 2));
    expect([1, 2, 3, 4].map((n) => now.approvals[act(data, n)].state)).toEqual(['approved', 'approved', 'none', 'none']);
    const line = linesOf(data, '1.2')[1];
    now = await page.save('edit', edited(line, { kn: 'ಅವಳು ಅಲ್ಲೇ ನಿಂತ್ಕೋತಾಳೆ.' }));
    const states = () => now.data.parts.filter((/** @type {any} */ p) => p.act <= 2).flatMap((/** @type {any} */ p) => p.lines.filter((/** @type {any} */ l) => l.state !== 'approved').map((/** @type {any} */ l) => [l.id, l.state]));
    expect(states()).toEqual([[line.id, 'changed']]);
    expect([1, 2].map((n) => now.approvals[act(data, n)].state)).toEqual(['changed', 'approved']);
    now = await approve(page, act(data, 1));
    expect([states(), now.approvals[act(data, 1)].state]).toEqual([[], 'approved']);
    // The same words from another sentence are another claim.
    now = await page.save('edit', edited({ ...line, kn: 'ಅವಳು ಅಲ್ಲೇ ನಿಂತ್ಕೋತಾಳೆ.' }, { sentences: [linesOf(data, '1.2')[2].sentences[0]] }));
    expect(states()).toEqual([[line.id, 'changed']]);
    expect(now.data.edits).toMatchObject({ reworded: 1 });
  });

  test("an edit marks that line's score, caption, tag and recording out of date", async () => {
    /** @typedef {import('../../pipeline/made-for-lines.js').Kind} Kind */
    const kinds = /** @type {Kind[]} */ (['score', 'caption', 'tag', 'recording']);
    // Steps like those of the next tickets.
    const make = () =>
      shop.run('make life 1', {
        steps: [...steps, { name: 'make', summary: '', needs: [], forEpisode: true, options: {}, status: () => ({ state: 'to do' }), run: async ({ print }, book) => {
          const open = /** @type {import('../../pipeline/script.js').OpenScript} */ (await openScript(book, 1));
          for (const kind of kinds) await saveMade(book, 1, open, kind, new Map(open.parts.flatMap((p) => p.lines).map((l) => [l.id, kind])));
          print(String((await madeFor(book, 1, open, 'caption')).ready.size));
        } }],
      });
    expect((await make()).said).toBe(String(data.edits.lines));
    const [first, second] = linesOf(data, '1.2');
    await page.save('edit', edited(first, { kn: 'ಅವಳು ಅಲ್ಲೇ ನಿಂತ್ಕೋತಾಳೆ.' }));
    const now = await page.save('edit', edited(second, { sentences: linesOf(data, '1.2')[2].sentences }));
    const outdated = now.data.parts.flatMap((/** @type {any} */ p) => p.lines.filter((/** @type {any} */ l) => l.outdated.length).map((/** @type {any} */ l) => [l.id, l.outdated]));
    // Another passage changes what is claimed, and nothing that is heard.
    expect(outdated).toEqual([[first.id, kinds], [second.id, ['score']]]);
  });

  test('a person adds, moves and deletes lines and changes their type, and the record says who did what', async () => {
    const [one, two] = linesOf(data, '1.2');
    let now = await page.save('add', { part: data.parts[2].key, after: one.id, kn: 'ಆಹಾ, ನೋಡು!', type: 'aside', sentences: [], job: null });
    const added = linesOf(now.data, '1.2')[1];
    expect(linesOf(now.data, '1.2').map((/** @type {any} */ l) => l.id).slice(0, 3)).toEqual([one.id, added.id, two.id]);
    // Past the end of its scene, it goes to the one before.
    await page.save('move', { line: added.id, by: -1 });
    now = await page.save('move', { line: added.id, by: -1 });
    expect(linesOf(now.data, '1.1').at(-1).id).toBe(added.id);
    now = await page.save('edit', edited(two, { type: 'aside' }));
    expect(linesOf(now.data, '1.2')[1]).toMatchObject({ id: two.id, type: 'aside', sentences: [] });
    now = await page.save('remove', { line: one.id });
    expect(now.data.edits).toMatchObject({ reworded: 0, added: 1, removed: 1 });
    expect(await page.save('edit', edited(one))).toMatchObject({ status: 409, error: expect.stringContaining('no longer in the script') });
    expect(await page.save('edit', edited(two, { type: 'book', sentences: [] }))).toMatchObject({ status: 409, error: expect.stringContaining('must cite at least one') });
    expect(await page.save('edit', edited(two, { type: 'book', sentences: ['1.1'] }))).toMatchObject({ status: 409, error: expect.stringContaining('does not have 1.1') });
    expect(await page.save('move', { line: linesOf(data, '4.1')[0].id, by: -1 })).toMatchObject({ status: 409, error: expect.stringContaining('end of its act') });

    const changes = await shop.json(`${EPISODE}/script-changes.json`);
    expect(changes.map((/** @type {any} */ c) => [c.by, c.line ?? null, c.was?.type ?? null, c.now?.type ?? null])).toEqual([
      ['claude', null, null, null],
      ['person', added.id, null, 'aside'],
      ['person', added.id, 'aside', 'aside'],
      ['person', added.id, 'aside', 'aside'],
      ['person', two.id, 'book', 'aside'],
      ['person', one.id, 'book', null],
    ]);
  });

  test('deleting a line leaves the approval of every other line, and the record keeps its words', async () => {
    await approve(page, act(data, 1));
    const [, line] = linesOf(data, '1.2');
    const now = await page.save('remove', { line: line.id });
    expect(linesOf(now.data, '1.2').map((/** @type {any} */ l) => l.id)).toEqual(linesOf(data, '1.2').filter((/** @type {any} */ l) => l !== line).map((/** @type {any} */ l) => l.id));
    expect(now.data.parts.filter((/** @type {any} */ p) => p.act === 1).flatMap((/** @type {any} */ p) => p.lines).every((/** @type {any} */ l) => l.state === 'approved')).toBe(true);
    // The act is another one without it, so it is approved again.
    expect(now.approvals[act(data, 1)]).toMatchObject({ state: 'changed', problems: [] });
    expect((await approve(page, act(data, 1))).approvals[act(data, 1)].state).toBe('approved');
    expect((await shop.json(`${EPISODE}/script-changes.json`)).at(-1)).toMatchObject({ by: 'person', line: line.id, was: { kn: line.kn }, now: null });
    expect(await page.save('remove', { line: line.id })).toMatchObject({ status: 409 });
  });

  test('a reworded word is offered for the word list, unless the program had flagged it', async () => {
    const [plain, flagged] = linesOf(data, '1.1');
    const correction = async (/** @type {any} */ line, /** @type {string} */ kn) => linesOf((await page.save('edit', edited(line, { kn }))).data, '1.1').find((/** @type {any} */ l) => l.id === line.id).correction;
    expect(plain.correction).toBeNull();
    expect(await correction(plain, 'ಅವಳು ಗಣಿತ ಕಲೀತಾಳೆ.')).toBeNull();
    expect(await correction(plain, 'ಅವಳು ಮ್ಯಾಥ್ಸ್ ಕಲೀತಾಳೆ.')).toEqual({ not: 'ಗಣಿತ', say: 'ಮ್ಯಾಥ್ಸ್' });
    // Never one that is in the list already.
    await page.save('word', { say: 'ಮ್ಯಾಥ್ಸ್', not: 'ಗಣಿತ', en: 'maths' });
    expect(linesOf((await page.look()).data, '1.1')[0].correction).toBeNull();

    await correction(flagged, 'ಕೇಳು ಮಗಳೇ, ಅವಳು ಬಂದ್ಲು.');
    expect(await correction(flagged, 'ಕೇಳು ಮಗು, ಅವಳು ಬಂದ್ಲು.')).toBeNull();
    expect((await shop.json(`${EPISODE}/script-changes.json`)).at(-1).flagged).toEqual(['ಮಗಳೇ']);
  });

  test('an act that lost something it needs can not be approved', async () => {
    let now = await page.save('remove', { line: linesOf(data, '1.4').at(-1).id });
    expect(now.approvals[act(data, 1)].problems).toEqual(["Act 1 must end with one of Ajji's questions."]);
    expect(await approve(page, act(data, 1))).toMatchObject({ status: 409 });
    // A line of hers can take its place.
    now = await page.save('add', { part: data.parts[4].key, after: linesOf(now.data, '1.4').at(-1).id, kn: 'ನೀನೇ ಹೇಳು, ಹೋಗ್ತಾಳಾ?', type: 'aside', sentences: [], job: 'act-1' });
    expect(now.approvals[act(data, 1)].problems).toEqual([]);
    now = await page.save('move', { line: linesOf(data, '3.4').at(-1).id, by: -1 });
    expect(now.approvals[act(data, 3)].problems).toContain('Act 3 must end with the moment.');
  });

  test('a correction goes into the word list, which is given to Claude and checked at once', async () => {
    const [line] = linesOf(data, '1.1');
    await page.save('edit', edited(line, { kn: 'ಅವಳು ಗಣಿತ ಕಲೀತಾಳೆ.' }));
    expect(await page.save('word', { say: 'ಮ್ಯಾಥ್ಸ್', not: 'ganita', en: 'maths' })).toMatchObject({ status: 400 });
    const now = await page.save('word', { say: 'ಮ್ಯಾಥ್ಸ್', not: 'ಗಣಿತ', en: 'maths' });
    expect(found(now.data, line.id)).toContain('The word list says ಮ್ಯಾಥ್ಸ್.');
    expect(await shop.json('books/word-list.json')).toEqual({ words: [{ say: 'ನರ್ಸ್', not: 'ದಾದಿ', en: 'nurse' }, { say: 'ಮ್ಯಾಥ್ಸ್', not: 'ಗಣಿತ', en: 'maths' }] });
    await shop.run('prepare-draft life 1 --only 4.1');
    expect((await material('work/life/claude/draft/4.1/1')).instructions).toContain('| ಮ್ಯಾಥ್ಸ್ | ಗಣಿತ | maths |');
  });

  test('records how long the review took and how many lines were reworded', async () => {
    await page.save('time', { act: data.acts[0].id, seconds: 60 });
    await page.save('time', { act: data.acts[0].id, seconds: 40 });
    let now = await page.save('time', { act: data.acts[1].id, seconds: 30 });
    expect(now.data.time).toEqual({ byAct: { [data.acts[0].id]: 100, [data.acts[1].id]: 30 }, total: 130 });
    // Hours at once are no reading.
    expect(await page.save('time', { act: data.acts[0].id, seconds: 30_000 })).toMatchObject({ status: 400 });
    const [one, two] = linesOf(data, '2.2');
    await page.save('edit', edited(one, { kn: 'ಅವಳು ಅಲ್ಲೇ ನಿಂತ್ಕೋತಾಳೆ.' }));
    await page.save('edit', edited(two, { kn: 'ಆಮೇಲೆ ಕೂತ್ಕೋತಾಳೆ.' }));
    now = await page.save('edit', edited(two));
    expect(now.data.edits).toMatchObject({ reworded: 1, added: 0, removed: 0 });
    for (const n of [1, 2, 3, 4]) expect((await approve(page, act(data, n))).approvals[act(data, n)].state).toBe('approved');
    expect((await shop.run('status life')).said).toMatch(/script 1 +done: \d+ lines, 1 reworded, reviewed in 2 minutes/);
  });

  test('an approved script holds all that a published episode needs of it', async () => {
    const plan = await shop.json(`${EPISODE}/plan.json`);
    /** @type {string[]} */
    let printed = [];
    await shop.run('show life 1', {
      print: (line) => void printed.push(line),
      steps: [...steps, { name: 'show', summary: '', needs: [], forEpisode: true, options: {}, status: () => ({ state: 'to do' }), run: async ({ print }, book) => {
        const { cite } = await passagesOf(book);
        print(JSON.stringify(Object.fromEntries(data.parts.flatMap((/** @type {any} */ p) => p.lines).flatMap((/** @type {any} */ l) => l.sentences.map((/** @type {string} */ id) => [id, cite(id)])))));
      } }],
    });
    const passages = JSON.parse(printed.join('\n'));
    /** @param {any} part */
    const spoken = (part) =>
      part.lines.map((/** @type {any} */ { id, type, kn, sentences, job }) => ({
        id, type, kn, en: 'A caption',
        ...(type === 'book' ? { passages: sentences.map((/** @type {string} */ s) => passages[s]) } : {}),
        ...(['act-1', 'before-moment', 'closing'].includes(job) ? { question: job } : {}),
      }));
    const at = (/** @type {string} */ key) => spoken(data.parts.find((/** @type {any} */ p) => p.key === key));
    const acts = plan.acts.map((/** @type {any} */ a) => ({ id: a.id, title: a.title, scenes: a.scenes.map((/** @type {any} */ s) => ({ id: s.id, lines: at(s.id) })) }));
    const [opening, closing, ending] = ['opening', 'closing', 'ending'].map(at);
    /** @param {any[]} lines @param {string} file */
    const recording = (lines, file) => ({ file, seconds: lines.length, times: lines.map((l, i) => ({ line: l.id, start: i, end: i + 1 })) });
    const main = [...opening, ...acts.flatMap((/** @type {any} */ a) => a.scenes.flatMap((/** @type {any} */ s) => s.lines)), ...closing];
    const episode = {
      format: 1, book: 'life', episode: 1, title: plan.title, contentNote: null, opening, acts, closing,
      ending: { kind: 'farewell', lines: ending },
      momentLine: data.parts.flatMap((/** @type {any} */ p) => p.lines).find((/** @type {any} */ l) => l.job === 'moment').id,
      audio: { main: recording(main, 'public/life/1/main.mp3'), ending: recording(ending, 'public/life/1/ending.mp3') },
      readingPages: [35, 36].map((page) => ({ page, scan: page - 10, photo: null, paragraphs: [[{ kn: 'ಮಾತು.', en: 'Words.', used: false }]] })),
    };
    expect(published('episode', episode)).toEqual(episode);
  });
});
