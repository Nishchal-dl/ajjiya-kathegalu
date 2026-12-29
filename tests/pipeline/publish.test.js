import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { beforeEach, describe, expect, test } from 'vitest';
import { Refusal } from '../../pipeline/files.js';
import { storageOf } from '../../pipeline/storage.js';
import { photoOf } from '../invented-books/photo.js';
import { approve, edited, linesOf, scripting } from './scripting.js';
import { theApp } from './the-app.js';
import { reviewPage, workshop } from './workshop.js';

/** @type {import('./workshop.js').Workshop} */
let shop;
beforeEach(async () => {
  shop = await workshop();
});
const { secondReviewed, approved, approveActs, recordAndApprove, speakFor, review } = scripting(() => shop);

const NOTE = { kn: 'ಮೂಲದಲ್ಲಿ ಈ ಮಾತು ಬೇರೆ ಥರ ಇದೆ.', en: 'The original says this differently.' };
const publish = (more = '', /** @type {object} */ given = {}) => shop.run(`publish life 1${more}`, given);
/** Does something with the app, and closes it again, since one storage has one user at a time. @template T @param {(app: Awaited<ReturnType<typeof theApp>>) => Promise<T>} work @param {'preview' | 'live'} [version] */
async function inApp(work, version) {
  const app = await theApp(shop, version);
  try {
    return await work(app);
  } finally {
    await app.close();
  }
}
/** What the app plays now. @param {'preview' | 'live'} [version] */
const playing = (version) =>
  inApp(async (app) => {
    const { episodes } = await app.json('/api/books/life');
    return { file: episodes[0].file, episode: await app.json(episodes[0].file.replace('public/', '/files/')) };
  }, version);

/** Changes a line, and takes it through every approval again. @param {string} kn */
async function reword(kn) {
  const page = await review();
  await page.save('edit', edited(linesOf((await page.look()).data, '1.1')[0], { kn }));
  expect(await shop.run('score life 1 --yes')).toMatchObject({ code: 0 });
  await approveActs();
  expect(await shop.run('caption life 1 --yes')).toMatchObject({ code: 0 });
  await shop.run('prepare-tags life 1');
  await shop.put('work/life/claude/tags/1/answer.txt', 'DONE | 0');
  await shop.run('load-tags life 1');
  const second = await reviewPage(shop, 'second-review life 1', 'second-review/life/1');
  for (const [what, { state }] of Object.entries((await second.look()).approvals)) if (what.startsWith('captions:') && state !== 'approved') await approve(second, what);
  expect((await second.look()).data.isComplete).toBe(true);
  await recordAndApprove();
}

describe('publishing is refused', () => {
  test('until everything is done, naming each thing and its command, with nothing uploaded', async () => {
    await secondReviewed();
    const { code, said } = await publish();
    expect(code).toBe(1);
    for (const line of [
      'confirm-rights is waiting for a person (say whether the book may be published). Run: node pipeline confirm-rights life',
      'load-spoken is to do. Run: node pipeline load-spoken life 1',
      'record is to do. Run: node pipeline record life 1',
      'listen is to do. Run: node pipeline listen life 1',
    ]) expect(said).toContain(line);
    expect(said).not.toContain('second-review is');
    expect(await shop.files('storage')).toEqual([]);
  });

  test('when a passage, a line or the recording is no longer approved', async () => {
    await approved();
    const path = 'books/life/episodes/1/approvals.json';
    const all = await shop.json(path);
    const passage = Object.keys(all).find((what) => what.startsWith('passage:'));
    for (const [what, blocker] of /** @type {[string, RegExp][]} */ ([[passage, /second-review is waiting for a person \(approve 1 passage\)\. Run: node pipeline second-review life 1/], ['recording', /listen is waiting for a person \(listen to it, then approve it\)\. Run: node pipeline listen life 1/]])) {
      const { [what]: _, ...others } = all;
      await shop.put(path, others);
      expect(await publish()).toMatchObject({ code: 1, said: expect.stringMatching(blocker) });
    }
    await shop.put(path, all);
    const page = await review();
    await page.save('edit', edited(linesOf((await page.look()).data, '1.1')[0], { kn: 'ಅವಳು ಅಲ್ಲೇ ನಿಂತ್ಕೋತಾಳೆ.' }));
    expect(await publish()).toMatchObject({ code: 1, said: expect.stringMatching(/script is[\s\S]*second-review is/) });
    expect(await shop.files('storage')).toEqual([]);
  });

  test('when the edition is no longer the one whose rights were confirmed', async () => {
    await approved();
    const settings = await shop.json('books/life/settings.json');
    await shop.put('books/life/settings.json', { ...settings, title: { ...settings.title, en: 'Another Book' } });
    expect(await publish()).toMatchObject({ code: 1, said: expect.stringContaining('the title or edition has changed since the rights were confirmed') });
  });
});

describe('a published episode', () => {
  test('is what was approved, in the preview only, with the private part where no address leads', async () => {
    await approved();
    await shop.put('work/life/photos/25.jpg', photoOf(35));
    const page = await reviewPage(shop, 'second-review life 1', 'second-review/life/1');
    await page.look();
    expect(await page.save('edition-note', { sentence: '26.4', kn: NOTE.kn, en: '' })).toMatchObject({ status: 409, error: expect.stringContaining('both languages') });
    await page.save('edition-note', { sentence: '26.4', ...NOTE });
    const { code, said } = await publish();
    expect({ code, said }).toMatchObject({ code: 0, said: expect.stringContaining('This is version 1') });
    // Nothing is hidden about what is missing.
    expect(said).toMatch(/no photo of 2 reading pages[\s\S]*photos[\s\S]*26\.jpg, for printed page 36: the book came as text/);
    expect(await shop.files('storage/live')).toEqual([]);
    expect((await shop.run('status life')).said).toMatch(/publish 1 +done: in the preview/);

    const { made } = await shop.json('books/life/spoken-source.json').then((spoken) => ({ made: Object.values(spoken).map((/** @type {any} */ s) => s.spoken) }));
    const english = await shop.json('books/life/english.json');
    const lifeMap = await shop.json('books/life/life-map.json');
    await inApp(async (app) => {
      const [book] = (await app.json('/api/books')).books;
      expect(book).toMatchObject({ book: 'life', title: { en: 'The Road of My Village' }, episodes: [{ episode: 1, title: { en: 'The girl by the river' } }] });
      const episode = await app.json(book.episodes[0].file.replace('public/', '/files/'));
      const lines = [...episode.opening, ...episode.acts.flatMap((/** @type {any} */ a) => a.scenes.flatMap((/** @type {any} */ s) => s.lines))];
      const moment = lines.find((l) => l.id === episode.momentLine);
      expect(moment).toMatchObject({ kn: 'ಅವಳೇ ಹುಟ್ಟು ಹಿಡೀತಾಳೆ.', en: expect.any(String), passages: [{ page: 36, scan: 26, en: 'This is what sentence 26.4 says' }] });
      expect(episode.readingPages.map((/** @type {any} */ p) => [p.scan, p.photo !== null])).toEqual([[25, true], [26, false], [27, false]]);
      expect(episode.readingPages[1].paragraphs.flat().filter((/** @type {any} */ s) => s.used).length).toBeGreaterThan(0);
      const photo = await app.ask(episode.readingPages[0].photo.replace('public/', '/files/'));
      expect([photo.status, photo.headers.get('Content-Type')]).toEqual([200, 'image/jpeg']);
      const sound = await app.ask(episode.audio.main.file.replace('public/', '/files/'));
      expect([sound.status, sound.headers.get('Content-Type')]).toEqual([200, 'audio/mpeg']);

      // The answer file: everything the plan uses, and a life map that says when each entry may be told.
      const [key] = await app.keys('private/');
      const answers = JSON.parse(/** @type {string} */ (await app.text(key)));
      expect(answers.sentences).toHaveLength(made.length);
      const scenes = episode.acts.flatMap((/** @type {any} */ a) => a.scenes.map((/** @type {any} */ s) => s.id));
      const told = answers.sentences.find((/** @type {any} */ s) => s.scan === 26 && s.kn === moment.passages[0].kn);
      expect(told.from).toBe(episode.acts[2].scenes.at(-1).id);
      const events = answers.lifeMap.timeline.map((/** @type {any} */ e) => scenes.indexOf(e.from));
      expect(events.some((/** @type {number} */ at) => at >= 0)).toBe(true);
      expect(answers.lifeMap.timeline.at(-1).from).toBe(null);
      // The book's only episode, so nothing is ever "coming".
      expect(Object.values(answers.lifeMap).flat().some((/** @type {any} */ e) => e.isComing)).toBe(false);
      expect(moment.passages[0].editionNote).toEqual(NOTE);

      // No public file holds the sentences, the spoken source, their English or the life map, except
      // the passages and reading pages that listeners are shown.
      const open = await app.keys('public/');
      const shown = JSON.stringify([...lines, ...episode.ending.lines].flatMap((l) => l.passages ?? []).concat(episode.readingPages));
      const secret = [
        ...made,
        ...answers.sentences.flatMap((/** @type {any} */ s) => [s.kn, s.en]).filter((/** @type {string} */ words) => !shown.includes(JSON.stringify(words))),
        ...[...lifeMap.people, ...lifeMap.places, ...lifeMap.timeline, ...lifeMap.moments].map((e) => e.en),
        ...Object.keys(english).filter((id) => id.startsWith('8.')).slice(-1).map((id) => english[id].en),
      ];
      expect(secret.length).toBeGreaterThan(200);
      for (const name of [...open.filter((k) => k.endsWith('.json')), 'live/books.json', 'live/book/life.json']) {
        const text = /** @type {string} */ (await app.text(name));
        expect(secret.filter((words) => text.includes(words))).toEqual([]);
      }
      expect(JSON.stringify(await app.json('/api/books/life'))).not.toContain('private');
      for (const hidden of [key, ...(await app.keys('backup/')), 'live/book/life.json']) {
        for (const path of [`/files/${hidden}`, `/files/../${hidden}`, `/files/%2e%2e/${hidden}`, `/${hidden}`]) expect((await app.ask(path)).status).toBe(404);
      }
      expect(await app.keys('private/')).toHaveLength(1);
    });
  });

  test('says what is still to come only where a later episode was chosen for it', async () => {
    await approved({ moments: ['26.4', '39.4'] });
    expect(await publish()).toMatchObject({ code: 0 });
    const { moments } = await shop.json('books/life/life-map.json');
    await inApp(async (app) => {
      const [key] = await app.keys('private/');
      const { lifeMap } = JSON.parse(/** @type {string} */ (await app.text(key)));
      const coming = moments.filter((/** @type {any} */ _, /** @type {number} */ i) => lifeMap.moments[i].isComing);
      expect(coming.map((/** @type {any} */ m) => m.sentence)).toEqual(['39.4']);
      expect(lifeMap.timeline.filter((/** @type {any} */ m) => m.from === null && !m.isComing).length).toBeGreaterThan(0);
    });
  });

  test('keeps nothing of a photo but the picture and which way up it is', async () => {
    await approved();
    const plain = photoOf(35);
    const about = Buffer.from('Exif\0\0II*\0\x08\0\0\0\x02\0\x12\x01\x03\0\x01\0\0\0\x06\0\0\0\x0f\x01\x02\0\x04\0\0\0SECR\0\0\0\0', 'latin1');
    const words = Buffer.from('taken at home');
    const part = (/** @type {number} */ marker, /** @type {Buffer} */ data) => Buffer.concat([Buffer.from([0xff, marker, 0, data.length + 2]), data]);
    await shop.put('work/life/photos/page-0025.JPG', Buffer.concat([plain.subarray(0, 2), part(0xe1, about), part(0xfe, words), plain.subarray(2), Buffer.from('trailer')]));
    expect(await publish()).toMatchObject({ code: 0 });
    const { episode } = await playing();
    const bytes = await inApp(async (app) => Buffer.from(await (await app.ask(episode.readingPages[0].photo.replace('public/', '/files/'))).arrayBuffer()));
    for (const secret of ['SECR', 'taken at home', 'trailer']) expect(bytes.includes(secret)).toBe(false);
    expect(bytes.includes(Buffer.from([0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, 6]))).toBe(true);
    expect(bytes.subarray(-(plain.length - 2)).equals(plain.subarray(2))).toBe(true);
  });

  test('has every clip of each recording run in one archive, once', async () => {
    await approved();
    const page = await reviewPage(shop, 'listen life 1', 'listen/life/1');
    await page.save('pause', { line: (await page.look()).data.lines[0].id, seconds: 2 });
    await page.save('join', {});
    await approve(page, 'recording');
    expect((await publish()).said).toContain('Backed up the clips of 2 recordings');
    const { clips } = await shop.json('work/life/recordings/1/2/recording.json');
    await inApp(async (app) => {
      expect(await app.keys('backup/')).toEqual(['backup/life/1/1.tar', 'backup/life/1/2.tar']);
      const [file] = await app.keys('backup/life/1/2');
      await shop.put('two.tar', new Uint8Array(await /** @type {any} */ (await app.archive(file)).arrayBuffer()));
    });
    // The system's own program can open it.
    const { stdout } = await promisify(execFile)('tar', ['-tf', 'two.tar'], { cwd: shop.root });
    expect(stdout.trim().split(/\r?\n/).sort()).toEqual(['recording.json', ...clips.map((/** @type {any} */ c) => c.file)].sort());
    expect((await publish(' --live')).said).not.toContain('Backed up');
  });
});

describe('a new version', () => {
  /** What played before a line was changed, and is waiting to be published. */
  let old = /** @type {Awaited<ReturnType<typeof playing>>} */ (/** @type {unknown} */ (null));
  beforeEach(async () => {
    await approved();
    await shop.startFrom('published, then changed', async () => {
      expect(await publish()).toMatchObject({ code: 0 });
      await change();
    });
    old = await playing();
  }, 60_000);
  async function change() {
    speakFor(0.5);
    await reword('ಅವಳು ಅಲ್ಲೇ ನಿಂತ್ಕೋತಾಳೆ.');
  }

  test('replaces the old one only at the very end, so nothing that fails before disturbs a listener', async () => {
    expect((await shop.run('status life')).said).toMatch(/publish 1 +out of date: the preview has another version/);
    // Each upload fails once, in its turn, and each time the old version still plays, whole.
    const open = storageOf(shop.root, false);
    /** @type {string[]} */
    const failed = [];
    const failing = async (/** @type {import('../../pipeline/storage.js').Version} */ version) => {
      const storage = await open(version);
      return {
        ...storage,
        put: async (/** @type {[string, string, string]} */ ...file) => {
          if (failed.includes(file[0])) return storage.put(...file);
          failed.push(file[0]);
          throw new Refusal('the connection was lost');
        },
      };
    };
    let result;
    while ((result = await publish('', { openStorage: failing })).code) expect(await playing()).toEqual(old);
    expect(result.said).toContain('This is version 2');
    expect(failed.map((key) => key.replace(/-[0-9a-f]{16}/, ''))).toEqual(['public/life/1/main.mp3', 'public/life/1/episode.json', 'backup/life/1/2.tar', 'live/book/life.json']);
    const now = await playing();
    expect(now.episode.acts[0].scenes[0].lines[0]).toMatchObject({ id: old.episode.acts[0].scenes[0].lines[0].id, kn: 'ಅವಳು ಅಲ್ಲೇ ನಿಂತ್ಕೋತಾಳೆ.' });
    // Somebody who opened the episode before still gets every file of it.
    await inApp(async (app) => {
      for (const file of [old.file, old.episode.audio.main.file, old.episode.audio.ending.file]) expect((await app.ask(file.replace('public/', '/files/'))).status).toBe(200);
    });

  }, 60_000);

  test('can be taken back for an older one', async () => {
    expect((await publish()).code).toBe(0);
    const now = await playing();
    const listed = await shop.run('put-back life');
    expect(listed.said).toMatch(/1 .* episode 1\n +2 .* episode 1 {2}playing now/);
    expect(await shop.run('put-back life --version 7')).toMatchObject({ code: 1, said: expect.stringContaining('There is no version 7') });
    expect(await shop.run('put-back life --version 1')).toMatchObject({ code: 0, said: expect.stringContaining('Version 1 plays again') });
    expect(await playing()).toEqual(old);
    expect((await shop.run('status life')).said).toMatch(/publish 1 +out of date/);
    expect((await publish()).said).toContain('0 new files. This is version 2');
    expect(await playing()).toEqual(now);
    expect(await shop.run('put-back life --live')).toMatchObject({ code: 1, said: expect.stringContaining('was never published') });
  });
});
