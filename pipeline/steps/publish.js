// Publishes an episode, to the preview unless told `--live`. New files go up first under new names, and
// the live files that point to them are replaced last. So whatever stops it halfway, listeners still
// have the version before, whole. `put-back` makes an older version the one that plays.
import { existsSync } from 'node:fs';
import { readdir, rm } from 'node:fs/promises';
import { liveKeys, published, FORMAT } from '../../shared/published.js';
import { writeArchive } from '../archive.js';
import { readChoices } from '../choices.js';
import { readJson, Refusal } from '../files.js';
import { LARGE, photosOf } from '../photos.js';
import { bookFileWith, episodeParts, episodeUploads, isSame, jsonAt, liveBook, madeFrom, nowPlaying, playing, readLog, replaceLive, saveLog, uploadNew } from '../publish.js';
import { RECORDING, recordingContent, recordingOf } from '../recording.js';
import { originalsOf } from '../second-review.js';
import { recordingsWarning } from './recordings.js';
import { eachReviewed } from './second-review.js';

/** @typedef {import('../books.js').Book} Book */
/** @typedef {import('../storage.js').Storage} Storage */
/** @typedef {import('../storage.js').Version} Version */
/** @typedef {import('../publish.js').PublishLog} PublishLog */

const LIVE = 'Use the live version, which everybody hears, and not the preview';

/** @type {import('../steps.js').Step} */
export default {
  name: 'publish',
  // In the order to do them. `script` is the first review, and `second-review` has the passages in it.
  needs: ['check-pages', 'confirm-rights', 'choose', 'plan', 'translate', 'load-spoken', 'script', 'second-review', 'record', 'listen'],
  namesAll: true,
  forEpisode: true,
  summary: 'Publish an episode to the preview. Only when everything in it is approved',
  options: { live: LIVE },

  async run({ print, flags, root, openStorage }, book, number) {
    const episode = /** @type {number} */ (number);
    const version = flags.live ? 'live' : 'preview';
    const parts = await episodeParts(book, episode);
    const original = await originalsOf(book);
    const { photos, missing } = await photosOf(book, parts.readingPages.map(({ scan }) => ({ scan, ...original(scan) })));
    const { uploads, entry } = await episodeUploads(book, parts, photos);

    const storage = await openStorage(version);
    try {
      const before = await liveBook(storage, book.name);
      const file = bookFileWith(book, await readChoices(book), before, entry);
      const log = await readLog(book);
      // Put there from another laptop, or by a run that was cut short at the very end.
      if (before) nowPlaying(log, version, before);

      const sent = await uploadNew(storage, uploads, book.work(`uploaded-${version}.json`), before === null);
      const runs = await backUp(storage, version, book, episode, log);

      // From here on listeners get the new version.
      if (!before || !isSame(before, file)) await replaceLive(storage, book, liveKeys.book(book.name), file);
      const { number: now } = nowPlaying(log, version, file, { [episode]: madeFrom(parts) });
      await saveLog(book, log);
      const shelf = await jsonAt(storage, liveKeys.books);
      const books = shelf ? published('books', shelf).books : [];
      if (!books.includes(book.name)) await replaceLive(storage, book, liveKeys.books, published('books', { format: FORMAT, books: [...books, book.name] }));

      print(`Episode ${episode} of ${book.settings.title.en} is in ${storage.where}: ${sent} new file${sent === 1 ? '' : 's'}. This is version ${now} of the book there.`);
      if (runs) print(`Backed up the clips of ${runs} recording${runs === 1 ? '' : 's'}.`);
      const recordings = await recordingsWarning(root, storage, version);
      if (recordings) print(recordings);
      if (missing.length) {
        print(`WARNING: listeners get no photo of ${missing.length} reading page${missing.length === 1 ? '' : 's'}. Put one of each in ${book.work('photos')}, then publish again:`);
        for (const { scan, why } of missing) print(`  ${scan}.jpg, for printed page ${parts.readingPages.find((p) => p.scan === scan)?.page}: ${why}`);
      }
      for (const [scan, { bytes }] of photos) if (bytes.length > LARGE) print(`WARNING: the photo of image ${scan} is ${(bytes.length / 1e6).toFixed(1)} MB, which is slow on a phone. You can put a smaller one in ${book.work('photos', `${scan}.jpg`)}, then publish again.`);
      print(version === 'preview' ? `Try it on a phone. Then: node pipeline publish ${book.name} ${episode} --live` : `If something is wrong with it: node pipeline put-back ${book.name} --live`);
    } finally {
      await storage.close();
    }
  },

  status: async (book) => {
    if (book.rights !== 'confirmed') return { state: 'to do' };
    const log = await readLog(book);
    return eachReviewed(book, async (episode, review, view) => {
      const { latest, isJoined } = await recordingOf(book, episode, view);
      const isReady = review.isComplete && latest && isJoined && view.approvals.state(RECORDING, recordingContent(latest)) === 'approved';
      /** @param {Version} version */
      const printIn = (version) => (playing(log, version)?.book.episodes.some((/** @type {{ episode: number }} */ e) => e.episode === episode) ? (playing(log, version)?.madeFrom[episode] ?? 'unknown') : null);
      const [preview, live] = [printIn('preview'), printIn('live')];
      if (!isReady) return { episode, state: 'to do', ...((preview || live) && { note: 'an earlier version is playing' }) };
      const now = await episodeParts(book, episode).then(madeFrom, (error) => {
        if (error instanceof Refusal) return null;
        throw error;
      });
      const where = [preview === now && 'the preview', live === now && 'live'].filter(Boolean);
      const older = [preview && preview !== now && 'the preview', live && live !== now && 'live'].filter(Boolean);
      const note = [where.length && `in ${where.join(' and ')}`, older.length && `${older.join(' and ')} ${older.length > 1 ? 'have' : 'has'} another version`].filter(Boolean).join('; ');
      if (now && preview === now) return { episode, state: 'done', note };
      return { episode, state: preview || live ? 'out of date' : 'to do', ...(note && { note }) };
    });
  },
};

/**
 * Keeps the clips of every recording run of an episode, once, as one archive each. No address leads to them.
 * @param {Storage} storage @param {Version} version @param {Book} book @param {number} episode @param {PublishLog} log @returns {Promise<number>} How many runs.
 */
async function backUp(storage, version, book, episode, log) {
  const folder = book.work('recordings', String(episode));
  const runs = (existsSync(folder) ? await readdir(folder) : []).filter((name) => /^\d+$/.test(name)).sort((a, b) => Number(a) - Number(b));
  let done = 0;
  for (const run of runs) {
    const name = `${episode}/${run}`;
    const listed = book.work('recordings', String(episode), run, 'recording.json');
    /** @type {import('../recording.js').Recorded | null} */
    const recorded = await readJson(listed);
    if (log.backups[name] || !recorded) continue;
    const key = `backup/${book.name}/${name}.tar`;
    const path = book.work('publishing', key);
    const clips = [...new Set(recorded.clips.map((c) => c.file))];
    const gone = clips.filter((file) => !existsSync(book.work(file)));
    if (gone.length) throw new Refusal(`Nothing new is playing. The clips of recording ${run} can't be backed up, since these are gone: ${gone.map((file) => book.work(file)).join(', ')}`);
    await writeArchive(path, [{ name: 'recording.json', path: listed }, ...clips.map((file) => ({ name: file, path: book.work(file) }))]);
    await storage.put(key, path, 'application/x-tar');
    await rm(path);
    log.backups[name] = { key, in: version, at: new Date().toISOString() };
    await saveLog(book, log);
    done++;
  }
  return done;
}

/** @type {import('../steps.js').Tool} */
export const putBack = {
  name: 'put-back',
  forBook: true,
  summary: 'List the versions of a book that were published, or make an older one play again',
  options: { live: LIVE },
  values: { version: 'The number of the version to play' },

  async run({ print, flags, values, openStorage }, given) {
    const book = /** @type {Book} */ (given);
    const version = flags.live ? 'live' : 'preview';
    const more = flags.live ? ' --live' : '';
    const storage = await openStorage(version);
    try {
      const before = await liveBook(storage, book.name);
      if (!before) throw new Refusal(`${book.name} was never published to ${storage.where}.`);
      const log = await readLog(book);
      nowPlaying(log, version, before);
      await saveLog(book, log);
      const { versions, now } = log[version];
      if (values.version === undefined) {
        print(`Versions of ${book.settings.title.en} in ${storage.where}:`);
        for (const one of versions) print(`  ${String(one.number).padStart(3)}  ${one.at.slice(0, 16).replace('T', ' ')}  episode${one.book.episodes.length === 1 ? '' : 's'} ${one.book.episodes.map((/** @type {{ episode: number }} */ e) => e.episode).join(', ')}${one.number === now ? '  playing now' : ''}`);
        return print(`To play another: node pipeline put-back ${book.name} --version <number>${more}`);
      }
      const chosen = versions.find((one) => String(one.number) === values.version);
      if (!chosen) throw new Refusal(`There is no version ${values.version}. To see them: node pipeline put-back ${book.name}${more}`);
      if (chosen.number === now) return print(`Version ${now} is already playing.`);
      // Its files were never deleted.
      await replaceLive(storage, book, liveKeys.book(book.name), published('book', chosen.book));
      nowPlaying(log, version, chosen.book);
      await saveLog(book, log);
      /** @param {import('../../shared/published.js').BookFile} file */
      const numbers = (file) => file.episodes.map((e) => e.episode);
      const gone = numbers(before).filter((n) => !numbers(chosen.book).includes(n));
      print(`Version ${chosen.number} plays again in ${storage.where}, in place of version ${now}. To take that back: node pipeline put-back ${book.name} --version ${now}${more}`);
      if (gone.length) print(`WARNING: that version has no episode ${gone.join(' or ')}, so listeners can't open ${gone.length === 1 ? 'it' : 'them'} now. To bring back only what is missing, publish ${gone.length === 1 ? 'it' : 'each'} again.`);
    } finally {
      await storage.close();
    }
  },
};
