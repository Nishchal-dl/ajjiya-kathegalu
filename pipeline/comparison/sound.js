// The sound of a comparison: the plain version voiced as the harness version is, but without tags; the
// matching clips the owner picked; the captions of the plain clip; and putting all of it where the
// results document can link to it. No file of the app ever points there.
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { AJJI } from '../../shared/ajji.js';
import { usageOf } from '../../shared/sarvam.js';
import { VOICE } from '../../shared/voice.js';
import { joinClips } from '../audio.js';
import { fingerprint, Refusal, writeWhole } from '../files.js';
import { oneForEach } from '../one-each.js';
import { paidRun } from '../paid.js';
import { BadLine, inEnglish } from '../plain-lines.js';
import { nameOf, uploadNew } from '../publish.js';
import { PAUSE } from '../recording.js';
import { evenedOut, SAMPLE_RATE, samplesOf } from '../sound.js';
import { FLASH, PRO, speaking } from '../voice.js';
import { VERSIONS } from './claims.js';
import { save } from './files.js';

/** @typedef {import('./files.js').Chosen} Chosen */
/** @typedef {import('./files.js').Version} Version */
/** @typedef {import('../run.js').Context} Context */

/** In `work/<book>/`, where every comparison has its own folder. @param {Chosen} open @param {string} name */
const fileOf = ({ episode }, name) => `comparison/${episode}/${name}`;

/** @param {Chosen} open @param {{ file: string, pause: number }[]} clips */
async function join({ book }, clips) {
  const read = [];
  for (const [i, { file, pause }] of clips.entries()) {
    const path = book.work(file);
    if (!existsSync(path)) throw new Refusal(`${path} is gone, so its sound can't be joined. Put it back from a backup.`);
    read.push({ line: String(i + 1), samples: evenedOut(samplesOf(await readFile(path))), pause });
  }
  return joinClips(read, SAMPLE_RATE);
}

/** Voices every line of the plain version, and joins them. @param {Context} context @param {Chosen} open */
export async function voicePlain(context, open) {
  const { book, episode, plain } = open;
  const { print, flags } = context;
  const isFlash = flags.flash === true;
  const speak = speaking(print, isFlash);
  const voiced = (plain?.lines ?? []).map(({ kn }, i) => {
    const key = `voice-${fingerprint([kn, VOICE])}`;
    return { kn, number: i + 1, key, file: fileOf(open, `clips/${key}.wav`) };
  });
  const made = await paidRun(context, {
    step: 'compare',
    book,
    episode,
    doing: `Voice the ${voiced.length} lines of the plain version with ${isFlash ? 'v4 Flash' : 'v4 Pro'}, without tags`,
    jobs: [...new Map(voiced.map((one) => [one.key, one])).values()].map(({ kn, number, key, file }) => ({
      key,
      estimate: [[isFlash ? FLASH : PRO, usageOf.speak(kn)]],
      async run({ sarvam }) {
        const { bytes, model } = await speak(sarvam, { pro: kn, flash: kn, whose: `line ${number} of the plain version` });
        await writeWhole(book.work(file), bytes);
        return { model };
      },
    })),
  });
  const { mp3, seconds, times } = await join(open, voiced.map(({ file }) => ({ file, pause: PAUSE.line })));
  const file = fileOf(open, 'plain.mp3');
  await writeWhole(book.work(file), mp3);
  await save(book, episode, 'audio', {
    at: new Date(context.clock.now()).toISOString(),
    seconds,
    file,
    print: nameOf(mp3),
    lines: voiced.map(({ key, file }, i) => ({ file, model: made.get(key).model, start: times[i].start, end: times[i].end })),
  });
}

/** How long a clip may be, in seconds. */
const CLIP = { least: 30, most: 90 };

/** Every line of a version, with where it is in its recording. @param {Chosen} open @param {Version} version @returns {{ kn: string, en: string | null, clip: string, pause: number, half: 'main' | 'ending', start: number, end: number }[]} */
export function heardIn({ choice, plain, audio, clips }, version) {
  if (version === 'harness') return choice.harness.lines;
  return (audio?.lines ?? []).map(({ file, start, end }, i) => ({ kn: plain?.lines[i].kn ?? '', en: clips.captions[i + 1]?.en ?? null, clip: file, pause: PAUSE.line, half: /** @type {const} */ ('main'), start, end }));
}

/** Refuses a clip that can't be one. @param {Chosen} open @param {Version} version @param {number} from @param {number} to */
export function checkClip(open, version, from, to) {
  const lines = heardIn(open, version);
  const [first, last] = [lines[from - 1], lines[to - 1]];
  if (!first || !last || from > to) throw new Refusal('Pick a first line, and a last line that comes after it.');
  if (first.half !== last.half) throw new Refusal('Both lines must be in the story, or both in the ending. Those are two recordings.');
  const seconds = Math.round(last.end - first.start);
  if (seconds < CLIP.least || seconds > CLIP.most) throw new Refusal(`That is ${seconds} seconds. A clip is about a minute: from ${CLIP.least} to ${CLIP.most} seconds.`);
}

/** The lines of a picked clip. @param {Chosen} open @param {Version} version */
export function clipOf(open, version) {
  const clip = open.clips.clips[version];
  return clip ? heardIn(open, version).slice(clip.from - 1, clip.to) : null;
}

/** Asks Sarvam 105B for the captions the plain clip still lacks. @param {Context} context @param {Chosen} open */
export async function captionPlain(context, open) {
  const { book, episode, plain, clips } = open;
  const clip = clips.clips.plain;
  if (!clip || !plain) return;
  const items = plain.lines.map(({ kn }, i) => ({ id: String(i + 1), kn })).slice(clip.from - 1, clip.to);
  const wanted = items.filter(({ id }) => !clips.captions[id]);
  if (!wanted.length) return;
  const { lines, missing } = await oneForEach(context, {
    step: 'compare',
    book,
    episode,
    name: 'captions',
    doing: `Write the captions of ${wanted.length} lines of the plain clip`,
    items: wanted,
    sizes: [30, 6, 1],
    request: (some) => captionRequest(book.settings.woman, items, some),
  });
  await save(book, episode, 'clips', { ...clips, captions: { ...clips.captions, ...Object.fromEntries([...lines].map(([id, { en }]) => [id, { en, by: /** @type {const} */ ('sarvam') }])) } });
  if (missing.length) throw new Refusal(`Sarvam never gave the caption of line ${missing.map((m) => m.id).join(', ')}. The others are saved. Run this again.`);
}

/** @param {import('../../shared/published.js').Both} woman @param {{ id: string, kn: string }[]} all @param {{ id: string, kn: string }[]} some @returns {import('../plain-lines.js').Request<{ id: string, en: string }>} */
function captionRequest(woman, all, some) {
  const asked = new Set(some.map((s) => s.id));
  return {
    system: `You write English subtitles for a story told aloud in everyday spoken Kannada. The storyteller is ${AJJI.calledBy.en}, a grandmother. She tells one listener about the life of ${woman.kn} (${woman.en}).
A subtitle says in plain, natural, spoken English exactly what the line says. Add nothing, leave nothing out, and soften nothing.
Answer only with lines in the form asked for. Nothing before or after.`,
    prompt: `${all.map(({ id, kn }) => `${asked.has(id) ? `Line ${id}` : '*'}: ${kn}`).join('\n')}

- Keep who does what, "not", numbers and times exactly, and a question a question.
- Keep the tense of the line.
- Spell each name the same way everywhere.

Write one line for every numbered line, all ${some.length} of them, in the same order. Lines marked * are only there to be read:
CAPTION | number | the line in English
For example, for a line 41 and a line 42 of another story:
CAPTION | 41 | She shuts the door.
CAPTION | 42 | Were you ever afraid of the dark, child?`,
    maxTokens: 200 + some.length * 120,
    kinds: {
      CAPTION: (id, en) => {
        if (!asked.has(id)) throw new BadLine(`${id} is not a line to caption`);
        inEnglish(en, 'the caption');
        return { id, en };
      },
    },
  };
}

/** What an upload was made from. @param {Chosen} open */
const printOfSound = ({ choice: { harness }, audio, clips: { clips } }) => fingerprint([harness.main.print, harness.ending.print, audio?.print, ...VERSIONS.map((v) => [clips[v]?.from, clips[v]?.to])]);

/** Where the recordings are now: live before preview, and never those of other clips. @param {Chosen} open */
export function uploaded(open) {
  const from = printOfSound(open);
  for (const version of /** @type {const} */ (['live', 'preview'])) {
    const there = open.uploads[version];
    if (there?.from === from) return { version, ...there };
  }
  return null;
}
/** @param {Chosen} open @param {import('../storage.js').Version} version */
export const isUploaded = (open, version) => open.uploads[version]?.from === printOfSound(open);

/** Joins the clips and uploads all four files. @param {Context} context @param {Chosen} open @param {import('../storage.js').Version} version @param {string} address Of the site, for the links. */
export async function uploadSound(context, open, version, address) {
  const { book, episode, choice: { harness }, audio, uploads } = open;
  if (!audio) throw new Refusal('The plain version has not been voiced.');
  /** @param {string} file */
  const read = async (file) => {
    if (!existsSync(book.work(file))) throw new Refusal(`${book.work(file)} is gone. Put it back from a backup.`);
    return readFile(book.work(file));
  };
  const halves = [await read(harness.main.file), await read(harness.ending.file)];
  // Another recording since then has a folder of its own, so these can only differ if somebody changed them.
  if (nameOf(halves[0]) !== harness.main.print.slice(0, 16) || nameOf(halves[1]) !== harness.ending.print.slice(0, 16)) throw new Refusal(`The recording in ${book.work(harness.main.file)} is not the one that was chosen.`);
  /** @param {Version} which */
  const clip = async (which) => (await join(open, (clipOf(open, which) ?? []).map(({ clip: file, pause }) => ({ file, pause })))).mp3;
  const files = {
    harness: { name: 'harness-version', bytes: Buffer.concat(halves) },
    plain: { name: 'plain-version', bytes: await read(audio.file) },
    clipHarness: { name: 'clip-harness-version', bytes: await clip('harness') },
    clipPlain: { name: 'clip-plain-version', bytes: await clip('plain') },
  };
  const sent = [];
  for (const [which, { name, bytes }] of Object.entries(files)) {
    const named = `${name}-${nameOf(bytes)}.mp3`;
    const path = book.work(fileOf(open, named));
    await writeWhole(path, bytes);
    sent.push({ which, path: `comparison/${book.name}/${episode}/${named}`, file: path });
  }
  const storage = await context.openStorage(version);
  try {
    await uploadNew(storage, sent.map(({ path, file }) => ({ key: `public/${path}`, path: file, type: 'audio/mpeg' })), book.work(fileOf(open, `uploaded-${version}.json`)), !uploads[version]);
    await save(book, episode, 'uploads', {
      ...uploads,
      [version]: { address, at: new Date(context.clock.now()).toISOString(), from: printOfSound(open), files: /** @type {any} */ (Object.fromEntries(sent.map(({ which, path }) => [which, path]))) },
    });
    context.print(`The two recordings and the two clips are in ${storage.where}. No file of the app points to them.`);
  } finally {
    await storage.close();
  }
}
