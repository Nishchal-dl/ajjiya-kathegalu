// Where published files go, and all spending together. Nothing here can reach Cloudflare: wrangler is
// told to use its own storage on this laptop, and every test has a wrangler.jsonc of its own.
import { readFile } from 'node:fs/promises';
import { beforeEach, describe, expect, test } from 'vitest';
import { cloudStorage } from '../../pipeline/storage.js';
import { longLife } from '../invented-books/long-life.js';
import { theApp } from './the-app.js';
import { workshop } from './workshop.js';

/** @type {import('./workshop.js').Workshop} */
let shop;
beforeEach(async () => {
  shop = await workshop();
});

/** The preview through wrangler, as the real project reaches it. @param {string} database Its ID. */
async function preview(database) {
  await shop.put('wrangler.jsonc', {
    name: 'invented',
    compatibility_date: '2026-12-01',
    env: { preview: { d1_databases: [{ binding: 'DB', database_name: 'invented-preview', database_id: database }], r2_buckets: [{ binding: 'FILES', bucket_name: 'invented-preview' }] } },
  });
  return () => cloudStorage('preview', { config: shop.path('wrangler.jsonc'), target: ['--local', '--persist-to', shop.path('state')] });
}

describe("the project owner's Cloudflare", () => {
  test('is explained until it is set up, before anything is sent', async () => {
    const openStorage = await preview('PASTE-PREVIEW-DATABASE-ID-HERE');
    const { settings } = longLife(2);
    await shop.put('books/life/settings.json', settings);
    const { code, said } = await shop.run('put-back life', { openStorage });
    expect(code).toBe(1);
    for (const step of ['npx wrangler login', 'npx wrangler d1 create invented-preview', 'npx wrangler r2 bucket create invented-preview', 'under env.preview', 'npm run deploy:preview']) expect(said).toContain(step);
    expect((await shop.run('spend', { openStorage })).said).toMatch(/Preview +not known: The preview version has no database yet/);
  });

  test('keeps files and tells what was spent, through wrangler', async () => {
    const storage = await (await preview('00000000-0000-4000-8000-000000000000'))();
    await shop.put('page.json', '{"ಮಗು":1}');
    expect(await storage.get('live/book/life.json')).toBe(null);
    await storage.put('live/book/life.json', shop.path('page.json'), 'application/json');
    expect(Buffer.from(/** @type {Uint8Array} */ (await storage.get('live/book/life.json'))).toString('utf8')).toBe('{"ಮಗು":1}');
    await expect(storage.spent()).rejects.toThrow('the preview database has no tables yet. Run: npm run deploy:preview');
  }, 90_000);
});

test('spend adds the pipeline, the preview and live together, and never takes what it cannot see for nothing', async () => {
  await shop.put('books/spending.jsonl', `${JSON.stringify({ id: 'a', state: 'finished', at: '', step: 'read', book: 'life', episode: null, service: 'vision-parse', usage: { pages: 1 }, rupees: 12.5 })}\n`);
  /** @param {'preview' | 'live'} version @param {number[]} rupees */
  const spent = async (version, rupees) => {
    const app = await theApp(shop, version);
    try {
      const [table] = /CREATE TABLE spending[\s\S]*?STRICT/.exec(await readFile('worker/migrations/0001_listeners.sql', 'utf8')) ?? [];
      await app.DB.prepare(/** @type {string} */ (table)).run();
      for (const [i, one] of rupees.entries()) await app.DB.prepare('INSERT INTO spending (day, service, rupees) VALUES (?1, ?2, ?3)').bind(`2026-12-0${i + 1}`, 'sarvam-prism', one).run();
    } finally {
      await app.close();
    }
  };
  await spent('preview', [1.25, 2]);
  const { code, said } = await shop.run('spend');
  expect(code).toBe(0);
  expect(said).toMatch(/Pipeline +₹12\.50 of ₹700\nPreview +₹3\.25\nLive +not known: .*no database\nTogether +at least ₹15\.75 of ₹1,000, without what is not known above/);
  await spent('live', [4]);
  expect((await shop.run('spend')).said).toMatch(/Live +₹4\.00\nTogether +₹19\.75 of ₹1,000$/);
  expect(await shop.run('spend life')).toMatchObject({ code: 1, said: expect.stringContaining('Usage: node pipeline spend') });
});
