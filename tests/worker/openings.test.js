// The personal opening: made when an episode is finished, about one reply at most, and gone once the next one is started.
import { createExecutionContext, waitOnExecutionContext } from 'cloudflare:test';
import { env, exports } from 'cloudflare:workers';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import worker from '../../worker/index.js';
import holeyaDari from '../invented-books/holeya-dari.js';
import { SITE, lines, linesOf, prepare, standIn } from './asking.js';

prepare();
beforeEach(async () => {
  await env.DB.batch(['replies', 'progress', 'openings', 'listeners'].map((table) => env.DB.prepare(`DELETE FROM ${table}`)));
  await env.FILES.delete(await clips());
});
afterEach(() => void vi.restoreAllMocks());

const CODE = 'b'.repeat(40);
const headers = { Origin: SITE, Cookie: `listener=${CODE}` };
/** "I learnt to swim by the well at home, nobody knew." */
const CLOSING = 'ಮನೆ ಬಾವೀಲಿ ಈಜು ಕಲ್ತೆ, ಯಾರಿಗೂ ಹೇಳ್ಲಿಲ್ಲ.';
/** "I wanted to learn to ride a bicycle." */
const ACT_1 = 'ಸೈಕಲ್ ಓಡ್ಸೋದು ಕಲೀಬೇಕು ಅಂತಿತ್ತು.';
const SAID = 'ನೀನು ಬಾವೀಲಿ ಈಜು ಕಲ್ತ ಮಾತು ಹೇಳಿದ್ದೆ ಮಗು.';
const GREETING = 'ಬಂದ್ಯಾ ಅನು, ಖುಷಿ ಆಯ್ತು!';
const aside = (/** @type {string[]} */ ...said) => said.map((kn) => `aside | - | ${kn}`).join('\n');

/** @param {{ name?: string | null, replies?: Record<string, string>, episode?: number }} [has] */
async function listener({ name = 'ಅನು', replies = {}, episode = 1 } = {}) {
  await env.DB.batch([
    env.DB.prepare('INSERT INTO listeners (code, name, created_at) VALUES (?, ?, ?)').bind(CODE, name, 'now'),
    ...Object.entries(replies).map(([question, words]) =>
      env.DB.prepare('INSERT INTO replies (listener, book, episode, question, words, replied_at) VALUES (?, ?, ?, ?, ?, ?)').bind(CODE, 'holeya-dari', episode, question, words, 'now'),
    ),
  ]);
}
/** Saves a place. `background` is over once whatever that set off is done. @param {object} [place] */
async function saving(place) {
  const body = JSON.stringify({ book: 'holeya-dari', episode: 1, act: null, scene: null, line: lines[0].id, finished: false, ...place });
  const context = createExecutionContext();
  const response = await worker.fetch(new Request(`${SITE}/api/progress`, { method: 'PUT', headers: { ...headers, 'Content-Type': 'application/json' }, body }), env, context);
  expect(response.status).toBe(204);
  return { background: () => waitOnExecutionContext(context) };
}
/** @param {object} [place] */
const save = async (place) => (await saving(place)).background();
const END = { line: lines.at(-1)?.id, finished: true };
const finish = () => save(END);
const [startOf2] = linesOf(holeyaDari.episodes[1]);
const row = () => env.DB.prepare('SELECT episode, status, lines FROM openings').first();
const clips = async () => (await env.FILES.list({ prefix: 'openings/' })).objects.map(({ key }) => key);
const used = async () => (await env.DB.prepare('SELECT question FROM replies WHERE mentioned = 1').all()).results.map(({ question }) => question);
/** @param {number} [episode] @param {Record<string, string>} [as] */
async function opening(episode = 2, as = headers) {
  const response = await exports.default.fetch(new Request(`${SITE}/api/opening/holeya-dari/${episode}`, { headers: as }));
  return response.status === 200 ? (await response.json()).lines : response.status;
}
const says = async () => (await opening()).map((/** @type {any} */ { line }) => line.kn);
/** What the writer writes, for any reply. @param {string} text */
const writes = (text) => standIn.reply('chat', { value: text }, { when: 'LAST TIME THE LISTENER REPLIED', always: true });

describe('after an episode is finished', () => {
  test('the next one gets the greeting and an aside about the closing reply', async () => {
    await listener({ replies: { closing: CLOSING, 'act-1': ACT_1 } });
    await writes(aside(SAID));
    await standIn.reply('chat', { value: '1 | You told me that you learnt to swim in the well, child.' }, { when: 'English captions', always: true });
    await finish();
    expect(await opening()).toEqual([
      { line: { type: 'aside', kn: GREETING, en: expect.any(String) }, mp3: expect.stringMatching(/^[\w+/]{100,}=*$/), seconds: expect.any(Number) },
      { line: { type: 'aside', kn: SAID, en: 'You told me that you learnt to swim in the well, child.' }, mp3: expect.any(String), seconds: expect.any(Number) },
    ]);
    expect(await used()).toEqual(['closing']);
    // The writer isn't told the name, or the other reply.
    const asked = JSON.stringify(await standIn.requests('chat'));
    for (const other of ['ಅನು,', ACT_1]) expect(asked).not.toContain(other);
    // Nothing but the greeting says that somebody is called this.
    for (const key of await clips()) expect(key).toMatch(/^openings\/[0-9a-f-]{36}\/\d\.mp3$/);
  });

  test('without a closing reply she mentions the one of act 1, and never the guess', async () => {
    await listener({ replies: { 'before-moment': 'ಅವಳು ದೋಣಿ ತಗೊಂಡು ಹೋಗ್ತಾಳೆ.', 'act-1': ACT_1 } });
    await writes(aside('ನೀನು ಸೈಕಲ್ ಕಲಿಯೋ ಆಸೆ ಹೇಳಿದ್ದೆ ಮಗು.'));
    await finish();
    expect(await says()).toHaveLength(2);
    expect(await used()).toEqual(['act-1']);
    expect(JSON.stringify(await standIn.requests())).not.toContain('ತಗೊಂಡು ಹೋಗ್ತಾಳೆ');
  });

  test('with only a guess she greets them, and asks nothing about it', async () => {
    await listener({ replies: { 'before-moment': 'ಅವಳು ದೋಣಿ ತಗೊಂಡು ಹೋಗ್ತಾಳೆ.' } });
    await finish();
    expect(await says()).toEqual([GREETING]);
    expect((await standIn.requests()).map(({ service }) => service)).toEqual(['speak']);
  });

  test('a listener without a name is greeted as ಮಗು, but only with something to mention', async () => {
    await listener({ name: null, replies: { closing: CLOSING } });
    await writes(aside(SAID));
    await finish();
    expect(await says()).toEqual(['ಬಂದ್ಯಾ ಮಗು, ಖುಷಿ ಆಯ್ತು!', SAID]);
  });

  test('nothing is made or paid for with neither a name nor a reply, or without another episode', async () => {
    await listener({ name: null });
    await finish();
    await env.DB.prepare('UPDATE listeners SET name = ?').bind('ಅನು').run();
    await env.DB.prepare('DELETE FROM progress').run();
    for (const { episode } of holeyaDari.episodes.slice(1)) await save({ episode, line: startOf2.id });
    await finish();
    expect(await row()).toBeNull();
    expect(await standIn.requests()).toEqual([]);
  });

  test('it is made once, however often the end is saved', async () => {
    await listener();
    await finish();
    const [key] = await clips();
    await finish();
    await save({ finished: true });
    expect(await clips()).toEqual([key]);
    expect(await standIn.requests('speak')).toHaveLength(1);
  });

  test('it takes the place of one that was made earlier and never played', async () => {
    await listener();
    await env.FILES.put('openings/old/1.mp3', 'old');
    await env.DB.prepare("INSERT INTO openings VALUES (?, 'holeya-dari', 2, 'ready', ?)").bind(CODE, JSON.stringify([{ clip: 'openings/old/1.mp3' }])).run();
    await finish();
    expect(await clips()).toEqual([expect.not.stringContaining('old')]);
    expect(await says()).toEqual([GREETING]);
  });
});

describe('a reply is left alone', () => {
  test.each([
    ['only yes', 'ಹೌದು ಅಜ್ಜಿ.'],
    ['not knowing', 'ನಂಗೆ ಗೊತ್ತಿಲ್ಲ.'],
    ['a death', 'ನಮ್ಮ ಅಣ್ಣ ತೀರ್ಕೊಂಡ.'],
    ['wanting to die', 'ನಂಗೆ ಸಾಯ್ಬೇಕು ಅನ್ಸುತ್ತೆ.'],
    ['a phone number', 'ನನ್ನ ಫೋನ್ 98450 12345 ಅಜ್ಜಿ.'],
    ['a number said digit by digit', 'ಒಂಬತ್ತು ಎಂಟು ನಾಲ್ಕು ಐದು ಸೊನ್ನೆ, ಫೋನ್ ಮಾಡು.'],
    ['an address', 'ನಾನು ಜಯನಗರ ಮೂರನೇ ಕ್ರಾಸ್ ಹತ್ರ ಇರೋದು.'],
  ])('when the program sees %s, which nobody else is then asked about', async (_, words) => {
    await listener({ replies: { closing: words } });
    await finish();
    expect(await says()).toEqual([GREETING]);
    expect(await used()).toEqual([]);
    expect((await standIn.requests()).map(({ service }) => service)).toEqual(['speak']);
  });

  test.each(['painful', 'wantsToDie', 'names', 'private', 'rude', 'empty'])('when Prism finds it %s, and the other reply is mentioned', async (problem) => {
    await listener({ replies: { closing: CLOSING, 'act-1': ACT_1 } });
    await standIn.reply('prism', { value: { [problem]: 0.6 } }, { when: `"reply":"${CLOSING}"`, always: true });
    await writes(aside('ನೀನು ಸೈಕಲ್ ಕಲಿಯೋ ಆಸೆ ಹೇಳಿದ್ದೆ ಮಗು.'));
    await finish();
    expect(await says()).toHaveLength(2);
    expect(await used()).toEqual(['act-1']);
    expect(JSON.stringify(await standIn.requests('chat'))).not.toContain(CLOSING);
  });

  test('and nothing in the database says why', async () => {
    await listener({ replies: { closing: 'ನಮ್ಮ ಅಣ್ಣ ತೀರ್ಕೊಂಡ.' } });
    await finish();
    expect(await env.DB.prepare('SELECT mentioned FROM replies').first('mentioned')).toBe(0);
    expect(JSON.stringify(await row())).not.toMatch(/pain|ತೀರ್ಕೊಂಡ/);
  });
});

describe('what she never says about a reply', () => {
  test.each([
    ['a memory of her own', 'ನಮ್ಮಮ್ಮನೂ ಹಾಗೇ ಹೇಳ್ತಿದ್ರು.'],
    ['a question', 'ನೀನು ಈಜು ಕಲ್ತೆ ಅಂದಿದ್ಯಲ್ಲ, ಈಗ್ಲೂ ಈಜ್ತೀಯಾ?'],
    ['what they said, as something a woman said', 'ನೀನು ಈಜು ಕಲೀಬೇಕು ಅಂತ ಹೇಳಿದ್ಲು ಮಗು.'],
    ['when the story begins', 'ನೀನು ಈಜು ಕಲ್ತ ಮೇಲೆ ಮಾತ್ರ ಕಥೆ ಶುರು ಮಾಡ್ತೀನಿ.'],
    ['laughter at it', 'ಆ ಮಾತು ಕೇಳಿ ನಂಗೆ ಈಗಲೂ ನಗು ಬರ್ತಿದೆ.'],
    ['a sentence cut short', 'ಈಜು ಕಲೀಬೇಕು ಅಂತ ನೀನು ಹೇಳಿದ್ ಮಗು.'],
    ['their own words, in full', `ನೀನು ಹೇಳಿದ್ದೆ, ${CLOSING}`],
    ['a sentence of the book', holeyaDari.episodes[0].sentences[0].spoken],
    ['a word for a man or a woman', 'ನೀನು ಜಾಣೆ ಮಗು.'],
  ])('%s', async (_, kn) => {
    await listener({ replies: { closing: CLOSING } });
    await writes(aside(kn));
    await finish();
    expect(await says()).toEqual([GREETING]);
    expect(await used()).toEqual([]);
  });

  test.each(['ನೀನು ಈಜು ಕಲ್ತಿದ್ದು ನಂಗೆ ಇನ್ನೂ ನೆನಪಿದೆ ಮಗು.', 'ನೀನು ಹೇಳಿದ ಮಾತು ನೆನಪಿದೆ ಮಗು.', 'ನಿನ್ನ ಮಾತು ಮನಸ್ಸಲ್ಲೇ ಇದೆ.'])('but she may say that she remembers: %s', async (kn) => {
    await listener({ replies: { closing: CLOSING } });
    await writes(aside(kn));
    await finish();
    expect(await says()).toEqual([GREETING, kn]);
  });

  test.each(['added', 'fact', 'memory'])('whatever Prism finds a problem in: %s', async (problem) => {
    await listener({ replies: { closing: CLOSING } });
    await writes(aside(SAID));
    await standIn.reply('prism', { value: { [problem]: 0.6 } }, { when: `"line":"${SAID}"`, always: true });
    await finish();
    expect(await says()).toEqual([GREETING]);
    const judged = (await standIn.requests('prism')).find(({ json }) => json.state.line)?.json;
    expect(judged.state.reply).toBe(CLOSING);
    expect(Object.keys(judged.questions)).toEqual(['fact', 'memory', 'added']);
  });
});

describe('an opening', () => {
  test('is only for its own listener, episode and address', async () => {
    await listener();
    await finish();
    expect(await says()).toEqual([GREETING]);
    expect(await opening(1)).toBe(204);
    expect(await opening(3)).toBe(204);
    expect(await opening(2, {})).toBe(204);
    expect(await opening(/** @type {any} */ ('two'))).toBe(204);
    const [key] = await clips();
    for (const path of [`/files/${key}`, `/files/../${key}`]) expect((await exports.default.fetch(new Request(SITE + path))).status).toBe(404);
  });

  test('is gone once the episode is started, with its clips', async () => {
    await listener();
    await finish();
    await save({ episode: 2, line: startOf2.id, opening: true });
    expect(await opening()).toBe(204);
    expect(await clips()).toEqual([]);
    expect(await env.DB.prepare('SELECT opening_played FROM progress WHERE episode = 2').first('opening_played')).toBe(1);
    await save({ episode: 2, line: linesOf(holeyaDari.episodes[1])[1].id });
    expect(await env.DB.prepare('SELECT opening_played FROM progress WHERE episode = 2').first('opening_played')).toBe(1);
  });

  test('that comes too late is not kept, and its reply can still be mentioned', async () => {
    await listener({ replies: { closing: CLOSING } });
    await writes(aside(SAID));
    await standIn.reply('speak', { delay: 1000 }, { when: GREETING });
    const { background } = await saving(END);
    await vi.waitFor(async () => expect(await standIn.requests('speak')).not.toEqual([]));
    await save({ episode: 2, line: startOf2.id });
    await background();
    expect([await row(), await clips(), await used()]).toEqual([null, [], []]);
  });

  test('without a voice is marked as failed, and is not there', async () => {
    await listener();
    await standIn.reply('speak', { fault: 'error' });
    await finish();
    expect(await row()).toMatchObject({ status: 'failed', lines: '[]' });
    expect(await opening()).toBe(204);
  });

  test('keeps its greeting when the aside fails', async () => {
    await listener({ replies: { closing: CLOSING } });
    await standIn.reply('chat', { fault: 'error' }, { always: true });
    await finish();
    expect(await says()).toEqual([GREETING]);
    expect(await used()).toEqual([]);
  });

  test('leaves no word of it in the log', async () => {
    /** @type {unknown[]} */
    const logged = [];
    for (const name of /** @type {const} */ (['log', 'info', 'warn', 'error', 'debug'])) vi.spyOn(console, name).mockImplementation((...words) => void logged.push(words));
    await listener({ replies: { closing: CLOSING } });
    await writes(aside(SAID));
    await finish();
    await opening();
    expect(logged.length).toBeGreaterThan(3);
    for (const secret of ['ಅನು', 'ಈಜು', CODE]) expect(JSON.stringify(logged)).not.toContain(secret);
  });
});
