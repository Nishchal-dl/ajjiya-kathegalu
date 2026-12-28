import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { settings } from '../invented-books/printed.js';
import { paidRun } from '../../pipeline/paid.js';
import { usageOf } from '../../shared/sarvam.js';
import { scanPdf, workshop } from './workshop.js';

/** @type {import('./workshop.js').Workshop} */
let shop;
beforeEach(async () => {
  shop = await workshop();
});

/** A scan of `count` pages, all wanted. @param {string} book @param {number} count */
async function scanBook(book, count) {
  await shop.put(`books/${book}/settings.json`, { ...settings, ranges: [{ images: [1, count], pages: [11, count + 10] }], skip: [] });
  await shop.put(`work/${book}/source/scan.pdf`, await scanPdf(count));
}
const wordsOn = (/** @type {number} */ scan) => `ಇದು ಚಿತ್ರ ${scan} ಆಗಿದೆ.`;
/** @param {string} book */
const wordsRead = async (book) => (await shop.pages(`work/${book}/unconfirmed/pages`)).map((p) => p.paragraphs[0].sentences[0].kn);
const numbers = (/** @type {number} */ first, /** @type {number} */ last) => Array.from({ length: last - first + 1 }, (_, i) => first + i);

/** @param {number} rupees @param {object} [more] */
const spent = (rupees, more) =>
  shop.put('books/spending.jsonl', JSON.stringify({ id: 'before', state: 'finished', at: '', step: 'read', book: 'other', episode: null, service: 'vision-parse', usage: {}, rupees, ...more }) + '\n');
const total = async () => Number(/used ₹([\d.]+) of ₹700/.exec((await shop.run('status')).said)?.[1]);

/** An invented step with an episode, as a later one would add it: one paid request for each text. @type {import('../../pipeline/steps.js').Step} */
const voice = {
  name: 'voice',
  needs: [],
  summary: '',
  options: { yes: '' },
  forEpisode: true,
  async run(context, book, episode) {
    const texts = ['ಒಂದು', 'ಎರಡು', 'ಮೂರು'].map((word) => word.repeat(100));
    await paidRun(context, {
      step: 'voice',
      book,
      episode,
      doing: 'Voice 3 lines',
      together: 1,
      jobs: texts.map((text, i) => ({
        key: `line-${i}`,
        estimate: [['bulbul:v4-pro', usageOf.speak(text)]],
        run: ({ sarvam }) => sarvam.speak({ model: 'bulbul:v4-pro', text, speaker: 'suchitra_kn_narration', pace: 0.85 }),
      })),
    });
  },
  status: () => ({ state: 'to do' }),
};

test('a scan is sent at most 20 pages at a time, and every page keeps its own words', async () => {
  await scanBook('hole', 47);
  shop.print(wordsOn);
  expect(await shop.run('read hole --yes')).toMatchObject({ code: 0 });
  expect((await shop.sent()).sort((a, b) => a[0] - b[0])).toEqual([numbers(1, 20), numbers(21, 40), numbers(41, 47)]);
  expect(await wordsRead('hole')).toEqual(numbers(1, 47).map(wordsOn));
});

describe('the estimate', () => {
  test('is shown before anything is sent, and only a yes goes on', async () => {
    await scanBook('hole', 47);
    const no = await shop.run('read hole', { answers: ['no'] });
    expect(no).toMatchObject({ code: 1, asked: [expect.stringContaining('yes')] });
    expect(no.said).toContain('Read 47 scanned pages with Sarvam Vision: about ₹23.50');
    expect(no.said).toContain('The pipeline has used ₹0.00 of ₹700.');
    expect(shop.sarvam.requests()).toEqual([]);
    expect(await shop.spending()).toEqual([]);

    expect(await shop.run('read hole', { answers: ['yes'] })).toMatchObject({ code: 0 });
    expect(await total()).toBe(23.5);
  });

  test('says loudly when a price is a guess or has run out', async () => {
    await scanBook('hole', 1);
    expect((await shop.run('read hole')).said).not.toContain('WARNING');
    expect((await shop.run('voice hole 1', { steps: [voice] })).said).toMatch(/WARNING: the price of bulbul:v4-pro is NOT CONFIRMED/);

    /** @type {import('../../pipeline/steps.js').Step} */
    const write = {
      ...voice,
      name: 'write',
      forEpisode: false,
      run: async (context, book) =>
        void (await paidRun(context, { step: 'write', book, doing: 'Write', jobs: [{ key: 'a', estimate: [['sarvam-105b', { inputTokens: 1e6, outputTokens: 1e6 }]], run: async () => 0 }] })),
    };
    const inTime = await shop.run('write hole', { steps: [write] });
    expect(inTime.said).toContain('about ₹35.00');
    expect(inTime.said).not.toContain('WARNING');
    shop.clock.time = Date.parse('2027-01-01T06:00:00Z');
    expect((await shop.run('write hole', { steps: [write] })).said).toMatch(/WARNING: the price of sarvam-105b ENDED on 2026-12-31/);
  });

  test('needs a key, and says which', async () => {
    await scanBook('hole', 1);
    expect(await shop.run('read hole --yes', { env: { SARVAM_ADDRESS: shop.sarvam.address } })).toMatchObject({ code: 1, said: expect.stringContaining('SARVAM_API_KEY') });
  });
});

describe('limits', () => {
  test('a command stops before the request that would take the pipeline past ₹700, and keeps what it paid for', async () => {
    await scanBook('hole', 47);
    shop.print(wordsOn);
    await spent(689.9);
    const { code, said } = await shop.run('read hole --yes');
    expect(code).toBe(1);
    expect(said).toContain('may cross a limit');
    expect(said).toContain("the pipeline's limit of ₹700");
    expect(shop.sarvam.requests('parse')).toHaveLength(1);
    expect(await total()).toBeLessThanOrEqual(700);
    expect((await shop.run('status hole')).said).toMatch(/read +to do: was stopped with (20|7) pages read/);
  });

  test('an episode stops at ₹60, and another episode is not held back', async () => {
    await scanBook('hole', 1);
    // Each line can cost ₹0.80 or ₹1.
    await spent(58.5, { book: 'hole', episode: 2 });
    const { code, said } = await shop.run('voice hole 2 --yes', { steps: [voice] });
    expect(code).toBe(1);
    expect(said).toContain('₹60 for an episode');
    expect(shop.sarvam.requests('speak')).toHaveLength(1);
    expect(await shop.run('voice hole 3 --yes', { steps: [voice] })).toMatchObject({ code: 0 });
  });

  test('two commands at the same time cannot pass one together', async () => {
    await Promise.all(['hole', 'galigudda'].map((book) => scanBook(book, 40)));
    await spent(675);
    const both = await Promise.all(['hole', 'galigudda'].map((book) => shop.run(`read ${book} --yes`)));
    expect(both.map((r) => r.code)).toContain(1);
    expect(shop.sarvam.requests('parse')).toHaveLength(2);
    expect(await total()).toBe(695);
  });

  test('a log that cannot be read stops all spending', async () => {
    await scanBook('hole', 1);
    await shop.put('books/spending.jsonl', '{"id":"a","rup');
    expect(await shop.run('read hole --yes')).toMatchObject({ code: 1, said: expect.stringContaining('Line 1') });
    expect(shop.sarvam.requests()).toEqual([]);
  });
});

describe('failures', () => {
  test('a service error is tried again three times, waiting longer each time', async () => {
    await scanBook('hole', 1);
    shop.sarvam.reply('parse', { fault: 'overloaded' }, { times: 3 });
    expect(await shop.run('read hole --yes')).toMatchObject({ code: 0 });
    expect(shop.sarvam.requests('parse')).toHaveLength(4);
    const [first, second, third] = shop.clock.waits;
    expect(first < second && second < third).toBe(true);
  });

  test('after the third retry it stops, and a rerun sends only what is missing', async () => {
    await scanBook('hole', 47);
    shop.print(wordsOn);
    // The request in the middle fails, by its size: only the last has 7 pages.
    let broken = true;
    shop.sarvam.reset();
    shop.sarvam.reply('parse', ({ file }) => (broken && file?.pages === 7 ? { fault: 'error' } : { value: numbers(1, file?.pages ?? 0).map(String) }), { always: true });
    const { code, said } = await shop.run('read hole --yes');
    expect(code).toBe(1);
    expect(said).toContain("Sarvam didn't answer properly");
    expect(shop.sarvam.requests('parse')).toHaveLength(6);

    broken = false;
    const again = await shop.run('read hole', { answers: ['yes'] });
    expect(again.said).toContain('40 pages were read before');
    expect(again.said).toContain('about ₹3.50');
    expect(again.code).toBe(0);
    expect(shop.sarvam.requests('parse')).toHaveLength(7);
    expect(await total()).toBe(23.5);
  });

  test('empty credits are named, and not tried again or counted', async () => {
    await scanBook('hole', 1);
    shop.sarvam.reply('parse', { fault: 'no-credits' });
    expect(await shop.run('read hole --yes')).toMatchObject({ code: 1, said: expect.stringMatching(/credits are used up \(402\)/) });
    expect(shop.sarvam.requests('parse')).toHaveLength(1);
    expect(await total()).toBe(0);
  });

  test('a wrong key and a refused request are not tried again', async () => {
    await scanBook('hole', 1);
    expect(await shop.run('read hole --yes', { env: { ...shop.env, SARVAM_API_KEY: 'invalid' } })).toMatchObject({ code: 1, said: expect.stringContaining('SARVAM_API_KEY') });
    expect(shop.sarvam.requests('parse')).toHaveLength(1);
  });

  test('a reply that never comes is given up on, then tried again', async () => {
    await scanBook('hole', 1);
    shop.sarvam.reply('parse', { fault: 'timeout' });
    shop.sarvam.reply('parse', { delay: 30 });
    expect(await shop.run('read hole --yes', { sarvam: { timeouts: { parse: 1000 } } })).toMatchObject({ code: 0 });
    expect((await shop.spending()).map((e) => e.result).filter(Boolean)).toEqual(['timeout', 'ok']);
  });

  test('when the reply is lost after Sarvam did the work, the repeat finds the same job and is charged once', async () => {
    await scanBook('hole', 20);
    shop.sarvam.reply('parse', { fault: 'lost' });
    expect(await shop.run('read hole --yes')).toMatchObject({ code: 0 });
    const [first, second] = shop.sarvam.requests('parse');
    expect(first.once).toBeTruthy();
    expect(second.once).toBe(first.once);
    expect(await total()).toBe(10);
  });

  test('a command stopped after Sarvam took the job collects its result without paying again', async () => {
    await scanBook('hole', 20);
    shop.print(wordsOn);
    shop.sarvam.reply('parse-status', { fault: 'error' }, { times: 4 });
    expect(await shop.run('read hole --yes')).toMatchObject({ code: 1 });
    expect(await shop.run('read hole')).toMatchObject({ code: 0, asked: [] });
    expect(shop.sarvam.requests('parse')).toHaveLength(1);
    expect(await total()).toBe(10);
    expect(await wordsRead('hole')).toEqual(numbers(1, 20).map(wordsOn));
  });

  test('so does one whose program was killed', async () => {
    await scanBook('hole', 20);
    shop.print(wordsOn);
    shop.sarvam.reply('parse-status', { fault: 'timeout' });
    const program = spawn(process.execPath, [fileURLToPath(new URL('../../pipeline', import.meta.url)), 'read', 'hole', '--yes'], {
      env: { ...process.env, ...shop.env, PIPELINE_FOLDER: shop.root },
      stdio: ['ignore', 'pipe', 'inherit'],
    });
    await vi.waitFor(() => expect(shop.sarvam.requests('parse-status')).toHaveLength(1), { timeout: 20_000 });
    const ended = once(program, 'exit');
    program.kill('SIGKILL');
    await ended;

    expect(await shop.run('read hole')).toMatchObject({ code: 0, asked: [] });
    expect(shop.sarvam.requests('parse')).toHaveLength(1);
    expect(await wordsRead('hole')).toEqual(numbers(1, 20).map(wordsOn));
  });

  test('pages Sarvam could not read are sent again alone', async () => {
    await scanBook('hole', 20);
    let torn = true;
    shop.print((scan) => (torn && scan === 13 ? null : wordsOn(scan)));
    expect(await shop.run('read hole --yes')).toMatchObject({ code: 1, said: expect.stringContaining("couldn't read images 13") });
    torn = false;
    expect(await shop.run('read hole --yes')).toMatchObject({ code: 0 });
    expect(await shop.sent()).toEqual([numbers(1, 20), [13]]);
    expect(await wordsRead('hole')).toEqual(numbers(1, 20).map(wordsOn));
  });

  test('a job that failed is sent as a new one', async () => {
    await scanBook('hole', 2);
    shop.sarvam.reply('parse', { value: [null, null] });
    expect(await shop.run('read hole --yes')).toMatchObject({ code: 1, said: expect.stringContaining('failed') });
    expect(await shop.run('read hole --yes')).toMatchObject({ code: 0 });
    const [first, second] = shop.sarvam.requests('parse');
    expect(second.once).not.toBe(first.once);
  });
});

test('the log has every paid request, with failures that may be charged, and no words or key', async () => {
  await scanBook('hole', 2);
  shop.sarvam.reply('parse', { fault: 'busy' });
  shop.sarvam.reply('parse', { fault: 'error' });
  await shop.run('read hole --yes');
  const log = await shop.spending();
  expect(log.filter((e) => e.state === 'finished')).toMatchObject([
    { step: 'read', book: 'hole', episode: null, service: 'vision-parse', result: 'busy', charged: 'no', rupees: 0 },
    { result: 'service', charged: 'maybe', rupees: 1, usage: { pages: 2 } },
    { result: 'ok', charged: 'yes', rupees: 1, usage: { pages: 2 } },
  ]);
  expect(log.filter((e) => e.state === 'started')).toHaveLength(3);
  expect(JSON.stringify(log)).not.toMatch(/test-key|\p{Script=Kannada}/u);
});

test('requests are held to the number a minute that Sarvam allows', async () => {
  await scanBook('hole', 1);
  /** @type {import('../../pipeline/steps.js').Step} */
  const many = {
    ...voice,
    name: 'many',
    forEpisode: false,
    run: async (context, book) => {
      await paidRun(context, {
        step: 'many',
        book,
        doing: 'Ask',
        jobs: Array.from({ length: 61 }, (_, i) => ({
          key: String(i),
          estimate: [['sarvam-105b', { inputTokens: 30, outputTokens: 50 }]],
          run: ({ sarvam }) => sarvam.chat({ messages: [{ role: 'user', content: 'ಮಳೆ' }], maxTokens: 50 }),
        })),
      });
    },
  };
  const started = shop.clock.now();
  expect(await shop.run('many hole --yes', { steps: [many] })).toMatchObject({ code: 0 });
  expect(shop.sarvam.requests('chat')).toHaveLength(61);
  expect(shop.clock.now() - started).toBeGreaterThanOrEqual(60_000);
});

test('invented replies are kept out of the real project', async () => {
  await scanBook('hole', 1);
  expect(await shop.run('read hole --yes', { isProject: true })).toMatchObject({ code: 1, said: expect.stringContaining('PIPELINE_FOLDER') });
});
