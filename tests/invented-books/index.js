// Turns the invented books into the files a real book is published as, for local development and tests.
// Each line is "spoken" as a short tone, so an episode lasts a few seconds: higher for the book's
// story, lower for Ajji's own words. Runs in Node and inside the Worker's test runtime.
import { joinClips } from '../../pipeline/audio.js';
import { FORMAT, liveKeys, published } from '../../shared/published.js';
import galigudda from './galigudda.js';
import holeyaDari from './holeya-dari.js';
import { photoOf } from './photo.js';
import { recordings } from './recordings.js';

/** @typedef {import('./parts.js').InventedBook} InventedBook */
/** @typedef {import('./parts.js').InventedEpisode} InventedEpisode */
/** @typedef {import('./parts.js').InventedLine} InventedLine */
/** @typedef {{ key: string, body: string | Uint8Array, contentType: string }} PublishedFile */

const RATE = 24000;
/** @typedef {{ spoken: number, line: number, scene: number, question: number }} Lengths In seconds: a line, and the pauses after a line, a scene and a question. */
/** @type {Lengths} */
const SHORT = { spoken: 0.5, line: 0.1, scene: 0.2, question: 1 };
/** With the pauses of a real episode, to try on a phone. @type {Lengths} */
export const REAL = { spoken: 8, line: 0.4, scene: 1, question: 10 };

export const inventedBooks = [holeyaDari, galigudda];

/** Every file of the shelf and the shared recordings, in the order to upload: the live files last. @param {InventedBook[]} [books] @param {Lengths} [lengths] */
export async function publishedFiles(books = inventedBooks, lengths = SHORT) {
  /** @type {PublishedFile[]} */
  const files = [];
  /** @type {PublishedFile[]} */
  const live = [];

  for (const { scanOffset, photos, episodes, ...details } of books) {
    const links = [];
    for (const episode of episodes) {
      const folder = `${details.book}/${episode.episode}`;
      /** @param {'main' | 'ending'} name @param {InventedLine[][]} scenes */
      const record = async (name, scenes) => {
        const { mp3, seconds, times } = joinClips(clips(scenes, lengths), RATE);
        const file = await named(`public/${folder}/${name}`, 'mp3', mp3);
        files.push({ key: file, body: mp3, contentType: 'audio/mpeg' });
        return { file, seconds, times };
      };
      const audio = {
        main: await record('main', [episode.opening, ...episode.acts.flatMap((a) => a.scenes.map((s) => s.lines)), episode.closing]),
        ending: await record('ending', [episode.ending.lines]),
      };
      /** @type {Map<number, string>} */
      const photoFiles = new Map();
      for (const { page } of photos ? episode.readingPages : []) {
        const photo = photoOf(page);
        const file = await named(`public/${folder}/page-${page}`, 'jpg', photo);
        files.push({ key: file, body: photo, contentType: 'image/jpeg' });
        photoFiles.set(page, file);
      }
      const episodeJson = JSON.stringify(published('episode', episodeFile(details.book, scanOffset, episode, audio, photoFiles)));
      const answerJson = JSON.stringify(published('answer', answerFile(details.book, scanOffset, episode)));
      const file = await named(`public/${folder}/episode`, 'json', episodeJson);
      const answers = await named(`private/${folder}/answers`, 'json', answerJson);
      files.push(json(file, episodeJson), json(answers, answerJson));
      links.push({ episode: episode.episode, title: episode.title, contentNote: episode.contentNote, file, answerFile: answers });
    }
    live.push(json(liveKeys.book(details.book), JSON.stringify(published('book', { format: FORMAT, ...details, episodes: links }))));
  }
  // Shorter than real ones. The versions of a kind differ, and the kinds share their sounds.
  /** @type {ReturnType<typeof joinClips>[]} */
  const sounds = [];
  const list = Object.fromEntries(
    await Promise.all(
      Object.entries(recordings).map(async ([kind, versions]) => {
        const recorded = versions.map(async ([kn, en], i) => {
          const { mp3, seconds } = (sounds[i] ??= joinClips([{ line: '', samples: tone(180 + i * 15, 0.4), pause: 0 }], RATE));
          const file = await named(`public/recordings/${kind}-${i + 1}`, 'mp3', mp3);
          files.push({ key: file, body: mp3, contentType: 'audio/mpeg' });
          return { kn, en, file, seconds };
        });
        return [kind, await Promise.all(recorded)];
      }),
    ),
  );
  live.push(json(liveKeys.recordings, JSON.stringify(published('recordings', { format: FORMAT, recordings: list }))));
  live.push(json(liveKeys.books, JSON.stringify(published('books', { format: FORMAT, books: books.map((b) => b.book) }))));
  return [...files, ...live];
}

/** @param {string} book @param {number} scanOffset @param {InventedEpisode} invented @param {object} audio @param {Map<number, string>} photoFiles By page. */
function episodeFile(book, scanOffset, invented, audio, photoFiles) {
  const { episode, title, contentNote, acts, ending } = invented;
  const allLines = [...invented.opening, ...acts.flatMap((a) => a.scenes.flatMap((s) => s.lines)), ...invented.closing];
  const cited = new Set(allLines.flatMap((l) => l.cites ?? []));

  /** @param {InventedLine} line */
  const line = ({ cites, moment, ...rest }) => (cites ? { ...rest, passages: cites.map(passage) } : rest);
  /** @param {number} number */
  const passage = (number) => {
    const { page, kn, en, editionNote = null } = sentence(invented, number);
    return { page, scan: page + scanOffset, kn, en, editionNote };
  };
  return {
    format: FORMAT,
    book,
    episode,
    title,
    contentNote,
    opening: invented.opening.map(line),
    acts: acts.map((act) => ({ ...act, scenes: act.scenes.map(({ id, lines }) => ({ id, lines: lines.map(line) })) })),
    closing: invented.closing.map(line),
    ending: { kind: ending.kind, lines: ending.lines.map(line) },
    momentLine: allLines.find((l) => l.moment)?.id,
    audio,
    readingPages: invented.readingPages.map(({ page, paragraphs }) => ({
      page,
      scan: page + scanOffset,
      photo: photoFiles.get(page) ?? null,
      paragraphs: paragraphs.map((numbers) =>
        numbers.map((number) => {
          const { kn, en } = sentence(invented, number);
          return { kn, en, used: cited.has(number) };
        }),
      ),
    })),
  };
}

/** @param {string} book @param {number} scanOffset @param {InventedEpisode} invented */
function answerFile(book, scanOffset, invented) {
  /** @param {import('./parts.js').SceneAt} at */
  const sceneId = ([act, scene]) => invented.acts[act - 1].scenes[scene - 1].id;
  /** @param {import('./parts.js').MapEntry[]} entries */
  const placed = (entries) => entries.map((entry) => ({ ...entry, from: entry.from && sceneId(entry.from), isComing: entry.isComing ?? false }));
  const { people, places, timeline, moments } = invented.lifeMap;
  return {
    format: FORMAT,
    book,
    episode: invented.episode,
    sentences: invented.sentences.map(({ editionNote, ...s }) => ({ ...s, scan: s.page + scanOffset, from: sceneId(s.from) })),
    lifeMap: { people: placed(people), places: placed(places), timeline: placed(timeline), moments: placed(moments) },
  };
}

/** @param {InventedEpisode} episode @param {number} number */
function sentence(episode, number) {
  const found = episode.sentences.find((s) => s.number === number);
  if (!found) throw new Error(`Episode ${episode.episode} has no sentence ${number}`);
  return found;
}

/** @param {InventedLine[][]} scenes @param {Lengths} lengths */
const clips = (scenes, { spoken, ...pause }) =>
  scenes.flatMap((lines) =>
    lines.map((line, i) => ({
      line: line.id,
      samples: tone(line.type === 'book' ? 330 : 220, spoken),
      pause: line.question ? pause.question : i === lines.length - 1 ? pause.scene : pause.line,
    })),
  );

/** A soft tone that fades in and out. @param {number} pitch @param {number} seconds */
function tone(pitch, seconds) {
  const length = seconds * RATE;
  return Int16Array.from({ length }, (_, i) => {
    const fade = Math.min(1, i / 1000, (length - i) / 1000);
    return 6000 * fade * Math.sin((2 * Math.PI * pitch * i) / RATE);
  });
}

/** A new name for new contents, so an old version is never replaced. @param {string} path @param {string} extension @param {string | Uint8Array<ArrayBuffer>} body */
async function named(path, extension, body) {
  const bytes = typeof body === 'string' ? new TextEncoder().encode(body) : body;
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  return `${path}-${Array.from(hash.slice(0, 8), (b) => b.toString(16).padStart(2, '0')).join('')}.${extension}`;
}

/** @param {string} key @param {string} body @returns {PublishedFile} */
const json = (key, body) => ({ key, body, contentType: 'application/json' });
