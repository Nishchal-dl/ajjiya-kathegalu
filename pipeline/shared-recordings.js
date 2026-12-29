// Ajji's shared recordings: what she says in every book, written, approved and voiced once.
//
//   recordings/wording.json      every version, in Kannada and English
//   recordings/approvals.json    `wording:<kind>` for the words, and `voice` for how all of them sound
//   recordings/voiced.json       the clip and MP3 of each version
//   work/_recordings/            the clips and MP3s. No book can have this name
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import * as v from 'valibot';
import { namesHerFather } from '../shared/ajji.js';
import { genderedAddress, otherLetters, wordsOf } from '../shared/kannada.js';
import { limits } from '../shared/prices.js';
import { Both, FORMAT, published } from '../shared/published.js';
import { VOICE } from '../shared/voice.js';
import { approvalsOf } from './approvals.js';
import { fingerprint, readJson, Refusal, writeJson } from './files.js';
import { PRO } from './voice.js';

/** @typedef {import('../shared/published.js').RecordingKind} Kind */
/** @typedef {v.InferOutput<typeof Voiced>[string]} VoicedClip */
/** @typedef {Awaited<ReturnType<typeof openRecordings>>} OpenRecordings */

/** When each is played, how many versions it needs, and what its words must keep to. @type {Record<Kind, { when: string, count: [fewest: number, most: number], rule?: string }>} */
export const KINDS = {
  thinking: { when: 'As soon as a question is sent', count: [3, 4] },
  'not-in-book': { when: 'The book is silent about it', count: [3, 4] },
  'coming-later': { when: 'The answer comes later in the story', count: [3, 4], rule: 'Not a word about what comes.' },
  'off-topic': { when: 'The question has nothing to do with the story', count: [3, 4] },
  'not-heard': { when: "She couldn't hear, and asks to say it again", count: [3, 4] },
  'not-sure': { when: 'She is not sure enough to say', count: [3, 4], rule: 'It must not say that the book is silent.' },
  'wont-say': { when: 'Graphic detail was asked for', count: [3, 4] },
  'ai-character': { when: 'Somebody asks whether she is real', count: [3, 4], rule: 'It must say plainly that she is an AI.' },
  apology: { when: 'Something went wrong, and the story goes on', count: [3, 4] },
  reaction: { when: 'Any reply to her question, when nothing better can be said', count: [3, 4], rule: 'It must suit a painful reply and a guess too: not cheerful, no question, and no hint such as "right".' },
  bridging: { when: 'From an answer back into the story', count: [6, 10] },
  introduction: { when: 'On the name screen: who she is, and what to call the listener', count: [1, 1], rule: 'It must say plainly that she is an AI.' },
  'settling-on-child': { when: 'On the name screen: she settles on ಮಗು', count: [1, 1] },
};
export const kinds = /** @type {Kind[]} */ (Object.keys(KINDS));

const Wording = v.strictObject(/** @type {Record<Kind, v.ArraySchema<typeof Both, undefined>>} */ (Object.fromEntries(kinds.map((kind) => [kind, v.array(Both)]))));
const Voiced = v.record(
  v.string(),
  v.strictObject({ take: v.number(), clip: v.string(), model: v.string(), mp3: v.string(), print: v.string(), seconds: v.number(), at: v.string() }),
);

/** Stands where a paid step expects a book. @param {string} root */
export const sharedHome = (root) =>
  /** @type {import('./books.js').Book} */ (/** @type {unknown} */ ({
    name: 'shared recordings',
    root,
    at: (/** @type {string[]} */ ...path) => join(root, 'recordings', ...path),
    work: (/** @type {string[]} */ ...path) => join(root, 'work', '_recordings', ...path),
  }));

export const VOICE_APPROVAL = 'voice';
/** @param {Kind} kind */
export const wordingApproval = (kind) => `wording:${kind}`;

/** Everything about them as it stands. @param {string} root */
export async function openRecordings(root) {
  const home = sharedHome(root);
  const file = await readJson(home.at('wording.json'));
  if (!file) throw new Refusal(`There is no ${home.at('wording.json')}, which holds the words of Ajji's shared recordings. Take it from the project's own recordings/ folder.`);
  const checked = v.safeParse(Wording, file);
  if (!checked.success) throw new Refusal(`${home.at('wording.json')} needs correcting:\n${checked.issues.slice(0, 10).map((issue) => `  ${v.getDotPath(issue)}: ${issue.message}`).join('\n')}`);
  const [approvals, voiced] = await Promise.all([approvalsOf(home), readVoiced(home)]);
  const all = kinds.map((kind) => {
    const versions = checked.output[kind].map((words, i) => {
      const key = keyOf(kind, words.kn);
      const clip = voiced[key];
      const isThere = clip && existsSync(home.work(clip.clip)) && existsSync(home.work(clip.mp3));
      return { id: `${kind}-${i + 1}`, key, ...words, voiced: isThere ? clip : null };
    });
    const content = versions.map(({ kn, en }) => ({ kn, en }));
    return { kind, versions, content, problems: problemsIn(kind, content), isApproved: approvals.state(wordingApproval(kind), content) === 'approved' };
  });
  const versions = all.flatMap((k) => k.versions);
  const voiceContent = versions.map(({ key, voiced: clip }) => [key, clip?.print ?? null]);
  return {
    home,
    wording: checked.output,
    all,
    versions,
    unapproved: all.filter((k) => !k.isApproved || k.problems.length).map((k) => k.kind),
    unvoiced: versions.filter((one) => !one.voiced),
    voiceContent,
    isVoiceApproved: approvals.state(VOICE_APPROVAL, voiceContent) === 'approved',
  };
}

/** The same words in the same voice are the same recording. @param {Kind} kind @param {string} kn */
const keyOf = (kind, kn) => `${kind}-${fingerprint([kn, VOICE])}`;

/** @param {import('./books.js').Book} home @returns {Promise<v.InferOutput<typeof Voiced>>} */
const readVoiced = async (home) => v.parse(Voiced, (await readJson(home.at('voiced.json'))) ?? {});
/** @param {import('./books.js').Book} home @param {Map<string, VoicedClip>} made */
export const saveVoiced = async (home, made) => writeJson(home.at('voiced.json'), { ...(await readVoiced(home)), ...Object.fromEntries(made) });

/** @param {OpenRecordings} open @param {Kind} kind @param {import('../shared/published.js').Both[]} versions */
export const saveWording = ({ home, wording }, kind, versions) => writeJson(home.at('wording.json'), { ...wording, [kind]: versions });

/** Other things a grandmother may call a listener. She says only ಮಗು. */
const OTHER_NAMES = /^(ಕಂದ|ಕಂದಾ|ಕಂದಮ್ಮ|ಪುಟ್ಟ|ಪುಟ್ಟಾ|ಪುಟ್ಟಿ|ಪುಟಾಣಿ|ಮರಿ|ಚಿನ್ನ|ಚಿನ್ನಾ|ಬಂಗಾರ|ಬಂಗಾರಿ|ರಾಜ|ರಾಜಾ|ರಾಣಿ|ತಾಯಿ|ಅಪ್ಪಿ)$/u;
const SAYS_AI = /(?<!\p{Script=Kannada})ಎಐ(?!\p{Script=Kannada})/u;

/** What must be put right before a kind can be approved. @param {Kind} kind @param {import('../shared/published.js').Both[]} versions */
function problemsIn(kind, versions) {
  const [fewest, most] = KINDS[kind].count;
  const problems = [];
  if (versions.length < fewest || versions.length > most) problems.push(`It has ${versions.length} versions, and needs ${fewest === most ? fewest : `${fewest} to ${most}`}.`);
  if (new Set(versions.map((one) => one.kn)).size < versions.length) problems.push('Two versions say the same.');
  versions.forEach(({ kn }, i) => {
    const wrong = (/** @type {string} */ why) => problems.push(`Version ${i + 1} ${why}`);
    const letters = otherLetters(kn);
    if (letters) wrong(`has "${letters}", which is not in Kannada letters.`);
    for (const word of [...genderedAddress(kn), ...wordsOf(kn).filter((w) => OTHER_NAMES.test(w))]) wrong(`calls the listener "${word}". She only says ಮಗು.`);
    if (namesHerFather(kn)) wrong('mentions her father.');
    if ((kind === 'ai-character' || kind === 'introduction') && !SAYS_AI.test(kn)) wrong('does not say that she is an AI (ಎಐ).');
    if (kind === 'reaction' && /[?!]/.test(kn)) wrong('asks something or is too lively for a painful reply.');
    if (kn.length > limits.speakCharacters[PRO]) wrong(`has ${kn.length} characters, and at most ${limits.speakCharacters[PRO]} can be voiced.`);
  });
  return problems;
}

/** `live/recordings.json` as it would be, or null until every version is voiced. @param {OpenRecordings} open */
export function recordingList({ all, unvoiced }) {
  if (unvoiced.length) return null;
  const recordings = Object.fromEntries(all.map(({ kind, versions }) => [kind, versions.map(({ kn, en, voiced }) => ({ kn, en, file: mp3Key(kind, /** @type {VoicedClip} */ (voiced)), seconds: voiced?.seconds }))]));
  return published('recordings', { format: FORMAT, recordings });
}
/** @param {Kind} kind @param {VoicedClip} voiced */
export const mp3Key = (kind, { print }) => `public/recordings/${kind}-${print}.mp3`;
