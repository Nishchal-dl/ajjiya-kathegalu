// The voice of an episode: one clip for each line, and the two recordings they are joined into.
//
//   work/<book>/clips/<episode>/<line>-<words>-<take>.wav   every clip as Sarvam gave it. None is ever deleted
//   work/<book>/recordings/<episode>/<run>/main.mp3         general opening to closing question
//   work/<book>/recordings/<episode>/<run>/ending.mp3       teaser or farewell
//   work/<book>/recordings/<episode>/<run>/recording.json   what is in them. `clips` lists every clip used
//
// and in the episode's folder:
//
//   recordings.json   which clip each line has now, and which model voiced it (see `made-for-lines.js`)
//   retakes.json      the clips a person would not have, and why
//   pauses.json       pauses a person has changed, in seconds, by line
//   recording.json    a copy of the last run's, with the time of every line
//
// Nothing marks a recording as out of date: it holds a fingerprint of its clips and pauses, and is
// current as long as that is what a new one would be made from.
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import * as v from 'valibot';
import { VOICE } from '../shared/voice.js';
import { joinClips } from './audio.js';
import { fingerprint, readJson, Refusal, writeJson, writeWhole } from './files.js';
import { madeFor } from './made-for-lines.js';
import { evenedOut, SAMPLE_RATE, samplesOf } from './sound.js';
import { withTag } from './tags.js';

/** @typedef {import('./books.js').Book} Book */
/** @typedef {import('./script.js').OpenScript} OpenScript */
/** @typedef {'main' | 'ending'} Half */
/** @typedef {Awaited<ReturnType<typeof recordingOf>>} OpenRecording */
/** @typedef {OpenRecording['lines'][number]} VoicedLine */
/**
 * The clip a line has. `text` is what she is to say, tag included, and `said` what was sent: v4 Flash
 * takes no tags.
 * @typedef {{ text: string, said: string, model: 'bulbul:v4-pro' | 'bulbul:v4-flash', speaker: string, pace: number, file: string, at: string }} Clip
 */
/** @typedef {{ file: string, print: string, seconds: number, times: { line: string, start: number, end: number }[] }} Joined `file` is in `work/<book>/`, and `print` a fingerprint of its bytes. */
/** @typedef {{ run: number, at: string, from: string, main: Joined, ending: Joined, clips: { line: string, file: string, model: Clip['model'], pause: number }[] }} Recorded */

/** Seconds of silence after a line. After a question inside the episode it lets a locked phone carry on by itself. */
export const PAUSE = { line: 0.4, scene: 1, question: 10 };
/** The longest pause a person may ask for. */
const LONGEST = { line: 10, question: 30 };
/** Change it when clips are joined in another way, so that every recording is made again. */
const JOINING = 1;

const Retakes = v.array(v.strictObject({ line: v.string(), file: v.string(), why: v.string(), at: v.string() }));
const Pauses = v.record(v.string(), v.pipe(v.number(), v.minValue(0), v.maxValue(LONGEST.question)));

/** @param {Book} book @param {number} episode @param {string} name */
const at = (book, episode, name) => book.at('episodes', String(episode), name);
/** @param {Book} book @param {number} episode */
const readRetakes = async (book, episode) => v.parse(Retakes, (await readJson(at(book, episode, 'retakes.json'))) ?? []);
/** @param {Book} book @param {number} episode */
const readPauses = async (book, episode) => v.parse(Pauses, (await readJson(at(book, episode, 'pauses.json'))) ?? {});

/** The voice of every line as it stands. @param {Book} book @param {number} episode @param {OpenScript} view */
export async function recordingOf(book, episode, view) {
  const [{ ready }, tags, retakes, pauses] = await Promise.all([madeFor(book, episode, view, 'recording'), madeFor(book, episode, view, 'tag'), readRetakes(book, episode), readPauses(book, episode)]);
  /** @type {Recorded | null} */
  const latest = await readJson(at(book, episode, 'recording.json'));

  const lines = view.parts.flatMap((part, i) =>
    part.lines.map((line, j) => {
      const text = withTag(line.kn, tags.ready.get(line.id)?.tag ?? null);
      /** @type {Clip | null} */
      const made = ready.get(line.id) ?? null;
      const isCurrent = made !== null && made.text === text && made.speaker === VOICE.speaker && made.pace === VOICE.pace && existsSync(book.work(made.file));
      const isQuestion = line.job === 'act-1' || line.job === 'before-moment';
      const usual = isQuestion ? PAUSE.question : j === part.lines.length - 1 && i < view.parts.length - 1 ? PAUSE.scene : PAUSE.line;
      const mark = retakes.find((r) => r.file === made?.file) ?? null;
      return {
        line,
        part,
        half: /** @type {Half} */ (part.key === 'ending' ? 'ending' : 'main'),
        text,
        clip: isCurrent && !mark ? made : null,
        /** The clip that a person would not have, while no other has taken its place. */
        rejected: isCurrent && mark ? { ...made, why: mark.why } : null,
        /** Every clip of it that a person would not have. */
        refused: retakes.filter((r) => r.line === line.id).map((r) => r.file),
        pause: isQuestion ? Math.max(usual, pauses[line.id] ?? usual) : (pauses[line.id] ?? usual),
        usual,
        isQuestion,
      };
    }),
  );
  const missing = lines.filter((l) => !l.clip);
  const from = missing.length ? null : fingerprint([JOINING, lines.map(({ line, half, clip, pause }) => [line.id, half, clip?.file, pause])]);
  const isThere = latest !== null && [latest.main, latest.ending].every((half) => existsSync(book.work(half.file)));
  return {
    lines,
    /** Lines that `record` must voice. */
    missing,
    latest: isThere ? latest : null,
    from,
    /** Whether the last recording is of just these clips and pauses. */
    isJoined: isThere && latest.from === from,
  };
}

/** Exactly what an approval of a recording covers: these two files and no others. @param {Recorded} recorded */
export const recordingContent = ({ main, ending }) => ({ main: main.print, ending: ending.print });
export const RECORDING = 'recording';

/** Where a clip goes. The same words in the same voice have a new file for each take. @param {number} episode @param {string} line @param {string} text @param {number} take */
export const clipFile = (episode, line, text, take) => `clips/${episode}/${line}-${fingerprint([text, VOICE])}-${take}.wav`;

/** Marks a line's clip as one to record again. @param {Book} book @param {number} episode @param {VoicedLine} voiced @param {string} why */
export async function markForRetake(book, episode, { line, clip }, why) {
  if (!clip) throw new Refusal('This line has no clip to record again.');
  await writeJson(at(book, episode, 'retakes.json'), [...(await readRetakes(book, episode)), { line: line.id, file: clip.file, why, at: new Date().toISOString() }]);
}

/** Takes the mark back. @param {Book} book @param {number} episode @param {VoicedLine} voiced */
export async function keepClip(book, episode, { rejected }) {
  if (!rejected) throw new Refusal('This line is not marked.');
  await writeJson(at(book, episode, 'retakes.json'), (await readRetakes(book, episode)).filter((r) => r.file !== rejected.file));
}

/** @param {Book} book @param {number} episode @param {VoicedLine} voiced @param {number | null} seconds Null for the usual pause. */
export async function setPause(book, episode, { line, isQuestion }, seconds) {
  if (seconds !== null && isQuestion && seconds < PAUSE.question) throw new Refusal(`After one of her questions the silence is at least ${PAUSE.question} seconds, so that the story can go on by itself on a locked phone.`);
  if (seconds !== null && (seconds < 0 || seconds > (isQuestion ? LONGEST.question : LONGEST.line))) throw new Refusal(`A pause can be up to ${isQuestion ? LONGEST.question : LONGEST.line} seconds here.`);
  const { [line.id]: _, ...others } = await readPauses(book, episode);
  await writeJson(at(book, episode, 'pauses.json'), seconds === null ? others : { ...others, [line.id]: seconds });
}

/** Joins the clips into the two recordings. It costs nothing. @param {Book} book @param {number} episode @param {OpenRecording} open @returns {Promise<Recorded>} */
export async function joinRecording(book, episode, { lines, missing, from }) {
  if (missing.length || from === null) throw new Refusal(`${missing.length} line${missing.length === 1 ? ' has' : 's have'} still to be recorded. Run: node pipeline record ${book.name} ${episode}`);
  const all = ['recordings', String(episode)];
  let run = 1;
  while (existsSync(book.work(...all, String(run), 'recording.json'))) run++;

  /** @param {Half} half @returns {Promise<Joined>} */
  async function joined(half) {
    const clips = [];
    for (const { line, clip, pause } of lines.filter((l) => l.half === half)) {
      clips.push({ line: line.id, samples: evenedOut(samplesOf(await readFile(book.work(/** @type {Clip} */ (clip).file)))), pause });
    }
    const { mp3, seconds, times } = joinClips(clips, SAMPLE_RATE);
    const file = [...all, String(run), `${half}.mp3`].join('/');
    await writeWhole(book.work(file), mp3);
    return { file, print: createHash('sha256').update(mp3).digest('hex').slice(0, 32), seconds, times };
  }
  /** @type {Recorded} */
  const recorded = {
    run,
    at: new Date().toISOString(),
    from,
    main: await joined('main'),
    ending: await joined('ending'),
    clips: lines.map(({ line, clip, pause }) => ({ line: line.id, file: /** @type {Clip} */ (clip).file, model: /** @type {Clip} */ (clip).model, pause })),
  };
  await writeJson(book.work(...all, String(run), 'recording.json'), recorded);
  await writeJson(at(book, episode, 'recording.json'), recorded);
  return recorded;
}
