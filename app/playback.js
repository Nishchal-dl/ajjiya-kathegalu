// What happens next while an episode is told. Events go in; the new state and the actions to carry
// out come out. There is no screen, audio, network or timer code here: whoever holds the state
// carries out the actions and reports back with events.
//
// Each mode has one entry in `rules`, holding a handler for every event that matters in that mode.
// An event without a handler changes nothing, so late news (a clock after pausing, a result after
// cancelling) needs no special care. A new row of the spec's state table is a new handler here; a
// wait or a recording is an action to start it and an event when it is over.
import { mainLines } from '../shared/published.js';

/** @typedef {import('../shared/published.js').Line} Line */
/** @typedef {import('../shared/published.js').EpisodeFile} EpisodeFile */
/** @typedef {'main' | 'ending'} AudioName */
/** @typedef {{ line: Line, audio: AudioName, start: number, end: number }} Cue A line and where it is spoken. */

/** @typedef {'ready' | 'playing' | 'paused' | 'ended'} Mode */
/**
 * @typedef {object} State
 * @property {Mode} mode
 * @property {readonly Cue[]} cues Every line of the episode in order, across both recordings.
 * @property {number} at Position of the current line in `cues`.
 */

/**
 * @typedef {{ type: 'play' }
 *   | { type: 'pause' }
 *   | { type: 'clock', audio: AudioName, at: number }
 *   | { type: 'audioEnded', audio: AudioName }} PlaybackEvent
 */
/**
 * @typedef {{ type: 'playFrom', audio: AudioName, at: number }
 *   | { type: 'stop' }} Action
 */
/** @typedef {{ state: State, actions: Action[] }} Step */

/** @param {EpisodeFile} episode @returns {State} */
export function openEpisode(episode) {
  const { main, ending } = episode.audio;
  return {
    mode: 'ready',
    cues: [...cuesOf('main', mainLines(episode), main), ...cuesOf('ending', episode.ending.lines, ending)],
    at: 0,
  };
}

/** @param {State} state @returns {Line} */
export const currentLine = (state) => state.cues[state.at].line;

/** @param {State} state @param {PlaybackEvent} event @returns {Step} */
export function step(state, event) {
  const handler = /** @type {((state: State, event: PlaybackEvent) => Step) | undefined} */ (rules[state.mode][event.type]);
  return handler?.(state, event) ?? stay(state);
}

/** @type {Record<Mode, { [T in PlaybackEvent['type']]?: (state: State, event: Extract<PlaybackEvent, { type: T }>) => Step }>} */
const rules = {
  ready: {
    play: (state) => playLine(state, state.at),
  },
  playing: {
    pause: (state) => ({ state: { ...state, mode: 'paused' }, actions: [{ type: 'stop' }] }),
    clock(state, { audio, at }) {
      // Only ever forwards: a player may land a hair before the line it was sent to.
      const reached = state.cues.findLastIndex((cue) => cue.audio === audio && cue.start <= at);
      if (audio !== state.cues[state.at].audio || reached <= state.at) return stay(state);
      return stay({ ...state, at: reached });
    },
    audioEnded(state, { audio }) {
      if (audio !== state.cues[state.at].audio) return stay(state);
      if (audio === 'main') return playLine(state, state.cues.findIndex((cue) => cue.audio === 'ending'));
      return stay({ ...state, mode: 'ended', at: state.cues.length - 1 });
    },
  },
  paused: {
    play: (state) => playLine(state, state.at),
  },
  ended: {
    play: (state) => playLine(state, 0),
  },
};

/** @param {State} state @returns {Step} */
const stay = (state) => ({ state, actions: [] });

/** Plays from the start of a line. @param {State} state @param {number} at @returns {Step} */
function playLine(state, at) {
  const { audio, start } = state.cues[at];
  return { state: { ...state, mode: 'playing', at }, actions: [{ type: 'playFrom', audio, at: start }] };
}

/** @param {AudioName} audio @param {Line[]} lines @param {import('../shared/published.js').Recording} recording */
function cuesOf(audio, lines, recording) {
  const times = new Map(recording.times.map((t) => [t.line, t]));
  return lines.map((line) => {
    const time = times.get(line.id);
    if (!time) throw new Error(`Line ${line.id} has no time in the ${audio} recording`);
    return { line, audio, start: time.start, end: time.end };
  });
}
