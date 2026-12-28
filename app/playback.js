// What happens next while an episode is told. Events go in; the new state and the actions to carry
// out come out. There is no screen, audio, network or timer code here: whoever holds the state
// carries out the actions and reports back with events.
//
// Each mode has one entry in `rules`, holding a handler for every event that matters in that mode.
// An event without a handler changes nothing, so late news (a clock after pausing, a result after
// cancelling) needs no special care. A new row of the spec's state table is a new handler here; a
// wait or a recording is an action to start it and an event when it is over.
import { asks, mainLines } from '../shared/published.js';

/**
 * Seconds she waits after the closing question. Inside the episode the wait is the silence in the
 * recording itself, so its length comes from the line times and the sound never has to start again.
 */
const CLOSING_WAIT = 20;

/** @typedef {import('../shared/published.js').Line} Line */
/** @typedef {import('../shared/published.js').EpisodeFile} EpisodeFile */
/** @typedef {'main' | 'ending'} AudioName */
/** @typedef {{ act: string, scene: string }} SceneAt Permanent IDs. */
/**
 * @typedef {object} Place What is remembered of an episode.
 * @property {string | null} act
 * @property {string | null} scene Where to start next time. Null, like `act`, for the beginning.
 * @property {string | null} line The furthest line heard.
 * @property {boolean} finished
 */
/**
 * @typedef {object} Cue A line and where it is spoken.
 * @property {Line} line
 * @property {AudioName} audio
 * @property {number} start
 * @property {number} end
 * @property {number | null} act Which act it belongs to, from 0. Null in the opening and the ending.
 * @property {SceneAt | null} sceneAt The last scene begun by then. Null in the opening.
 * @property {boolean} secret Never shown before she says it: the moment, and Ajji's questions.
 */

/** @typedef {'ready' | 'playing' | 'waiting' | 'paused' | 'ended'} Mode `waiting` is the listener's turn. */
/**
 * @typedef {object} State
 * @property {Mode} mode
 * @property {readonly Cue[]} cues Every line of the episode in order, across both recordings.
 * @property {number} at Position of the current line in `cues`.
 * @property {number} heard Position of the furthest line heard. Going back never lowers it.
 * @property {{ place: number, restart: boolean } | null} passage The line whose passages are open, and
 *   whether closing them restarts the current line.
 * @property {Record<AudioName, number>} seconds How long each recording is.
 */

/**
 * @typedef {{ type: 'play' }
 *   | { type: 'pause' }
 *   | { type: 'clock', audio: AudioName, at: number }
 *   | { type: 'audioEnded', audio: AudioName }
 *   | { type: 'seek', audio: AudioName, at: number }
 *   | { type: 'waitOver' }
 *   | { type: 'carryOn' }
 *   | { type: 'replay', place: number }
 *   | { type: 'previousLine' }
 *   | { type: 'nextLine' }
 *   | { type: 'openPassage', place: number }
 *   | { type: 'closePassage' }} PlaybackEvent
 *   `at` is in seconds; `place` is a line's position in `cues`. `seek` means that something outside
 *   the app, such as the lock screen, moved the recording. `waitOver` answers the `wait` action.
 */
/**
 * @typedef {{ type: 'playFrom', audio: AudioName, at: number }
 *   | { type: 'stop' }
 *   | { type: 'wait', seconds: number }} Action
 *   A `wait` leaves the recording alone. Any later action cancels it.
 */
/** @typedef {{ state: State, actions: Action[] }} Step */

/**
 * Opens an episode at its beginning, or at the start of the saved scene. If the episode no longer has
 * that scene, its act starts again; if the act is gone too, the episode does.
 * @param {EpisodeFile} episode @param {Pick<Place, 'act' | 'scene' | 'line'>} [saved] @returns {State}
 */
export function openEpisode(episode, saved) {
  const { main, ending } = episode.audio;
  const cues = [...cuesOf('main', mainLines(episode), main, episode), ...cuesOf('ending', episode.ending.lines, ending, episode)];
  /** @param {'scene' | 'act'} part */
  const startOf = (part) => (saved?.[part] ? cues.findIndex((cue) => cue.sceneAt?.[part] === saved[part]) : -1);
  const at = [startOf('scene'), startOf('act'), 0].find((place) => place >= 0) ?? 0;
  return {
    mode: 'ready',
    cues,
    at,
    heard: Math.max(at, cues.findIndex((cue) => cue.line.id === saved?.line)),
    passage: null,
    seconds: { main: main.seconds, ending: ending.seconds },
  };
}

/** Opens an episode as it is when it has just ended, for a listener coming back to its last screen. @param {EpisodeFile} episode */
export const openEnded = (episode) => atTheEnd(openEpisode(episode));

/** What to remember if the listener left now. A finished episode starts from its beginning next time. @param {State} state @returns {Place} */
export function placeOf({ mode, cues, at, heard }) {
  const finished = mode === 'ended';
  const { act, scene } = (!finished && cues[at].sceneAt) || { act: null, scene: null };
  return { act, scene, line: cues[heard].line.id, finished };
}

/** Whether a step reached a place to save: she begins, comes to another scene, is paused or finishes. @param {State} before @param {State} after */
export function reachedPlace(before, after) {
  if (after.mode === 'ready') return false;
  if (before.mode !== after.mode && (after.mode === 'paused' || after.mode === 'ended')) return true;
  return before.mode === 'ready' || before.mode === 'ended' ? before.mode !== after.mode : placeOf(before).scene !== placeOf(after).scene;
}

/** @param {State} state @returns {Line} */
export const currentLine = (state) => state.cues[state.at].line;

/**
 * The only lines a screen may hold: every line heard, and the next one unless it is a secret.
 * @param {State} state
 */
export function shownLines({ cues, at, heard }) {
  const next = cues[heard + 1];
  return cues
    .slice(0, heard + (next && !next.secret ? 2 : 1))
    .map(({ line }, place) => ({ line, place, now: place === at, heard: place <= heard }));
}

/** Whether there is a line after this one that was already heard. @param {State} state */
export const canGoForward = (state) => state.at < state.heard;

/**
 * Where she is: the act (from 0), how much of each act is told (0 to 1), and the seconds left. It
 * moves a line at a time.
 * @param {State} state
 */
export function progress({ mode, cues, at, seconds }) {
  const { act, audio, start } = cues[at];
  if (mode === 'ended') return { act: null, acts: [1, 1, 1, 1], secondsLeft: 0 };
  const acts = [0, 1, 2, 3].map((number) => {
    if (audio === 'ending') return 1;
    const inAct = cues.filter((cue) => cue.act === number);
    const from = inAct[0].start;
    const to = inAct[inAct.length - 1].end;
    return Math.min(1, Math.max(0, (start - from) / (to - from)));
  });
  return { act, acts, secondsLeft: seconds[audio] - start + (audio === 'main' ? seconds.ending : 0) };
}

/** @param {State} state @param {PlaybackEvent} event @returns {Step} */
export function step(state, event) {
  const handler = /** @type {((state: State, event: PlaybackEvent) => Step) | undefined} */ (rules[state.mode][event.type]);
  return handler?.(state, event) ?? stay(state);
}

/** @typedef {{ [T in PlaybackEvent['type']]?: (state: State, event: Extract<PlaybackEvent, { type: T }>) => Step }} Handlers */

/** Looking back and checking the book, which work the same in every mode. @type {Handlers} */
const lookingBack = {
  replay: (state, { place }) => (place in state.cues && place <= state.heard ? playLine(state, place) : stay(state)),
  previousLine: (state) => playLine(state, Math.max(0, state.at - 1)),
  nextLine: (state) => (canGoForward(state) ? playLine(state, state.at + 1) : stay(state)),
  openPassage(state, { place }) {
    if (place > state.heard || state.cues[place]?.line.type !== 'book') return stay(state);
    if (state.mode !== 'playing' && state.mode !== 'waiting') return stay({ ...state, passage: { place, restart: false } });
    return { state: { ...state, mode: 'paused', passage: { place, restart: true } }, actions: [{ type: 'stop' }] };
  },
  closePassage: (state) => (state.passage?.restart ? playLine(state, state.at) : stay({ ...state, passage: null })),
};

/** What the recording and the phone do by themselves while it plays, silence included. @type {Handlers} */
const soundOn = {
  pause: (state) => ({ state: { ...state, mode: 'paused' }, actions: [{ type: 'stop' }] }),
  clock(state, { audio, at }) {
    const reached = state.cues.findLastIndex((cue) => cue.audio === audio && cue.start <= at);
    // Only ever forwards: a player may land a hair before the line it was sent to.
    if (audio !== state.cues[state.at].audio || reached < state.at) return stay(state);
    const { line, end } = state.cues[reached];
    const mode = asks(line) && at >= end ? 'waiting' : 'playing';
    if (reached === state.at && (mode === state.mode || mode === 'playing')) return stay(state);
    return mode === 'waiting' ? waitAfter(state, reached) : stay({ ...state, mode, at: reached, heard: Math.max(state.heard, reached) });
  },
  seek(state, { audio, at }) {
    if (audio !== state.cues[state.at].audio) return stay(state);
    const first = state.cues.findIndex((cue) => cue.audio === audio);
    const reached = state.cues.findLastIndex((cue) => cue.audio === audio && cue.start <= at);
    return playLine(state, Math.min(state.heard, Math.max(first, reached)));
  },
};

/** @type {(state: State) => Step} */
const carryOn = (state) => playLine(state, state.at + 1);

/** @type {Record<Mode, Handlers>} */
const rules = {
  ready: {
    ...lookingBack,
    play: (state) => playLine(state, state.at),
  },
  playing: {
    ...lookingBack,
    ...soundOn,
    audioEnded(state, { audio }) {
      if (audio !== state.cues[state.at].audio) return stay(state);
      // The main recording ends with the closing question.
      if (audio === 'main') return waitAfter(state, state.cues.findLastIndex((cue) => cue.audio === 'main'));
      return stay(atTheEnd(state));
    },
  },
  // It ends by itself: with the clock inside the episode, with `waitOver` after the closing question.
  // A reply would be one more way out of here.
  waiting: {
    ...lookingBack,
    ...soundOn,
    carryOn,
    // Only the lock screen can ask for this, when it takes her silence for a pause.
    play: carryOn,
    waitOver: (state) => (endsRecording(state, state.at) ? carryOn(state) : stay(state)),
  },
  paused: {
    ...lookingBack,
    play: (state) => playLine(state, state.at),
  },
  ended: {
    ...lookingBack,
    play: (state) => playLine(state, 0),
  },
};

/** @param {State} state @returns {Step} */
const stay = (state) => ({ state, actions: [] });

/** @param {State} state @returns {State} */
const atTheEnd = (state) => ({ ...state, mode: 'ended', at: state.cues.length - 1, heard: state.cues.length - 1 });

/** Plays from the start of a line. @param {State} state @param {number} at @returns {Step} */
function playLine(state, at) {
  const { audio, start } = state.cues[at];
  return {
    state: { ...state, mode: 'playing', at, heard: Math.max(state.heard, at), passage: null },
    actions: [{ type: 'playFrom', audio, at: start }],
  };
}

/** Gives the listener the turn after one of Ajji's questions. @param {State} state @param {number} at @returns {Step} */
function waitAfter(state, at) {
  return {
    state: { ...state, mode: 'waiting', at, heard: Math.max(state.heard, at) },
    actions: endsRecording(state, at) ? [{ type: 'wait', seconds: CLOSING_WAIT }] : [],
  };
}

/** @param {State} state @param {number} at */
const endsRecording = ({ cues }, at) => cues[at + 1]?.audio !== cues[at].audio;

/**
 * @param {AudioName} audio @param {Line[]} lines
 * @param {import('../shared/published.js').Recording} recording @param {EpisodeFile} episode
 * @returns {Cue[]}
 */
function cuesOf(audio, lines, recording, episode) {
  // Act 4 ends with the closing question, though that comes after its last scene.
  const closing = new Set(episode.closing.map((l) => l.id));
  const acts = episode.acts.map((act) => new Set(act.scenes.flatMap((scene) => scene.lines.map((l) => l.id))));
  const scenes = episode.acts.flatMap((act) => act.scenes.map((scene) => ({ act: act.id, scene: scene.id, first: scene.lines[0].id })));
  /** Through the closing and the ending it stays the last scene. @type {SceneAt | null} */
  let sceneAt = audio === 'main' ? null : (scenes.at(-1) ?? null);
  const times = new Map(recording.times.map((t) => [t.line, t]));
  return lines.map((line) => {
    const time = times.get(line.id);
    if (!time) throw new Error(`Line ${line.id} has no time in the ${audio} recording`);
    sceneAt = scenes.find(({ first }) => first === line.id) ?? sceneAt;
    const act = closing.has(line.id) ? 3 : acts.findIndex((ids) => ids.has(line.id));
    return {
      line,
      audio,
      start: time.start,
      end: time.end,
      act: act < 0 ? null : act,
      sceneAt,
      secret: line.id === episode.momentLine || asks(line) !== undefined,
    };
  });
}
