import { env, exports } from 'cloudflare:workers';
import { afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import galigudda from '../invented-books/galigudda.js';
import holeyaDari from '../invented-books/holeya-dari.js';
import { publishedFiles } from '../invented-books/index.js';
import { standInAt } from '../stand-in/control.js';

const SITE = 'https://ajji.test';
const standIn = standInAt(/** @type {string} */ (env.SARVAM_ADDRESS));
const [first] = holeyaDari.episodes;
const lines = [...first.opening, ...first.acts.flatMap((a) => a.scenes.flatMap((s) => s.lines)), ...first.closing, ...first.ending.lines];
/** What the listener asks, unless a test says otherwise. */
const ASKED = 'ಮಾವನ ಕೈಗೆ ಏನಾಯ್ತು ಅಜ್ಜಿ?';

beforeAll(async () => {
  for (const { key, body, contentType } of await publishedFiles()) await env.FILES.put(key, body, { httpMetadata: { contentType } });
});
beforeEach(async () => {
  await standIn.reset();
  await env.DB.prepare('DELETE FROM spending').run();
});
afterEach(() => void vi.restoreAllMocks());

/** The start of a real file of each kind, then anything. */
const starts = {
  'audio/webm;codecs=opus': [0x1a, 0x45, 0xdf, 0xa3],
  'audio/mp4': [0, 0, 0, 24, 0x66, 0x74, 0x79, 0x70],
  'audio/ogg; codecs=opus': [0x4f, 0x67, 0x67, 0x53],
};
/** @param {string} [type] @param {number} [size] @param {number[]} [start] */
function recording(type = 'audio/webm;codecs=opus', size = 4000, start = starts[/** @type {'audio/mp4'} */ (type)] ?? starts['audio/webm;codecs=opus']) {
  const bytes = new Uint8Array(size);
  bytes.set(start.slice(0, size));
  return new File([bytes], 'question.webm', { type });
}

/** @param {Record<string, string | File>} [fields] @param {{ headers?: Record<string, string>, body?: BodyInit, signal?: AbortSignal }} [init] */
function ask(fields, { headers, body, signal } = {}) {
  const form = new FormData();
  const all = { book: 'holeya-dari', episode: '1', line: lines[9].id, seconds: '3.20', recording: recording(), ...fields };
  for (const [name, value] of Object.entries(all)) form.append(name, value);
  return exports.default.fetch(new Request(`${SITE}/api/question`, { method: 'POST', headers: { Origin: SITE, ...headers }, body: body ?? form, signal }));
}

/** What Prism finds. @param {{ about?: string, told?: number, later?: number }} answers */
const sorts = async ({ about = 'story', told = 0.02, later = 0.02 }) => {
  await standIn.reply('hear', { value: ASKED });
  await standIn.reply('prism', { value: { about, told, later } });
};
const spending = async () => (await env.DB.prepare('SELECT * FROM spending ORDER BY service').all()).results;

describe('each kind of question gets its recording', () => {
  test.each([
    ['not in the book', {}, 'not-in-book'],
    ['coming later', { later: 0.3 }, 'coming-later'],
    ['coming later, though a little was told', { told: 0.21, later: 0.43 }, 'coming-later'],
    ['off topic', { about: 'other' }, 'off-topic'],
    ['is Ajji real', { about: 'real', told: 0.5 }, 'ai-character'],
    ['could not be heard', { about: 'unclear', told: 0.5 }, 'not-heard'],
    // These get written answers later on.
    ['answered so far', { told: 0.19 }, 'not-sure'],
    ['answered so far, with more to come', { told: 0.6, later: 0.9 }, 'not-sure'],
    ['about Ajji', { about: 'ajji' }, 'not-sure'],
    // Never "the book doesn't say" when it may.
    ['a doubtful trace of an answer', { later: 0.14 }, 'not-sure'],
    ['off topic at first sight, but the book has it', { about: 'other', told: 0.4 }, 'not-sure'],
  ])('%s', async (_, found, expected) => {
    await sorts(found);
    const response = await ask();
    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    // Nothing else: no words heard, no scores.
    expect(await response.json()).toEqual({ recording: expected });
    expect(await standIn.requests('prism')).toHaveLength(1);
  });

  test('every recording she can answer with is in the list the app gets', async () => {
    const response = await exports.default.fetch(new Request(`${SITE}/api/recordings`));
    expect(response.headers.get('Cache-Control')).toBe('no-cache');
    const { recordings } = /** @type {import('../../shared/published.js').RecordingList} */ (await response.json());
    expect(recordings.bridging).toHaveLength(8);
    for (const kind of /** @type {const} */ (['thinking', 'not-in-book', 'coming-later', 'off-topic', 'ai-character', 'not-heard', 'not-sure', 'apology'])) {
      for (const { file, kn, en } of recordings[kind]) {
        expect([kn, en].every((words) => words.length > 3)).toBe(true);
        const sound = await exports.default.fetch(new Request(SITE + file.replace(/^public/, '/files')));
        expect([sound.status, sound.headers.get('Content-Type')]).toEqual([200, 'audio/mpeg']);
        await sound.arrayBuffer();
      }
    }
  });
});

describe('a recording in which nobody can be heard', () => {
  // The first is what the real service made of two seconds of silence.
  test.each(['ಹ್ಞೂ.', '', ' … ', 'ಹ್ಮ್… ಹ್ಮ್ಮ್', 'ಹಾಂ, ಉಂ.', 'ಅಜ್ಜಿ, ಅಜ್ಜಿ…', 'Hmm.'])('is not sorted: "%s"', async (transcript) => {
    await standIn.reply('hear', { value: transcript });
    expect(await (await ask()).json()).toEqual({ recording: 'not-heard' });
    expect(await standIn.requests('prism')).toEqual([]);
  });

  test.each(['ಯಾಕೆ?', 'ಅಮ್ಮ?', 'ಹೆಸರೇನು?', 'ಹೂವು?'])('is not mistaken for a short question: "%s"', async (transcript) => {
    await standIn.reply('hear', { value: transcript });
    await ask();
    expect((await standIn.requests('prism'))[0].json.state.question).toBe(transcript);
  });

  test.each([
    ['a slip of the finger', { seconds: '0.21' }],
    ['a phone that recorded nothing', { recording: recording('audio/mp4', 0) }],
  ])('costs nothing: %s', async (_, fields) => {
    expect(await (await ask(fields)).json()).toEqual({ recording: 'not-heard' });
    expect(await standIn.requests()).toEqual([]);
  });
});

describe("the listener's place", () => {
  /** What Prism is shown for a listener who heard as far as a line. @param {string} line */
  const shownAt = async (line) => {
    await standIn.reset();
    expect((await ask({ line })).status).toBe(200);
    return (await standIn.requests('prism'))[0].json.state;
  };
  const sentences = first.sentences.map((s) => s.kn);
  const beforeMoment = lines.findIndex((l) => l.question === 'before-moment');
  const moment = beforeMoment + 1;

  test('parts what was told from what comes later', async () => {
    const opening = await shownAt(lines[0].id);
    expect(opening.told).toEqual([]);
    expect(opening.later).toEqual(expect.arrayContaining(sentences));

    const scene = first.acts[1].scenes[0];
    const inside = await shownAt(scene.lines[1].id);
    expect(inside.told).toEqual([...sentences.slice(0, 4), first.lifeMap.people[0].kn, first.lifeMap.places[0].kn]);
    expect(inside.woman).toBe(holeyaDari.woman.kn);

    const over = await shownAt(lines[lines.length - 1].id);
    expect(over.told).toEqual(expect.arrayContaining(sentences));
    // What this episode never tells.
    expect(over.later).toEqual([first.lifeMap.timeline[1].kn, first.lifeMap.moments[1].kn]);
  });

  test('keeps the moment with what comes later until she has said it', async () => {
    const at = sentences[9];
    const secret = first.lifeMap.moments[0].kn;
    const before = await shownAt(lines[beforeMoment].id);
    // The scene has begun, and two of its sentences were said.
    expect(before.told).toEqual(expect.arrayContaining([sentences[6], sentences[7]]));
    expect(before.told).not.toContain(at);
    expect(before.told).not.toContain(secret);
    expect(before.later).toEqual(expect.arrayContaining([at, secret]));
    expect((await shownAt(lines[moment].id)).told).toEqual(expect.arrayContaining([at, secret]));
  });

  test('later text goes to nothing that writes or speaks', async () => {
    await sorts({ told: 0.9, later: 0.9 });
    const response = await ask({ line: lines[2].id });
    expect(await response.json()).toEqual({ recording: 'not-sure' });
    expect((await standIn.requests()).map((r) => r.service)).toEqual(['hear', 'prism']);
  });

  test.each([
    ['a line of another episode', { line: holeyaDari.episodes[1].opening[0].id }, 409],
    ['a line of another book', { line: galigudda.episodes[0].opening[0].id }, 409],
    ['an unknown book', { book: 'no-such-book' }, 404],
    ['an unknown episode', { episode: '9' }, 404],
  ])('is refused before anything is paid for: %s', async (_, fields, status) => {
    expect((await ask(fields)).status).toBe(status);
    expect(await standIn.requests()).toEqual([]);
  });
});

describe('the recording', () => {
  test.each([
    ['Android', 'audio/webm;codecs=opus', 'speech.webm', 'audio/webm'],
    ['an iPhone', 'audio/mp4', 'speech.mp4', 'audio/mp4'],
    ['Firefox', 'audio/ogg; codecs=opus', 'speech.ogg', 'audio/ogg'],
  ])('from %s is passed on as what it is', async (_, type, name, sent) => {
    expect((await ask({ recording: recording(type) })).status).toBe(200);
    expect((await standIn.requests('hear'))[0]).toMatchObject({ file: { name, type: sent, size: 4000 }, form: { model: 'saaras:v4', language_code: 'kn-IN' } });
  });

  test.each([
    ['that is too large', { recording: recording('audio/mp4', 1_000_001) }, 400],
    ['that is far too large', { recording: recording('audio/mp4', 3_000_000) }, 413],
    ['of another type', { recording: recording('text/html') }, 400],
    ['that is not what it says', { recording: recording('audio/mp4', 4000, starts['audio/webm;codecs=opus']) }, 415],
    ['that is words', { recording: 'sound' }, 400],
    ['that is too long', { seconds: '31' }, 400],
    ['without a length', { seconds: '' }, 400],
    ['with a length that is no number', { seconds: '1e1' }, 400],
    ['with a book name that is a path', { book: '../books' }, 400],
    ['with something extra', { name: 'x' }, 400],
  ])('is refused %s', async (_, fields, status) => {
    expect((await ask(/** @type {any} */ (fields))).status).toBe(status);
    expect(await standIn.requests()).toEqual([]);
  });

  test('is refused in any other form', async () => {
    expect((await ask({}, { body: '{}', headers: { 'Content-Type': 'application/json' } })).status).toBe(415);
    expect((await ask({}, { body: 'x', headers: { 'Content-Type': 'multipart/form-data; boundary=y' } })).status).toBe(400);
    const twice = new FormData();
    twice.append('book', 'holeya-dari');
    twice.append('book', 'galigudda');
    expect((await ask({}, { body: twice })).status).toBe(400);
  });

  test.each([['https://elsewhere.test'], ['null'], ['']])('is refused from another site: "%s"', async (Origin) => {
    expect((await ask({}, { headers: { Origin } })).status).toBe(403);
    expect(await standIn.requests()).toEqual([]);
  });
});

describe('failures', () => {
  test.each(/** @type {const} */ (['hear', 'prism']))('only used-up credits answer 402, also from %s', async (service) => {
    await standIn.reply(service, { fault: 'no-credits' });
    expect((await ask()).status).toBe(402);
    for (const fault of /** @type {const} */ (['busy', 'error', 'overloaded', 'bad-key', 'drop'])) {
      await standIn.reply(service, { fault });
      expect([fault, (await ask()).status]).toEqual([fault, 502]);
    }
  });

  test('a call that fails is not made again: the listener is offered that', async () => {
    await standIn.reply('hear', { fault: 'error' }, { always: true });
    await ask();
    expect(await standIn.requests()).toHaveLength(1);
  });

  test('when its time is up it stops its own work', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      await standIn.reply('prism', { fault: 'timeout' });
      const asked = ask();
      const { setTimeout: realWait } = await import('node:timers');
      while (!(await standIn.requests('prism')).length) await new Promise((resolve) => realWait(resolve, 10));
      vi.advanceTimersByTime(9_000);
      expect((await asked).status).toBe(504);
    } finally {
      vi.useRealTimers();
    }
    await vi.waitFor(async () => expect(await spending()).toMatchObject([{ service: 'saaras:v4', failures: 0 }, { service: 'sarvam-prism', calls: 1, failures: 1 }]));
  });

  test('a listener who gives up stops the work, and what it cost is still counted', async () => {
    await standIn.reply('hear', { fault: 'timeout' });
    const leaving = new AbortController();
    const asked = ask({}, { signal: leaving.signal }).catch(() => {});
    await vi.waitFor(async () => expect(await standIn.requests('hear')).toHaveLength(1));
    leaving.abort();
    await asked;
    await vi.waitFor(async () => expect(await spending()).toMatchObject([{ service: 'saaras:v4', calls: 1, failures: 1, amount: 3.2 }]));
    expect(await standIn.requests('prism')).toEqual([]);
  });
});

describe('what is kept', () => {
  test('is one row a day for each service, holding only numbers', async () => {
    await ask();
    await ask({ seconds: '10' });
    await vi.waitFor(async () => expect((await spending()).map((row) => row.calls)).toEqual([2, 2]));
    const [hearing, sorting] = await spending();
    const day = new Date().toISOString().slice(0, 10);
    expect(hearing).toEqual({ day, service: 'saaras:v4', calls: 2, failures: 0, amount: 13.2, rupees: expect.closeTo((13.2 * 0.49) / 60, 4) });
    expect(sorting).toMatchObject({ day, service: 'sarvam-prism', failures: 0 });
    expect(sorting.amount).toBeGreaterThan(100);
    expect(sorting.rupees).toBeCloseTo((Number(sorting.amount) * 4) / 1e6, 5);
  });

  test('counts failed calls too, and nothing for those that were not charged', async () => {
    await standIn.reply('hear', { fault: 'no-credits' });
    await ask();
    await vi.waitFor(async () => expect(await spending()).toMatchObject([{ service: 'saaras:v4', calls: 1, failures: 1, amount: 0, rupees: 0 }]));
    // This one may have been charged.
    await standIn.reply('hear', { fault: 'error' });
    await ask();
    await vi.waitFor(async () => expect(await spending()).toMatchObject([{ calls: 2, failures: 2, amount: 3.2 }]));
  });

  test('never holds the recording, the words or the listener, in storage or in the log', async () => {
    /** @type {unknown[]} */
    const logged = [];
    for (const name of /** @type {const} */ (['log', 'info', 'warn', 'error', 'debug'])) vi.spyOn(console, name).mockImplementation((...words) => void logged.push(words));
    const files = async () => (await env.FILES.list()).objects.map(({ key, etag }) => key + etag);
    const before = await files();
    const Cookie = `listener=${'c'.repeat(40)}`;
    await standIn.reply('hear', { value: ASKED }, { always: true });
    await ask({}, { headers: { Cookie } });
    await standIn.reply('prism', { body: { error: { message: ASKED, code: 'x' } }, status: 500 });
    await ask({}, { headers: { Cookie } });
    await standIn.reply('prism', { body: { answers: ASKED }, status: 200 });
    await ask({}, { headers: { Cookie } });
    await vi.waitFor(async () => expect((await spending()).map((row) => row.calls)).toEqual([3, 3]));

    expect(await files()).toEqual(before);
    const tables = ['listeners', 'progress', 'replies', 'openings', 'spending'];
    const kept = await Promise.all(tables.map(async (table) => (await env.DB.prepare(`SELECT * FROM ${table}`).all()).results));
    expect(kept.slice(0, 4)).toEqual([[], [], [], []]);
    expect(logged.length).toBeGreaterThan(3);
    for (const secret of ['ಮಾವನ', 'ccccc', lines[9].id]) expect(JSON.stringify([kept, logged])).not.toContain(secret);
  });
});
