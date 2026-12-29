// The commands for Ajji's shared recordings: `recordings` opens the page where their words, and later
// their sound, are approved. `voice-recordings` voices them, once for all books, and
// `publish-recordings` makes the app use them.
import { readFile } from 'node:fs/promises';
import { basename } from 'node:path';
import { usageOf } from '../../shared/sarvam.js';
import { liveKeys } from '../../shared/published.js';
import { writeArchive } from '../archive.js';
import { joinClips } from '../audio.js';
import { fingerprint, Refusal, writeWhole } from '../files.js';
import { paidRun } from '../paid.js';
import { isSame, jsonAt, nameOf, replaceLive, uploadNew } from '../publish.js';
import { openReview } from '../review/server.js';
import { mp3Key, openRecordings, recordingList, saveVoiced } from '../shared-recordings.js';
import { evenedOut, SAMPLE_RATE, samplesOf } from '../sound.js';
import { FLASH, PRO, speaking } from '../voice.js';

/** @typedef {import('../steps.js').Tool} Tool */
/** @typedef {import('../shared-recordings.js').VoicedClip} VoicedClip */

/** A little silence, so that the next sound doesn't follow at once. */
const PAUSE = 0.2;

/** @type {Tool} */
export const recordings = {
  name: 'recordings',
  forBook: false,
  summary: "Open the page where you approve the words of Ajji's shared recordings, and how they sound",
  options: {},
  async run(context) {
    await openRecordings(context.root);
    await openReview(context, 'recordings');
  },
};

/** @type {Tool} */
export const voiceRecordings = {
  name: 'voice-recordings',
  forBook: false,
  summary: 'Voice every approved shared recording that has no clip yet, once for all books. Paid for',
  options: { yes: 'Spend the estimate without asking', flash: 'Use v4 Flash while v4 Pro is unavailable' },
  values: { again: 'Voice only this one again, such as thinking-2. Its earlier clip is kept' },

  async run(context) {
    const { print, flags, values, root } = context;
    const open = await openRecordings(root);
    if (open.unapproved.length) throw new Refusal(`voice-recordings can't start: you have not approved the words of ${open.unapproved.join(', ')}. Run: node pipeline recordings`);
    const again = values.again === undefined ? null : open.versions.find((one) => one.id === values.again);
    if (again === undefined) throw new Refusal(`There is no ${values.again}. They are ${open.versions.map((one) => one.id).join(', ')}.`);
    const wanted = again ? [again] : open.unvoiced;
    if (!wanted.length) return print('All of them are voiced, and none has changed since.');

    const { home } = open;
    const isFlash = flags.flash === true;
    const speak = speaking(print, isFlash);
    const made = await paidRun(context, {
      step: 'voice-recordings',
      book: home,
      doing: `Record ${wanted.length} shared recording${wanted.length === 1 ? '' : 's'} with ${isFlash ? 'v4 Flash' : 'v4 Pro'}`,
      jobs: wanted.map(({ id, key, kn, voiced }) => {
        const take = (voiced?.take ?? 0) + 1;
        return {
          key: `${key}-${take}`,
          estimate: [[isFlash ? FLASH : PRO, usageOf.speak(kn)]],
          /** @returns {Promise<VoicedClip>} */
          async run({ sarvam }) {
            const { bytes, model } = await speak(sarvam, { pro: kn, flash: kn, whose: id });
            const clip = `clips/${key}-${take}.wav`;
            await writeWhole(home.work(clip), bytes);
            const { mp3, seconds } = joinClips([{ line: key, samples: evenedOut(samplesOf(bytes)), pause: PAUSE }], SAMPLE_RATE);
            const file = `mp3/${key}-${take}.mp3`;
            await writeWhole(home.work(file), mp3);
            return { take, clip, model, mp3: file, print: nameOf(mp3), seconds, at: new Date().toISOString() };
          },
        };
      }),
    });
    await saveVoiced(home, new Map(wanted.map(({ key, voiced }) => [key, made.get(`${key}-${(voiced?.take ?? 0) + 1}`)])));
    print(`Voiced ${wanted.length}. Next, listen to them and approve how they sound: node pipeline recordings`);
  },
};

/** @type {Tool} */
export const publishRecordings = {
  name: 'publish-recordings',
  forBook: false,
  summary: "Make the preview use Ajji's shared recordings. Only when their words and sound are approved",
  options: { live: 'Use the live version, which everybody hears, and not the preview' },

  async run({ print, flags, root, openStorage }) {
    const version = flags.live ? 'live' : 'preview';
    const open = await openRecordings(root);
    const list = recordingList(open);
    const blockers = [
      ...(open.unapproved.length ? [`you have not approved the words of ${open.unapproved.join(', ')}. Run: node pipeline recordings`] : []),
      ...(!list ? [`${open.unvoiced.length} of ${open.versions.length} are not voiced. Run: node pipeline voice-recordings`] : []),
      ...(!open.isVoiceApproved ? ['you have not approved how they sound. Run: node pipeline recordings'] : []),
    ];
    if (!list || blockers.length) throw new Refusal(`publish-recordings can't start. In this order:\n${blockers.map((b) => `  - ${b}`).join('\n')}`);

    const { home, all } = open;
    const uploads = [];
    for (const { kind, versions } of all) {
      for (const { voiced } of versions) {
        const clip = /** @type {VoicedClip} */ (voiced);
        if (nameOf(await readFile(home.work(clip.mp3))) !== clip.print) throw new Refusal(`${home.work(clip.mp3)} is not the file that was approved.`);
        uploads.push({ key: mp3Key(kind, clip), path: home.work(clip.mp3), type: 'audio/mpeg' });
      }
    }
    const clips = open.versions.map(({ voiced }) => /** @type {VoicedClip} */ (voiced).clip);
    const backup = `backup/recordings/${fingerprint(clips)}.tar`;
    await writeArchive(home.work('publishing', backup), clips.map((clip) => ({ name: basename(clip), path: home.work(clip) })));
    uploads.push({ key: backup, path: home.work('publishing', backup), type: 'application/x-tar' });

    const storage = await openStorage(version);
    try {
      const before = await jsonAt(storage, liveKeys.recordings);
      const sent = await uploadNew(storage, uploads, home.work(`uploaded-${version}.json`), before === null);
      if (!before || !isSame(before, list)) await replaceLive(storage, home, liveKeys.recordings, list);
      print(`Ajji's ${open.versions.length} shared recordings are in ${storage.where}: ${sent} new file${sent === 1 ? '' : 's'}. Every book uses them.`);
    } finally {
      await storage.close();
    }
  },
};

/**
 * What an owner who publishes an episode should know about them, if anything.
 * @param {string} root @param {import('../storage.js').Storage} storage @param {import('../storage.js').Version} version @returns {Promise<string | null>}
 */
export async function recordingsWarning(root, storage, version) {
  const [open, there] = await Promise.all([openRecordings(root).catch(() => null), jsonAt(storage, liveKeys.recordings)]);
  const list = open && recordingList(open);
  const next = !open || open.unapproved.length || (list && !open.isVoiceApproved) ? 'recordings' : !list ? 'voice-recordings' : `publish-recordings${version === 'live' ? ' --live' : ''}`;
  if (!there) return `WARNING: Ajji's shared recordings are not in ${storage.where} yet, so listeners can't ask her anything there. Next: node pipeline ${next}`;
  if (!list || !open.isVoiceApproved || !isSame(there, list)) return `WARNING: ${storage.where} still uses the test recordings, or older ones, for what Ajji says in every book. Next: node pipeline ${next}`;
  return null;
}
