// What happens on the name screen, from Ajji's introduction to the start of the story. Like
// `playback.js` it has no screen, sound, network or timer in it: events go in, and the new state and the
// actions to carry out come out.
//
// Nothing here can keep a listener from the story: `skip` works in every mode, and after two tries of
// any kind she settles for ಮಗು.
import { GIVE_UP_AFTER } from '../shared/live.js';
import { nextVersion, saidOf } from './playback.js';

/** Listening stops by itself after this many seconds. A name needs few. */
export const LONGEST_NAME = 10;
/** A name that was wrong, one that couldn't be made out and a failed request all count. */
const TRIES = 2;

/** @typedef {import('./playback.js').Said} Said */
/** @typedef {import('./playback.js').Recordings} Recordings */
/** @typedef {{ name: string, opening: import('../shared/live.js').VoicedLine | null }} Named `opening` is her greeting with the name. */
/**
 * - `asking`: she asks what to call them
 * - `listening`: also while the phone asks for the microphone
 * - `confirming`: she says the name back, and waits for a yes or a no
 * - `refused`: there is no microphone
 * - `settled`: she calls them ಮಗು
 * - `done`: on to the story
 * @typedef {'asking' | 'listening' | 'thinking' | 'confirming' | 'refused' | 'settled' | 'done'} NamingMode
 */
/**
 * @typedef {object} Naming
 * @property {NamingMode} mode
 * @property {Recordings} recordings
 * @property {import('./playback.js').Turns} turns
 * @property {Said} said What she says, or said last. It is always on the screen too.
 * @property {boolean} speaking
 * @property {boolean} silent Whether the phone kept her from saying it: a browser may allow no sound before the first tap.
 * @property {number} question How many times the listener was listened to.
 * @property {boolean} hearing While listening: whether the microphone is open.
 * @property {number} misses
 * @property {import('./playback.js').NoMicrophone | null} noMicrophone
 * @property {Named | null} named What she heard while confirming, and what they confirmed when done.
 */
/**
 * @typedef {{ type: 'answered', question: number, answer: import('../shared/live.js').NameHeard }
 *   | { type: 'failed', question: number }
 *   | { type: 'noCredits', question: number }} NameNews
 */
/**
 * @typedef {{ type: 'hear' } | { type: 'mic' } | { type: 'yes' } | { type: 'no' } | { type: 'skip' }
 *   | NameNews
 *   | Extract<import('./playback.js').PlaybackEvent, { type: 'said' | 'pause' | 'hidden' | 'waitOver' | 'hearing' | 'noMicrophone' }>} NamingEvent
 *   `hear` is a tap to hear her say it, `mic` one on the microphone, and `skip` on "no name, start the
 *   story". The rest are the same as in an episode.
 */
/**
 * @typedef {Extract<import('./playback.js').Action, { type: 'say' | 'stop' | 'wait' | 'listen' | 'drop' }> | { type: 'send', question: number }} NamingAction
 */
/** @typedef {{ state: Naming, actions: NamingAction[] }} NamingStep */

/** @param {Recordings} recordings @param {import('./playback.js').Turns} turns @returns {NamingStep} */
export function introduce(recordings, turns) {
  const { said } = nextVersion({ recordings, turns }, 'introduction');
  return say({ mode: 'asking', recordings, turns, said: said[0], speaking: false, silent: false, question: 0, hearing: false, misses: 0, noMicrophone: null, named: null }, said[0]);
}

/** @param {Naming} state @param {NamingEvent} event @returns {NamingStep} */
export function stepNaming(state, event) {
  const handler = /** @type {((state: Naming, event: NamingEvent) => NamingStep) | undefined} */ (rules[state.mode][event.type]);
  // What came back for an earlier try, or one they gave up on, is no news.
  const stale = 'question' in event && event.question !== state.question;
  return (!stale && handler?.(state, event)) || stay(state);
}

/** @typedef {{ [T in NamingEvent['type']]?: (state: Naming, event: Extract<NamingEvent, { type: T }>) => NamingStep }} Handlers */

/** Always there. @type {Handlers} */
const always = {
  skip: (state) => ({ state: { ...state, mode: 'done', named: null }, actions: [{ type: 'drop' }, { type: 'stop' }] }),
};
/** While she says something, or has said it. @type {Handlers} */
const herTurn = {
  ...always,
  hear: (state) => say(state, state.said),
  said: (state) => stay({ ...state, speaking: false }),
  // Not allowed to sound yet, or the phone needed the sound itself.
  pause: (state) => stay({ ...state, speaking: false, silent: true }),
};

/** @type {Record<NamingMode, Handlers>} */
const rules = {
  asking: { ...herTurn, mic: listen },
  listening: {
    ...always,
    hearing: (state) => ({ state: { ...state, hearing: true }, actions: [{ type: 'wait', seconds: LONGEST_NAME }] }),
    noMicrophone: (state, { why }) => stay({ ...state, mode: 'refused', noMicrophone: why }),
    mic: send,
    waitOver: send,
    failed: miss,
    // The phone took the microphone away, or was locked. That is no wrong try.
    pause: askAgain,
    hidden: (state) => (state.hearing ? askAgain(state) : stay(state)),
  },
  thinking: {
    ...always,
    answered(state, { answer }) {
      if (answer.name === null) return miss(state);
      const { name, said, opening } = answer;
      return say({ ...state, mode: 'confirming', named: { name, opening } }, saidOf(said));
    },
    failed: miss,
    waitOver: miss,
    // A second try would fail as well.
    noCredits: settle,
  },
  confirming: {
    ...herTurn,
    yes: (state) => ({ state: { ...state, mode: 'done' }, actions: [{ type: 'stop' }] }),
    // The greeting goes with the name.
    no(state) {
      const without = { ...state, named: null, misses: state.misses + 1 };
      return without.misses < TRIES ? listen(without) : settle(without);
    },
  },
  refused: always,
  settled: herTurn,
  done: {},
};

/** @param {Naming} state @returns {NamingStep} */
const stay = (state) => ({ state, actions: [] });

/** @param {Naming} state @param {Said} said @returns {NamingStep} */
const say = (state, said) => ({ state: { ...state, said, speaking: true, silent: false }, actions: [{ type: 'say', said }] });

/** @param {Naming} state @param {'not-heard' | 'settling-on-child'} kind @returns {NamingStep} */
function sayRecording(state, kind) {
  const { said, turns } = nextVersion(state, kind);
  const { state: saying, actions } = say({ ...state, turns }, said[0]);
  // Whatever may still come of this try is given up.
  return { state: saying, actions: [{ type: 'drop' }, ...actions] };
}

/** @param {Naming} state @returns {NamingStep} */
function listen(state) {
  const question = state.question + 1;
  return { state: { ...state, mode: 'listening', question, hearing: false, speaking: false, silent: false }, actions: [{ type: 'stop' }, { type: 'listen', question }] };
}

/** @param {Naming} state @returns {NamingStep} */
function send(state) {
  if (!state.hearing) return stay(state);
  return { state: { ...state, mode: 'thinking', hearing: false }, actions: [{ type: 'send', question: state.question }, { type: 'wait', seconds: GIVE_UP_AFTER }] };
}

/** @param {Naming} state @returns {NamingStep} */
function askAgain(state) {
  return { state: { ...state, mode: 'asking', hearing: false }, actions: [{ type: 'drop' }, { type: 'stop' }] };
}

/** She couldn't hear a name, for whatever reason. @param {Naming} state @returns {NamingStep} */
function miss(state) {
  const missed = { ...state, hearing: false, misses: state.misses + 1 };
  return missed.misses < TRIES ? sayRecording({ ...missed, mode: 'asking' }, 'not-heard') : settle(missed);
}

/** @param {Naming} state @returns {NamingStep} */
function settle(state) {
  return sayRecording({ ...state, mode: 'settled' }, 'settling-on-child');
}
