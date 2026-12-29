// Voices every line that has no clip yet, one request each, and joins all clips into the episode's two
// recordings. It starts only when both reviews are complete. A line that is recorded again, or a pause
// that is changed, never pays for another line.
import { existsSync } from 'node:fs';
import { limits } from '../../shared/prices.js';
import { bytesOf, SarvamError, usageOf } from '../../shared/sarvam.js';
import { VOICE } from '../../shared/voice.js';
import { Refusal, writeWhole } from '../files.js';
import { saveMade } from '../made-for-lines.js';
import { paidRun, savedResults } from '../paid.js';
import { clipFile, joinRecording, markForRetake, recordingOf } from '../recording.js';
import { openScript } from '../script.js';
import { hasSpeech, samplesOf } from '../sound.js';
import { eachReviewed, lines } from './second-review.js';

/** @typedef {import('../script.js').OpenScript} OpenScript */
/** @typedef {import('../recording.js').Clip} Clip */
/** @typedef {import('../recording.js').VoicedLine} VoicedLine */

const PRO = 'bulbul:v4-pro';
const FLASH = 'bulbul:v4-flash';

/** @type {import('../steps.js').Step} */
export default {
  name: 'record',
  needs: ['script', 'second-review'],
  forEpisode: true,
  summary: 'Voice every line that has no clip yet, and join them into the two recordings. Paid for',
  options: { yes: 'Spend the estimate without asking', flash: 'Use v4 Flash, without emotion tags, while v4 Pro is unavailable' },
  values: { line: "Record only this line again, by its ID. Its earlier clip is kept" },

  async run(context, book, number) {
    const { print, flags, values } = context;
    const episode = /** @type {number} */ (number);
    const view = /** @type {OpenScript} */ (await openScript(book, episode));
    const before = await recordingOf(book, episode, view);

    const again = values.line === undefined ? null : before.lines.find((l) => l.line.id === values.line);
    if (again === undefined) throw new Refusal(`Episode ${episode} has no line ${values.line}. The listening page shows the ID of each.`);
    const wanted = again ? [again] : before.missing;
    // Before anything is paid for.
    const tooLong = wanted.map(({ line, text }) => ({ id: line.id, characters: usageOf.speak(text).characters })).filter((l) => l.characters > limits.speakCharacters[PRO]);
    if (tooLong.length) throw new Refusal(`Nothing was recorded. Sarvam voices at most ${limits.speakCharacters[PRO]} characters at a time, emotion tag included. Shorten these on the script page:\n${tooLong.map((l) => `  ${l.id} has ${l.characters}`).join('\n')}`);

    if (wanted.length) {
      const saved = await savedResults(book, 'record', episode);
      const jobs = wanted.map((voiced) => {
        // A clip that a person would not have, or that is gone from the disk, is not used again. One that
        // was paid for before an interruption, or before the words were changed and changed back, is.
        let take = 1;
        const file = () => clipFile(episode, voiced.line.id, voiced.text, take);
        while (voiced.refused.includes(file()) || voiced.clip?.file === file() || (saved.results.has(keyOf(file())) && !existsSync(book.work(file())))) take++;
        return { voiced, file: file() };
      });
      /** Once Sarvam says that Pro is not to be had, nothing more is sent to it. */
      let isProGone = flags.flash === true;
      const made = await paidRun(context, {
        step: 'record',
        book,
        episode,
        doing: `Record ${lines(jobs.length)} with ${isProGone ? 'v4 Flash, without emotion tags' : 'v4 Pro'}`,
        jobs: jobs.map(({ voiced: { line, text }, file }) => ({
          key: keyOf(file),
          estimate: [isProGone ? [FLASH, usageOf.speak(line.kn)] : [PRO, usageOf.speak(text)]],
          /** @returns {Promise<Clip>} */
          async run({ sarvam }) {
            /** @param {Clip['model']} model @param {string} said */
            const voice = async (model, said) => {
              const bytes = bytesOf(await sarvam.speak({ model, text: said, ...VOICE }));
              if (!hasSpeech(samplesOf(bytes))) throw new Refusal(`Sarvam sent only silence for line ${line.id}. What had arrived is saved, so running this again goes on from there.`);
              await writeWhole(book.work(file), bytes);
              return { text, said, model, ...VOICE, file, at: new Date().toISOString() };
            };
            if (!isProGone) {
              try {
                return await voice(PRO, text);
              } catch (error) {
                if (error instanceof SarvamError && error.retryable) print('If v4 Pro stays out of reach, --flash voices the rest with v4 Flash, without emotion tags.');
                if (!isUnavailable(error)) throw error;
                if (!isProGone) print(`WARNING: Sarvam says that v4 Pro is not available (${/** @type {Error} */ (error).message}). The rest is voiced with v4 Flash, without emotion tags.`);
                isProGone = true;
              }
            }
            return voice(FLASH, line.kn);
          },
        })),
      });
      // The old clip first: if this is cut short, the new one is found saved.
      if (again?.clip) await markForRetake(book, episode, again, 'recorded again');
      await saveMade(book, episode, view, 'recording', new Map(jobs.map(({ voiced, file }) => [voiced.line.id, made.get(keyOf(file))])));
    }

    const now = await recordingOf(book, episode, view);
    if (now.missing.length) return print(`${lines(now.missing.length)} ${now.missing.length === 1 ? 'has' : 'have'} still to be recorded. Run: node pipeline record ${book.name} ${episode}`);
    if (now.isJoined) print('Every line is recorded and joined, and nothing has changed since.');
    else {
      const { main, ending, run } = await joinRecording(book, episode, now);
      print(`Joined ${lines(now.lines.length)} into ${book.work(main.file)} (${inTime(main.seconds)}) and ${book.work(ending.file)} (${inTime(ending.seconds)}). This is recording ${run}.`);
    }
    const flash = now.lines.filter((l) => l.clip?.model === FLASH).length;
    if (flash) print(`WARNING: ${lines(flash)} ${flash === 1 ? 'was' : 'were'} voiced with v4 Flash. She may sound different there.`);
    print(`Next, listen to it: node pipeline listen ${book.name} ${episode}`);
  },

  status: (book) =>
    eachReviewed(book, async (episode, _, view) => {
      const { lines: all, missing, isJoined, latest } = await recordingOf(book, episode, view);
      const marked = missing.filter((l) => l.rejected).length;
      if (missing.length === all.length) return { episode, state: 'to do' };
      if (missing.length) return { episode, state: 'to do', note: `${lines(missing.length)} to record${marked ? `, ${marked} of them again because you marked ${marked === 1 ? 'it' : 'them'}` : ''}` };
      if (!isJoined || !latest) return { episode, state: 'out of date', note: 'every line is recorded, and only needs joining, which costs nothing' };
      const flash = all.filter((l) => l.clip?.model === FLASH).length;
      return { episode, state: 'done', note: `${lines(all.length)}, ${inTime(latest.main.seconds + latest.ending.seconds)}${flash ? `, ${flash} voiced with v4 Flash` : ''}` };
    }),
};

/** What a clip's saved result is called. @param {string} file */
const keyOf = (file) => /** @type {string} */ (file.split('/').at(-1)).replace(/\.wav$/, '');

/**
 * Whether Sarvam refuses v4 Pro itself, and not the key, the text or for want of credits. A service that is
 * busy or down is no reason to change her voice in the middle of an episode: then the command stops, and
 * `--flash` is the owner's own decision. Asked for a model that doesn't exist, Sarvam answers 400 with
 * "- model: Input should be …". A text it refuses may name the model too, and must not change her voice.
 * @param {unknown} error
 */
function isUnavailable(error) {
  if (!(error instanceof SarvamError) || error.service !== PRO || error.code === 'invalid_api_key_error') return false;
  if (error.status === 404) return true;
  return (error.kind === 'bad-key' || error.kind === 'refused') && /^\W*model:|(model|v4-pro)\b.*(not found|not available|unavailable|not supported|no longer|deprecated)|access|permission/im.test(`${error.code ?? ''} ${error.detail ?? ''}`);
}

/** @param {number} seconds */
const inTime = (seconds) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
