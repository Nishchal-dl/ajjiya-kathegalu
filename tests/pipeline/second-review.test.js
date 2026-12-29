import { beforeEach, describe, expect, test } from 'vitest';
import { usualReplies } from '../invented-books/long-life.js';
import { act, approve, edited, EPISODE, linesOf, scripting } from './scripting.js';
import { reviewPage, workshop } from './workshop.js';

/** @type {import('./workshop.js').Workshop} */
let shop;
beforeEach(async () => {
  shop = await workshop();
});
const { firstReviewed, approveActs, secondReviewed, planned, review } = scripting(() => shop);

const PASSAGES = 'work/life/claude/passages/1';
const TAGS = 'work/life/claude/tags/1';
const second = () => reviewPage(shop, 'second-review life 1', 'second-review/life/1');
const status = async (/** @type {string} */ step) => new RegExp(`${step} 1 +(.*)`).exec((await shop.run('status life')).said)?.[1];
/** @param {any} data */
const allLines = (data) => data.parts.flatMap((/** @type {any} */ p) => p.lines);
/** @param {any} data @param {string} key */
const step = (data, key) => data.steps.find((/** @type {any} */ s) => s.key === key);

/** Prepares, answers and loads. Sentences it is not told about are the same. @param {Record<string, (kn: string) => string>} [differences] By sentence. */
async function compare(differences = {}) {
  expect(await shop.run('prepare-passages life 1')).toMatchObject({ code: 0 });
  const input = await shop.text(`${PASSAGES}/input.txt`);
  const given = [...input.matchAll(/^(\d+\.\d+) \| (.*)$/gm)].map(([, id, kn]) => ({ id, kn }));
  await shop.put(`${PASSAGES}/answer.txt`, given.map(({ id, kn }) => differences[id]?.(kn) ?? `SAME | ${id}`).join('\n'));
  return { input, given, loaded: await shop.run('load-passages life 1') };
}

describe('the passages against the pages', () => {
  test('Claude is given each cited sentence once, with the file of its page, and must answer for each', async () => {
    await firstReviewed({ pictures: true });
    const { input, given, loaded } = await compare();
    expect(loaded).toMatchObject({ code: 0, said: expect.stringContaining(`Of ${given.length} sentences, ${given.length} match the page`) });
    const { data } = await (await second()).look();
    expect(given.map((g) => g.id).sort()).toEqual(data.passages.map((/** @type {any} */ p) => p.id).sort());
    expect(new Set(given.map((g) => g.id)).size).toBe(given.length);
    expect(input).toContain(`=== PRINTED PAGE 36\nOriginal: ${shop.path('work/life/source/page-26.png')}\n`);
    expect(await shop.text(`${PASSAGES}/instructions.md`)).toContain('letter by letter');
    // Claude has only reported. A person still approves.
    expect(await status('second-review')).toContain(`waiting for a person: approve ${given.length} passages`);
  });

  test('an answer that leaves a sentence out, or changes nothing, is not loaded', async () => {
    await firstReviewed({ pictures: true });
    const { given, loaded } = await compare({ '26.4': (kn) => `SPELLING | 26.4 | ${kn} | One letter` });
    expect(loaded).toMatchObject({ code: 1, said: expect.stringContaining('it changes nothing') });
    expect(loaded.said).toContain('26.4 has no good answer');
    expect(await status('load-passages')).toMatch(/^to do/);
    expect(given.length).toBeGreaterThan(20);
  });

  test('a spelling corrected by a person changes the page, and takes back no approval', async () => {
    await firstReviewed({ pictures: true });
    const { given } = await compare({ '26.4': (kn) => `SPELLING | 26.4 | ${kn.replace('ಮಾತು', 'ಮಾತ್ತು')} | ತ is doubled on the page` });
    const page = await second();
    const { data } = await page.look();
    const moment = data.passages.find((/** @type {any} */ p) => p.id === '26.4');
    expect(moment).toMatchObject({ isDoubtful: true, comparison: { verdict: 'spelling' } });
    // The button for all of them leaves it out.
    let now = await approve(page, 'passages');
    expect(step(now.data, 'passages')).toMatchObject({ person: 1 });

    now = await page.save('correct', { sentence: '26.4', was: moment.kn, now: moment.comparison.kn, change: 'spelling' });
    expect(now).toMatchObject({ status: 200, data: { firstReview: { isComplete: true } } });
    expect(step(now.data, 'passages')).toMatchObject({ isDone: true });
    expect(await shop.text('work/life/unconfirmed/pages/0026.json')).toContain('ಮಾತ್ತು');
    expect(await shop.json('work/life/unconfirmed/page-corrections.json')).toMatchObject([{ sentence: '26.4', page: 36, was: moment.kn, now: moment.comparison.kn, change: 'spelling' }]);
    const said = (await shop.run('status life')).said;
    for (const name of ['read', 'map', 'check-pages', 'choose 1', 'plan 1', 'translate 1', 'load-draft 1', 'score 1', 'script 1', 'load-passages 1']) expect(said).toMatch(new RegExp(`${name} +done`));
    expect(given.length).toBeGreaterThan(20);
    // Reading again never writes over a person's correction.
    await shop.run('read life');
    expect(await shop.text('work/life/unconfirmed/pages/0026.json')).toContain('ಮಾತ್ತು');
  });

  test('a changed meaning sends the lines that cite it back to be checked, and no others', async () => {
    await firstReviewed({ pictures: true });
    await compare({ '26.4': (kn) => `MEANING | 26.4 | ${kn.replace('ನಾವು', 'ಅವರು')} | They did it, not we` });
    const page = await second();
    const moment = (await page.look()).data.passages.find((/** @type {any} */ p) => p.id === '26.4');
    const now = await page.save('correct', { sentence: '26.4', was: moment.kn, now: moment.comparison.kn, change: 'meaning' });
    expect(now.data.firstReview.isComplete).toBe(false);

    const read = await review();
    const { data, approvals } = await read.look();
    const back = allLines(data).filter((/** @type {any} */ l) => l.state !== 'approved');
    expect(back).toMatchObject([{ job: 'moment', sentences: ['26.4'] }]);
    expect([1, 2, 3, 4].map((n) => approvals[act(data, n)].state)).toEqual(['approved', 'approved', 'changed', 'approved']);
    expect(await status('plan')).toMatch(/^done/);
    expect(await shop.run('caption life 1 --yes')).toMatchObject({ code: 1, said: expect.stringContaining("caption can't start") });

    // Only that line is paid for again.
    const asked = shop.sarvam.requests('prism').length;
    expect(await shop.run('translate life 1 --yes')).toMatchObject({ code: 0 });
    expect(await shop.run('score life 1 --yes')).toMatchObject({ code: 0 });
    const states = shop.sarvam.requests('prism').slice(asked).map((r) => r.json.state);
    expect(new Set(states.map((s) => s.claim))).toEqual(new Set([back[0].kn]));
    expect(states[0].passages).toEqual([moment.comparison.kn]);
    await approveActs();
    expect(await status('script')).toMatch(/^done/);
    expect(step((await page.look()).data, 'passages').first).toBeNull();
  });

  test('a book without pictures says that there is nothing to compare, and a person confirms its text', async () => {
    await firstReviewed();
    expect((await shop.run('prepare-passages life 1')).said).toContain('nothing to compare: this book came as text, without pictures');
    expect(await status('load-passages')).toMatch(/^done/);
    const page = await second();
    expect(step((await page.look()).data, 'passages').person).toBeGreaterThan(20);
    expect(step((await approve(page, 'passages')).data, 'passages').isDone).toBe(true);
  });

  test('Claude is not sent to a file that is not there', async () => {
    await firstReviewed();
    const file = 'work/life/unconfirmed/pages/0026.json';
    await shop.put(file, { ...(await shop.json(file)), picture: { file: 'source/gone.png', pdfPage: null } });
    expect(await shop.run('prepare-passages life 1')).toMatchObject({ code: 1, said: expect.stringContaining('gone.png') });
  });
});

describe('the reading pages', () => {
  test('are approved page by page beside the original, and a corrected page only needs that page again', async () => {
    await firstReviewed({ pictures: true });
    const page = await second();
    const { data } = await page.look();
    expect(data.pages.length).toBeGreaterThan(1);
    const [first, next] = data.pages;
    const original = await fetch(`${page.address}/files/second-review/life/1/original/${first.scan}`);
    expect([original.status, original.headers.get('content-type')]).toEqual([200, 'image/png']);
    expect(Buffer.from(await original.arrayBuffer()).subarray(1, 4).toString()).toBe('PNG');

    let now = await approve(page, `page:${first.scan}`);
    expect(now.data.pages.map((/** @type {any} */ p) => p.isApproved).slice(0, 2)).toEqual([true, false]);
    const sentence = next.sentences.find((/** @type {any} */ s) => !s.isLeftOut && !data.passages.some((/** @type {any} */ p) => p.id === s.id));
    now = await page.save('correct', { sentence: sentence.id, was: sentence.kn, now: `${sentence.kn} ಹೌದು.`, change: 'meaning' });
    // No line cites it, so nothing goes back.
    expect(now.data.firstReview.isComplete).toBe(true);
    expect(now.data.pages[1].sentences.find((/** @type {any} */ s) => s.id === sentence.id).kn).toMatch(/ಹೌದು\.$/);
    expect(await page.save('correct', { sentence: sentence.id, was: sentence.kn, now: 'ಬೇರೆ', change: 'meaning' })).toMatchObject({ status: 409, error: expect.stringContaining('has changed since') });
    for (const p of data.pages) now = await approve(page, `page:${p.scan}`);
    expect(step(now.data, 'pages').isDone).toBe(true);
  });

  test("the page only gives out files that are the book's originals", async () => {
    await firstReviewed({ pictures: true });
    const page = await second();
    const status = async (/** @type {string} */ path) => (await fetch(`${page.address}/files/${path}`)).status;
    for (const path of ['second-review/life/1/original/999', 'second-review/life/1/original/..%2F..%2Fsettings.json', 'second-review/life/1/life.txt', 'script/life/1/original/26', 'second-review/other/1/original/26']) expect(await status(path)).toBe(404);
    const file = 'work/life/unconfirmed/pages/0026.json';
    await shop.put(file, { ...(await shop.json(file)), picture: { file: '../../books/life/settings.json', pdfPage: null } });
    expect(await status('second-review/life/1/original/26')).toBe(404);
  });
});

describe('captions', () => {
  test('are asked for with the whole scene, the kind of each line and what it was made from', async () => {
    await firstReviewed();
    expect(await shop.run('caption life 1 --yes')).toMatchObject({ code: 0 });
    const { data } = await (await second()).look();
    const lines = data.parts.find((/** @type {any} */ p) => p.label === '1.2').lines;
    const prompts = shop.sarvam.requests('chat').map((r) => r.json.messages[1].content).filter((p) => p.includes('CAPTION | number'));
    expect(prompts).toHaveLength(data.parts.length);
    const prompt = prompts.find((p) => p.includes(lines[0].kn) && p.includes('THE WHOLE SCENE') && p.includes(`(BOOK): ${lines[0].kn}`));
    for (const line of lines) expect(prompt).toMatch(new RegExp(`^Line \\d+ \\(BOOK\\): ${line.kn.replaceAll('.', '\\.')}$`, 'm'));
    expect(prompt).toMatch(/^ +from: This is what sentence \d+\.\d+ says$/m);
    expect(prompt).toContain('tells of Savantri Hallimane, and never speaks as her');
    expect(prompt).toContain('mostly mean "alone"');
    expect(await shop.run('caption life 1 --yes')).toMatchObject({ code: 0 });
    expect(shop.sarvam.requests('chat').filter((r) => r.json.messages[1].content.includes('CAPTION | number'))).toHaveLength(prompts.length);
  });

  test('that may add something are flagged, and are never approved with the rest', async () => {
    await firstReviewed();
    shop.sarvam.reply('prism', ({ json: { state } }) => ({ value: { added: state.line.includes(' 1.2 ') && state.line.includes(' 2 ಸಲ') ? 0.4 : 0.32, wrong: 0.49 } }), { always: true });
    expect((await shop.run('caption life 1 --yes')).said).toContain('1 may be wrong');
    const page = await second();
    let now = await page.look();
    const doubtful = allLines(now.data).filter((/** @type {any} */ l) => l.doubt);
    expect(doubtful).toMatchObject([{ doubt: 'added', isApproved: false }]);
    for (const a of now.data.acts) now = await approve(page, `captions:${a.id}`);
    expect(step(now.data, 'captions').person).toBe(1);

    now = await page.save('caption', { line: doubtful[0].id, en: 'She calls out' });
    expect(step(now.data, 'captions').isDone).toBe(true);
    expect(await page.save('caption', { line: doubtful[0].id, en: 'ಕೂಗು' })).toMatchObject({ status: 409 });
    // Her words changed, so the caption is written and approved again, for that line alone.
    const read = await review();
    const line = linesOf((await read.look()).data, '1.2')[0];
    await read.save('edit', edited(line, { kn: 'ಅವಳು ಅಲ್ಲೇ ನಿಂತ್ಕೋತಾಳೆ.' }));
    expect(allLines((await page.look()).data).filter((/** @type {any} */ l) => !l.caption).map((/** @type {any} */ l) => l.id)).toEqual([line.id]);
  });

  test('that make her speak as the woman are flagged, and the book is shown to the model with "she"', async () => {
    const { modelReplies } = await import('../invented-books/long-life.js');
    await firstReviewed();
    // The book's "I", which the real model took over.
    const file = `work/life/unconfirmed/english.json`;
    await shop.put(file, JSON.parse((await shop.text(file)).replaceAll('This is what sentence', "I'm sure my friend said “I saw it” in")));
    let isFirst = true;
    // Earlier replies would be used first.
    shop.sarvam.reset();
    shop.sarvam.reply('chat', modelReplies({
      captions: (lines) => {
        const usual = usualReplies.captions(lines);
        if (!isFirst || lines.length < 3) return usual;
        isFirst = false;
        const [one, two] = lines.map(([n]) => n);
        return [`CAPTION | ${one} | I took the oar`, `CAPTION | ${two} | She said "I will take my oar"`, ...usual.slice(2)];
      },
    }), { always: true });
    expect(await shop.run('caption life 1 --yes')).toMatchObject({ code: 0, said: expect.stringContaining('1 may be wrong') });
    const prompts = shop.sarvam.requests('chat').map((r) => r.json.messages[1].content).filter((p) => p.includes('CAPTION | number')).join('\n');
    expect(prompts).toContain('from: she is sure her friend said “I saw it” in');
    expect(prompts).not.toMatch(/from: I/);
    const doubtful = allLines((await (await second()).look()).data).filter((/** @type {any} */ l) => l.doubt);
    expect(doubtful).toMatchObject([{ doubt: 'speaker', type: 'book', caption: { en: 'I took the oar' } }]);
  });

  test.each([
    ['says "only" for "alone"', { en: 'I am the only one here' }, 'ನಾನು ಇಲ್ಲಿ ಒಬ್ಬಳೇ ಇರೋದು.', 'alone'],
    ['says "only" where she does', { en: 'She has only one wish' }, 'ಅವಳಿಗೆ ಒಂದೇ ಆಸೆ.', null],
    ['gets something wrong', { en: 'She leaves', wrong: 0.6 }, 'ಅವಳು ಬಿಡಲ್ಲ.', 'wrong'],
    ['was written by a person', { en: 'She leaves', wrong: 0.6, by: 'person' }, 'ಅವಳು ಬಿಡಲ್ಲ.', null],
  ])('one that %s', async (_, caption, kn, doubt) => {
    const { doubtIn } = await import('../../pipeline/second-review.js');
    expect(doubtIn(/** @type {any} */ ({ by: 'sarvam', added: 0.03, wrong: 0.03, ...caption }), { type: 'aside', kn })).toBe(doubt);
  });

  test('with an explanation in brackets are asked for again', async () => {
    await firstReviewed();
    const { modelReplies } = await import('../invented-books/long-life.js');
    let isFirst = true;
    // Earlier replies would be used first.
    shop.sarvam.reset();
    shop.sarvam.reply('chat', modelReplies({
      captions: (lines) => {
        const usual = usualReplies.captions(lines);
        if (!isFirst) return usual;
        isFirst = false;
        return usual.map((l) => `${l} (a well is a deep hole)`);
      },
    }), { always: true });
    expect(await shop.run('caption life 1 --yes')).toMatchObject({ code: 0 });
    expect(isFirst).toBe(false);
    expect(await shop.text(`${EPISODE}/captions.json`)).not.toContain('deep hole');
  });
});

describe('emotion tags', () => {
  /** @param {string[]} lines */
  async function suggest(...lines) {
    expect(await shop.run('prepare-tags life 1')).toMatchObject({ code: 0 });
    await shop.put(`${TAGS}/answer.txt`, lines.join('\n'));
    return shop.run('load-tags life 1');
  }

  test('are suggested on at most one line in five, and only those that the voice knows', async () => {
    await firstReviewed();
    const total = allLines((await (await second()).look()).data).length;
    const most = Math.floor(total / 5);
    const tags = (/** @type {number} */ n) => [...Array.from({ length: n }, (_, i) => `TAG | L${i + 1} | happy | She is proud`), `DONE | ${n}`];
    expect(await suggest(...tags(most + 1))).toMatchObject({ code: 1, said: expect.stringContaining(`at most ${most} may be`) });
    expect(await suggest('TAG | L1 | excited | She is proud', 'DONE | 1')).toMatchObject({ code: 1 });
    expect(await suggest('TAG | L1 | happy | She is proud')).toMatchObject({ code: 1, said: expect.stringContaining('one DONE line') });
    expect(await suggest(...tags(most))).toMatchObject({ code: 0, said: expect.stringContaining(`a tag for ${most} of ${total} lines`) });
  });

  test('are approved one by one, and a person cannot go over the limit either', async () => {
    await firstReviewed();
    const page = await second();
    const lines = allLines((await page.look()).data);
    const most = Math.floor(lines.length / 5);
    await suggest(...Array.from({ length: most }, (_, i) => `TAG | L${i + 1} | happy | She is proud`), `DONE | ${most}`);
    let now = await page.look();
    expect(step(now.data, 'tags').person).toBe(most);
    now = await approve(page, `tag:${lines[0].id}`);
    expect(step(now.data, 'tags').person).toBe(most - 1);
    expect(await page.save('tag', { line: lines.at(-1).id, tag: 'sad' })).toMatchObject({ status: 409, error: expect.stringContaining('one in five') });
    // Taking one away, or choosing another, is a decision by itself.
    now = await page.save('tag', { line: lines[1].id, tag: null });
    now = await page.save('tag', { line: lines.at(-1).id, tag: 'sad' });
    expect(step(now.data, 'tags').person).toBe(most - 2);
    expect(allLines(now.data).at(-1)).toMatchObject({ tag: { tag: 'sad', by: 'person' }, isTagApproved: true });
  });
});

test('the second review needs the first, and is complete when all four parts are approved', async () => {
  await planned();
  expect(await shop.run('second-review life 1')).toMatchObject({ code: 1, said: expect.stringContaining("second-review can't start") });
  await secondReviewed({ 3: 'happy' });
  expect(await status('second-review')).toMatch(/^done/);
});
