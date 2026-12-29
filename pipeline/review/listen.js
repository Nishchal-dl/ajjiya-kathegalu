// The screen where a person listens to an episode's whole recording once, marks lines to record again,
// changes pauses, and approves the recording.
import * as v from 'valibot';
import { madeFor } from '../made-for-lines.js';
import { readChoices } from '../choices.js';
import { Refusal } from '../files.js';
import { joinRecording, keepClip, markForRetake, RECORDING, recordingContent, recordingOf, setPause } from '../recording.js';
import { openScript } from '../script.js';
import { action } from './action.js';
import { open } from './script.js';

/** @typedef {import('../books.js').Book} Book */
/** @typedef {Awaited<ReturnType<typeof show>>['data']} ListenData */
/** @typedef {ListenData['lines'][number]} HeardLine */

/** @param {Book} book @param {number | null} number */
async function openVoice(book, number) {
  const { episode, view } = await open(book, number);
  return { episode, view, voice: await recordingOf(book, episode, view) };
}

/** @param {Book} book @param {number | null} number */
async function show(book, number) {
  const { episode, view, voice } = await openVoice(book, number);
  const { latest, isJoined, missing } = voice;
  if (!latest) throw new Refusal(`Episode ${episode} has no recording yet. Run: node pipeline record ${book.name} ${episode}`);
  const captions = (await madeFor(book, episode, view, 'caption')).ready;
  const times = new Map([latest.main, latest.ending].flatMap((half) => half.times.map((t) => [t.line, t])));
  const clips = new Map(latest.clips.map((c) => [c.line, c]));
  const marked = missing.filter((l) => l.rejected).length;
  return {
    data: {
      run: latest.run,
      isJoined,
      marked,
      /** Lines that have changed since, so that this recording says other words. */
      changed: missing.length - marked,
      command: `node pipeline record ${book.name} ${episode}`,
      halves: /** @type {const} */ (['main', 'ending']).map((half) => ({ half, name: `${latest.run}/${half}.mp3`, seconds: latest[half].seconds })),
      lines: voice.lines.map(({ line, part, half, clip, rejected, pause, usual, isQuestion }) => ({
        id: line.id,
        kn: line.kn,
        en: /** @type {string | null} */ (captions.get(line.id)?.en ?? null),
        part: part.label,
        half,
        /** Where it is in this recording. Null when it came later. */
        time: times.get(line.id) ?? null,
        isFlash: clips.get(line.id)?.model === 'bulbul:v4-flash',
        tag: (clip ?? rejected)?.said.match(/^<(\w+)> /)?.[1] ?? null,
        why: rejected?.why ?? null,
        isMissing: !clip,
        pause,
        usual,
        isQuestion,
      })),
    },
    approvable: {
      [RECORDING]: {
        content: recordingContent(latest),
        problems: [
          ...(marked ? [`${marked} marked line${marked === 1 ? '' : 's'} must be recorded again.`] : []),
          ...(missing.length > marked ? [`${missing.length - marked} line${missing.length - marked === 1 ? ' has' : 's have'} changed since this was recorded.`] : []),
          ...(!missing.length && !isJoined ? ['The pauses or lines have changed since these files were made. Join them again.'] : []),
        ],
      },
    },
  };
}

/** @param {Awaited<ReturnType<typeof openVoice>>['voice']} voice @param {string} id */
function find(voice, id) {
  const found = voice.lines.find((l) => l.line.id === id);
  if (!found) throw new Refusal('That line is no longer in the script.');
  return found;
}

/** @type {import('./screens.js').Screen} */
export default {
  name: 'listen',
  title: 'Recording of episode',
  async episodes(book) {
    const { episodes } = await readChoices(book);
    const recorded = await Promise.all(
      episodes.map(async ({ episode }) => {
        const view = await openScript(book, episode);
        return view && (await recordingOf(book, episode, view)).latest ? [episode] : [];
      }),
    );
    return recorded.flat();
  },
  show,

  /** `<run>/main.mp3` or `<run>/ending.mp3`, so that a new recording is never taken for the one before. */
  async file(book, episode, name) {
    return /^[1-9]\d*\/(main|ending)\.mp3$/.test(name) && Number.isInteger(episode) ? book.work('recordings', String(episode), ...name.split('/')) : null;
  },

  actions: {
    /** Marks a line to be recorded again. Its clip is kept. */
    mark: action(v.strictObject({ line: v.string(), why: v.pipe(v.string(), v.trim()) }), async (book, { line, why }, number) => {
      const { episode, voice } = await openVoice(book, number);
      await markForRetake(book, episode, find(voice, line), why);
    }),
    unmark: action(v.strictObject({ line: v.string() }), async (book, { line }, number) => {
      const { episode, voice } = await openVoice(book, number);
      await keepClip(book, episode, find(voice, line));
    }),
    /** Seconds of silence after a line, or null for the usual. */
    pause: action(v.strictObject({ line: v.string(), seconds: v.nullable(v.pipe(v.number(), v.finite())) }), async (book, { line, seconds }, number) => {
      const { episode, voice } = await openVoice(book, number);
      await setPause(book, episode, find(voice, line), seconds);
    }),
    /** Joins the clips again, which costs nothing. */
    join: action(v.strictObject({}), async (book, _, number) => {
      const { episode, voice } = await openVoice(book, number);
      if (!voice.isJoined) await joinRecording(book, episode, voice);
    }),
  },
};
