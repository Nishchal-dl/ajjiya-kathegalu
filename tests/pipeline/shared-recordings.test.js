import { readFile } from 'node:fs/promises';
import { beforeEach, describe, expect, test } from 'vitest';
import { published } from '../../shared/published.js';
import { theApp } from './the-app.js';
import { clip, reviewPage, workshop } from './workshop.js';

/** @type {import('./workshop.js').Workshop} */
let shop;
/** Seconds of sound that a clip has besides those for its words. */
let more = 0;
beforeEach(async () => {
  shop = await workshop();
  await shop.put('recordings/wording.json', await readFile('recordings/wording.json', 'utf8'));
  more = 0;
  // Each version sounds different, by its length.
  shop.sarvam.reply('speak', ({ json }) => ({ value: clip({ before: 0.1, sound: 0.1 + more + [...json.text].length / 200, after: 0.1 }) }), { always: true });
});
const open = () => reviewPage(shop, 'recordings', 'recordings');
/** @param {Awaited<ReturnType<typeof open>>} page @param {(what: string) => boolean} which */
async function approve(page, which) {
  for (const [what, { print, state }] of Object.entries((await page.look()).approvals)) {
    if (which(what) && state !== 'approved') expect(await page.save('approve', { what, print })).toMatchObject({ status: 200 });
  }
}
const isWording = (/** @type {string} */ what) => what.startsWith('wording:');

test('the project has words for every kind that the app plays, which keep every rule and wait for the owner', async () => {
  const page = await open();
  const { data, approvals, book } = await page.look();
  expect(book).toBe(null);
  expect(Object.values(approvals).map((a) => a.state)).toEqual(Array(14).fill('none'));
  for (const { kind } of data.kinds) expect({ kind, problems: approvals[`wording:${kind}`].problems }).toEqual({ kind, problems: [] });
  // The published shape has the same kinds and numbers of versions.
  const recordings = Object.fromEntries(data.kinds.map((/** @type {any} */ k) => [k.kind, k.versions.map((/** @type {any} */ one) => ({ kn: one.kn, en: one.en, file: 'public/recordings/x.mp3', seconds: 1 }))]));
  expect(() => published('recordings', { format: 1, recordings })).not.toThrow();
  expect(recordings.bridging).toHaveLength(8);
});

test('words that break a rule cannot be approved', async () => {
  const page = await open();
  const { data } = await page.look();
  /** @param {string} kind @param {string} kn @param {RegExp} problem */
  const refused = async (kind, kn, problem) => {
    const [, ...others] = data.kinds.find((/** @type {any} */ k) => k.kind === kind).versions.map((/** @type {any} */ one) => ({ kn: one.kn, en: one.en }));
    const { approvals } = await page.save('words', { kind, versions: [{ kn, en: 'Something' }, ...others] });
    expect(approvals[`wording:${kind}`].problems.join()).toMatch(problem);
    expect(await page.save('approve', { what: `wording:${kind}`, print: approvals[`wording:${kind}`].print })).toMatchObject({ status: 409 });
  };
  await refused('thinking', 'ತಡಿ ಮಗಳೇ.', /calls the listener "ಮಗಳೇ"\. She only says ಮಗು/);
  await refused('apology', 'ಕ್ಷಮಿಸು ಪುಟ್ಟ.', /calls the listener "ಪುಟ್ಟ"/);
  await refused('ai-character', 'ನಾನು ನಿಜವಾದ ಅಜ್ಜಿ ಮಗು.', /does not say that she is an AI/);
  await refused('reaction', 'ಹೌದಾ ಮಗು?', /asks something/);
  await refused('off-topic', 'ಈಗ story ಕೇಳು ಮಗು.', /"story", which is not in Kannada letters/);
  const { approvals } = await page.save('words', { kind: 'not-sure', versions: data.kinds.find((/** @type {any} */ k) => k.kind === 'not-sure').versions.slice(1).map((/** @type {any} */ one) => ({ kn: one.kn, en: one.en })) });
  expect(approvals['wording:not-sure'].problems).toEqual(['It has 2 versions, and needs 3 to 4.']);
});

describe('voicing and publishing them', () => {
  test('each approved version is voiced once with v4 Pro, and the app uses them when their sound is approved too', async () => {
    expect(await shop.run('voice-recordings --yes')).toMatchObject({ code: 1, said: expect.stringContaining('you have not approved the words of thinking, not-in-book') });
    expect(await shop.run('publish-recordings')).toMatchObject({ code: 1, said: expect.stringMatching(/not approved the words[\s\S]*41 of 41 are not voiced[\s\S]*how they sound/) });
    expect(shop.sarvam.requests('speak')).toEqual([]);

    const page = await open();
    await approve(page, isWording);
    expect(await shop.run('voice-recordings', { answers: ['no'] })).toMatchObject({ code: 1, asked: [expect.stringContaining('yes')] });
    expect(await shop.run('voice-recordings --yes')).toMatchObject({ code: 0, said: expect.stringMatching(/Record 41 shared recordings with v4 Pro: about ₹/) });
    const requests = shop.sarvam.requests('speak').map((r) => r.json);
    expect(requests).toHaveLength(41);
    expect(new Set(requests.map((r) => `${r.model} ${r.speaker} ${r.pace}`))).toEqual(new Set(['bulbul:v4-pro suchitra_kn_narration 0.85']));
    expect((await shop.run('voice-recordings --yes')).said).toContain('All of them are voiced');
    expect((await shop.spending())[0]).toMatchObject({ step: 'voice-recordings', episode: null });

    expect(await shop.run('publish-recordings')).toMatchObject({ code: 1, said: expect.stringContaining('not approved how they sound') });
    const { data } = await page.look();
    expect((await fetch(`${page.address}/files/recordings/${data.kinds[0].versions[0].sound}`)).headers.get('Content-Type')).toBe('audio/mpeg');
    await approve(page, (what) => what === 'voice');
    expect(await shop.run('publish-recordings')).toMatchObject({ code: 0, said: expect.stringMatching(/41 shared recordings are in the preview .* new files/) });
    const app = await theApp(shop);
    try {
      const { recordings } = await app.json('/api/recordings');
      expect(recordings.thinking.map((/** @type {any} */ one) => one.kn)).toEqual(data.kinds[0].versions.map((/** @type {any} */ one) => one.kn));
      expect((await app.ask(recordings.bridging[7].file.replace('public/', '/files/'))).status).toBe(200);
      expect(await app.keys('backup/recordings/')).toHaveLength(1);
    } finally {
      await app.close();
    }

    // One that sounds wrong is voiced again alone, and its sound approved again.
    expect(await shop.run('voice-recordings --yes --again reaction-9')).toMatchObject({ code: 1 });
    more = 1;
    expect(await shop.run('voice-recordings --yes --again reaction-2')).toMatchObject({ code: 0 });
    expect(shop.sarvam.requests('speak')).toHaveLength(42);
    expect((await page.look()).approvals.voice.state).toBe('changed');

    // New words for one ask only about that one.
    const thinking = data.kinds[0].versions.map((/** @type {any} */ one) => ({ kn: one.kn, en: one.en }));
    await page.save('words', { kind: 'thinking', versions: [{ ...thinking[0], kn: 'ಇರು ಮಗು.' }, ...thinking.slice(1)] });
    expect(await shop.run('voice-recordings --yes')).toMatchObject({ code: 1, said: expect.stringContaining('the words of thinking. Run') });
    await approve(page, isWording);
    expect(await shop.run('voice-recordings --yes')).toMatchObject({ code: 0, said: expect.stringContaining('Record 1 shared recording ') });
  });
});
