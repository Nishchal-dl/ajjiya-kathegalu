import { beforeEach, describe, expect, test } from 'vitest';
import { passagesOf } from '../../pipeline/sources.js';
import { steps } from '../../pipeline/steps.js';
import { longLife, modelReplies, usualReplies } from '../invented-books/long-life.js';
import { reviewPage, workshop } from './workshop.js';

/** @typedef {import('./workshop.js').ReviewPage} ReviewPage */
/** @type {import('./workshop.js').Workshop} */
let shop;
beforeEach(async () => {
  shop = await workshop();
});

const HOME = 'work/life/unconfirmed';
const PLAN = `${HOME}/episodes/1/plan.json`;
const core = { what: 'She takes the oar', before: 'She obeys', after: 'She decides', question: 'Will she cross?' };
const words = { kn: 'ಹೊಳೆಯ ಹುಡುಗಿ', en: 'The girl by the river' };

/** @param {Partial<typeof usualReplies>} [says] */
function answers(says) {
  shop.sarvam.reset();
  shop.sarvam.reply('chat', modelReplies(says), { always: true });
}
/** What the model was asked, for one kind of line. @param {string} form */
const prompts = (form) => shop.sarvam.requests('chat').map((r) => r.json.messages[1].content).filter((p) => p.includes(form));

/** @param {string} text */
const usualText = (text) => text;

/**
 * A book of 45 pages, one event on each, whose approved list has these moments.
 * @param {{ says?: Partial<typeof usualReplies>, moments?: string[], text?: (text: string) => string, settings?: object }} [given]
 */
async function approvedList({ says, moments = ['26.4'], text: edit = usualText, settings: more } = {}) {
  const make = async () => {
    const { settings, text } = longLife(45);
    await shop.put('books/life/settings.json', { ...settings, ...more });
    await shop.put('work/life/source/life.txt', edit(text));
    await shop.run('read life');
    await shop.run('check-pages life', { answers: ['yes'] });
    answers(says);
    await shop.run('map life --yes');
    await choose(await reviewPage(shop, 'choose life', 'choose/life'), moments);
  };
  // What the model says about scenes comes later, so the list is the same for all of these.
  const isUsual = edit === usualText && !more && !says?.part && !says?.moments && !says?.order;
  await (isUsual ? shop.startFrom(`approved ${moments}`, make) : make());
  answers(says);
  return reviewPage(shop, 'choose life', 'choose/life');
}

/** Chooses these moments, and approves the list. @param {ReviewPage} page @param {string[]} moments */
async function choose(page, moments) {
  for (const sentence of moments) await page.save('moment', { sentence, episode: null });
  for (const { episode } of (await page.look()).data.choices.episodes) {
    await page.save('core', { episode, core });
    await page.save('content', { episode, note: null });
  }
  await page.save('hook', { hook: words });
  await approve(page, 'episode-list');
}

/** @param {ReviewPage} page @param {string} what */
async function approve(page, what = 'plan') {
  const { approvals } = await page.look();
  return page.save('approve', { what, print: approvals[what].print });
}

/** Plans, and closes the review page at once. @param {string} [command] */
const plan = (command = 'plan life 1 --yes') => shop.run(command, { stop: AbortSignal.abort(), port: 0 });
/** The plan's screen. */
const review = (command = 'plan life 1 --yes') => reviewPage(shop, command, 'plan/life/1');

/** Accepts every warning, confirms the titles and approves. @param {ReviewPage} page */
async function settle(page) {
  for (const { key, accepted } of (await page.look()).data.notices) if (key && !accepted) await page.save('accept', { key, accepted: true });
  await page.save('titles', { title: words, acts: [words, words, words, words] });
  return approve(page);
}

/** The pages each scene is told from. @param {any} plan @returns {string[][]} */
const pagesOf = (plan) => plan.acts.map((/** @type {any} */ a) => a.scenes.map((/** @type {any} */ s) => [...new Set(s.sentences.map((/** @type {string} */ id) => id.split('.')[0]))].join('+')));
/** @param {any} data @param {number} act @param {number} scene */
const sceneAt = (data, act, scene) => data.plan.acts[act - 1].scenes[scene - 1];

/** Like the next ticket's step. */
const withDrafting = {
  steps: [...steps, /** @type {import('../../pipeline/steps.js').Step} */ ({ name: 'draft', summary: '', needs: ['plan'], forEpisode: true, options: {}, run: ({ print }) => print('drafting'), status: () => ({ state: 'to do' }) })],
};
const draft = (n = 1) => shop.run(`draft life ${n}`, withDrafting);

describe('planning', () => {
  test('refuses an episode that is not in the approved list', async () => {
    const list = await approvedList();
    expect(await plan('plan life 7 --yes')).toMatchObject({ code: 1, said: expect.stringContaining('no episode 7 in the list') });
    await list.save('hook', { hook: { ...words, en: 'Changed' } });
    expect(await plan()).toMatchObject({ code: 1, said: expect.stringContaining("plan can't start: choose is waiting") });
    expect(prompts('SCORE | ID')).toEqual([]);
  });

  test('scores every event, and cuts those that matter into four acts in the order they happened', async () => {
    await approvedList();
    const { code, said } = await plan();
    expect({ code, said }).toMatchObject({ code: 0, said: expect.stringContaining('4, 4, 4, 4 scenes') });
    expect(prompts('SCORE | ID').flatMap((p) => [...p.matchAll(/^(E\d+) \| /gm)].map((m) => m[1]))).toEqual(Array.from({ length: 45 }, (_, i) => `E${i + 1}`));
    expect(prompts('SCORE | ID').every((p) => p.includes('Will she cross?'))).toBe(true);

    const made = await shop.json(PLAN);
    // Pages in threes score low before the moment, and only every fourth scores well after it.
    expect(pagesOf(made)).toEqual([['8', '10', '11', '13'], ['14', '16', '17', '19'], ['20', '22', '23', '25+26'], ['28', '32', '36', '40']]);
    // Act 3 ends with the moment, not with what follows it on the page.
    expect(made.acts[2].scenes[3].sentences.at(-1)).toBe('26.4');
    expect(made.acts[0].scenes[0]).toMatchObject({ place: { en: 'by the lamp', sentences: ['8.1'] }, action: { sentences: ['8.1', '8.2'] } });
    const ids = made.acts.flatMap((/** @type {any} */ a) => [a.id, ...a.scenes.map((/** @type {any} */ s) => s.id)]);
    expect(new Set(ids).size).toBe(20);
    for (const id of ids) expect(id).toMatch(/^[a-z0-9]{12}$/);
  });

  test('has fewer scenes rather than weak ones, and joins short events that follow each other', async () => {
    await approvedList({
      says: {
        // Two events on each page, of four sentences.
        part: (scans) => usualReplies.part(scans).flatMap((l) => (l.startsWith('EVENT') ? [l.replace(/\.8 /, '.4 '), l.replace(/\.1-/, '.5-').replace(/\((\d+)\)/, 'again ($1)')] : [l])),
        score: (n, side) => (side === 'after' ? 9 : [3, 4, 9, 15, 20, 21].includes(n) ? 6 : 1),
      },
    });
    await plan();
    expect(pagesOf(await shop.json(PLAN))).toEqual([['3', '4'], ['9', '15'], ['20', '21', '26'], ['26+27', '27+28', '28+29', '29+30']]);
  });

  test('follows the order things happened, and points out what the book tells elsewhere or leaves unclear', async () => {
    const marks = /** @type {Record<number, string>} */ ({ 25: 'EARLIER', 16: 'UNCLEAR', 32: 'UNCLEAR' });
    await approvedList({
      says: {
        part: (scans) => usualReplies.part(scans).map((l) => l.replace(/^(EVENT \| (\d+)\.1-\S+ \|) NEXT/, (_, start, n) => `${start} ${marks[n] ?? 'NEXT'}`)),
        order: () => ['BEFORE | E25 | E11', 'UNCLEAR | E16', 'UNCLEAR | E32'],
      },
    });
    const page = await review();
    const { data, approvals } = await page.look();
    expect(pagesOf(data.plan)[0]).toEqual(['8', '10', '25', '11']);
    /** @param {number} act @param {number} scene */
    const said = (act, scene) => data.notices.filter((/** @type {any} */ n) => n.scene === sceneAt(data, act, scene).id).map((/** @type {any} */ n) => n.text);
    expect(said(1, 3)).toEqual([
      expect.stringContaining('The book tells this out of order, on page 35'),
      // Page 25 says "when she was 25", and page 10 said "when she was 10".
      expect.stringContaining('The story jumps 15 years here, from “when she was 10” to “when she was 25”'),
    ]);
    expect(said(2, 3)).toEqual([expect.stringContaining("The book doesn't make clear when this happened")]);
    expect(said(4, 2)).toEqual([expect.stringContaining("doesn't make clear when")]);
    // A warning waits for a person, who can accept it.
    const open = data.notices.filter((/** @type {any} */ n) => n.key && !n.accepted).length;
    expect(approvals.plan.problems).toContain(`Put right or accept ${open} warnings.`);
    const after = await page.save('accept', { key: data.notices[0].key, accepted: true });
    expect(after.approvals.plan.problems).toContain(`Put right or accept ${open - 1} warnings.`);
  });

  test('a scene whose place or action has no source sentence must be put right', async () => {
    await approvedList({ says: { cards: (scenes) => usualReplies.cards(scenes).map((l, i) => (i === 1 ? 'CARD | 2 | - | - | She waits | 10.2' : i === 2 ? 'CARD | 3 | the barn | - | She sings | -' : l)) } });
    const page = await review();
    const { data } = await page.look();
    const [, second, third] = data.plan.acts[0].scenes;
    const faults = data.notices.filter((/** @type {any} */ n) => n.key === null);
    expect(faults).toEqual([
      expect.objectContaining({ scene: second.id, text: expect.stringContaining('No sentence shows its place') }),
      expect.objectContaining({ scene: third.id, text: expect.stringContaining('No sentence shows its place') }),
      expect.objectContaining({ scene: third.id, text: expect.stringContaining('No sentence shows its action') }),
    ]);
    expect(await settle(page)).toMatchObject({ status: 409, error: expect.stringContaining('3 things in the scenes must be put right') });

    expect(await page.save('source', { scene: second.id, of: 'place', sentence: '11.1', shows: true })).toMatchObject({ status: 409, error: expect.stringContaining('not in this scene') });
    await page.save('card', { scene: second.id, place: 'the well', action: 'She waits' });
    const marked = await page.save('source', { scene: second.id, of: 'place', sentence: '10.1', shows: true });
    expect(sceneAt(marked.data, 1, 2)).toMatchObject({ place: { en: 'the well', sentences: ['10.1'] }, action: { en: 'She waits', sentences: ['10.2'] } });
    await page.save('drop', { scene: third.id });
    expect((await settle(page)).approvals.plan.state).toBe('approved');
    // The sentence that shows the place leaves the scene.
    const { data: now } = await page.save('sentences', { sentences: ['10.1'], to: null });
    expect(now.notices).toContainEqual(expect.objectContaining({ scene: second.id, key: null, text: expect.stringContaining('its place') }));
  });

  test('when act 4 can not fill two scenes it suggests another moment, and the plan waits', async () => {
    await approvedList({ moments: ['39.4'], says: { score: (n, side) => (side === 'after' ? (n === 41 ? 8 : 1) : 7) } });
    expect((await plan()).said).toContain('act 4 is too thin');
    const page = await review('review');
    const { data } = await page.look();
    expect(pagesOf(data.plan)[3]).toEqual(['41']);
    expect(data.otherMoments).toEqual([
      { sentence: '13.4', page: 23, en: 'She decides at the shop', before: 13, after: 32 },
      { sentence: '26.4', page: 36, en: 'She decides at the lamp', before: 26, after: 19 },
    ]);
    expect(await settle(page)).toMatchObject({ status: 409, error: expect.stringContaining('Act 4 has 1 scene, and needs at least 2') });
    // A person may know better than the scores.
    const { data: added } = await page.save('add', { act: 4, sentences: data.events[42].left });
    expect([pagesOf(added.plan)[3], added.otherMoments]).toEqual([['41', '43'], null]);
  });

  test('asks again for scores that never came, and says which are still missing', async () => {
    await approvedList({ says: { score: (n, side) => (n === 20 ? null : usualReplies.score(n, side)) } });
    const { said } = await plan();
    expect(said).toContain('Ask again for 1 that did not come');
    expect(said).toContain('WARNING: Sarvam never scored 1 events');
    const { data } = await (await review('review')).look();
    expect(data.events[19]).toMatchObject({ score: null, left: expect.arrayContaining(['20.1']) });
  });

  test('shows the cost and spends nothing without a yes, and never pays twice', async () => {
    await approvedList();
    const refused = await plan('plan life 1');
    expect(refused).toMatchObject({ code: 1, said: expect.stringMatching(/score 45 events.*about ₹/) });
    expect(prompts('SCORE | ID')).toEqual([]);
    await plan();
    expect((await shop.spending()).filter((e) => e.step === 'plan').every((e) => e.episode === 1)).toBe(true);
    const before = await shop.json(PLAN);
    answers();
    await plan();
    expect(shop.sarvam.requests('chat')).toEqual([]);
    expect(await shop.json(PLAN)).toEqual(before);
  });
});

describe('shaping a plan', () => {
  /** @type {ReviewPage} */
  let page;
  beforeEach(async () => {
    await approvedList();
    page = await review();
  });

  test('a person drops, moves, reorders and adds scenes, and IDs never change', async () => {
    const { data } = await page.look();
    const ids = (/** @type {any} */ d) => d.plan.acts.map((/** @type {any} */ a) => a.scenes.map((/** @type {any} */ s) => s.id));
    const [one, two, three, four] = ids(data);
    // Later in its act, and out of order: that is pointed out.
    let now = await page.save('move', { scene: one[0], act: 1, at: 2 });
    expect(ids(now.data)[0]).toEqual([one[1], one[2], one[0], one[3]]);
    expect(now.data.notices).toContainEqual(expect.objectContaining({ scene: one[0], text: expect.stringContaining('seems to have happened before “She goes to the field and talks (11)”') }));
    // Back to where it happened, in act 2.
    now = await page.save('move', { scene: one[0], act: 2, at: null });
    expect(ids(now.data).slice(0, 2)).toEqual([one.slice(1), [one[0], ...two]]);
    now = await page.save('drop', { scene: two[0] });
    expect(pagesOf(now.data.plan)[1]).toEqual(['8', '16', '17', '19']);
    expect(now.data.events[13].left).toHaveLength(8);
    now = await page.save('add', { act: 3, sentences: now.data.events[20].left });
    expect(pagesOf(now.data.plan)[2]).toEqual(['20', '21', '22', '23', '25+26']);
    expect(sceneAt(now.data, 3, 2)).toMatchObject({ place: { en: 'the loom' }, action: { en: expect.stringContaining('(21)') } });
    // Nothing goes past the moment in act 3.
    now = await page.save('move', { scene: four[0], act: 3, at: 9 });
    expect(ids(now.data)[2].slice(-2)).toEqual([four[0], three[3]]);
    expect(now.data.notices).toContainEqual(expect.objectContaining({ scene: four[0], text: expect.stringContaining('happened after the moment') }));
    expect(now.data.plan.acts.map((/** @type {any} */ a) => a.id)).toEqual(data.plan.acts.map((/** @type {any} */ a) => a.id));
    expect(await page.save('drop', { scene: three[3] })).toMatchObject({ status: 409, error: expect.stringContaining('holds the moment') });
  });

  test('a person moves sentences between scenes', async () => {
    const { data } = await page.look();
    const [first, second] = data.plan.acts[0].scenes;
    let now = await page.save('sentences', { sentences: ['8.7', '8.8'], to: second.id });
    expect(sceneAt(now.data, 1, 1).sentences).toHaveLength(6);
    expect(sceneAt(now.data, 1, 2).sentences.slice(0, 3)).toEqual(['8.7', '8.8', '10.1']);
    // One the plan left out.
    now = await page.save('sentences', { sentences: ['9.3'], to: second.id });
    expect(sceneAt(now.data, 1, 2).sentences.slice(0, 4)).toEqual(['8.7', '8.8', '9.3', '10.1']);
    // A scene left empty goes.
    now = await page.save('sentences', { sentences: first.sentences.slice(0, 6), to: null });
    expect(pagesOf(now.data.plan)[0]).toEqual(['8+9+10', '11', '13']);
    expect(await page.save('sentences', { sentences: ['26.4'], to: second.id })).toMatchObject({ status: 409, error: expect.stringContaining('is the moment') });
    expect(await page.save('sentences', { sentences: ['99.1'], to: second.id })).toMatchObject({ status: 409 });
    expect(await page.save('sentences', { sentences: ['9.1'], to: 'nonesuch0000' })).toMatchObject({ status: 409 });
  });

  test('titles are only suggested, and are approved with the plan', async () => {
    const { data, approvals } = await page.look();
    expect(data.titles).toMatchObject({ title: { kn: 'ರಂಗಜ್ಜನ ಮಾತು', en: 'What Rangajja said' } });
    expect([data.plan.title, data.plan.acts[0].title]).toEqual([null, null]);
    expect(approvals.plan.problems).toContain('Confirm the titles of the episode and its acts.');
    expect(await page.save('titles', { title: { kn: 'English', en: 'English' }, acts: [words, words, words, words] })).toMatchObject({ status: 400 });
    const now = await page.save('titles', { title: data.titles.title, acts: data.titles.acts });
    expect(now.data.plan).toMatchObject({ title: { en: 'What Rangajja said' }, acts: [{ title: { en: 'The way to the well' } }, {}, {}, {}] });
  });

  test('drafting starts only when the plan is approved, and any change to it cancels that', async () => {
    expect(await draft()).toMatchObject({ code: 1, said: expect.stringContaining("draft can't start: plan is waiting for a person") });
    expect((await settle(page)).approvals.plan.state).toBe('approved');
    expect(await draft()).toMatchObject({ code: 0, said: 'drafting' });
    expect((await draft(2)).code).toBe(1);
    expect((await shop.run('status life')).said).toMatch(/plan 1 +done: 16 scenes from 132 sentences/);

    const { data } = await page.look();
    await page.save('move', { scene: sceneAt(data, 1, 2).id, act: 1, at: 0 });
    expect(await draft()).toMatchObject({ code: 1, said: expect.stringContaining('the plan has changed since it was approved') });
    // Exactly what was approved is approved again.
    await page.save('move', { scene: sceneAt(data, 1, 2).id, act: 1, at: 1 });
    expect((await draft()).code).toBe(0);
  });

  test("a plan's approval depends on its own moment and question, and on nothing else in the list", async () => {
    await settle(page);
    const list = await reviewPage(shop, 'review', 'choose/life');
    await list.save('hook', { hook: { ...words, en: 'Another line' } });
    await list.save('moment', { sentence: '13.4', episode: null });
    expect((await draft()).code).toBe(0);
    await list.save('core', { episode: 1, core: { ...core, question: 'Will she leave?' } });
    expect(await draft()).toMatchObject({ code: 1, said: expect.stringContaining('plan is out of date (its moment, big question or life map has changed') });
    expect(await approve(page)).toMatchObject({ status: 409, error: expect.stringContaining('The episode list is not approved.') });
  });

  test("edits, approval and IDs survive a rerun, and --replace cuts afresh but keeps the IDs and the old plan", async () => {
    const { data } = await page.look();
    await page.save('drop', { scene: sceneAt(data, 1, 1).id });
    await settle(page);
    const edited = await shop.json(PLAN);
    answers({ score: () => 9 });
    expect((await plan()).said).toContain('because a person has edited it');
    expect(await shop.json(PLAN)).toEqual(edited);
    expect((await draft()).code).toBe(0);

    await plan('plan life 1 --yes --replace');
    const fresh = await shop.json(PLAN);
    expect(fresh.acts[0].scenes).toHaveLength(4);
    expect(fresh.acts.map((/** @type {any} */ a) => a.id)).toEqual(data.plan.acts.map((/** @type {any} */ a) => a.id));
    expect(fresh.acts[0].scenes[1].id).toBe(sceneAt(data, 1, 2).id);
    expect((await page.look()).approvals.plan.state).toBe('none');
    const kept = await shop.files('work/life/replaced');
    expect(await shop.json(/** @type {string} */ (kept.find((f) => f.endsWith('plan.json'))))).toEqual(edited);
  });
});

describe('reading pages', () => {
  /** @param {(text: string) => string} [text] @param {object} [settings] @param {string} [moment] */
  async function reading(text, settings, moment = '26.4') {
    await approvedList({ text, settings, moments: [moment], says: { part: usualReplies.part } });
    const page = await review();
    const { data, approvals } = await page.look();
    return { page, data, approvals, ...data.reading, spans: data.reading.options.map((/** @type {any} */ o) => o.pages) };
  }
  /** Ends these pages in the middle of a sentence. @param {number[]} pages */
  const cut = (...pages) => (/** @type {string} */ text) => text.split('\f').map((p, i) => (pages.includes(i + 1) ? p.replace(/\.$/, '') : p)).join('\f');

  test('the program suggests a page on each side of the moment, and a person moves them', async () => {
    const { page, data, spans, chosen } = await reading();
    expect(spans).toEqual([[35, 36, 37], [34, 35, 36], [36, 37, 38], [35, 36], [36, 37]]);
    expect([data.plan.readingPages, chosen.leftOut, chosen.sentences.length]).toEqual([[25, 26, 27], [], 24]);
    const moved = await page.save('reading-pages', { scans: [26, 27] });
    expect(moved.data.reading.chosen.pages).toEqual([36, 37]);
    expect(await page.save('reading-pages', { scans: [27, 28] })).toMatchObject({ status: 409 });
    expect(await page.save('reading-pages', { scans: [25, 26, 27, 28] })).toMatchObject({ status: 409 });
    // Part of what is approved.
    await settle(page);
    expect((await page.save('reading-pages', { scans: [25, 26] })).approvals.plan.state).toBe('changed');
  });

  test('they begin and end on full sentences, wherever the pages break', async () => {
    const { spans, options } = await reading(cut(24, 27));
    // Whole pages first, then those that leave out part of a sentence.
    expect(spans[0]).toEqual([34, 35, 36]);
    const all = options.find((/** @type {any} */ o) => o.pages.join() === '35,36,37');
    expect(all.leftOut).toEqual(['25.1', '27.8']);
    expect(all.sentences).toHaveLength(22);
    expect(all.notes).toEqual([expect.stringContaining('page 35 finish a sentence from page 34'), expect.stringContaining('last sentence of page 37 goes on on page 38')]);
  });

  test('a moment that runs over a page keeps both its parts', async () => {
    const { data, spans } = await reading(cut(26), undefined, '26.8');
    expect(data.moment.sentences).toEqual(['26.8', '27.1']);
    expect(data.plan.acts[2].scenes.at(-1).sentences.slice(-2)).toEqual(['26.8', '27.1']);
    expect(spans).toEqual([[35, 36, 37], [36, 37, 38], [36, 37]]);
  });

  test('completing a sentence from the page before does not look like telling another event', async () => {
    const { data } = await reading(cut(25));
    const last = data.plan.acts[2].scenes.at(-1);
    expect(last.sentences).toEqual(expect.arrayContaining(['25.8', '26.1', '26.4']));
    expect(data.notices.filter((/** @type {any} */ n) => /before “|out of order/.test(n.text))).toEqual([]);
  });

  test('beside a skipped page they go the other way, and say why', async () => {
    const { spans, limits, page } = await reading(undefined, { skip: [27] });
    expect(spans).toEqual([[34, 35, 36], [35, 36]]);
    expect(limits).toEqual([expect.stringContaining("Page 37 is not loaded")]);
    expect((await settle(page)).approvals.plan.state).toBe('approved');
  });

  test('a page that stands alone has none, and the page says what to do', async () => {
    const { spans, limits, approvals, data } = await reading(undefined, { skip: [25, 27] });
    expect([spans, data.plan.readingPages]).toEqual([[], null]);
    expect(limits.at(-1)).toContain('page 36 stands alone');
    expect(approvals.plan.problems).toContain('There are no reading pages that can be used.');
  });

  test('at the end of the book they go back', async () => {
    const { spans, limits } = await reading(undefined, undefined, '45.3');
    expect(spans).toEqual([[53, 54, 55], [54, 55]]);
    expect(limits).toEqual(['Page 55 is the last page that is loaded.']);
  });
});

describe('preparing the source sentences', () => {
  const ENGLISH = `${HOME}/english.json`;
  const SPOKEN = `${HOME}/spoken-source.json`;
  const WORK = 'work/life/claude/spoken/1';
  /** @type {ReviewPage} */
  let page;
  beforeEach(async () => {
    await approvedList();
    page = await review();
    await page.save('reading-pages', { scans: [26, 27] });
  });

  /** The IDs Claude is asked for. */
  const asked = async () => (await shop.text(`${WORK}/input.txt`)).split('\n').filter(Boolean).map((line) => line.split(' | ')[0]);
  /** @param {string[]} ids */
  const answer = (ids) => ids.map((id) => `SPOKEN | ${id} | ಅವತ್ತು ನಾನು ಹೋಗಿ ಮಾತಾಡ್ದೆ, ${id}.`);

  test('every sentence of the plan and the reading pages gets English, paid for once', async () => {
    expect(await shop.run('translate life 1 --yes')).toMatchObject({ code: 1, said: expect.stringContaining("translate can't start: plan is waiting") });
    await settle(page);
    // One never comes at first, and the model answers for one it was not asked about.
    let first = true;
    answers({ english: (ids) => usualReplies.english([...ids.filter((id) => id !== '28.3' || !first || (first = false)), '1.1']) });
    const { code, said } = await shop.run('translate life 1 --yes');
    expect({ code, said }).toMatchObject({ code: 0, said: expect.stringMatching(/Put 144 sentences into English: about ₹/) });
    const english = await shop.json(ENGLISH);
    // 132 in the plan, and 12 more on pages 26 and 27.
    expect(Object.keys(english)).toHaveLength(144);
    expect(english['27.5'].en).toBe('This is what sentence 27.5 says');
    expect(english).not.toHaveProperty(['1.1']);

    answers();
    expect((await shop.run('translate life 1 --yes')).said).toContain('already in English');
    expect(shop.sarvam.requests('chat')).toEqual([]);
    // Another plan pays only for what is new.
    await page.save('sentences', { sentences: ['9.1', '9.2'], to: sceneAt((await page.look()).data, 1, 1).id });
    await settle(page);
    expect((await shop.run('status life')).said).toMatch(/translate 1 +to do: 2 of 146 sentences have no English/);
    expect((await shop.run('translate life 1 --yes')).said).toContain('Put 2 sentences into English');
  });

  test('a sentence whose English never comes is named, and the rest is kept', async () => {
    await settle(page);
    answers({ english: (ids) => usualReplies.english(ids.filter((id) => id !== '28.3')) });
    expect(await shop.run('translate life 1 --yes')).toMatchObject({ code: 1, said: expect.stringMatching(/never gave the English of 1 sentences: 28\.3|no usable answer/) });
    answers();
    expect((await shop.run('translate life 1 --yes')).code).toBe(0);
    expect(await shop.json(ENGLISH)).toHaveProperty(['28.3']);
  });

  test('Claude gets one instruction file and the numbered sentences, and the answer is loaded only when all is right', async () => {
    await shop.put('books/word-list.json', { words: [{ say: 'ನರ್ಸ್', not: 'ದಾದಿ', en: 'nurse' }] });
    await settle(page);
    expect(await shop.run('load-spoken life 1')).toMatchObject({ code: 1, said: expect.stringContaining('Run: node pipeline prepare-spoken life 1') });
    const { code, said } = await shop.run('prepare-spoken life 1');
    expect({ code, said }).toMatchObject({ code: 0, said: expect.stringMatching(/Tell Claude Code: Follow .*instructions\.md/) });
    expect(shop.sarvam.requests('chat').filter((r) => r.json.messages[1].content.includes('SPOKEN'))).toEqual([]);
    const instructions = await shop.text(`${WORK}/instructions.md`);
    for (const part of ['answer.txt', 'input.txt', 'node pipeline load-spoken life 1', '| ನರ್ಸ್ | ದಾದಿ | nurse |', 'SPOKEN | ID |', 'all 132 of them']) expect(instructions).toContain(part);
    const ids = await asked();
    // The plan's own, and not the rest of its reading pages.
    expect([ids.length, ids.includes('26.5')]).toEqual([132, false]);

    const load = () => shop.run('load-spoken life 1');
    expect(await load()).toMatchObject({ code: 1, said: expect.stringContaining('Claude has not written') });
    const good = answer(ids);
    await shop.put(`${WORK}/answer.txt`, [...good.slice(0, 5), 'Here is more:', `SPOKEN | ${ids[6]} | `, `SPOKEN | ${ids[7]} | ಅವಳು nurse ಆಗಿದ್ಲು.`, ...good.slice(8), 'SPOKEN | 1.1 | ಬೇರೆ ಮಾತು.', `SPOKEN | ${ids[10]} | ಇನ್ನೊಂದು ಸಲ.`].join('\n'));
    const refused = await load();
    expect(refused.code).toBe(1);
    for (const fault of ['line 6: it does not start with SPOKEN', `line 7: ${ids[6]} is blank`, 'line 8: "nurse" is not in Kannada letters', `${ids[5]} has no good line`, '"1.1" is not a sentence in the input', `${ids[10]} has 2 lines: keep one`]) {
      expect(refused.said).toContain(fault);
    }
    expect(await shop.files(HOME)).not.toContain(SPOKEN);

    await shop.put(`${WORK}/answer.txt`, good.join('\n'));
    expect(await load()).toMatchObject({ code: 0, said: expect.stringContaining('132 sentences now have a spoken source') });
    expect(Object.keys(await shop.json(SPOKEN))).toHaveLength(132);
    expect((await shop.run('status life')).said).toMatch(/load-spoken 1 +done/);
  });

  test('a change to the plan asks only for the new sentences, and never loses an answer', async () => {
    await settle(page);
    await shop.run('prepare-spoken life 1');
    const ids = await asked();
    await shop.put(`${WORK}/answer.txt`, answer(ids).join('\n'));
    // Changed before the answer was loaded: it is put aside, and Claude is told where.
    const { data } = await page.save('sentences', { sentences: ['9.1'], to: sceneAt((await page.look()).data, 1, 1).id });
    await settle(page);
    expect(await shop.run('load-spoken life 1')).toMatchObject({ code: 1, said: expect.stringContaining('prepare-spoken is to do') });
    await shop.run('prepare-spoken life 1');
    const [kept] = (await shop.files('work/life/replaced')).filter((f) => f.endsWith('answer.txt'));
    expect(await shop.text(kept)).toBe(answer(ids).join('\n'));
    expect(await shop.text(`${WORK}/instructions.md`)).toContain('An answer to an earlier version');
    await shop.put(`${WORK}/answer.txt`, answer(await asked()).join('\n'));
    expect((await shop.run('load-spoken life 1')).code).toBe(0);

    await page.save('sentences', { sentences: ['9.2'], to: sceneAt(data, 1, 1).id });
    await settle(page);
    await shop.run('prepare-spoken life 1');
    expect(await asked()).toEqual(['9.2']);
  });

  test("a passage is always the book's own words, and the spoken source can not become one", async () => {
    await settle(page);
    await shop.run('translate life 1 --yes');
    await shop.run('prepare-spoken life 1');
    await shop.put(`${WORK}/answer.txt`, answer(await asked()).join('\n'));
    await shop.run('load-spoken life 1');
    const spoken = (await shop.json(SPOKEN))['8.2'].spoken;

    // A step like the next ticket's, which cites what it is told to.
    const cite = (/** @type {string} */ what) =>
      shop.run('cite life 1', {
        steps: [...steps, { name: 'cite', summary: '', needs: ['plan'], forEpisode: true, options: {}, status: () => ({ state: 'to do' }), run: async ({ print }, book) => {
          const { cite, isOnItsPage } = await passagesOf(book);
          const passage = cite(what);
          print(JSON.stringify([passage, isOnItsPage(passage), isOnItsPage({ ...passage, kn: spoken }), isOnItsPage({ ...passage, page: 19, scan: 9 })]));
        } }],
      });
    const [passage, isReal, isSpokenReal, isOnAnother] = JSON.parse((await cite('8.2')).said);
    const [record] = (await shop.pages(`${HOME}/pages`)).filter((r) => r.scan === 8);
    expect(passage).toEqual({ page: 18, scan: 8, kn: record.paragraphs[0].sentences[1].kn, en: 'This is what sentence 8.2 says', editionNote: null });
    expect([isReal, isSpokenReal, isOnAnother]).toEqual([true, false, false]);
    // Words are no way to ask for one, and the file has nothing in the shape of one.
    expect(await cite(spoken)).toMatchObject({ code: 1, said: expect.stringContaining('The book has no sentence') });
    for (const entry of Object.values(await shop.json(SPOKEN))) expect(Object.keys(entry).sort()).toEqual(['from', 'spoken']);
  });
});
