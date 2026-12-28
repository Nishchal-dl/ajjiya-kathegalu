import { beforeEach, describe, expect, test } from 'vitest';
import { act, all, approve, edited, EPISODE, linesOf, scripting, swap } from './scripting.js';
import { reviewPage, workshop } from './workshop.js';

/** @typedef {import('./workshop.js').ReviewPage} ReviewPage */
/** @type {import('./workshop.js').Workshop} */
let shop;
beforeEach(async () => {
  shop = await workshop();
});
const { answers, planned, draft, script, review } = scripting(() => shop);

const RECHECK = 'work/life/claude/recheck/1';
const SMELL = 'ನನಗನ್ಸುತ್ತೆ, ಆಗ ಮಣ್ಣಿನ ವಾಸನೆ ಬರ್ತಿತ್ತೇನೋ.';
const JOKE = 'ಆ ಊರಲ್ಲಿ ಎಲ್ಲಾರೂ ಹೀಗೇ ಇದ್ರು, ಮಗು.';
/** Two book lines of scene 1.2, an aside and a dramatised line. */
const LAWYER = 'ಅವಳು ವಕೀಲಿ ಓದೋಕೆ ಹೊರಡ್ತಾಳೆ, ಮಗು.';
/** The page never holds the word for the listener, so Prism doesn't see it. */
const LAWYER_ASKED = 'ಅವಳು ವಕೀಲಿ ಓದೋಕೆ ಹೊರಡ್ತಾಳೆ.';
const NIGHT = 'ರಾತ್ರಿ ಪೂರ್ತಿ ಅವಳು ಎದ್ದೇ ಇರ್ತಾಳೆ.';

/** Fewer lines in every scene but 2.3, since each costs two requests. @param {import('./scripting.js').AnswerLine[]} lines */
const shorter = (lines) => lines.filter((l, i) => l.kind !== 'BOOK' || l.part === '2.3' || !/^\d/.test(l.part) || lines.slice(0, i).filter((o) => o.part === l.part).length < 4);

/** The invented script, with those four lines in it. */
async function withDoubts() {
  answers();
  await shop.startFrom('with doubts', async () => {
    await planned();
    const change = all(shorter, swap('1.2', 1, { kn: LAWYER }), swap('1.2', 3, { kn: NIGHT }), swap('1.3', 2, { kind: 'ASIDE', ids: undefined, kn: JOKE }), swap('2.1', 1, { kind: 'IMAGINED', ids: undefined, kn: SMELL }));
    expect(await draft({ change })).toMatchObject({ code: 0 });
  });
}

/**
 * What Prism says. Everything it is not told about scores 0.97.
 * @param {{ whole?: Record<string, number>, words?: Record<string, number>, own?: Record<string, number>, scene?: (lines: string[]) => object, contrast?: number }} says By the line, or by the word.
 */
function prism({ whole = {}, words = {}, own = {}, scene = () => ({}), contrast } = {}) {
  shop.sarvam.reply(
    'prism',
    ({ json: { state, questions } }) => {
      if (state.scene) return { value: scene(state.scene) };
      if (state.opening) return { value: { contrast } };
      if (state.line) return { value: { own: own[state.line] } };
      if (questions.whole) return { value: { whole: whole[state.claim] } };
      return { value: Object.fromEntries(Object.entries(questions).map(([id, q]) => [id, words[/** @type {any} */ (q).instructions.match(/word "([^"]+)"/)[1]]])) };
    },
    { always: true },
  );
}
/** The usual doubts: one line fails as a whole, one for a word, and an aside for holding a fact. */
const usual = { whole: { [NIGHT]: 0.4 }, words: { 'ವಕೀಲಿ': 0.1 }, own: { [JOKE]: 0.2 } };

/** The same script, checked, with the usual doubts. */
async function scored() {
  answers();
  prism(usual);
  await shop.startFrom('scored', async () => {
    await withDoubts();
    expect(await score()).toMatchObject({ code: 0 });
  });
}

const score = () => shop.run('score life 1 --yes');
const settle = () => reviewPage(shop, 'settle life 1', 'settle/life/1');
/** What it was asked, by kind. */
function asked() {
  const states = shop.sarvam.requests('prism').map((r) => r.json);
  return {
    whole: states.filter((j) => j.questions.whole).map((j) => j.state),
    words: states.filter((j) => j.questions.w1),
    own: states.filter((j) => j.questions.own),
    scenes: states.filter((j) => j.state.scene),
    contrast: states.filter((j) => j.questions.contrast),
    all: states.length,
  };
}
/** @param {any} data @param {string} kn */
const lineWith = (data, kn) => (data.scenes ?? data.parts).flatMap((/** @type {any} */ s) => s.lines).find((/** @type {any} */ l) => l.kn === kn);
/** @param {any} data */
const waiting = (data) => data.scenes.flatMap((/** @type {any} */ s) => s.lines).filter((/** @type {any} */ l) => l.state === 'waiting').map((/** @type {any} */ l) => l.kn);
/** @param {ReviewPage} page @param {string} kn @param {string} [reason] */
const pass = async (page, kn, reason = 'The page says so in other words') => {
  const { id, print } = lineWith((await page.look()).data, kn);
  return page.save('pass', { line: id, print, reason });
};
/** @param {string[]} lines */
async function recheck(...lines) {
  const prepared = await shop.run('prepare-recheck life 1');
  expect(prepared).toMatchObject({ code: 0 });
  await shop.put(`${RECHECK}/answer.txt`, lines.join('\n'));
  return shop.run('load-recheck life 1');
}

describe('checking a script', () => {
  test('asks about every line, with the lines before it and its passages, and its words together', async () => {
    await planned();
    expect(await score()).toMatchObject({ code: 1, said: expect.stringContaining("score can't start: load-draft is") });
    await withDoubts();
    prism();
    const refused = await shop.run('score life 1');
    expect(refused).toMatchObject({ code: 1, said: expect.stringMatching(/Check \d+ lines and 16 scenes: about ₹\d/) });
    expect(refused.asked).toHaveLength(1);
    expect(asked().all).toBe(0);
    expect(await shop.run('prepare-recheck life 1')).toMatchObject({ code: 1, said: expect.stringContaining("prepare-recheck can't start: score is to do") });

    expect(await score()).toMatchObject({ code: 0 });
    const { data } = await (await review()).look();
    const lines = data.parts.flatMap((/** @type {any} */ p) => p.lines);
    const book = lines.filter((/** @type {any} */ l) => l.type === 'book');
    const { whole, words, own, scenes, contrast } = asked();
    expect([whole, words, own, scenes, contrast].map((a) => a.length)).toEqual([book.length, book.length, new Set(lines.filter((/** @type {any} */ l) => l.type !== 'book').map((/** @type {any} */ l) => l.kn)).size, 16, 1]);
    // The first line of a scene still sees who was spoken of at the end of the one before.
    const [first] = linesOf(data, '1.2');
    const at = lines.findIndex((/** @type {any} */ l) => l.id === first.id);
    const page = (await shop.pages('work/life/unconfirmed/pages')).flatMap((p) => p.paragraphs.flatMap((/** @type {any} */ x) => x.sentences.map((/** @type {any} */ s, /** @type {number} */ i) => [`${p.scan}.${i + 1}`, s.kn])));
    expect(whole.find((s) => s.claim === first.kn)).toEqual({ narrator: 'ಸಾವಂತ್ರಿ ಹಳ್ಳಿಮನೆ', claim: first.kn, before: lines.slice(at - 3, at).map((/** @type {any} */ l) => l.kn), passages: first.sentences.map((/** @type {string} */ id) => new Map(page).get(id)) });
    const asks = words.find((j) => j.state.claim === LAWYER_ASKED);
    expect(Object.values(asks.questions).map((/** @type {any} */ q) => q.instructions.match(/word "([^"]+)"/)[1])).toEqual(['ವಕೀಲಿ', 'ಓದೋಕೆ', 'ಹೊರಡ್ತಾಳೆ']);
    expect(whole.find((s) => s.claim === NIGHT).before).toContain(LAWYER_ASKED);
    expect(JSON.stringify([whole, words])).not.toContain(LAWYER);

    // Nothing is asked, or paid for, twice.
    const { all: before } = asked();
    expect(await score()).toMatchObject({ code: 0, said: expect.stringContaining('have been checked as they are now') });
    expect(asked().all).toBe(before);
    expect((await shop.run('status life')).said).toMatch(/score 1 +done/);
  });

  test('does not ask about pronouns, or about the line that names the translator', async () => {
    const translated = 'ಇದು ಇಂಗ್ಲಿಷಿಂದ ಬಂದ ಪುಸ್ತಕ.';
    await planned({ translated: true });
    const change = all(shorter, swap('1.2', 1, { kn: 'ಅವಳಣ್ಣ ಅವಳಿಗೇ ಅವರ ದೋಣಿ ಕೊಡ್ತಾನೆ.' }));
    expect(await draft({ change, given: { special: [{ kind: 'TRANSLATED', part: 'opening', kn: translated }] } })).toMatchObject({ code: 0 });
    prism({ own: { [translated]: 0.13 } });
    expect(await score()).toMatchObject({ code: 0, said: expect.stringMatching(/^0 of /m) });
    // "Her brother" is somebody, and "to her" and "their" are not.
    const { questions } = asked().words.find((j) => j.state.claim.startsWith('ಅವಳಣ್ಣ'));
    expect(Object.values(questions).map((/** @type {any} */ q) => q.instructions.match(/word "([^"]+)"/)[1])).toEqual(['ಅವಳಣ್ಣ', 'ದೋಣಿ', 'ಕೊಡ್ತಾನೆ']);
    expect(asked().own.map((j) => j.state.line)).not.toContain(translated);
    expect(await shop.run('score life 1')).toMatchObject({ code: 0, said: expect.stringContaining('have been checked as they are now') });
  });

  test('flags a line under 0.8 as a whole or with a word under 0.3, keeps every score, and changes nothing', async () => {
    await withDoubts();
    const before = await script();
    const [good, , fine] = linesOf((await (await review()).look()).data, '1.2').map((/** @type {any} */ l) => l.kn);
    prism({ whole: { [NIGHT]: 0.79, [good]: 0.8 }, words: { 'ವಕೀಲಿ': 0.29, 'ಓದೋಕೆ': 0.3 }, own: { [JOKE]: 0.79 } });
    const { said } = await score();
    expect(said).toMatch(/3 of \d+ lines are flagged, and 4 wait for a person's decision/);
    expect(said).toContain('node pipeline prepare-recheck life 1');
    expect(await script()).toEqual(before);

    const { data } = await (await settle()).look();
    expect([LAWYER, NIGHT, JOKE, SMELL, good, fine].map((kn) => lineWith(data, kn)).map((l) => [l.state, l.fails, l.doubtful])).toEqual([
      ['waiting', ['word'], ['ವಕೀಲಿ']],
      // No word is bad by itself, so the weakest is the one to look at.
      ['waiting', ['whole'], [expect.any(String)]],
      ['waiting', ['own'], []],
      ['waiting', [], []],
      ['clear', [], []],
      ['clear', [], []],
    ]);
    const run = await shop.json(`${EPISODE}/scores/1.json`);
    expect(run.lines).toHaveLength(data.scenes.flatMap((/** @type {any} */ s) => s.lines).length);
    expect(run.lines.find((/** @type {any} */ l) => l.kn === LAWYER)).toMatchObject({ type: 'book', fails: ['word'], scores: { whole: 0.97, words: [['ವಕೀಲಿ', 0.29], ['ಓದೋಕೆ', 0.3], ['ಹೊರಡ್ತಾಳೆ', 0.97]] } });
    expect(run.scenes).toHaveLength(16);
    expect(run.contrast).toBe(0.97);
  });

  test('a run that is cut short goes on from there without paying twice', async () => {
    await withDoubts();
    shop.sarvam.reply('prism', {}, { times: 5 });
    shop.sarvam.reply('prism', { fault: 'no-credits' }, { always: true });
    expect(await score()).toMatchObject({ code: 1, said: expect.stringContaining('credits are used up') });
    expect(await shop.files(EPISODE)).not.toContain(`${EPISODE}/scores.json`);
    const paid = (await shop.spending()).filter((s) => s.result === 'ok' && s.step === 'score').length;
    shop.sarvam.reset();
    expect(await score()).toMatchObject({ code: 0 });
    const { whole, words, own, scenes, contrast } = asked();
    const { data } = await (await review()).look();
    const lines = data.parts.flatMap((/** @type {any} */ p) => p.lines);
    const book = lines.filter((/** @type {any} */ l) => l.type === 'book').length;
    const others = new Set(lines.filter((/** @type {any} */ l) => l.type !== 'book').map((/** @type {any} */ l) => l.kn)).size;
    expect(paid).toBeGreaterThan(0);
    expect(whole.length + words.length + own.length + scenes.length + contrast.length).toBe(2 * book + others + 16 + 1 - paid);
  });

  test('says which scenes have no place or action, whether the ends contrast, and when a scene should be drafted again', async () => {
    await withDoubts();
    const { data: before } = await (await review()).look();
    const scene = linesOf(before, '2.3').map((/** @type {any} */ l) => l.kn);
    prism({ whole: Object.fromEntries(scene.slice(0, 3).map((/** @type {string} */ kn) => [kn, 0.1])), scene: (lines) => (lines[0] === scene[0] ? { place: 0.79, action: 0.8 } : {}), contrast: 0.5 });
    const { said } = await score();
    expect(said).toContain('Scene 2.3 may have no place.');
    expect(said).toContain('More than a third of scene 2.3 is flagged');
    expect(said).toContain('The opening may not contrast with the ending.');
    const page = await settle();
    let { data } = await page.look();
    const shown = () => data.scenes.find((/** @type {any} */ s) => s.label === '2.3');
    expect(data.hasContrast).toBe(false);
    expect(shown()).toMatchObject({ lacks: ['place'], failing: 3, isTooMany: true, redraft: 'node pipeline prepare-draft life 1 --only 2.3' });
    expect(data.scenes.filter((/** @type {any} */ s) => s.isTooMany || s.lacks.length)).toHaveLength(1);
    // A line that was true after all says nothing against its scene: 2 of 6 is no more than a third.
    ({ data } = await pass(page, scene[0]));
    expect(shown()).toMatchObject({ failing: 2, isTooMany: false });
  });
});

describe('after a change', () => {
  test('only the changed line, and those that saw it, are checked again', async () => {
    await scored();
    const page = await settle();
    const { data } = await page.look();
    const lines = data.scenes.flatMap((/** @type {any} */ s) => s.lines);
    const line = linesOf({ parts: data.scenes }, '2.3')[0];
    const at = lines.findIndex((/** @type {any} */ l) => l.id === line.id);
    const now = await page.save('edit', edited(line, { kn: 'ಅವಳು ಅಲ್ಲೇ ನಿಂತ್ಕೋತಾಳೆ.' }));
    expect(now.data.scenes.flatMap((/** @type {any} */ s) => s.lines).filter((/** @type {any} */ l) => l.state === 'unchecked').map((/** @type {any} */ l) => l.id)).toEqual(lines.slice(at, at + 4).map((/** @type {any} */ l) => l.id));
    expect((await shop.run('status life')).said).toMatch(/score 1 +out of date: 4 lines changed, or came just after a change/);

    shop.sarvam.reset();
    prism({ ...usual, whole: { 'ಅವಳು ಅಲ್ಲೇ ನಿಂತ್ಕೋತಾಳೆ.': 0.3 } });
    expect(await score()).toMatchObject({ code: 0, said: expect.stringMatching(/4 of \d+ lines are flagged/) });
    const again = asked();
    expect(again.whole.map((s) => s.claim)).toEqual(expect.arrayContaining(['ಅವಳು ಅಲ್ಲೇ ನಿಂತ್ಕೋತಾಳೆ.', ...lines.slice(at + 1, at + 4).map((/** @type {any} */ l) => l.kn)]));
    expect([again.whole.length, again.words.length, again.own.length, again.scenes.length, again.contrast.length]).toEqual([4, 1, 0, 1, 0]);
    expect((await shop.json(`${EPISODE}/scores/2.json`)).lines).toHaveLength(4);
    // What a person wrote is theirs, so Claude is not asked about it.
    expect(waiting((await page.look()).data)).toContain('ಅವಳು ಅಲ್ಲೇ ನಿಂತ್ಕೋತಾಳೆ.');
    expect((await shop.run('prepare-recheck life 1')).said).toContain('It covers 3 lines.');
    expect(await shop.text(`${RECHECK}/input.txt`)).not.toContain('| ಅವಳು ಅಲ್ಲೇ ನಿಂತ್ಕೋತಾಳೆ.');
  });
});

describe("Claude's recheck", () => {
  test('gets each flagged line with why it is doubted, the lines around it and the sentences of its scene', async () => {
    await scored();
    expect((await shop.run('status life')).said).toMatch(/prepare-recheck 1 +to do: 3 lines to compare with the page/);
    expect(await shop.run('prepare-recheck life 1')).toMatchObject({ code: 0, said: expect.stringContaining('It covers 3 lines') });
    const input = await shop.text(`${RECHECK}/input.txt`);
    const instructions = await shop.text(`${RECHECK}/instructions.md`);
    expect(input.match(/^L\d \| .*/gm)?.map((l) => l.split(' | ').filter((_, i) => i !== 2))).toEqual([['L1', 'BOOK', LAWYER], ['L2', 'BOOK', NIGHT], ['L3', 'ASIDE', JOKE]]);
    expect(input).toContain('the sentences may not say "ವಕೀಲಿ"');
    expect(input).toContain(`just before: ${LAWYER}`);
    expect(input.match(/^=== .*/gm)).toHaveLength(2);
    for (const part of ['node pipeline load-recheck life 1', 'A true line must stay exactly as it is', '| ನರ್ಸ್ | ದಾದಿ | nurse |', '**ASIDE:**']) expect(instructions).toContain(part);
    expect(instructions).not.toContain('**IMAGINED:**');
  });

  test('changes only flagged lines, and only when the whole answer is right', async () => {
    await scored();
    const before = await script();
    const refused = await recheck('KEEP | L1 | ಹೌದು', 'FIX | L2 | 99.1 | ಅವಳು ಎದ್ದಿರ್ತಾಳೆ. | wrong time', `FIX | L3 | - | ${JOKE} | same`, 'KEEP | L4 | it is right', 'FIX | L2 | - | ಅವಳು ಎದ್ದಿರ್ತಾಳೆ. | wrong time');
    expect(refused.code).toBe(1);
    for (const fault of ['the reason must be in English', 'cites 99.1, which was not given', 'it changes nothing', '"L4" is not a flagged line', 'needs the IDs of the sentences', 'L1 has no good answer']) expect(refused.said).toContain(fault);
    expect((await recheck('KEEP | L1 | yes', `FIX | L2 | - | x | y`, 'UNSURE | L3 | who knows', 'UNSURE | L1 | twice')).said).toContain('L1 has 2 answers, and needs one');
    expect(await script()).toEqual(before);
    expect(await shop.files(`${EPISODE}/rechecks`)).toEqual([]);
  });

  test('its fixes are checked again, the record says who made them, and it is asked about a line only once', async () => {
    await scored();
    const { data: old } = await (await settle()).look();
    const night = lineWith(old, NIGHT);
    const FIXED = 'ಅವಳು ತುಂಬಾ ಹೊತ್ತು ಎದ್ದಿರ್ತಾಳೆ.';
    const { code, said } = await recheck('KEEP | L1 | The page says she goes to study law', `FIX | L2 | ${night.sentences[0]} | ${FIXED} | The page does not say all night`, 'UNSURE | L3 | It may be about the village');
    expect({ code, said }).toMatchObject({ code: 0, said: expect.stringContaining('Claude kept 1 of 3 lines, fixed 1, and is unsure about 1.') });
    expect(said).toContain('node pipeline score life 1');
    const page = await settle();
    let { data } = await page.look();
    expect(lineWith(data, FIXED)).toMatchObject({ id: night.id, state: 'unchecked', by: 'claude', drafted: FIXED, claude: { verdict: 'fix', was: NIGHT, why: 'The page does not say all night' } });
    expect(lineWith(data, LAWYER)).toMatchObject({ state: 'waiting', claude: { verdict: 'keep', was: null } });
    expect((await shop.json(`${EPISODE}/script-changes.json`)).at(-1)).toMatchObject({ what: 'line', by: 'claude', line: night.id, at: expect.any(String), was: { kn: NIGHT }, now: { kn: FIXED } });
    expect(await shop.json(`${EPISODE}/rechecks/1.json`)).toMatchObject({ answer: expect.stringContaining('KEEP | L1'), lines: [{ verdict: 'keep' }, { verdict: 'fix' }, { verdict: 'unsure' }] });
    // Nobody can pass it, or go on, before it is checked.
    expect(await pass(page, FIXED)).toMatchObject({ status: 409, error: expect.stringContaining('has not been checked') });
    expect(await shop.run('prepare-recheck life 1')).toMatchObject({ code: 1, said: expect.stringContaining('score is out of date') });

    shop.sarvam.reset();
    prism({ ...usual, whole: { [FIXED]: 0.5 } });
    expect((await score()).said).toContain('Next, decide on them: node pipeline settle life 1');
    ({ data } = await page.look());
    expect(waiting(data)).toEqual([LAWYER, FIXED, JOKE, SMELL]);
    expect((await shop.run('prepare-recheck life 1')).said).toContain('Claude has nothing to recheck');
    expect((await shop.run('status life')).said).toMatch(/settle 1 +waiting for a person: 4 lines to decide on/);
  });

  test('leaves alone what a person has passed or approved', async () => {
    await withDoubts();
    const page = await review();
    const { data } = await page.look();
    await approve(page, act(data, 1));
    prism({ ...usual, whole: { ...usual.whole, [linesOf(data, '2.2')[0].kn]: 0.1, [linesOf(data, '2.2')[1].kn]: 0.1 } });
    await score();
    await pass(await settle(), linesOf(data, '2.2')[0].kn);
    expect((await shop.run('prepare-recheck life 1')).said).toContain('It covers 1 line.');
    expect(await shop.text(`${RECHECK}/input.txt`)).toContain(`| ${linesOf(data, '2.2')[1].kn}`);
  });
});

describe('deciding', () => {
  /** @type {ReviewPage} */
  let page;
  beforeEach(async () => {
    await scored();
    page = await settle();
  });

  test('a flagged line is shown beside its passages, and is passed with a reason that is saved', async () => {
    const { data } = await page.look();
    expect(waiting(data)).toEqual([LAWYER, NIGHT, JOKE, SMELL]);
    const lawyer = lineWith(data, LAWYER);
    expect(data.sentences.filter((/** @type {any} */ s) => lawyer.sentences.includes(s.id))).toHaveLength(1);
    expect(await pass(page, LAWYER, '  ')).toMatchObject({ status: 400, error: expect.stringContaining('must say why') });
    expect(await page.save('pass', { line: lawyer.id, print: 'other', reason: 'Fine' })).toMatchObject({ status: 409, error: expect.stringContaining('has changed since') });
    const now = await pass(page, LAWYER, 'The page has the older word for it');
    expect(lineWith(now.data, LAWYER)).toMatchObject({ state: 'settled', pass: { reason: 'The page has the older word for it' } });
    expect(await shop.json(`${EPISODE}/passes.json`)).toEqual([expect.objectContaining({ line: lawyer.id, kn: LAWYER, fails: ['word'], reason: 'The page has the older word for it', at: expect.any(String), undone: null })]);
    expect(await pass(page, LAWYER)).toMatchObject({ status: 409, error: expect.stringContaining('not waiting') });

    expect(waiting((await page.save('unpass', { line: lawyer.id })).data)).toContain(LAWYER);
    expect(await shop.json(`${EPISODE}/passes.json`)).toEqual([expect.objectContaining({ undone: expect.any(String) })]);
  });

  test('a rewritten line is checked again, and its pass does not cover other words', async () => {
    const { data } = await page.look();
    await pass(page, LAWYER);
    let now = await page.save('edit', edited(lineWith(data, LAWYER), { kn: 'ಅವಳು ಓದೋಕೆ ಹೊರಡ್ತಾಳೆ.' }));
    expect(lineWith(now.data, 'ಅವಳು ಓದೋಕೆ ಹೊರಡ್ತಾಳೆ.')).toMatchObject({ state: 'unchecked', by: 'person' });
    // The doubted line after it can still be decided on, though it will be checked again too.
    expect(lineWith(now.data, NIGHT).state).toBe('waiting');
    expect(lineWith((await pass(page, NIGHT)).data, NIGHT).state).toBe('settled');
    expect((await shop.run('status life')).said).toMatch(/score 1 +out of date: 4 lines/);
    await score();
    now = await page.look();
    expect(lineWith(now.data, 'ಅವಳು ಓದೋಕೆ ಹೊರಡ್ತಾಳೆ.')).toMatchObject({ state: 'clear' });
    // The first words again are the ones that were passed, and cost nothing to check.
    const paid = (await shop.spending()).length;
    await page.save('edit', edited(lineWith(data, LAWYER)));
    await score();
    expect(lineWith((await page.look()).data, LAWYER)).toMatchObject({ state: 'settled' });
    expect((await shop.spending()).length).toBe(paid);
    expect(waiting((await page.save('cut', { line: lineWith(data, NIGHT).id })).data)).toEqual([JOKE, SMELL]);
  });

  test('every dramatised line needs a decision, though Prism is happy with it', async () => {
    const { data } = await page.look();
    expect(lineWith(data, SMELL)).toMatchObject({ state: 'waiting', fails: [], own: 0.97 });
    const now = await pass(page, SMELL, 'Only a smell');
    expect(lineWith(now.data, SMELL).state).toBe('settled');
    // A person's own words are their decision, once they have been checked.
    const other = 'ನನಗನ್ಸುತ್ತೆ, ಗಾಳಿ ತಣ್ಣಗಿತ್ತೇನೋ.';
    await page.save('edit', edited(lineWith(data, SMELL), { kn: other }));
    await score();
    expect(lineWith((await page.look()).data, other).state).toBe('settled');
  });

  test('no act is approved over a waiting line, and what was settled is not asked about again', async () => {
    const read = await review();
    let now = await read.look();
    expect([1, 2, 3].map((n) => now.approvals[act(now.data, n)].problems)).toEqual([['Settle 3 checked lines first.'], ['Settle 1 checked line first.'], []]);
    expect(now.data.notices.filter((/** @type {any} */ n) => n.line === lineWith(now.data, LAWYER).id)).toEqual([expect.objectContaining({ level: 'decide', words: 'ವಕೀಲಿ' })]);
    expect(await approve(read, act(now.data, 1))).toMatchObject({ status: 409 });
    for (const kn of [LAWYER, NIGHT, JOKE]) await pass(page, kn);
    now = await approve(read, act(now.data, 1));
    expect(now.approvals[act(now.data, 1)]).toMatchObject({ state: 'approved', problems: [] });
    expect(now.data.notices.filter((/** @type {any} */ n) => n.level === 'decide')).toHaveLength(1);
  });

  test('a doubted word that is put right is not offered for the word list', async () => {
    const read = await review();
    const line = lineWith((await read.look()).data, LAWYER);
    const now = await read.save('edit', edited(line, { kn: LAWYER.replace('ವಕೀಲಿ', 'ಶಾಲೆ') }));
    expect(linesOf(now.data, '1.2')[1].correction).toBeNull();
    expect((await shop.json(`${EPISODE}/script-changes.json`)).at(-1)).toMatchObject({ by: 'person', flagged: ['ವಕೀಲಿ'] });
  });

  test('counts what was flagged, fixed by Claude, and changed or passed by a person', async () => {
    const { data } = await page.look();
    await recheck('KEEP | L1 | It is the same thing', `FIX | L2 | ${lineWith(data, NIGHT).sentences[0]} | ಅವಳು ಎದ್ದಿರ್ತಾಳೆ. | Not all night`, 'KEEP | L3 | Her own view');
    await score();
    await pass(page, LAWYER);
    await page.save('cut', { line: lineWith(data, JOKE).id });
    // Never flagged, so it is no part of these counts.
    await page.save('edit', edited(linesOf({ parts: data.scenes }, '3.1')[0], { kn: 'ಅವಳು ಅಲ್ಲೇ ನಿಂತ್ಕೋತಾಳೆ.' }));
    const now = await page.look();
    expect(now.data.counts).toEqual({ checked: data.counts.checked, flagged: 3, fixedByClaude: 1, changedByPerson: 1, passedByPerson: 1 });
  });
});

describe('the first review', () => {
  test('is complete only when every act is approved, every line is checked and none waits', async () => {
    await withDoubts();
    const status = async () => /script 1 +(.*)/.exec((await shop.run('status life')).said)?.[1];
    const read = await review();
    const { data } = await read.look();
    // Approved before any check: that does not make it complete.
    for (const n of [1, 2, 3, 4]) expect((await approve(read, act(data, n))).approvals[act(data, n)].state).toBe('approved');
    expect(await status()).toBe('to do: every act is approved, but score has not checked every line as it is now');
    const next = { steps: [...(await import('../../pipeline/steps.js')).steps, { name: 'later', summary: '', needs: ['script'], forEpisode: true, options: {}, status: () => ({ state: /** @type {const} */ ('to do') }), run: () => {} }] };
    expect(await shop.run('later life 1', next)).toMatchObject({ code: 1, said: expect.stringContaining("later can't start: script is to do") });

    prism({ words: { 'ವಕೀಲಿ': 0.1 } });
    await score();
    expect(await status()).toBe('waiting for a person: every act is approved, but settle has 2 lines to decide on');
    expect((await read.look()).data.review).toMatchObject({ isComplete: false, waiting: 2, acts: [] });
    const page = await settle();
    await pass(page, LAWYER);
    await pass(page, SMELL);
    // Passing changes no words, so nothing has to be approved again.
    expect(await status()).toMatch(/^done: /);
    expect((await read.look()).data.review.isComplete).toBe(true);
    expect(await shop.run('later life 1', next)).toMatchObject({ code: 0 });

    await page.save('edit', edited(lineWith(data, LAWYER), { kn: 'ಅವಳು ಓದೋಕೆ ಹೊರಡ್ತಾಳೆ.' }));
    expect(await status()).toBe('waiting for a person: approve act 1');
  });
});
