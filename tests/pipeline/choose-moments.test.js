import { request as rawRequest } from 'node:http';
import { beforeEach, describe, expect, test } from 'vitest';
import { steps } from '../../pipeline/steps.js';
import { modelReplies, longLife, usualReplies } from '../invented-books/long-life.js';
import { reviewPage, workshop } from './workshop.js';

/** @type {import('./workshop.js').Workshop} */
let shop;
beforeEach(async () => {
  shop = await workshop();
});

const HOME = 'work/life/unconfirmed';

/** A book that has been read and checked. @param {number} pages @param {Partial<typeof usualReplies>} [says] */
async function book(pages, says) {
  await shop.startFrom(`${pages} pages`, async () => {
    const { settings, text } = longLife(pages);
    await shop.put('books/life/settings.json', settings);
    await shop.put('work/life/source/life.txt', text);
    await shop.run('read life');
    await shop.run('check-pages life', { answers: ['yes'] });
  });
  answers(says);
}

/** @param {Partial<typeof usualReplies>} [says] */
function answers(says) {
  shop.sarvam.reset();
  shop.sarvam.reply('chat', modelReplies(says), { always: true });
}

const lifeMap = () => shop.json(`${HOME}/life-map.json`);
const prompts = () => shop.sarvam.requests('chat').map((r) => r.json.messages[1].content);

/** The review page, opened by its command. */
const review = (command = 'choose life') => reviewPage(shop, command, 'choose/life');
/** @typedef {Awaited<ReturnType<typeof review>>} Review */

const core = { what: 'She takes the oar', before: 'She obeys', after: 'She decides', question: 'Will she cross?' };
const hook = { kn: 'ಹೊಳೆ ದಾಟದ ಹುಡುಗಿ', en: 'The girl who never crossed the river' };

/** @param {Review} page @param {string[]} sentences */
async function chooseAll(page, sentences) {
  for (const sentence of sentences) await page.save('moment', { sentence, episode: null });
  const { data } = await page.look();
  for (const { episode } of data.choices.episodes) {
    await page.save('core', { episode, core });
    await page.save('content', { episode, note: null });
  }
  await page.save('hook', { hook });
}

/** @param {Review} page */
async function approve(page) {
  const { approvals } = await page.look();
  return page.save('approve', { what: 'episode-list', print: approvals['episode-list'].print });
}

/** Any step for one episode that needs the approved list. */
const withPlanning = {
  steps: [...steps.filter((s) => s.name !== 'plan'), /** @type {import('../../pipeline/steps.js').Step} */ ({ name: 'plan', summary: '', needs: ['choose'], forEpisode: true, options: {}, run: ({ print }) => print('planning'), status: () => ({ state: 'to do' }) })],
};

describe('the life map', () => {
  test('holds people, places, events and possible moments, each with its pages', async () => {
    await book(45);
    const { code, said } = await shop.run('map life --yes');
    expect({ code, said }).toMatchObject({ code: 0, said: expect.stringContaining('the book fits: 3 moments') });
    const map = await lifeMap();
    expect(map.people).toHaveLength(1);
    expect(map.people[0]).toMatchObject({ kn: 'ರಂಗಜ್ಜ', en: 'an old neighbour' });
    expect(map.people[0].pages[0]).toBe(11);
    expect(map.places).toHaveLength(9);
    expect(map.places[0]).toMatchObject({ kn: 'ಬಾವಿ', pages: [11, 20, 29, 38, 47] });
    expect(map.timeline).toHaveLength(45);
    expect(map.timeline[4]).toEqual({
      id: 'E5', en: 'She goes to the hill and talks (5)', when: 'when she was 5', place: 'the hill', bookOrder: 5, orderUnclear: false,
      sentences: ['5.1', '5.2', '5.3', '5.4', '5.5', '5.6', '5.7', '5.8'], pages: [15],
    });
    expect(map.moments.map((/** @type {any} */ m) => [m.sentence, m.page])).toEqual([['13.4', 23], ['26.4', 36], ['39.4', 49]]);
  });

  test('covers every sentence of a long book, in parts that never cut a paragraph', async () => {
    await book(45);
    await shop.run('map life --yes');
    const parts = prompts().filter((p) => p.includes('PERSON | IDs'));
    expect(parts.length).toBeGreaterThan(2);
    const given = parts.flatMap((p) => [...p.matchAll(/^(\d+)\.(\d) \| /gm)].map((m) => `${m[1]}.${m[2]}`));
    expect(given).toEqual(Array.from({ length: 45 * 8 }, (_, i) => `${Math.floor(i / 8) + 1}.${(i % 8) + 1}`));
    for (const { json } of shop.sarvam.requests('chat')) expect(json).toMatchObject({ reasoning_effort: 'none' });
    expect(shop.sarvam.requests('chat')[0].json).not.toHaveProperty('response_format');
  });

  test('drops and counts a line that cites a sentence it was not given', async () => {
    await book(45, { part: (scans) => [...usualReplies.part(scans), ...(scans[0] === 1 ? ['EVENT | 999.1 | NEXT | - | - | She flies to the moon', 'PERSON | 1.1 | ಯಾರೋ ಒಬ್ಬ | someone made up'] : [])] });
    const { said } = await shop.run('map life --yes');
    expect(said).toContain('WARNING: 2 lines from Sarvam were dropped');
    const text = JSON.stringify(await lifeMap());
    expect(text).not.toContain('moon');
    expect(text).not.toContain('ಯಾರೋ');
  });

  test('asks again when a reply is mostly unusable, and says what was wrong', async () => {
    let bad = 0;
    await book(20, { moments: (scans) => (bad++ ? usualReplies.moments(scans) : ['Here are some moments!', 'MOMENT | 77.7 | She leaves | a | b | c?']) });
    await shop.run('map life --yes');
    const asked = prompts().filter((p) => p.includes('MOMENT | ID'));
    expect(asked).toHaveLength(2);
    expect(asked[1]).toContain('it cites 77.7, which was not given');
    expect((await lifeMap()).moments).toHaveLength(1);
  });

  test('stops after three more tries, keeps what had arrived, and pays only for the rest next time', async () => {
    await book(45, { moments: () => ['I cannot help with that.'] });
    const first = await shop.run('map life --yes');
    expect(first.code).toBe(1);
    expect(first.said).toMatch(/STOPPED: Sarvam gave no usable answer for moments-001, even after 3 more tries/);
    expect(prompts().filter((p) => p.includes('MOMENT | ID'))).toHaveLength(4);
    const parts = prompts().filter((p) => p.includes('PERSON | IDs')).length;

    answers();
    expect((await shop.run('map life --yes')).code).toBe(0);
    const again = prompts().filter((p) => p.includes('PERSON | IDs')).length;
    expect(again).toBeLessThan(parts + 1);
    answers();
    await shop.run('map life --yes');
    expect(prompts()).toEqual([]);
  });

  test('joins people, places and events that several parts found', async () => {
    await book(45, {
      part: (scans) => usualReplies.part(scans).map((l) => (scans[0] > 1 ? l.replace('| ರಂಗಜ್ಜ |', '| ರಂಗಜ್ಜನನ್ನು |') : l)),
      names: () => ['SAME | P1, P2 | an old neighbour who talks with her'],
      order: () => ['SAME | E3, E30'],
    });
    await shop.run('map life --yes');
    const map = await lifeMap();
    expect(map.people).toHaveLength(1);
    expect(map.people[0]).toMatchObject({ kn: 'ರಂಗಜ್ಜ', alsoCalled: ['ರಂಗಜ್ಜನನ್ನು'], en: 'an old neighbour who talks with her' });
    expect(map.people[0].pages.length).toBeGreaterThan(2);
    expect(map.timeline).toHaveLength(44);
    expect(map.timeline[2]).toMatchObject({ id: 'E3', pages: [13, 40] });
  });

  test('puts events in the order they happened, keeps the order of the book, and marks what is unclear', async () => {
    const marks = /** @type {Record<number, string>} */ ({ 7: 'EARLIER', 8: 'EARLIER', 10: 'UNCLEAR', 12: 'EARLIER', 14: 'EARLIER', 15: 'EARLIER' });
    await book(20, {
      part: (scans) => usualReplies.part(scans).map((l) => l.replace(/^(EVENT \| (\d+)\.1-\S+ \|) NEXT/, (_, start, n) => `${start} ${marks[n] ?? 'NEXT'}`)),
      // 8 follows 7; 14 and 15 are placed beside each other, which says nothing; 12 is never placed.
      order: () => ['BEFORE | E7 | E1', 'AFTER | E8 | E7', 'UNCLEAR | E10', 'AFTER | E14 | E15', 'AFTER | E15 | E14'],
    });
    const { said } = await shop.run('map life --yes');
    expect(said).toContain("Sarvam didn't place 1 events");
    const { timeline } = await lifeMap();
    expect(timeline.map((/** @type {any} */ e) => e.bookOrder)).toEqual([7, 8, 1, 2, 3, 4, 5, 6, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20]);
    expect(timeline.filter((/** @type {any} */ e) => e.orderUnclear).map((/** @type {any} */ e) => e.bookOrder)).toEqual([10, 12, 14, 15]);
  });

  test('a reply with nothing in it does not hide that events were never placed', async () => {
    await book(20, { part: (scans) => usualReplies.part(scans).map((l) => l.replace('9.1-9.8 | NEXT', '9.1-9.8 | EARLIER')) });
    const { said } = await shop.run('map life --yes');
    expect(said).toContain("Sarvam didn't place 1 events");
    expect(prompts().filter((p) => p.includes('order the book TELLS'))).toHaveLength(4);
    expect((await lifeMap()).timeline[8]).toMatchObject({ bookOrder: 9, orderUnclear: true });
  });

  test("a rerun keeps a person's corrections unless told to replace them, and then keeps the old version", async () => {
    await book(45);
    await shop.run('map life --yes');
    const map = await lifeMap();
    map.people[0].en = 'her grandfather';
    await shop.put(`${HOME}/life-map.json`, map);

    expect((await shop.run('map life --yes')).said).toContain('because a person has edited it');
    expect((await lifeMap()).people[0].en).toBe('her grandfather');
    await shop.run('map life --yes --replace');
    expect((await lifeMap()).people[0].en).toBe('an old neighbour');
    const [old] = (await shop.files('work/life/replaced')).filter((f) => f.endsWith('life-map.json'));
    expect((await shop.json(old)).people[0].en).toBe('her grandfather');
  });

  test('shows what both steps cost, and spends nothing without a yes', async () => {
    await book(45);
    const refused = await shop.run('map life');
    expect(refused.code).toBe(1);
    expect(refused.said).toMatch(/Step 1 of 2: .*360 sentences.*about ₹/);
    expect(prompts()).toEqual([]);
    const agreed = await shop.run('map life', { answers: ['yes', 'yes'] });
    expect(agreed.code).toBe(0);
    expect(agreed.asked).toHaveLength(2);
  });
});

describe('the fit check', () => {
  /** @param {number} pages @param {number[]} at @returns {Promise<any>} */
  async function fitWith(pages, at) {
    await book(pages, { moments: (scans) => scans.filter((n) => at.includes(n)).map((n) => `MOMENT | ${n}.4 | She acts | before it | after it | What then?`) });
    await shop.run('map life --yes');
    return (await (await review()).look()).data.fit;
  }

  test('counts a moment with 12 scenes up to it and 2 after it', async () => {
    const fit = await fitWith(38, [12, 24, 36]);
    expect(fit).toMatchObject({ fits: true, count: 3, scenes: 38, needs: { moments: 3, before: 12, after: 2, sentences: 8 } });
    expect(fit.moments.map((/** @type {any} */ m) => [m.before, m.after])).toEqual([[12, 26], [24, 14], [36, 2]]);
  });

  test('does not count one with too few scenes before or after it, or whose scenes are taken', async () => {
    const fit = await fitWith(40, [11, 14, 25, 39]);
    expect(fit).toMatchObject({ fits: false, count: 1 });
    expect(fit.moments.map((/** @type {any} */ m) => m.verdict)).toEqual(['few-before', 'counts', 'shared', 'few-after']);
  });

  test('with fewer than three it says the book does not fit, and the list can not be approved', async () => {
    await book(20);
    expect((await shop.run('map life --yes')).said).toContain('the book DOES NOT FIT: 1 of the 3 moments');
    expect((await shop.run('status life')).said).toMatch(/map +done: the book DOES NOT FIT/);
    const page = await review();
    await chooseAll(page, ['13.4']);
    expect((await page.look()).data.fit).toMatchObject({ fits: false, count: 1 });
    expect(await approve(page)).toMatchObject({ status: 409, error: expect.stringContaining('does not fit') });
  });

  test("counts a person's own moments too", async () => {
    await book(45, { moments: () => ['NONE'] });
    await shop.run('map life --yes');
    const page = await review();
    expect((await page.look()).data.fit.count).toBe(0);
    await chooseAll(page, ['13.2', '26.7', '39.1']);
    expect((await page.look()).data.fit).toMatchObject({ fits: true, count: 3 });
  });
});

describe('the review page', () => {
  beforeEach(async () => {
    /** @type {Partial<typeof usualReplies>} */
    const says = { part: (scans) => [...usualReplies.part(scans), ...(scans.includes(20) ? ['CONTENT | 20.2-20.3 | domestic-violence | Her uncle beats her'] : [])] };
    await shop.startFrom('a life map', async () => {
      await book(45, says);
      await shop.run('map life --yes');
    });
    answers(says);
  });

  test('lists events in order with their pages and English, and only suggests moments and content notes', async () => {
    const { data, approvals } = await (await review()).look();
    expect(data.lifeMap.timeline[0]).toMatchObject({ en: 'She goes to the well and talks (1)', pages: [11], bookOrder: 1 });
    expect(data.lifeMap.moments).toHaveLength(3);
    expect(data.lifeMap.content).toEqual([{ subject: 'domestic-violence', en: 'Her uncle beats her', sentences: ['20.2', '20.3'], pages: [30] }]);
    expect(data.choices).toEqual({ episodes: [], excuse: null, hook: null, contentNote: null });
    expect(data.lifeMap.hooks).toHaveLength(2);
    expect(data.lifeMap.notes).toHaveLength(5);
    expect(approvals['episode-list'].state).toBe('none');
  });

  test('a person chooses a suggested moment or any other sentence, then confirms and decides the rest', async () => {
    const page = await review();
    await page.save('moment', { sentence: '39.4', episode: null });
    const { data, approvals } = await page.save('moment', { sentence: '14.7', episode: null });
    // In the order they happened, and with nothing taken over from the suggestions.
    expect(data.choices.episodes).toMatchObject([
      { episode: 1, moment: { sentence: '14.7', page: 24 }, core: null, content: null },
      { episode: 2, moment: { sentence: '39.4', page: 49 }, core: null, content: null },
    ]);
    expect(approvals['episode-list'].problems).toEqual([
      'Episode 1: confirm the before and after and the big question.',
      'Episode 1: decide the content note.',
      'Episode 2: confirm the before and after and the big question.',
      'Episode 2: decide the content note.',
      'Confirm the one line for the shelf.',
    ]);
    expect(await approve(page)).toMatchObject({ status: 409 });

    const note = { text: { kn: 'ಕೌಟುಂಬಿಕ ಹಿಂಸೆ', en: 'Domestic violence' }, subjects: ['domestic-violence'] };
    await page.save('core', { episode: 1, core });
    await page.save('content', { episode: 1, note });
    await page.save('excuse', { excuse: { kn: 'ಬರೆಯೋಕೆ ಏನಿದೆ?', en: 'What is there to write?' } });
    expect(await shop.json(`${HOME}/episodes.json`)).toMatchObject({
      episodes: [{ episode: 1, core, content: { note } }, { episode: 2, core: null }],
      excuse: { en: 'What is there to write?' },
    });
  });

  test('another moment for an episode needs its own before and after and content note', async () => {
    const page = await review();
    await chooseAll(page, ['13.4', '26.4']);
    const { data } = await page.save('moment', { sentence: '27.1', episode: 2 });
    expect(data.choices.episodes[1]).toMatchObject({ episode: 2, moment: { sentence: '27.1' }, core: null, content: null });
    expect(data.choices.episodes[0]).toMatchObject({ core, content: { note: null } });
    expect(await page.save('moment', { sentence: '27.1', episode: null })).toMatchObject({ status: 409 });
    expect((await page.save('remove', { episode: 1 })).data.choices.episodes).toMatchObject([{ episode: 1, moment: { sentence: '27.1' } }]);
  });

  test('planning starts only when the list is approved, and only for an episode in it', async () => {
    const plan = (/** @type {number} */ n) => shop.run(`plan life ${n}`, withPlanning);
    expect(await plan(1)).toMatchObject({ code: 1, said: expect.stringContaining("plan can't start: choose is waiting for a person") });
    const page = await review();
    await chooseAll(page, ['13.4', '26.4']);
    expect((await plan(1)).code).toBe(1);
    expect((await approve(page)).approvals['episode-list'].state).toBe('approved');
    expect(await plan(1)).toMatchObject({ code: 0, said: 'planning' });
    expect((await plan(3)).code).toBe(1);
    expect((await shop.run('status life')).said).toMatch(/choose 1 +done: page 23: She takes the oar/);

    await page.save('core', { episode: 2, core: { ...core, question: 'Another?' } });
    expect(await plan(1)).toMatchObject({ code: 1, said: expect.stringContaining('the episode list has changed since it was approved') });
    // Exactly what was approved is approved again.
    await page.save('core', { episode: 2, core });
    expect((await plan(1)).code).toBe(0);
  });

  test("the shelf's line and the book's content note are approved with the list", async () => {
    const page = await review();
    await chooseAll(page, ['13.4', '26.4']);
    // No marked episode, so no note.
    expect(await page.save('content-note', { text: { kn: 'ಹಿಂಸೆ', en: 'Violence' } })).toMatchObject({ status: 409 });
    /** @param {number} episode @param {string[]} subjects */
    const marked = (episode, subjects) => page.save('content', { episode, note: { text: { kn: 'ಹಿಂಸೆ', en: 'Violence' }, subjects } });
    expect((await marked(1, ['self-harm'])).approvals['episode-list'].problems).toEqual(["Confirm the book's content note."]);
    await page.save('content-note', { text: { kn: 'ಆತ್ಮಹತ್ಯೆ', en: 'Suicide' } });
    expect((await approve(page)).approvals['episode-list'].state).toBe('approved');
    expect((await shop.json(`${HOME}/episodes.json`)).contentNote).toEqual({ text: { kn: 'ಆತ್ಮಹತ್ಯೆ', en: 'Suicide' }, subjects: ['self-harm'] });

    // The note must name what the episodes have now.
    expect((await marked(2, ['domestic-violence'])).approvals['episode-list']).toMatchObject({ state: 'changed', problems: [expect.stringContaining('other subjects')] });
    await page.save('content-note', { text: { kn: 'ಹಿಂಸೆ, ಆತ್ಮಹತ್ಯೆ', en: 'Violence, suicide' } });
    await approve(page);
    expect(await page.save('hook', { hook: { kn: 'In English', en: 'In English' } })).toMatchObject({ status: 400 });
    expect((await page.save('hook', { hook: { ...hook, en: 'Another line' } })).approvals['episode-list'].state).toBe('changed');
  });

  test('approves what the person was shown, not what changed meanwhile', async () => {
    const page = await review();
    await chooseAll(page, ['13.4']);
    const { print } = (await page.look()).approvals['episode-list'];
    await page.save('core', { episode: 1, core: { ...core, before: 'She is afraid' } });
    expect(await page.save('approve', { what: 'episode-list', print })).toMatchObject({ status: 409, error: expect.stringContaining('changed since the page showed it') });
  });

  test('numbers stay once the list has been approved', async () => {
    const page = await review();
    await chooseAll(page, ['26.4', '39.4']);
    await approve(page);
    const { data } = await page.save('moment', { sentence: '13.4', episode: null });
    expect(data.choices.episodes.map((/** @type {any} */ e) => [e.episode, e.moment.sentence])).toEqual([[1, '26.4'], [2, '39.4'], [3, '13.4']]);
  });

  test('choices and the approval survive a rerun, and --replace clears them but keeps the old ones', async () => {
    const page = await review();
    await chooseAll(page, ['13.4', '26.4']);
    await approve(page);
    const chosen = await shop.json(`${HOME}/episodes.json`);
    // Read and mapped again, from another model reply.
    await shop.run('read life');
    await shop.put('books/life/settings.json', { ...longLife(45).settings, title: { kn: 'ಊರಿನ ದಾರಿ', en: 'The Village Road' } });
    expect((await shop.run('status life')).said).toMatch(/map +out of date/);
    answers({ moments: () => ['NONE'] });
    await shop.run('map life --yes');
    expect((await lifeMap()).moments).toEqual([]);
    expect(await shop.json(`${HOME}/episodes.json`)).toEqual(chosen);
    expect((await page.look()).approvals['episode-list'].state).toBe('approved');

    expect((await shop.run('map life --yes --replace')).said).toContain('Cleared the chosen moments and their approval');
    const { data, approvals } = await page.look();
    expect([data.choices.episodes, approvals['episode-list'].state]).toEqual([[], 'none']);
    const kept = await shop.files('work/life/replaced');
    expect(await shop.json(/** @type {string} */ (kept.find((f) => f.endsWith('episodes.json'))))).toEqual(chosen);
    expect(kept.some((f) => f.endsWith('approvals.json'))).toBe(true);
  });

  test("a change to the book's words at a moment cancels the approval", async () => {
    const page = await review();
    await chooseAll(page, ['13.4']);
    await approve(page);
    const record = await shop.json(`${HOME}/pages/0013.json`);
    record.paragraphs[0].sentences[3].kn = 'ಬೇರೆ ಮಾತು.';
    await shop.put(`${HOME}/pages/0013.json`, record);
    const { approvals } = await page.look();
    expect(approvals['episode-list']).toMatchObject({ state: 'changed', problems: [expect.stringContaining("the book's text has changed")] });
  });

  test('refuses what is not a decision it knows', async () => {
    const page = await review();
    await page.save('moment', { sentence: '13.4', episode: null });
    expect(await page.save('moment', { sentence: '999.1', episode: null })).toMatchObject({ status: 409 });
    expect(await page.save('core', { episode: 1, core: { ...core, before: ' ' } })).toMatchObject({ status: 400, error: expect.stringContaining('core.before') });
    expect(await page.save('content', { episode: 1, note: { text: { kn: 'ಅ', en: 'x' }, subjects: ['poverty'] } })).toMatchObject({ status: 400 });
    expect(await page.save('core', { episode: 9, core })).toMatchObject({ status: 409 });
    expect(await page.save('toString', {})).toMatchObject({ status: 404 });
    expect(await page.look('choose/..%2Flife')).toMatchObject({ status: 404 });
  });

  test('other websites can neither read it nor save to it', async () => {
    const page = await review();
    const input = { sentence: '13.4', episode: null };
    for (const headers of [{ Origin: 'https://example.com' }, { Origin: 'null' }, { Origin: page.address.replace('127.0.0.1', 'localhost') }]) {
      expect(await page.save('moment', input, headers)).toMatchObject({ status: 403 });
    }
    expect(await page.save('moment', input, { 'Content-Type': 'text/plain' })).toMatchObject({ status: 415 });
    const noOrigin = await fetch(`${page.address}/api/choose/life/moment`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input) });
    expect(noOrigin.status).toBe(403);

    // A name that was pointed at this laptop: the browser would send it as the Host.
    const status = await new Promise((resolve, reject) => {
      rawRequest(`${page.address}/api/choose/life`, { headers: { Host: 'example.com' } }, (r) => resolve(r.resume().statusCode)).on('error', reject).end();
    });
    expect(status).toBe(403);
    const open = await fetch(`${page.address}/api/choose/life`);
    expect(open.headers.get('Access-Control-Allow-Origin')).toBeNull();
    expect(open.headers.get('Content-Security-Policy')).toContain("frame-ancestors 'none'");
    expect((await page.look()).data.choices.episodes).toEqual([]);
  });

  test('is served whole from the laptop, for every book', async () => {
    const page = await review('review');
    expect((await page.look('books')).status).toBe(200);
    const html = await (await fetch(page.address)).text();
    const script = /src="\.?(\/assets\/[^"]+\.js)"/.exec(html)?.[1];
    expect((await fetch(page.address + script)).headers.get('Content-Type')).toContain('text/javascript');
    expect(html).not.toMatch(/https?:\/\//);
  });
});
