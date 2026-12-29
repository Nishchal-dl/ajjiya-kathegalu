// What listeners get of a book, made from what was approved.
//
//   public/<book>/<episode>/episode-….json    for the app, with main-….mp3, ending-….mp3 and page-<image>-….jpg
//   private/<book>/<episode>/answers-….json   only the Worker reads it
//   backup/<book>/<episode>/<run>.tar         every clip of one recording run
//   live/book/<book>.json, live/books.json    which of them are playing: the only files ever replaced
//
// Every other name ends in a fingerprint of the file, so new contents get a new name, and somebody who is
// listening keeps the files they have. Nothing is ever deleted, so an older version can be put back by
// writing its `live/book/<book>.json` again.
//
// `published.json` in the book's folder lists every version there has been, for the preview and for live.
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import * as v from 'valibot';
import { contentSubjects, FORMAT, liveKeys, published, QUESTIONS } from '../shared/published.js';
import { printOf } from './approvals.js';
import { readJson, Refusal, writeJson, writeWhole } from './files.js';
import { madeFor } from './made-for-lines.js';
import { recordingOf } from './recording.js';
import { openScript } from './script.js';
import { readChoices } from './choices.js';
import { episodeSources, passagesOf, prepared } from './sources.js';
import { readingPagesOf } from './second-review.js';
import { planSentences } from './plan.js';

/** @typedef {import('./books.js').Book} Book */
/** @typedef {import('./script.js').OpenScript} OpenScript */
/** @typedef {import('./storage.js').Version} Version */
/** @typedef {import('./storage.js').Storage} Storage */
/** @typedef {import('../shared/published.js').BookFile} BookFile */
/** @typedef {import('../shared/published.js').LifeMapEntry} LifeMapEntry */
/** A file on this laptop and where it goes. @typedef {{ key: string, path: string, type: string }} Upload */
/** @typedef {Awaited<ReturnType<typeof episodeParts>>} EpisodeParts */

export const JSON_TYPE = 'application/json';

// ---------- one episode

/**
 * An episode's words, for the app and for the Worker, before anything is uploaded. Only for one whose
 * reviews are complete.
 * @param {Book} book @param {number} episode
 */
export async function episodeParts(book, episode) {
  const view = await openScript(book, episode);
  const sources = await episodeSources(book, episode);
  if (!view || !sources) throw new Refusal(`The plan of episode ${episode} is not approved.`);
  const { latest } = await recordingOf(book, episode, view);
  if (!latest) throw new Refusal(`Episode ${episode} has no recording.`);
  const [{ ready: captions }, passages, spoken, english] = await Promise.all([madeFor(book, episode, view, 'caption'), passagesOf(book), prepared(book, 'spoken', sources.used), prepared(book, 'english', sources.used)]);
  const { plan, chosen, story, lifeMap } = view.open;

  /** @param {import('./script.js').ScriptLine} line @returns {import('../shared/published.js').Line} */
  const lineOf = ({ id, type, kn, sentences, job }) => {
    const en = captions.get(id)?.en;
    if (!en) throw new Refusal(`Line ${id} has no caption.`);
    if (type === 'dramatised') return { type, id, kn, en };
    if (type === 'book') return { type, id, kn, en, passages: sentences.map(passages.cite) };
    const question = QUESTIONS.find((q) => q === job);
    return { type, id, kn, en, ...(question && { question }) };
  };
  /** @param {string} key */
  const linesOf = (key) => (view.parts.find((p) => p.key === key)?.lines ?? []).map(lineOf);
  const cited = new Set(view.parts.flatMap((p) => p.lines.flatMap((l) => l.sentences)));

  const file = {
    format: FORMAT,
    book: book.name,
    episode,
    title: plan.title,
    contentNote: chosen.content?.note ?? null,
    opening: linesOf('opening'),
    acts: plan.acts.map(({ id, title, scenes }) => ({ id, title, scenes: scenes.map((scene) => ({ id: scene.id, lines: linesOf(scene.id) })) })),
    closing: linesOf('closing'),
    ending: { kind: view.parts.find((p) => p.key === 'ending')?.jobs.includes('book-stops') ? 'farewell' : 'teaser', lines: linesOf('ending') },
    momentLine: view.parts.flatMap((p) => p.lines).find((l) => l.job === 'moment')?.id,
  };
  const wanted = readingPagesOf(view.open);
  const readingPages = wanted.map(({ scan, page, sentences }) => {
    const inside = new Set(sentences.map((s) => s.id));
    const paragraphs = story.records.find((r) => r.scan === scan)?.paragraphs ?? [];
    return {
      page,
      scan,
      paragraphs: paragraphs
        .map((p) => p.sentences.filter((s) => inside.has(s.id)).map(({ id }) => ({ kn: passages.cite(id).kn, en: passages.cite(id).en, used: cited.has(id) })))
        .filter((p) => p.length),
    };
  });

  // Numbered as they come in the book, so that two neighbours have neighbouring numbers.
  const numbers = new Map(sources.inBook.map((s, i) => [s.id, i + 1]));
  const answers = {
    format: FORMAT,
    book: book.name,
    episode,
    sentences: story.inBookOrder(sources.used.map((s) => s.id)).map((id) => {
      const { page, scan, kn } = /** @type {import('./life-map.js').BookSentence} */ (story.sentences.get(id));
      return { number: numbers.get(id), page, scan, kn, spoken: spoken.get(id)?.spoken, en: english.get(id)?.en, from: sources.sceneOf(id) };
    }),
    lifeMap: lifeMapFor(lifeMap, story, plan, spoken, await comingAfter(book, episode)),
  };
  return { file, readingPages, answers: published('answer', answers), latest };
}

/** The sentences that later episodes will surely tell: their chosen moments, and all of each approved plan. @param {Book} book @param {number} episode */
async function comingAfter(book, episode) {
  const later = (await readChoices(book)).episodes.filter((e) => e.episode > episode);
  const sources = await Promise.all(later.map((e) => episodeSources(book, e.episode)));
  return new Set([...later.map((e) => e.moment.sentence), ...sources.flatMap((one) => one?.used.map((s) => s.id) ?? [])]);
}

/**
 * The life map as the Worker needs it: each entry in the book's own Kannada, with the scene after which
 * the listener has heard of it. A name is told with the first sentence that has it. An event is told only
 * once the last of its sentences is.
 * @param {import('./life-map.js').LifeMap} lifeMap @param {import('./timeline.js').Story} story @param {import('./plan.js').Plan} plan
 * @param {Map<string, { spoken: string }>} spoken @param {Set<string>} coming Sentences that later episodes tell.
 */
function lifeMapFor({ people, places, timeline, moments }, story, plan, spoken, coming) {
  const scenes = planSentences(plan);
  const order = new Map(plan.acts.flatMap((a) => a.scenes).map((s, i) => [s.id, i]));
  /** The scenes that tell some of these sentences, in order. @param {string[]} sentences */
  const tellingOf = (sentences) => [...new Set(sentences.flatMap((id) => scenes.get(id) ?? []))].sort((a, b) => Number(order.get(a)) - Number(order.get(b)));
  /** @param {string[]} sentences @param {string | undefined} from */
  const place = (sentences, from) => ({ from: from ?? null, isComing: !from && sentences.some((id) => coming.has(id)) });
  /** @param {import('./life-map.js').Named[]} named @returns {LifeMapEntry[]} */
  const names = (named) => named.map(({ kn, en, sentences, pages }) => ({ kn, en, pages, ...place(sentences, tellingOf(sentences)[0]) }));
  /** @param {string[]} sentences @param {string} en @param {number[]} pages @returns {LifeMapEntry[]} */
  const event = (sentences, en, pages) => {
    const told = sentences.find((id) => scenes.has(id)) ?? sentences[0];
    const kn = spoken.get(told)?.spoken ?? story.sentences.get(told)?.kn;
    return kn ? [{ kn, en, pages, ...place(sentences, tellingOf(sentences).at(-1)) }] : [];
  };
  return {
    people: names(people),
    places: names(places),
    timeline: timeline.flatMap((e) => event(e.sentences, e.en, e.pages)),
    moments: moments.flatMap((m) => event(story.whole([m.sentence]), m.en, [m.page])),
  };
}

/** Changes when anything a listener gets does, but for the photos. @param {EpisodeParts} parts */
export const madeFrom = ({ file, readingPages, answers, latest }) => printOf([file, readingPages, answers, latest.main, latest.ending]);

/**
 * The episode's files, written on this laptop, ready to upload.
 * @param {Book} book @param {EpisodeParts} parts @param {Map<number, import('./photos.js').Photo>} photos By image number.
 * @returns {Promise<{ uploads: Upload[], entry: BookFile['episodes'][number] }>}
 */
export async function episodeUploads(book, { file, readingPages, answers, latest }, photos) {
  const { episode } = file;
  /** @type {Upload[]} */
  const uploads = [];
  /** @param {string} area @param {string} name @param {string} extension @param {string | Uint8Array} body @param {string} type */
  const add = async (area, name, extension, body, type) => {
    const key = `${area}/${book.name}/${episode}/${name}-${nameOf(body)}.${extension}`;
    const path = book.work('publishing', key);
    await writeWhole(path, body);
    uploads.push({ key, path, type });
    return key;
  };
  /** @param {'main' | 'ending'} half */
  const recording = async (half) => {
    const { file: mp3, print, seconds, times } = latest[half];
    const bytes = await readFile(book.work(mp3));
    // The approval is for these bytes.
    if (createHash('sha256').update(bytes).digest('hex').slice(0, print.length) !== print) throw new Refusal(`${book.work(mp3)} is not the file that was approved. Run: node pipeline record ${book.name} ${episode}`);
    return { file: await add('public', half, 'mp3', bytes, 'audio/mpeg'), seconds, times };
  };
  const audio = { main: await recording('main'), ending: await recording('ending') };
  const pages = [];
  for (const page of readingPages) {
    const photo = photos.get(page.scan);
    pages.push({ ...page, photo: photo ? await add('public', `page-${page.scan}`, photo.extension, photo.bytes, photo.type) : null });
  }
  const whole = published('episode', { ...file, audio, readingPages: pages });
  return {
    entry: {
      episode,
      title: whole.title,
      contentNote: whole.contentNote,
      file: await add('public', 'episode', 'json', JSON.stringify(whole), JSON_TYPE),
      answerFile: await add('private', 'answers', 'json', JSON.stringify(answers), JSON_TYPE),
    },
    uploads,
  };
}

/** What a file's name ends in. @param {string | Uint8Array} body */
export const nameOf = (body) => createHash('sha256').update(body).digest('hex').slice(0, 16);

// ---------- the book

/**
 * The book file with this episode in it, beside those that are already published.
 * @param {Book} book @param {import('./choices.js').Choices} choices @param {BookFile | null} before @param {BookFile['episodes'][number]} entry
 */
export function bookFileWith({ name, settings }, choices, before, entry) {
  const episodes = [...(before?.episodes ?? []).filter((e) => e.episode !== entry.episode), entry].sort((a, b) => a.episode - b.episode);
  return published('book', { format: FORMAT, book: name, title: settings.title, woman: settings.woman, hook: choices.hook, edition: settings.edition, contentNote: noteFor(episodes, choices), episodes });
}

/** The book's note names only what is published. Until that is all of it, it is put together from the notes of those episodes. @param {BookFile['episodes']} episodes @param {import('./choices.js').Choices} choices */
function noteFor(episodes, { contentNote }) {
  const notes = episodes.flatMap((e) => e.contentNote ?? []);
  if (!notes.length) return null;
  const subjects = contentSubjects.filter((s) => notes.some((n) => n.subjects.includes(s)));
  if (contentNote?.subjects.length === subjects.length && subjects.every((s) => contentNote.subjects.includes(s))) return contentNote;
  /** @param {'kn' | 'en'} language */
  const text = (language) => [...new Set(notes.map((n) => n.text[language]))].join(', ');
  return { text: { kn: text('kn'), en: text('en') }, subjects };
}

// ---------- versions

const Versions = v.strictObject({
  versions: v.array(
    v.strictObject({
      number: v.number(),
      at: v.string(),
      /** Its whole `live/book/<book>.json`. */
      book: v.any(),
      /** What each episode was made from, by number. Empty for a version that was not published from this laptop. */
      madeFrom: v.record(v.string(), v.string()),
    }),
  ),
  /** The number of the one that is playing. */
  now: v.nullable(v.number()),
});
const Log = v.strictObject({
  preview: Versions,
  live: Versions,
  /** Every recording run whose clips are backed up, by `<episode>/<run>`. */
  backups: v.record(v.string(), v.strictObject({ key: v.string(), in: v.picklist(['preview', 'live']), at: v.string() })),
});
/** @typedef {v.InferOutput<typeof Log>} PublishLog */

/** @param {Book} book @returns {Promise<PublishLog>} */
export async function readLog(book) {
  const path = book.at('published.json');
  const checked = v.safeParse(Log, (await readJson(path)) ?? { preview: { versions: [], now: null }, live: { versions: [], now: null }, backups: {} });
  if (checked.success) return checked.output;
  throw new Refusal(`${path} needs correcting:\n${checked.issues.slice(0, 10).map((issue) => `  ${v.getDotPath(issue)}: ${issue.message}`).join('\n')}`);
}
/** @param {Book} book @param {PublishLog} log */
export const saveLog = (book, log) => writeJson(book.at('published.json'), log);

/** Writes down what is playing. A file that is already in the list keeps its number. @param {PublishLog} log @param {Version} version @param {BookFile} file @param {Record<string, string>} [madeFrom] */
export function nowPlaying(log, version, file, madeFrom = {}) {
  const { versions } = log[version];
  let known = versions.find((one) => printOf(one.book) === printOf(file));
  if (!known) versions.push((known = { number: (versions.at(-1)?.number ?? 0) + 1, at: new Date().toISOString(), book: file, madeFrom }));
  Object.assign(known.madeFrom, madeFrom);
  log[version].now = known.number;
  return known;
}

/** The version that is playing, as far as this laptop knows. @param {PublishLog} log @param {Version} version */
export const playing = (log, version) => log[version].versions.find((one) => one.number === log[version].now) ?? null;

/** What is in the storage now, also when another laptop put it there. @param {Storage} storage @param {string} book @returns {Promise<BookFile | null>} */
export async function liveBook(storage, book) {
  const file = await jsonAt(storage, liveKeys.book(book));
  return file && published('book', file);
}
/** @param {Storage} storage @param {string} key */
export async function jsonAt(storage, key) {
  const bytes = await storage.get(key);
  return bytes && JSON.parse(new TextDecoder().decode(bytes));
}

// ---------- uploading

/**
 * Uploads what is not there yet. A name stands for its contents, so a file that arrived before an
 * interruption is not sent again. `known` remembers which did.
 * @param {Storage} storage @param {Upload[]} uploads @param {string} known A file on this laptop. @param {boolean} isEmpty Nothing was ever published there, so what `known` says is of another storage.
 * @returns {Promise<number>} How many were sent.
 */
export async function uploadNew(storage, uploads, known, isEmpty) {
  /** @type {string[]} */
  const there = isEmpty ? [] : ((await readJson(known)) ?? []);
  let sent = 0;
  for (const { key, path, type } of uploads) {
    if (there.includes(key)) continue;
    await storage.put(key, path, type);
    there.push(key);
    await writeJson(known, there);
    sent++;
  }
  return sent;
}

/** Replaces one of the live files. @param {Storage} storage @param {Book} book @param {string} key @param {unknown} file */
export async function replaceLive(storage, book, key, file) {
  const path = book.work('publishing', key);
  await writeJson(path, file);
  await storage.put(key, path, JSON_TYPE);
}

/** @param {unknown} a @param {unknown} b */
export const isSame = (a, b) => printOf(a) === printOf(b);
