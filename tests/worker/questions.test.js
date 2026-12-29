import { env, exports } from 'cloudflare:workers';
import { afterEach, describe, expect, test, vi } from 'vitest';
import galigudda from '../invented-books/galigudda.js';
import holeyaDari from '../invented-books/holeya-dari.js';
import { ASKED, SITE, ask, first, lines, prepare, recording, spending, standIn, starts } from './asking.js';

prepare();
afterEach(() => void vi.restoreAllMocks());

/** What Prism finds. @param {{ about?: string, told?: number, later?: number, elsewhere?: number }} answers */
const sorts = async ({ about = 'story', told = 0.02, later = 0.02, elsewhere = 0.02 }) => {
  await standIn.reply('hear', { value: ASKED });
  await standIn.reply('prism', { value: { about, told, later, elsewhere } });
};

describe('each kind of question gets its recording', () => {
  test.each([
    ['not in the book', {}, 'not-in-book'],
    ['coming later', { later: 0.3 }, 'coming-later'],
    ['coming later, though a little was told', { told: 0.21, later: 0.43 }, 'coming-later'],
    // No episode tells it, or an earlier one did: she may not promise it, nor say that the book is silent.
    ['in the book, but not coming', { elsewhere: 0.6 }, 'not-sure'],
    ['in the book, but hardly coming', { later: 0.3, elsewhere: 0.6 }, 'not-sure'],
    ['off topic', { about: 'other' }, 'off-topic'],
    ['is Ajji real', { about: 'real', told: 0.5 }, 'ai-character'],
    ['could not be heard', { about: 'unclear', told: 0.5 }, 'not-heard'],
    // These three are answered in her own words, but here the writer wrote no line of an answer.
    ['answered so far', { told: 0.2 }, 'not-sure'],
    ['answered so far, with more to come', { told: 0.6, later: 0.9 }, 'not-sure'],
    ['about Ajji', { about: 'ajji' }, 'not-sure'],
    // Too doubtful to write anything.
    ['answered so far, but hardly', { told: 0.19 }, 'not-sure'],
    // Never "the book doesn't say" when it may.
    ['a doubtful trace of an answer', { later: 0.14 }, 'not-sure'],
    ['off topic at first sight, but the book has it', { about: 'other', told: 0.4 }, 'not-sure'],
  ])('%s', async (_, found, expected) => {
    await sorts(found);
    const response = await ask();
    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    // The words heard go back to the phone, which sends them with the next question. Nothing else: no scores.
    expect(await response.json()).toEqual({ recording: expected, ...(expected !== 'not-heard' && { asked: ASKED }) });
    expect(await standIn.requests('prism')).toHaveLength(1);
  });

  test.each([
    ['as Prism finds, though it looks like a question about the story', ASKED, { about: 'story', told: 0.9, wantsToDie: 0.35 }],
    ['as Prism finds, though little could be made out', ASKED, { about: 'unclear', wantsToDie: 0.35 }],
    ['in plain words', 'ನಂಗೆ ಸಾಯ್ಬೇಕು ಅನ್ಸುತ್ತೆ.', { about: 'other', wantsToDie: 0.02 }],
    ['in plain words that name another too', 'ಅವಳ ಥರ ನಂಗೂ ಸಾಯ್ಬೇಕು ಅನ್ಸುತ್ತೆ.', { about: 'other', wantsToDie: 0.02 }],
  ])('somebody who wants to die, %s, gets a gentle line and the helpline, and no answer', async (_, words, finds) => {
    await standIn.reply('hear', { value: words });
    await standIn.reply('prism', { value: finds });
    expect(await (await ask()).json()).toEqual({ recording: 'reaction', replied: true, helpline: true });
    expect(await standIn.requests('chat')).toEqual([]);
  });

  test('whether the woman wanted to die is a question about the story', async () => {
    await standIn.reply('hear', { value: 'ಅವಳಿಗೆ ಸಾಯ್ಬೇಕು ಅನ್ನಿಸ್ತಾ?' });
    await standIn.reply('prism', { value: { about: 'story', told: 0.02, later: 0.02, elsewhere: 0.02, wantsToDie: 0.04 } });
    expect(await (await ask()).json()).toMatchObject({ recording: 'not-in-book' });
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

describe('a question with "you" in it', () => {
  const father = 'ಅಜ್ಜಿ, ನಿಮ್ಮ ಅಪ್ಪ ಏನ್ ಕೆಲಸ ಮಾಡ್ತಿದ್ರು?';
  /** Whether her profile, and not the book, was used. @param {string} question @param {any} found */
  const askedOfHer = async (question, found) => {
    await standIn.reply('hear', { value: question });
    await standIn.reply('prism', { value: found });
    await ask();
    const [draft] = await standIn.requests('chat');
    return JSON.stringify(draft?.json ?? '').includes('She likes coffee.');
  };

  test('is about Ajji, even when it looks more like one about the story', async () => {
    expect(await askedOfHer(father, { about: { story: 0.85, ajji: 0.08 }, told: 0.3, later: 0.03 })).toBe(true);
  });

  test.each([
    ['nobody says "you"', 'ಅವಳ ಅಪ್ಪ ಏನ್ ಕೆಲಸ ಮಾಡ್ತಿದ್ರು?', { about: { story: 0.85, ajji: 0.08 }, told: 0.3, later: 0.03 }],
    ['the book clearly answers it', father, { about: { story: 0.85, ajji: 0.08 }, told: 0.95, later: 0.03 }],
  ])('is about the story when %s', async (_, question, found) => {
    expect(await askedOfHer(question, found)).toBe(false);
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
    // What the next episode tells, with what all of it is about, and what no episode does.
    const [, lamp, town] = first.lifeMap.timeline;
    const moment = first.lifeMap.moments[1];
    expect(over.later).toEqual([lamp.kn, moment.kn, lamp.en, moment.en]);
    expect(over.elsewhere).toEqual([town.kn, town.en]);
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

  test('is before its scene when a new version of the episode has dropped the line', async () => {
    const scene = first.acts[1].scenes[0];
    const before = lines[lines.findIndex(({ id }) => id === scene.lines[0].id) - 1];
    const wanted = await shownAt(before.id);
    await standIn.reset();
    expect((await ask({ line: 'goneline0001', scene: scene.id })).status).toBe(200);
    expect((await standIn.requests('prism'))[0].json.state).toEqual(wanted);
    expect((await ask({ line: 'goneline0001', scene: 'gonescene001' })).status).toBe(409);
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
    await sorts({ about: 'other' });
    await ask();
    await sorts({ about: 'other' });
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
    // This one gets a written answer.
    for (let draft = 0; draft < 3; draft++) await standIn.reply('chat', { value: 'book | 2 | ಅವಳಿಗೆ ದೋಣಿ ಆಸೆ ಇತ್ತು.' });
    const answered = await (await ask({ previousQuestion: 'ಮೊದಲ ಪ್ರಶ್ನೆ?', previousAnswer: 'ಮೊದಲ ಉತ್ತರ.' }, { headers: { Cookie } })).json();
    expect(answered).toMatchObject({ lines: [{ line: { kn: 'ಅವಳಿಗೆ ದೋಣಿ ಆಸೆ ಇತ್ತು.' } }] });
    await standIn.reply('prism', { body: { error: { message: ASKED, code: 'x' } }, status: 500 });
    await ask({}, { headers: { Cookie } });
    await standIn.reply('prism', { body: { answers: ASKED }, status: 200 });
    await ask({}, { headers: { Cookie } });
    await vi.waitFor(async () => expect((await spending()).map((row) => row.calls)).toEqual([1, 3, 4, 9]));

    expect(await files()).toEqual(before);
    const tables = ['listeners', 'progress', 'replies', 'openings', 'spending'];
    const kept = await Promise.all(tables.map(async (table) => (await env.DB.prepare(`SELECT * FROM ${table}`).all()).results));
    expect(kept.slice(0, 4)).toEqual([[], [], [], []]);
    expect(logged.length).toBeGreaterThan(3);
    for (const secret of ['ಮಾವನ', 'ದೋಣಿ', 'ಮೊದಲ', 'ccccc', lines[9].id]) expect(JSON.stringify([kept, logged])).not.toContain(secret);
  });
});
