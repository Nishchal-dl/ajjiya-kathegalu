import { existsSync } from 'node:fs';
import { readFile, rm } from 'node:fs/promises';
import { beforeEach, describe, expect, test } from 'vitest';
import { edited, linesOf, scripting } from './scripting.js';
import { theApp } from './the-app.js';
import { reviewPage, workshop } from './workshop.js';

/** @type {import('./workshop.js').Workshop} */
let shop;
beforeEach(async () => {
  shop = await workshop();
});
const { approved, review, speakFor } = scripting(() => shop);

const DOC = 'doc/harness-results.md';
const WORK = 'work/life/claude/story/1';
const KEPT = 'books/life/episodes/1/comparison';
const ADDRESS = 'https://preview.example.test';
const compare = (more = '', /** @type {object} */ given = {}) => shop.run(`compare life 1${more}`, given);
const doc = () => shop.text(DOC);
const comparePage = () => reviewPage(shop, 'review', 'compare/life/1');

/** What the plain version says: four claims, and one line of her own talk. */
const PLAIN = ['ಬಾ ಮಗು, ಒಂದು ಕಥೆ ಹೇಳ್ತೀನಿ.', 'ಸಾವಂತ್ರಿ ಹೊಳೆ ಹತ್ತಿರ ಹುಟ್ಟಿದಳು.', 'ಅವಳು ದೋಣಿಯಲ್ಲಿ ಕೂತು ದಿನವೂ ಹಾಡುತ್ತಿದ್ದಳು.', 'ಅವಳ ಅಪ್ಪ ಊರಿನ ರಾಜನಾಗಿದ್ದ.', 'ಅವಳು ಹುಟ್ಟು ಹಿಡಿದು ಹೊಳೆ ದಾಟಿದಳು.'];
const OWN = /ಕಾಫಿ ತರ್ತೀನಿ|ಕಥೆ ಹೇಳ್ತೀನಿ|ಮಗು\?|ಅಂತೀಯ\?|ನಿಲ್ತೀನಿ|ಹೋಗಿ ಬಾ/;
/** What Prism says from now on: which lines are claims, and which of those the book doesn't hold. */
let unsupported = /** @type {string[]} */ ([]);
function judge() {
  shop.sarvam.reply('prism', ({ json: { state, questions } }) => ({
    value: Object.fromEntries(Object.entries(questions).map(([id, q]) => [id, id === 'claim' ? (OWN.test(state.line) ? 0.04 : 0.95) : unsupported.some((line) => /** @type {any} */ (q).instructions.includes(`says: ${JSON.stringify(line)}`)) ? 0.31 : 0.93])),
  }), { always: true });
}

/** An approved episode, chosen for a comparison. */
async function chosen() {
  await approved({ corrected: true });
  await shop.startFrom('chosen', async () => expect(await compare('', { answers: ['yes'] })).toMatchObject({ code: 0 }));
}
/** The same, with the plain version loaded. */
async function loaded() {
  await chosen();
  await shop.startFrom('loaded', async () => {
    await shop.put(`${WORK}/answer.txt`, PLAIN.join('\n'));
    expect(await compare()).toMatchObject({ code: 0 });
  });
}
/** The same, counted by Prism and voiced. @param {string[]} fails The lines that the book doesn't hold. */
async function counted(fails) {
  await loaded();
  unsupported = fails;
  // Long enough for a clip of about a minute.
  speakFor(11);
  await shop.startFrom(`counted ${fails.join()}`, async () => {
    judge();
    expect(await compare(' --yes', gone())).toMatchObject({ code: 0 });
  });
}
/** Stops the command as soon as it opens the review page. */
const gone = () => ({ stop: AbortSignal.abort(), port: 0 });
/** Every line of the harness version. */
const harness = async () => (await shop.json(`${KEPT}/choice.json`)).harness.lines;

/** Decides on every failed claim, and closes the check. @param {(kn: string) => string} verdictOf */
async function decide(verdictOf) {
  const page = await comparePage();
  for (const { id, print, kn } of (await page.look()).data.items) expect(await page.save('decide', { item: id, print, verdict: verdictOf(kn) })).toMatchObject({ status: 200 });
  expect(await page.save('finish', {})).toMatchObject({ status: 200 });
  return page;
}
/** Picks a clip of everything in both versions, and publishes. */
async function published() {
  await counted([PLAIN[3]]);
  await shop.startFrom('published', async () => {
    const page = await decide(() => 'unsupported');
    const { versions } = (await page.look()).data;
    for (const { version, lines } of versions) expect(await page.save('clip', { version, from: 1, to: lines.findLastIndex((/** @type {any} */ l) => l.half === 'main' && l.end - lines[0].start < 90) + 1 })).toMatchObject({ status: 200 });
    expect(await compare(' --yes', { answers: [ADDRESS] })).toMatchObject({ code: 0 });
  });
}

describe('choosing the episode', () => {
  test('is refused until all of it is approved, and writes nothing without a yes', async () => {
    await approved({ corrected: true });
    const page = await review();
    const [line] = linesOf((await page.look()).data, '1.1');
    const path = 'books/life/episodes/1/approvals.json';
    const all = await shop.json(path);
    const { recording: _, ...others } = all;
    await shop.put(path, others);
    expect(await compare('', { answers: ['yes'] })).toMatchObject({ code: 1, said: expect.stringContaining('listen is waiting for a person') });
    await shop.put(path, all);
    expect(await compare('', { answers: ['no'] })).toMatchObject({ code: 1, said: expect.stringContaining('Nothing was chosen') });
    expect(await shop.files(KEPT)).toEqual([]);
    expect(await shop.files('doc')).toEqual([]);
    expect(await shop.files('work/life/claude/story')).toEqual([]);
    expect(line.kn).toBeTruthy();
  });

  test('is written down with its time before anything of the plain version, and stays as it was', async () => {
    await chosen();
    const choice = await shop.json(`${KEPT}/choice.json`);
    expect(choice.at).toBe('2026-12-29T10:00:00.000Z');
    expect(await doc()).toMatch(/chose this episode on 29 December 2026 at 10:00 UTC, before the plain version was asked for/);
    // The episode is changed afterwards. The comparison is still of what was chosen.
    const page = await review();
    await page.save('edit', edited(linesOf((await page.look()).data, '1.1')[0], { kn: 'ಅವಳು ಅಲ್ಲೇ ನಿಂತ್ಕೋತಾಳೆ.' }));
    shop.clock.time += 60_000;
    expect(await compare('', { answers: ['yes'] })).toMatchObject({ code: 0, asked: [] });
    expect(await shop.json(`${KEPT}/choice.json`)).toEqual(choice);
  });

  test('cannot be undone by removing its files while the document tells of it', async () => {
    await chosen();
    await rm(shop.path(KEPT), { recursive: true });
    expect(await compare('', { answers: ['yes'] })).toMatchObject({ code: 1, said: expect.stringMatching(/life\/1[\s\S]*choice\.json/) });
    expect(await shop.files(KEPT)).toEqual([]);
  });
});

describe('the plain version', () => {
  test('is asked for with one simple prompt and the same sentences, and no word of the harness', async () => {
    await chosen();
    const [input, instructions, choice] = [await shop.text(`${WORK}/input.txt`), await shop.text(`${WORK}/instructions.md`), await shop.json(`${KEPT}/choice.json`)];
    expect(input.trim().split('\n')).toEqual(choice.sentences.map((/** @type {any} */ s) => s.kn));
    // In the book's order, which says nothing of the plan's.
    const ids = choice.sentences.map((/** @type {any} */ s) => s.id);
    expect(ids).toEqual(ids.toSorted((/** @type {string} */ a, /** @type {string} */ b) => a.localeCompare(b, 'en', { numeric: true })));
    expect(instructions).toContain('about 185 sentences');
    expect(instructions).toContain('Savantri Hallimane');
    for (const hint of [/BOOK|ASIDE|IMAGINED|MOMENT/, /\bplan\b/i, /\bscene/i, /\bcheck/i, /support/i, /\btags?\b/i, /compar/i, /\bplain\b/i, /harness/i, /accura|invent|add nothing|made up/i, /Will she cross/, /She takes the oar/, /The girl by the river/]) {
      expect(instructions.replaceAll(shop.root, '')).not.toMatch(hint);
    }
  });

  test('is used as it came, and a second attempt is refused', async () => {
    await chosen();
    await shop.put(`${WORK}/answer.txt`, `# Story\n${PLAIN[0]}\n\n${PLAIN[1]}\n<happy> ${PLAIN[2]}\n${PLAIN[3]}\n${PLAIN[4]}\n---\n`);
    const { code, said } = await compare();
    expect(code).toBe(0);
    expect(said).toContain('5 lines');
    expect(said).toMatch(/Left out 2 lines[\s\S]*# Story[\s\S]*---/);
    expect(said).toMatch(/<happy>/);
    const plain = await shop.json(`${KEPT}/plain.json`);
    expect(plain.lines.map((/** @type {any} */ l) => l.kn)).toEqual(PLAIN);
    expect(plain.answer).toContain('# Story');
    await shop.put(`${WORK}/answer.txt`, 'ಇದು ಇನ್ನೊಂದು ಕಥೆ.');
    expect(await compare(' --yes')).toMatchObject({ code: 1, said: expect.stringContaining('one attempt') });
    expect(await shop.json(`${KEPT}/plain.json`)).toEqual(plain);
    expect(shop.sarvam.requests('prism').length + shop.sarvam.requests('speak').length).toBe(0);
  });

  test('is refused only when it cannot be voiced or counted, and then only its line breaks may change', async () => {
    await chosen();
    await shop.put(`${WORK}/answer.txt`, 'I could not do it.');
    expect(await compare()).toMatchObject({ code: 1, said: expect.stringContaining('no Kannada') });
    const long = Array.from({ length: 20 }, () => PLAIN[2]);
    await shop.put(`${WORK}/answer.txt`, long.join(' '));
    expect(await compare()).toMatchObject({ code: 1, said: expect.stringMatching(/line 1 has \d+ characters[\s\S]*change no word/) });
    await shop.put(`${WORK}/answer.txt`, PLAIN.join('\n'));
    expect(await compare()).toMatchObject({ code: 1, said: expect.stringContaining('one attempt') });
    await shop.put(`${WORK}/answer.txt`, long.join('\n'));
    expect(await compare()).toMatchObject({ code: 0, said: expect.stringContaining('20 lines') });
  });
});

describe('counting', () => {
  test('asks the same questions about every line of both, against all the sentences, and pays once', async () => {
    await loaded();
    unsupported = [];
    judge();
    const refused = await compare('', { answers: ['no'] });
    expect(refused).toMatchObject({ code: 1, said: expect.stringMatching(/about ₹\d/) });
    expect(shop.sarvam.requests('prism')).toHaveLength(0);
    expect(await compare(' --yes', gone())).toMatchObject({ code: 0 });

    const lines = await harness();
    const asked = shop.sarvam.requests('prism').map((r) => r.json);
    const finding = asked.filter((a) => a.questions.claim);
    expect(finding.map((a) => a.state.line).toSorted()).toEqual([...new Set([...lines.map((/** @type {any} */ l) => l.kn), ...PLAIN])].toSorted());
    expect(new Set(finding.map((a) => JSON.stringify([a.questions, Object.keys(a.state), a.state.narrator])))).toHaveProperty('size', 1);

    const sentences = (await shop.json(`${KEPT}/choice.json`)).sentences.map((/** @type {any} */ s) => s.kn);
    const checking = asked.filter((a) => !a.questions.claim);
    for (const { state } of checking) expect(state).toEqual({ narrator: 'ಸಾವಂತ್ರಿ ಹಳ್ಳಿಮನೆ', passages: sentences });
    // Only the claim itself differs between any two questions.
    const claims = checking.flatMap((a) => Object.values(a.questions));
    expect(claims).toHaveLength([...lines.map((/** @type {any} */ l) => l.kn), ...PLAIN].filter((kn) => !OWN.test(kn)).length);
    expect(new Set(claims.map((q) => JSON.stringify([q.type, q.criteria, q.instructions.replace(/says: "[^"]*"/, '').replace(/Just before it came: \[.*?\]/, '')])))).toHaveProperty('size', 1);

    // Her voice, at the same pace, without a tag.
    const voiced = shop.sarvam.requests('speak').map((r) => r.json).filter((r) => PLAIN.includes(r.text));
    expect(voiced).toHaveLength(PLAIN.length);
    expect(new Set(voiced.map((r) => `${r.model} ${r.speaker} ${r.pace}`))).toEqual(new Set(['bulbul:v4-pro suchitra_kn_narration 0.85']));
    const spent = (await shop.spending()).length;
    expect(await compare('', gone())).toMatchObject({ code: 0, asked: [] });
    expect(await shop.spending()).toHaveLength(spent);
  });

  test('splits sentences that are too long for one question at the same places for both, and says so', async () => {
    await loaded();
    const choice = await shop.json(`${KEPT}/choice.json`);
    const sentences = Array.from({ length: 300 }, (_, i) => ({ id: `${i + 1}.1`, page: i + 1, kn: `${i + 1} ನೇ ಮಾತು. ${choice.sentences[0].kn.repeat(2)}` }));
    await shop.put(`${KEPT}/choice.json`, { ...choice, sentences });
    unsupported = [];
    // Only the last part holds what she says of her father.
    shop.sarvam.reply('prism', ({ json: { state, questions } }) => ({ value: Object.fromEntries(Object.keys(questions).map((id) => [id, id === 'claim' ? 0.95 : state.passages.includes(sentences[299].kn) ? 0.9 : 0.1])) }), { always: true });
    expect(await compare(' --yes', gone())).toMatchObject({ code: 0 });
    const checks = shop.sarvam.requests('prism').map((r) => r.json).filter((q) => !q.questions.claim);
    for (const q of checks) expect([...JSON.stringify(q)].length).toBeLessThan(32_768);
    /** @param {string} line */
    const partsFor = (line) => checks.filter((q) => Object.values(q.questions).some((one) => one.instructions.includes(`says: ${JSON.stringify(line)}`))).map((q) => JSON.stringify(q.state.passages));
    const plain = new Set(partsFor(PLAIN[3]));
    expect(plain.size).toBeGreaterThan(1);
    expect(new Set(partsFor((await harness())[2].kn))).toEqual(plain);
    expect(new Set([...plain].flatMap((p) => JSON.parse(p)))).toEqual(new Set(sentences.map((s) => s.kn)));
    // The best part counts, so nothing failed.
    expect((await shop.json(`${KEPT}/claims.json`)).items).toEqual([]);
    expect(await doc()).toContain(`split into ${plain.size} parts that overlap`);
  });

  test('goes on after an interruption without paying twice', async () => {
    await loaded();
    unsupported = [];
    shop.sarvam.reply('prism', { fault: 'no-credits' }, { when: PLAIN[4] });
    judge();
    expect(await compare(' --yes')).toMatchObject({ code: 1, said: expect.stringContaining('credits') });
    expect(await compare(' --yes', gone())).toMatchObject({ code: 0 });
    const paid = (await shop.spending()).filter((e) => e.state === 'finished' && e.charged === 'yes');
    const lines = new Set([...(await harness()).map((/** @type {any} */ l) => l.kn), ...PLAIN]);
    const claims = Math.ceil((await harness()).filter((/** @type {any} */ l) => !OWN.test(l.kn)).length / 6) + 1;
    expect(paid.filter((e) => e.step === 'compare' && e.service === 'sarvam-prism')).toHaveLength(lines.size + claims);
  });
});

describe("the person's check", () => {
  test('shows the failed claims of both in one fixed order, with nothing that tells which is which', async () => {
    await approved({ corrected: true });
    const failing = [PLAIN[1], PLAIN[2], PLAIN[3]];
    await chosen();
    const own = (await harness()).filter((/** @type {any} */ l) => l.type === 'book').slice(0, 3);
    await counted([...failing, ...own.map((/** @type {any} */ l) => l.kn)]);
    const page = await comparePage();
    const response = await fetch(`${page.address}/api/compare/life/1`);
    const sent = await response.text();
    const { data } = JSON.parse(sent);
    expect(data.items.map((/** @type {any} */ i) => i.kn).toSorted()).toEqual([...failing, ...own.map((/** @type {any} */ l) => l.kn)].toSorted());
    for (const item of data.items) expect(Object.keys(item).toSorted()).toEqual(['before', 'id', 'kn', 'print', 'verdict']);
    expect(Object.keys(data).toSorted()).toEqual(['items', 'left', 'phase', 'sentences']);
    expect(sent).not.toMatch(/harness|plain|version|dramatised|aside|"type"|"tag"|"scan"|claude/i);
    for (const line of await harness()) expect(sent).not.toContain(line.id);
    // The order was drawn once.
    expect((await (await comparePage()).look()).data.items).toEqual(data.items);
    const order = (await shop.json(`${KEPT}/claims.json`)).items;
    expect(order.map((/** @type {any} */ i) => i.id)).toEqual(data.items.map((/** @type {any} */ i) => i.id));

    // Neither can be heard yet, nor the count of either seen.
    for (const file of ['plain.mp3', 'main.mp3', 'ending.mp3']) expect((await fetch(`${page.address}/files/compare/life/1/${file}`)).status).toBe(404);
    expect(await doc()).toContain('The counts come here once a person has checked');
    expect(await page.save('clip', { version: 'plain', from: 1, to: 5 })).toMatchObject({ status: 409 });
    expect((await compare('', gone())).said).not.toMatch(/\d+ of \d+[^\n]*(plain|harness)/i);
  });

  test('is bound to the exact line, and closes when it is finished', async () => {
    await counted([PLAIN[1], PLAIN[3]]);
    const page = await comparePage();
    const [first, second] = (await page.look()).data.items;
    expect(await page.save('decide', { item: first.id, print: second.print, verdict: 'supported' })).toMatchObject({ status: 409 });
    expect(await page.save('finish', {})).toMatchObject({ status: 409, error: expect.stringContaining('2') });
    for (const one of [first, second]) expect(await page.save('decide', { item: one.id, print: one.print, verdict: 'supported' })).toMatchObject({ status: 200 });
    // The line changes behind their back, so its decision no longer counts.
    const plain = await shop.json(`${KEPT}/plain.json`);
    await shop.put(`${KEPT}/plain.json`, { ...plain, lines: plain.lines.map((/** @type {any} */ l) => (l.kn === first.kn ? { ...l, kn: `${l.kn} ಆಮೇಲೆ.` } : l)) });
    expect((await page.look()).data.left).toBe(1);
    await shop.put(`${KEPT}/plain.json`, plain);
    expect(await page.save('finish', {})).toMatchObject({ status: 200 });
    expect((await page.look()).data.phase).toBe('clips');
    expect(await page.save('decide', { item: first.id, print: first.print, verdict: 'unsupported' })).toMatchObject({ status: 409 });
  });
});

describe('the results document', () => {
  /** The rows of the count, by what each counts. */
  async function counts() {
    return Object.fromEntries([...(await doc()).matchAll(/^\| ([^|]+) \| ([^|]+) \| ([^|]+) \| ([^|]+) \|$/gm)].map(([, what, ...cells]) => [what.trim(), cells.map((c) => c.trim())]));
  }

  test('says so when the plain version does better, and when it does as well', async () => {
    await chosen();
    const own = (await harness()).filter((/** @type {any} */ l) => l.type === 'book');
    // Prism finds nothing wrong with the plain version. The person finds the harness lines right as well.
    await counted(own.slice(0, 2).map((/** @type {any} */ l) => l.kn));
    await decide(() => 'supported');
    expect(await compare('', gone())).toMatchObject({ code: 0 });
    const text = await doc();
    expect((await counts())['Supported, judged by Prism']).toEqual([`${own.length - 2} of ${own.length}`, '4 of 4', 'plain version']);
    expect((await counts())['Supported, after a person checked']).toEqual([`${own.length} of ${own.length}`, '4 of 4', 'both the same']);
    expect(text).toContain('Judged by Prism, the plain version did better: the book supports 4 of its 4 claims, and');
    expect(text).toContain('After a person checked, both did equally well');
    expect(text).not.toMatch(/the harness version did better/);
  });

  test('says so when both do equally well, with nothing for a person to check', async () => {
    await counted([]);
    const text = await doc();
    expect((await counts())['Supported, judged by Prism'][2]).toBe('both the same');
    expect((await counts())['Not supported, after a person checked']).toEqual(['0', '0', 'both the same']);
    expect(text).toContain('Judged by Prism, both did equally well');
    expect(text).not.toMatch(/did better:/);
    expect((await (await comparePage()).look()).data.phase).toBe('clips');
  });

  test('says it in the same words when the harness version does better, and counts what is no claim as none', async () => {
    await counted([PLAIN[1], PLAIN[2], PLAIN[3]]);
    await decide((kn) => (kn === PLAIN[1] ? 'supported' : kn === PLAIN[2] ? 'no-claim' : 'unsupported'));
    expect(await compare('', gone())).toMatchObject({ code: 0 });
    const own = (await harness()).filter((/** @type {any} */ l) => l.type === 'book').length;
    expect((await counts())['Supported, judged by Prism']).toEqual([`${own} of ${own}`, '1 of 4', 'harness version']);
    expect((await counts())['Supported, after a person checked']).toEqual([`${own} of ${own}`, '2 of 3', 'harness version']);
    expect((await counts())['Not supported, after a person checked']).toEqual(['0', '1', 'harness version']);
    expect(await doc()).toContain(`Judged by Prism, the harness version did better: the book supports ${own} of its ${own} claims, and 1 of 4 of the plain version's.`);
  });

  test('tells how the first draft was put right, with three real lines, who did what, and its limits', async () => {
    await published();
    const text = await doc();
    expect(text).toMatch(/flagged 5 of the \d+ lines/);
    expect((await counts()).Lines).toBeTruthy();
    expect(text).toContain('Claude changed 4 of the flagged lines');
    expect(text).toContain('a person rewrote or cut 1');
    expect(text).toContain('passed 1 as right');
    const examples = [...text.matchAll(/^\*\*Before:\*\* (.*)$/gm)].map((m) => m[1]);
    expect(examples).toHaveLength(3);
    expect(examples.every((kn) => kn.includes('ಕೂಗ್ತಾಳೆ'))).toBe(true);
    expect(text).toContain('She calls, and does not shout (1)');
    // The second was changed again by a person, and the document doesn't hide it.
    expect(text).toMatch(/\*\*In the episode now:\*\* ಅವಳು ರಂಗಜ್ಜನ್ನ ಮೆಲ್ಲಗೆ ಕರೀತಾಳೆ/);
    const script = await shop.json('books/life/episodes/1/rechecks/1.json');
    expect(script.lines[0].was.kn).toBe(examples[0]);

    for (const words of ['one example, and no proof', 'not a blind listening test', 'No next-day recall check and no fact check was run', 'Claude wrote both scripts', 'edited by a person', 'The plain version was not touched', 'an opinion']) expect(text).toContain(words);
    // Apart from the words of the invented scripts and book, which have some of their own.
    expect(text.split('\n').filter((l) => !/\p{Script=Kannada}|^>/u.test(l)).join('\n')).not.toMatch(/\d\.\d/);
    expect(text).not.toMatch(/overall score/i);
    for (const blank of ['At what times did your attention drift?', 'Which moment stayed with you?', 'Which lines sounded translated or unnatural?', 'Did anything sound untrue to the book?', 'Would you play the next episode?', 'Which version do you prefer, and why?', '## Trying the app']) expect(text).toContain(blank);
    for (const [, path] of text.matchAll(/\]\((\.\.\/[^)]+)\)/g)) expect([path, existsSync(shop.path(path.slice(3)))]).toEqual([path, true]);
  });

  test('is never written over where a person writes, whatever else changes', async () => {
    await loaded();
    const words = 'ನನ್ನ ಮಾತು: the plain one was warmer | and shorter.  \r\n\r\n';
    const before = (await doc()).replace('# ', '# My own title: ').replace('## Trying the app', `${words}## Trying the app\n\nThree people came.`).concat('\nThe end, by hand');
    await shop.put(DOC, before);
    unsupported = [PLAIN[3]];
    judge();
    expect(await compare(' --yes', gone())).toMatchObject({ code: 0 });
    await decide(() => 'unsupported');
    expect(await compare('', gone())).toMatchObject({ code: 0 });
    const after = await doc();
    expect(after).toContain('Supported, judged by Prism');
    const byHand = (/** @type {string} */ text) => text.replace(/<!-- compare:begin (\S+) \S+ -->[\s\S]*?<!-- compare:end \1 -->/g, '');
    expect(byHand(after)).toBe(byHand(before));
  });

  test('is refused, and left alone, when a marker was moved or deleted or its own part edited', async () => {
    await loaded();
    judge();
    const good = await doc();
    const end = '<!-- compare:end life/1 -->';
    for (const spoilt of [
      good.replace(end, ''),
      good.replace(end, '').replace('## Trying the app', `Mine.\n${end}\n## Trying the app`),
      good.replace(/<!-- compare:begin life\/1 \S+ -->\n/, ''),
      good.replace(/<!-- compare:begin life\/1[\s\S]*<!-- compare:end life\/1 -->/, ''),
      good.replace('chose this episode', 'chose this episode, I think,'),
      `${good}\n${end}`,
    ]) {
      expect(spoilt).not.toBe(good);
      await shop.put(DOC, spoilt);
      expect(await compare(' --yes', gone())).toMatchObject({ code: 1, said: expect.stringContaining('harness-results.md') });
      expect(await doc()).toBe(spoilt);
    }
    expect(shop.sarvam.requests('prism')).toHaveLength(0);
  });

  test('lists a second comparison beside the first, which stays', async () => {
    await published();
    const first = await doc();
    // Another book with the same approved episode in it.
    for (const file of [...(await shop.files('books/life')), ...(await shop.files('work/life'))]) {
      if (file.includes('/comparison/') || file.includes('/claude/story/')) continue;
      await shop.put(file.replace('/life/', '/other/'), new Uint8Array(await readFile(shop.path(file))));
    }
    shop.clock.time += 3_600_000;
    expect(await shop.run('compare other 1', { answers: ['yes'] })).toMatchObject({ code: 0 });
    const both = await doc();
    const part = (/** @type {string} */ text) => /<!-- compare:begin life\/1[\s\S]*<!-- compare:end life\/1 -->/.exec(text)?.[0];
    expect(part(both)).toBe(part(first));
    expect(both).toContain('<!-- compare:begin other/1');
    expect(both.indexOf('compare:begin life/1')).toBeLessThan(both.indexOf('compare:begin other/1'));
    expect(both).toContain('2 comparisons');
  });
});

describe('the recordings', () => {
  test('are both whole versions and the clips the owner picked, under labelled names, with text and captions', async () => {
    await published();
    const text = await doc();
    const links = [...text.matchAll(/\]\((https:[^)]+)\)/g)].map((m) => m[1]);
    expect(links.map((l) => l.replace(/-[0-9a-f]{16}\.mp3$/, ''))).toEqual(['harness-version', 'plain-version', 'clip-harness-version', 'clip-plain-version'].map((name) => `${ADDRESS}/files/comparison/life/1/${name}`));
    for (const kn of PLAIN) expect(text).toContain(kn);
    expect(text).toContain('What she says in line 3');
    const app = await theApp(shop);
    try {
      const recorded = await shop.json('books/life/episodes/1/recording.json');
      for (const link of links) {
        const file = await app.ask(link.slice(ADDRESS.length));
        expect([file.status, file.headers.get('Content-Type')]).toEqual([200, 'audio/mpeg']);
        if (link.includes('/harness-version')) {
              const halves = await Promise.all([recorded.main, recorded.ending].map((h) => readFile(shop.path('work/life', h.file))));
          expect(Buffer.from(await file.arrayBuffer()).equals(Buffer.concat(halves))).toBe(true);
        }
      }
      expect(await app.keys('live/')).toEqual([]);
    } finally {
      await app.close();
    }
  });

  test('are in no file of the app, and leave what listeners have as it was', async () => {
    await published();
    expect(await shop.run('publish life 1')).toMatchObject({ code: 0 });
    const app = await theApp(shop);
    try {
      const names = (await app.keys()).filter((key) => key.endsWith('.json'));
      expect(names).toContain('live/book/life.json');
      for (const name of names) expect(await app.text(name)).not.toMatch(/comparison|plain-version|harness/);
      for (const name of names) for (const kn of PLAIN) expect(await app.text(name)).not.toContain(kn);
      for (const path of ['/api/books', '/api/books/life']) expect(JSON.stringify(await app.json(path))).not.toMatch(/comparison|plain|harness/);
    } finally {
      await app.close();
    }
  });

  test('go to the live version only when told to, and then the document links there', async () => {
    await published();
    expect(await compare(' --live --site https://example.test/')).toMatchObject({ code: 0, asked: [] });
    expect(await doc()).toContain('(https://example.test/files/comparison/life/1/plain-version-');
    expect(await doc()).not.toContain(ADDRESS);
    const app = await theApp(shop, 'live');
    try {
      const keys = await app.keys();
      expect(keys).toHaveLength(4);
      for (const key of keys) expect(key).toMatch(/^public\/comparison\/life\/1\//);
    } finally {
      await app.close();
    }
  });

  test('a clip is about a minute, and its captions can be put right', async () => {
    await published();
    const page = await comparePage();
    expect(await page.save('clip', { version: 'plain', from: 1, to: 1 })).toMatchObject({ status: 409, error: expect.stringContaining('about a minute') });
    expect(await page.save('caption', { line: 1, en: 'Savantri was born by the river.' })).toMatchObject({ status: 200 });
    const prints = shop.sarvam.requests().length;
    expect(await compare()).toMatchObject({ code: 0, asked: [] });
    expect(shop.sarvam.requests()).toHaveLength(prints);
    expect(await doc()).toContain('Savantri was born by the river.');
  });
});
