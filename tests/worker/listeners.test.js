import { env, exports } from 'cloudflare:workers';
import { beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import galigudda from '../invented-books/galigudda.js';
import holeyaDari from '../invented-books/holeya-dari.js';
import { publishedFiles } from '../invented-books/index.js';

const SITE = 'https://ajji.test';
const [first] = holeyaDari.episodes;
const scenes = first.acts.flatMap((act) => act.scenes.map((scene) => ({ act: act.id, scene: scene.id, line: scene.lines[0].id })));

beforeAll(async () => {
  for (const { key, body, contentType } of await publishedFiles()) await env.FILES.put(key, body, { httpMetadata: { contentType } });
});
beforeEach(async () => void (await env.DB.batch([env.DB.prepare('DELETE FROM progress'), env.DB.prepare('DELETE FROM listeners')])));

/** A browser: it keeps the cookie it is given and sends it back. */
function browser() {
  let cookie = '';
  /** @param {string} path @param {RequestInit} [init] */
  const ask = async (path, init) => {
    const headers = new Headers(init?.headers);
    if (cookie) headers.set('Cookie', `other=1; ${cookie}`);
    const response = await exports.default.fetch(new Request(SITE + path, { redirect: 'manual', ...init, headers }));
    cookie = response.headers.get('Set-Cookie')?.split(';')[0] ?? cookie;
    return response;
  };
  /** @param {object} [place] @param {Record<string, string>} [headers] */
  const save = (place, headers) =>
    ask('/api/progress', {
      method: 'PUT',
      headers: { Origin: SITE, 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify({ book: 'holeya-dari', episode: 1, act: null, scene: null, line: first.opening[0].id, finished: false, ...place }),
    });
  return { ask, save, me: async () => (await ask('/api/me')).json(), cookie: () => cookie };
}
const listeners = async () => (await env.DB.prepare('SELECT count(*) AS n FROM listeners').first('n'));

describe('being remembered', () => {
  test('starts when an episode starts, not when the shelf is viewed', async () => {
    const { ask, me, save } = browser();
    await ask('/api/books');
    const looked = await ask('/api/me');
    expect(looked.headers.get('Set-Cookie')).toBeNull();
    expect(await looked.json()).toEqual({ link: null, name: null, places: [] });
    expect(await listeners()).toBe(0);

    expect((await save()).status).toBe(204);
    expect(await listeners()).toBe(1);
    expect(await me()).toEqual({
      link: expect.stringMatching(/^\/l\/[0-9a-f]{40}$/),
      name: null,
      places: [{ book: 'holeya-dari', episode: 1, act: null, scene: null, line: first.opening[0].id, finished: false }],
    });
  });

  test('uses one lasting cookie that scripts cannot read and other sites cannot send', async () => {
    const { ask, save } = browser();
    const made = (await save()).headers.get('Set-Cookie');
    expect(made).toMatch(/^listener=[0-9a-f]{40}; Path=\/; Max-Age=34560000; HttpOnly; SameSite=Lax; Secure$/);
    expect((await save()).headers.get('Set-Cookie')).toBeNull();
    // Each visit makes it last longer.
    const visit = await ask('/api/me');
    expect(visit.headers.get('Set-Cookie')).toBe(made);
    expect(visit.headers.get('Cache-Control')).toBe('no-store');
  });

  test('gives every listener a code of their own', async () => {
    const [a, b] = [browser(), browser()];
    await a.save();
    await b.save();
    expect((await a.me()).link).not.toBe((await b.me()).link);
  });

  test('never takes up a code that somebody made up', async () => {
    const made = 'a'.repeat(40);
    const { save, ask, cookie } = browser();
    const response = await ask('/api/me', { headers: { Cookie: `listener=${made}` } });
    expect(await response.json()).toEqual({ link: null, name: null, places: [] });
    await save({}, { Cookie: `listener=${made}` });
    expect(cookie()).not.toContain(made);
    expect(await listeners()).toBe(1);
  });
});

describe('the saved place', () => {
  test('is the latest scene of each episode, with the last one heard first', async () => {
    const { me, save } = browser();
    for (const [hour, place] of [scenes[2], { book: 'galigudda', line: galigudda.episodes[0].opening[0].id }, scenes[1]].entries()) {
      vi.setSystemTime(Date.UTC(2026, 0, 1, hour));
      await save(place);
    }
    vi.useRealTimers();
    const { places } = await me();
    expect(places.map((/** @type {any} */ p) => [p.book, p.act, p.scene])).toEqual([
      ['holeya-dari', scenes[1].act, scenes[1].scene],
      ['galigudda', null, null],
    ]);
  });

  test('never loses the furthest line or that the episode was finished', async () => {
    const { me, save } = browser();
    const last = first.ending.lines[1].id;
    const furthest = async () => (await me()).places[0];
    await save(scenes[1]);
    await save({ ...scenes[0] });
    expect(await furthest()).toMatchObject({ scene: scenes[0].scene, line: scenes[1].line });
    await save({ line: last, finished: true });
    await save({ ...scenes[1], finished: false });
    await save({ ...scenes[1], finished: false });
    expect(await furthest()).toMatchObject({ scene: scenes[1].scene, line: last, finished: true });
  });

  test('moves on from a line that is no longer in the episode, and never back to one', async () => {
    const { me, save } = browser();
    await save({ line: 'gonegonegone' });
    await save(scenes[1]);
    expect((await me()).places[0].line).toBe(scenes[1].line);
    await save({ line: 'gonegonegone' });
    expect((await me()).places[0].line).toBe(scenes[1].line);
  });

  test('is only ever the listener’s own', async () => {
    const [a, b] = [browser(), browser()];
    await a.save(scenes[2]);
    await b.save(scenes[0]);
    expect((await a.me()).places).toMatchObject([{ scene: scenes[2].scene }]);
    expect((await b.me()).places).toMatchObject([{ scene: scenes[0].scene }]);
    // A listener named in the request itself is refused, not obeyed.
    const code = (await a.me()).link.slice(3);
    expect((await b.save({ listener: code })).status).toBe(400);
    expect((await a.me()).places).toMatchObject([{ scene: scenes[2].scene }]);
  });
});

describe('a save is refused', () => {
  test.each([
    ['from another site', { Origin: 'https://elsewhere.test' }],
    ['from a hidden origin', { Origin: 'null' }],
  ])('%s', async (_, headers) => {
    expect((await browser().save({}, headers)).status).toBe(403);
    expect(await listeners()).toBe(0);
  });

  test('when it does not say where it comes from', async () => {
    expect((await browser().ask('/api/progress', { method: 'PUT', body: '{}' })).status).toBe(403);
  });

  test.each([
    ['an unknown book', { book: 'no-such-book' }, 404],
    ['an unknown episode', { episode: 9 }, 404],
    ['a book name that is a path', { book: '../books' }, 400],
    ['an episode that is no number', { episode: '1' }, 400],
    ['a scene that is no ID', { scene: "x' OR 1=1" }, 400],
    ['a missing answer', { finished: undefined }, 400],
    ['a number for finished', { finished: 1 }, 400],
    ['something extra', { name: 'x' }, 400],
    ['far too much', { line: 'x'.repeat(5000) }, 400],
  ])('with %s', async (_, place, status) => {
    expect((await browser().save(place)).status).toBe(status);
    expect(await listeners()).toBe(0);
  });

  test.each([['not json', { 'Content-Type': 'application/json' }], ['{}', { 'Content-Type': 'text/plain' }]])('when it is not JSON: %s', async (body, headers) => {
    const response = await browser().ask('/api/progress', { method: 'PUT', body, headers: { Origin: SITE, ...headers } });
    expect(response.status).toBe(400);
  });
});

describe('a private link', () => {
  test('brings the listener back on another device, with the app', async () => {
    const [phone, laptop] = [browser(), browser()];
    await phone.save(scenes[1]);
    const { link } = await phone.me();
    const opened = await laptop.ask(link);
    expect(opened.status).toBe(200);
    expect(opened.headers.get('Content-Type')).toMatch('text/html');
    expect(await opened.text()).toContain('the app');
    expect(await laptop.me()).toEqual(await phone.me());
    // From here on both are the same listener.
    await laptop.save(scenes[2]);
    expect((await phone.me()).places).toMatchObject([{ scene: scenes[2].scene }]);
  });

  test('replaces whoever the browser remembered, and leaves their places alone', async () => {
    const [mine, theirs] = [browser(), browser()];
    await mine.save(scenes[0]);
    await theirs.save(scenes[2]);
    const before = await mine.me();
    await mine.ask((await theirs.me()).link);
    expect(await mine.me()).toEqual(await theirs.me());
    await mine.ask(before.link);
    expect(await mine.me()).toEqual(before);
  });

  test('is never kept by a cache or named to another site', async () => {
    const { ask, me, save } = browser();
    await save();
    for (const link of [(await me()).link, `/l/${'0'.repeat(40)}`]) {
      const { headers } = await ask(link);
      expect(headers.get('Cache-Control')).toBe('no-store');
      expect(headers.get('Referrer-Policy')).toBe('no-referrer');
    }
  });

  test.each(['0'.repeat(40), 'nobody', '', "'%20OR%201=1", 'a/b'])('that matches nobody leads to the shelf and changes nothing: %s', async (code) => {
    const { ask, me, save } = browser();
    await save(scenes[1]);
    const before = await me();
    const response = await ask(`/l/${code}`);
    expect([response.status, response.headers.get('Location'), response.headers.get('Set-Cookie')]).toEqual([302, '/', null]);
    expect(await me()).toEqual(before);
  });
});

test('the code is never logged', async () => {
  const logged = /** @type {unknown[]} */ ([]);
  const spies = /** @type {const} */ (['log', 'info', 'warn', 'error', 'debug']).map((name) => vi.spyOn(console, name).mockImplementation((...words) => void logged.push(words)));
  const { ask, me, save } = browser();
  await save();
  const { link } = await me();
  await ask(link);
  await save({ book: 'no-such-book' });
  await ask(`${link}x`);
  spies.forEach((spy) => spy.mockRestore());
  expect(JSON.stringify(logged)).not.toContain(link.slice(3));
});
