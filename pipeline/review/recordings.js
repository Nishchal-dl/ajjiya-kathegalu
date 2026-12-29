// The screen for Ajji's shared recordings, which belong to no book: their words, kind by kind, and once
// they are voiced, how they sound.
import * as v from 'valibot';
import { Both } from '../../shared/published.js';
import { VERSIONS } from '../../shared/published.js';
import { KINDS, kinds, openRecordings, saveWording, sharedHome, VOICE_APPROVAL, wordingApproval } from '../shared-recordings.js';
import { action } from './action.js';

/** @typedef {import('../books.js').Book} Book */
/** @typedef {Awaited<ReturnType<typeof show>>['data']} RecordingsData */

/** @param {Book} home */
async function show(home) {
  const { all, unapproved, unvoiced, voiceContent } = await openRecordings(home.root);
  return {
    data: {
      kinds: all.map(({ kind, versions }) => ({
        kind,
        when: KINDS[kind].when,
        rule: KINDS[kind].rule ?? null,
        most: VERSIONS[kind][1],
        versions: versions.map(({ id, kn, en, voiced }) => ({ id, kn, en, sound: voiced && `${voiced.mp3.split('/')[1]}`, isFlash: voiced?.model === 'bulbul:v4-flash' })),
      })),
      unvoiced: unvoiced.length,
      command: 'node pipeline voice-recordings',
    },
    approvable: {
      ...Object.fromEntries(all.map(({ kind, content, problems }) => [wordingApproval(kind), { content, problems }])),
      [VOICE_APPROVAL]: {
        content: voiceContent,
        problems: [...(unapproved.length ? [`Approve the words first: ${unapproved.join(', ')}.`] : []), ...(unvoiced.length ? [`${unvoiced.length} are not voiced yet.`] : [])],
      },
    },
  };
}

/** @type {import('./screens.js').Screen} */
export default {
  name: 'recordings',
  title: "Ajji's shared recordings",
  home: sharedHome,
  show,
  file: async (home, _, name) => (/^[a-z0-9-]+\.mp3$/.test(name) ? home.work('mp3', name) : null),
  actions: {
    /** Every version of one kind, so that one can be added or taken out too. */
    words: action(v.strictObject({ kind: v.picklist(kinds), versions: v.array(v.strictObject({ kn: v.pipe(Both.entries.kn, v.trim()), en: v.pipe(Both.entries.en, v.trim()) })) }), async (home, { kind, versions }) =>
      saveWording(await openRecordings(home.root), kind, versions),
    ),
  },
};
