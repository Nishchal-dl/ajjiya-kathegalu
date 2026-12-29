// What happens next while an episode is told. Events go in; the new state and the actions to carry
// out come out. There is no screen, audio, network or timer code here: whoever holds the state
// carries out the actions and reports back with events.
//
// Each mode has one entry in `rules`, holding a handler for every event that matters in that mode.
// An event without a handler changes nothing, so late news (a clock after pausing, a result after
// cancelling) needs no special care. A new row of the spec's state table is a new handler here; a
// wait or a recording is an action to start it and an event when it is over.
//
// While the listener talks with her the story is stopped, and `talk` holds what is going on. News
// about a question carries its number, so that an earlier question's news is never taken for this one's.
import { GIVE_UP_AFTER, LONGEST_SPEECH } from '../shared/live.js';
import { asks, mainLines } from '../shared/published.js';

/**
 * Seconds she waits after the closing question. Inside the episode the wait is the silence in the
 * recording itself, so its length comes from the line times and the sound never has to start again.
 */
const CLOSING_WAIT = 20;
/** Seconds the listener has to say it again when she couldn't hear. */
const RETRY_WAIT = 10;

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
 * @property {true} [opening] While she says their personal opening, which is then never played again.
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

/** @typedef {import('../shared/published.js').RecordingList['recordings']} Recordings */
/** @typedef {import('../shared/published.js').RecordingKind} RecordingKind */
/** @typedef {Partial<Record<RecordingKind, number>>} Turns The version last said of each kind of shared recording. */
/**
 * @typedef {object} Said Something she says that is not in the episode, and its sound.
 * @property {import('../shared/live.js').VoicedLine['line']} line
 * @property {{ file: string } | { mp3: string }} sound A published file, or the sound itself in base64.
 * @property {number} seconds
 */
/** @typedef {'refused' | 'missing'} NoMicrophone `missing`: this phone or browser has nothing to record with. */
/** @typedef {{ question: string, answer: string }} Exchange What the listener asked, and what she said to it. */
/**
 * @typedef {object} Talk
 * @property {number} question Its number.
 * @property {boolean} again Whether this is the one retry.
 * @property {boolean} hearing While listening: whether the microphone is open. Before that the phone may be asking.
 * @property {NoMicrophone | null} noMicrophone Why nothing can be recorded.
 * @property {string | null} replyTo The ID of Ajji's question that what they say may be a reply to. Null once
 *   they replied, and in a talk that doesn't follow one of her questions.
 * @property {boolean} replied Whether what she says now is a reaction.
 * @property {Exchange} [previous] The last question she answered in this talk, for the next one to refer to.
 * @property {News | null} news What came back while she was still saying that she is thinking.
 * @property {Said[]} lines What she says now, in order.
 * @property {number} at Position of the current one in `lines`.
 * @property {boolean} speaking Whether she is still saying it.
 * @property {'bridge' | 'story' | 'retry' | 'start'} then What follows the last of `lines`. `start` is
 *   the line she is on, which she hasn't said yet: only after a personal opening.
 */

/**
 * - `opening`: she says the listener's personal opening, before the story starts
 * - `finishing`: she ends her line before she listens
 * - `waiting`: the listener's turn, after one of Ajji's questions
 * - `answering`: anything she says back, up to the bridging line
 * - `refused`: there is no microphone, and only the listener can go on
 * @typedef {'ready' | 'opening' | 'playing' | 'finishing' | 'listening' | 'refused' | 'thinking' | 'answering' | 'waiting' | 'paused' | 'ended'} Mode
 */
/**
 * @typedef {object} State
 * @property {Mode} mode
 * @property {readonly Cue[]} cues Every line of the episode in order, across both recordings.
 * @property {number} at Position of the current line in `cues`.
 * @property {number} heard Position of the furthest line heard. Going back never lowers it.
 * @property {{ place: number | null, restart: boolean } | null} passage The line whose passages are open, or
 *   null for what she says in a talk, and whether closing them restarts the current line.
 * @property {Record<AudioName, number>} seconds How long each recording is.
 * @property {boolean} between Whether she is silent between two lines: the current one is over.
 * @property {Recordings | null} recordings Without them she can't talk, so there is nothing to ask.
 * @property {Turns} turns
 * @property {number} questions How many times the listener was listened to.
 * @property {boolean} noCredits No question can be answered any more. The story is not affected.
 * @property {boolean} helpline Whether the helpline is shown: from when they say that they want to die, for as long as the episode is open.
 * @property {Said[] | null} opening Their personal opening, until the episode is started.
 * @property {Talk | null} talk Also set during a personal opening. Otherwise set from listening until the story goes on, also when an answer is paused.
 */
/**
 * What came back for a question. `failed` is any failure but used-up credits.
 * @typedef {{ type: 'answered', question: number, answer: import('../shared/live.js').Answered }
 *   | { type: 'failed', question: number }
 *   | { type: 'noCredits', question: number }} News
 */

/**
 * @typedef {{ type: 'play' }
 *   | { type: 'opening', lines: import('../shared/live.js').VoicedLine[] }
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
 *   | { type: 'openSaidPassage' }
 *   | { type: 'closePassage' }
 *   | { type: 'mic' }
 *   | { type: 'hearing', question: number }
 *   | { type: 'noMicrophone', question: number, why: NoMicrophone }
 *   | News
 *   | { type: 'said' }
 *   | { type: 'hidden' }} PlaybackEvent
 *   `opening`: a personal opening arrived. `at` is in seconds; `place` is a line's position in `cues`. `seek` means that something outside
 *   the app, such as the lock screen, moved the recording. `waitOver` answers the `wait` action, and
 *   `said` the `say` action. `mic` is a tap on the microphone button, whatever that means now.
 *   `hearing` and `noMicrophone` answer the `listen` action. `hidden`: the page can't be seen, or the
 *   phone is locked.
 */
/**
 * @typedef {{ type: 'playFrom', audio: AudioName, at: number }
 *   | { type: 'stop' }
 *   | { type: 'say', said: Said }
 *   | { type: 'listen', question: number }
 *   | { type: 'send', question: number, line: string, replyTo?: string, previous?: Exchange }
 *   | { type: 'drop' }
 *   | { type: 'wait', seconds: number }} Action
 *   A `wait` leaves the sound alone. Any later action cancels it. `listen` opens the microphone, which
 *   may make the phone ask. `send` closes it and sends what was recorded, with the furthest line heard,
 *   which of Ajji's questions it may be a reply to, and the question before it in the same talk.
 *   `drop` closes it, throws the recording away and gives up on anything sent.
 */
/** @typedef {{ state: State, actions: Action[] }} Step */

/**
 * Opens an episode at its beginning, or at the start of the saved scene. If the episode no longer has
 * that scene, its act starts again; if the act is gone too, the episode does.
 * @param {EpisodeFile} episode @param {Pick<Place, 'act' | 'scene' | 'line'>} [saved]
 * @param {{ recordings?: Recordings | null, turns?: Turns }} [shared] `turns` goes on from earlier
 *   episodes, so that no recording is said twice in a row. @returns {State}
 */
export function openEpisode(episode, saved, { recordings = null, turns = {} } = {}) {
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
    between: false,
    recordings,
    turns,
    questions: 0,
    noCredits: false,
    helpline: false,
    opening: null,
    talk: null,
  };
}

/** Opens an episode as it is when it has just ended, for a listener coming back to its last screen. @param {EpisodeFile} episode @param {Parameters<typeof openEpisode>[2]} [shared] */
export const openEnded = (episode, shared) => atTheEnd(openEpisode(episode, undefined, shared));

/** What to remember if the listener left now. A finished episode starts from its beginning next time. @param {State} state @returns {Place} */
export function placeOf({ mode, cues, at, heard }) {
  const finished = mode === 'ended';
  const { act, scene } = (!finished && cues[at].sceneAt) || { act: null, scene: null };
  return { act, scene, line: cues[heard].line.id, finished, ...(mode === 'opening' && { opening: true }) };
}

/** Whether a step reached a place to save: she begins, comes to another scene, is paused or finishes. @param {State} before @param {State} after */
export function reachedPlace(before, after) {
  if (after.mode === 'ready') return false;
  if (before.mode !== after.mode && (after.mode === 'paused' || after.mode === 'ended')) return true;
  return before.mode === 'ready' || before.mode === 'ended' ? before.mode !== after.mode : placeOf(before).scene !== placeOf(after).scene;
}

/** The line of the story she is on, or stopped after. @param {State} state @returns {Line} */
export const currentLine = (state) => state.cues[state.at].line;

/** What she says, or said last, instead of the story. @param {State} state */
export const saidNow = ({ talk }) => talk?.lines[talk.at] ?? null;

/** The line whose passages are open. @param {State} state */
export function openedLine(state) {
  const { cues, passage } = state;
  const line = passage && (passage.place === null ? saidNow(state)?.line : cues[passage.place].line);
  return line?.type === 'book' ? line : null;
}

/** Whether her voice is what is heard now. @param {State} state */
export const isSpeaking = ({ mode, talk }) => mode === 'playing' || mode === 'finishing' || ((mode === 'thinking' || mode === 'answering' || mode === 'opening') && Boolean(talk?.speaking));

/** Whether a tap on the microphone would do something. @param {State} state */
export const canAsk = ({ mode, recordings, noCredits, talk }) =>
  recordings !== null && !noCredits && (mode === 'playing' || mode === 'finishing' || mode === 'waiting' || mode === 'answering' || (mode === 'listening' && Boolean(talk?.hearing)));

/** Whether the listener talks after one of Ajji's questions, so that it is still their turn. @param {State} state */
export const isTheirTurn = (state) => state.mode === 'waiting' || (state.talk !== null && asks(currentLine(state)) !== undefined);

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
    if (!['playing', 'finishing', 'waiting'].includes(state.mode)) return stay({ ...state, passage: { place, restart: false } });
    return { state: { ...state, mode: 'paused', passage: { place, restart: true } }, actions: [{ type: 'stop' }] };
  },
  closePassage(state) {
    if (!state.passage?.restart) return stay({ ...state, passage: null });
    return state.talk ? sayLine({ ...state, mode: 'answering' }, state.talk.at) : playLine(state, state.at);
  },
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
    const between = at >= end;
    if (reached === state.at && (mode === state.mode || mode === 'playing')) return stay(between === state.between ? state : { ...state, between });
    return mode === 'waiting' ? waitAfter(state, reached) : stay({ ...state, mode, at: reached, between, heard: Math.max(state.heard, reached) });
  },
  seek(state, { audio, at }) {
    if (audio !== state.cues[state.at].audio) return stay(state);
    const first = state.cues.findIndex((cue) => cue.audio === audio);
    const reached = state.cues.findLastIndex((cue) => cue.audio === audio && cue.start <= at);
    return playLine(state, Math.min(state.heard, Math.max(first, reached)));
  },
};

/** On with the next line, which after a personal opening is the first. After the last there is only the end. @type {(state: State) => Step} */
const carryOn = (state) => {
  const next = state.talk?.then === 'start' ? state.at : state.at + 1;
  return next < state.cues.length ? playLine(state, next) : { state: atTheEnd(state), actions: [{ type: 'stop' }] };
};

/** The same, giving up on the question. @type {(state: State) => Step} */
const dropAndCarryOn = (state) => alsoDrop(carryOn(state));

/** Playing then starts the line before the question again. @type {(state: State) => Step} */
const leaveQuestion = (state) => ({ state: { ...state, mode: 'paused', talk: null }, actions: [{ type: 'drop' }, { type: 'stop' }] });

/** What works the same whenever the listener talks with her and the story is stopped. @type {Handlers} */
const inTalk = {
  // Also the play button of the lock screen, when it takes her silence for a pause.
  carryOn: dropAndCarryOn,
  pause: leaveQuestion,
  // The line before what is happening now: the one she stopped after.
  previousLine: (state) => alsoDrop(playLine(state, state.at)),
};

/**
 * Lets a question's news through only to that question.
 * @template {{ question: number }} E
 * @param {(state: State & { talk: Talk }, event: E) => Step} handler @returns {(state: State, event: E) => Step}
 */
const ofThisQuestion = (handler) => (state, event) => (state.talk?.question === event.question ? handler({ ...state, talk: state.talk }, event) : stay(state));

/** News waits until she has said that she is thinking. */
const hearNews = ofThisQuestion((state, /** @type {News} */ news) =>
  state.talk.speaking ? stay({ ...state, talk: { ...state.talk, news } }) : answer(state, news),
);

/** @type {Record<Mode, Handlers>} */
const rules = {
  ready: {
    ...lookingBack,
    // One that comes after she has started is too late.
    opening: (state, { lines }) => stay({ ...state, opening: lines.length ? lines.map(saidOf) : null }),
    play: (state) => (state.opening ? sayOpening(state, state.opening) : playLine(state, state.at)),
  },
  // The story waits before its first line. There is nothing to ask about yet.
  opening: {
    carryOn,
    pause: (state) => ({ state: { ...state, mode: 'paused' }, actions: [{ type: 'stop' }] }),
    previousLine: (state) => sayLine(state, Math.max(0, (state.talk?.at ?? 0) - 1)),
    said: (state) => (state.talk && state.talk.at + 1 < state.talk.lines.length ? sayLine(state, state.talk.at + 1) : carryOn(state)),
  },
  playing: {
    ...lookingBack,
    ...soundOn,
    mic(state) {
      if (!canAsk(state)) return stay(state);
      return state.between ? listen(state) : stay({ ...state, mode: 'finishing' });
    },
    audioEnded(state, { audio }) {
      if (audio !== state.cues[state.at].audio) return stay(state);
      // The main recording ends with the closing question.
      if (audio === 'main') return waitAfter(state, state.cues.findLastIndex((cue) => cue.audio === 'main'));
      return stay(atTheEnd(state));
    },
  },
  finishing: {
    ...lookingBack,
    ...soundOn,
    mic: (state) => stay({ ...state, mode: 'playing' }),
    clock(state, { audio, at }) {
      const reached = state.cues.findLastIndex((cue) => cue.audio === audio && cue.start <= at);
      if (audio !== state.cues[state.at].audio || reached < state.at) return stay(state);
      // A clock that comes late may be in the middle of a later line, which she then says from its start.
      const over = at >= state.cues[reached].end ? reached : reached - 1;
      return over < state.at ? stay(state) : listen({ ...state, at: over, heard: Math.max(state.heard, over) });
    },
    audioEnded(state, { audio }) {
      if (audio !== state.cues[state.at].audio) return stay(state);
      const over = state.cues.findLastIndex((cue) => cue.audio === audio);
      return listen({ ...state, at: over, heard: Math.max(state.heard, over) });
    },
  },
  listening: {
    ...inTalk,
    play: dropAndCarryOn,
    hearing: ofThisQuestion((state) => ({
      state: { ...state, talk: { ...state.talk, hearing: true } },
      actions: [{ type: 'wait', seconds: LONGEST_SPEECH }],
    })),
    noMicrophone: ofThisQuestion((state, { why }) => stay({ ...state, mode: 'refused', talk: { ...state.talk, noMicrophone: why } })),
    mic: (state) => (state.talk?.hearing ? think(state) : stay(state)),
    waitOver: (state) => (state.talk?.hearing ? think(state) : stay(state)),
    // The recording itself broke.
    failed: ofThisQuestion((state) => answer(state, { type: 'failed', question: state.talk.question })),
    // A locked phone can't record. While the phone asks for the microphone, this says nothing.
    hidden: (state) => (state.talk?.hearing ? leaveQuestion(state) : stay(state)),
  },
  refused: {
    ...inTalk,
    play: dropAndCarryOn,
  },
  thinking: {
    ...inTalk,
    said(state) {
      if (!state.talk) return stay(state);
      const { news } = state.talk;
      const quiet = { ...state, talk: { ...state.talk, speaking: false, news: null } };
      return news ? answer(quiet, news) : stay(quiet);
    },
    answered: hearNews,
    failed: hearNews,
    noCredits: hearNews,
    waitOver: (state) => alsoDrop(say(state, 'apology', 'story')),
  },
  answering: {
    ...inTalk,
    // Paused, she keeps her answer and says this line of it again.
    pause: (state) => (state.talk?.speaking ? { state: { ...state, mode: 'paused' }, actions: [{ type: 'stop' }] } : leaveQuestion(state)),
    mic: (state) => (canAsk(state) ? listen(state, state.talk?.then === 'retry') : stay(state)),
    openSaidPassage: (state) => (saidNow(state)?.line.type === 'book' ? { state: { ...state, mode: 'paused', passage: { place: null, restart: true } }, actions: [{ type: 'stop' }] } : stay(state)),
    said(state) {
      const { talk } = state;
      if (!talk) return stay(state);
      if (talk.at + 1 < talk.lines.length) return sayLine(state, talk.at + 1);
      if (talk.then === 'retry') return { state: { ...state, talk: { ...talk, speaking: false } }, actions: [{ type: 'wait', seconds: RETRY_WAIT }] };
      // After the last line there is no story to lead back to.
      return talk.then === 'bridge' && state.at + 1 < state.cues.length ? say(state, 'bridging', 'story') : carryOn(state);
    },
    waitOver: (state) => (state.talk?.speaking ? stay(state) : carryOn(state)),
  },
  // It ends by itself: with the clock inside the episode, with `waitOver` after the closing question.
  waiting: {
    ...lookingBack,
    ...soundOn,
    carryOn,
    mic: (state) => (canAsk(state) ? listen(state) : stay(state)),
    // Only the lock screen can ask for this, when it takes her silence for a pause.
    play: carryOn,
    waitOver: (state) => (endsRecording(state, state.at) ? carryOn(state) : stay(state)),
  },
  paused: {
    ...lookingBack,
    openSaidPassage: (state) => (saidNow(state)?.line.type === 'book' ? stay({ ...state, passage: { place: null, restart: false } }) : stay(state)),
    play: (state) => (state.talk ? sayLine({ ...state, mode: state.talk.then === 'start' ? 'opening' : 'answering' }, state.talk.at) : playLine(state, state.at)),
    carryOn: (state) => (state.talk ? carryOn(state) : stay(state)),
  },
  ended: {
    ...lookingBack,
    play: (state) => playLine(state, 0),
  },
};

/** @param {State} state @returns {Step} */
const stay = (state) => ({ state, actions: [] });

/** @param {State} state @returns {State} */
const atTheEnd = (state) => ({ ...state, mode: 'ended', at: state.cues.length - 1, heard: state.cues.length - 1, between: false, talk: null });

/** @param {Step} step @returns {Step} */
const alsoDrop = ({ state, actions }) => ({ state, actions: [{ type: 'drop' }, ...actions] });

/** Stops the story after the current line and opens the microphone. @param {State} state @param {boolean} [again] @returns {Step} */
function listen(state, again = false) {
  const question = state.questions + 1;
  const line = currentLine(state);
  // Which of her questions, and not only that it is one: an earlier one may be played again.
  const replyTo = state.talk ? state.talk.replyTo : asks(line) ? line.id : null;
  /** @type {Talk} */
  const talk = { question, again, hearing: false, noMicrophone: null, news: null, lines: [], at: 0, speaking: false, then: 'story', replyTo, replied: false, previous: state.talk?.previous };
  return { state: { ...state, mode: 'listening', questions: question, talk }, actions: [{ type: 'stop' }, { type: 'listen', question }] };
}

/** Sends what was recorded. The ten seconds start now. @param {State} state @returns {Step} */
function think(state) {
  const { state: thinking, actions } = say({ ...state, mode: 'thinking' }, 'thinking', 'story', 'thinking');
  return {
    state: thinking,
    actions: [
      { type: 'send', question: state.questions, line: state.cues[state.heard].line.id, replyTo: state.talk?.replyTo ?? undefined, previous: state.talk?.previous },
      ...actions,
      { type: 'wait', seconds: GIVE_UP_AFTER },
    ],
  };
}

/** @param {State & { talk: Talk }} before @param {News} news @returns {Step} */
function answer(before, news) {
  const state = news.type === 'answered' && news.answer.helpline ? { ...before, helpline: true } : before;
  if (news.type === 'noCredits') return say({ ...state, noCredits: true }, 'apology', 'story');
  if (news.type === 'failed' || ('recording' in news.answer && news.answer.recording === 'not-heard')) {
    return state.talk.again ? say(state, 'apology', 'story') : say(state, 'not-heard', 'retry');
  }
  const { asked, replied = false } = news.answer;
  const what = 'recording' in news.answer ? news.answer.recording : news.answer.lines.map(saidOf);
  // Only an answer needs words that lead back to the story.
  const { state: answering, actions } = say(state, what, replied ? 'story' : 'bridge');
  const talk = /** @type {Talk} */ (answering.talk);
  if (replied) return { state: { ...answering, talk: { ...talk, replied, replyTo: null, previous: undefined } }, actions };
  const previous = asked ? { question: asked, answer: talk.lines.map(({ line }) => line.kn).join(' ') } : talk.previous;
  return { state: { ...answering, talk: { ...talk, previous } }, actions };
}

/**
 * She says this instead of the story: a kind of shared recording, or lines of an answer.
 * @param {State} state @param {RecordingKind | Said[]} what @param {Talk['then']} then @param {'thinking' | 'answering'} [mode] @returns {Step}
 */
function say(state, what, then, mode = 'answering') {
  const { said, turns } = typeof what === 'string' ? nextVersion(state, what) : { said: what, turns: state.turns };
  return sayLine({ ...state, mode, turns, talk: { .../** @type {Talk} */ (state.talk), news: null, lines: said, then } }, 0);
}

/** A line written for this listener, as something to say. @param {import('../shared/live.js').VoicedLine} voiced @returns {Said} */
export const saidOf = ({ line, mp3, seconds }) => ({ line, sound: { mp3 }, seconds });

/** @param {State} state @param {Said[]} lines @returns {Step} */
function sayOpening(state, lines) {
  /** @type {Talk} */
  const talk = { question: 0, again: false, hearing: false, noMicrophone: null, replyTo: null, replied: false, news: null, lines, at: 0, speaking: true, then: 'start' };
  return sayLine({ ...state, mode: 'opening', opening: null, talk }, 0);
}

/** @param {State} state @param {number} at @returns {Step} */
function sayLine(state, at) {
  const talk = { .../** @type {Talk} */ (state.talk), at, speaking: true };
  return { state: { ...state, passage: null, talk }, actions: [{ type: 'say', said: talk.lines[at] }] };
}

/** The versions of a shared recording take turns, so none comes twice in a row. @param {Pick<State, 'recordings' | 'turns'>} state @param {RecordingKind} kind */
export function nextVersion({ recordings, turns }, kind) {
  const versions = /** @type {Recordings} */ (recordings)[kind];
  const turn = ((turns[kind] ?? -1) + 1) % versions.length;
  const { kn, en, file, seconds } = versions[turn];
  /** @type {Said[]} */
  const said = [{ line: { type: 'aside', kn, en }, sound: { file }, seconds }];
  return { said, turns: { ...turns, [kind]: turn } };
}

/** Plays from the start of a line. @param {State} state @param {number} at @returns {Step} */
function playLine(state, at) {
  const { audio, start } = state.cues[at];
  return {
    state: { ...state, mode: 'playing', at, heard: Math.max(state.heard, at), between: false, passage: null, opening: null, talk: null },
    actions: [{ type: 'playFrom', audio, at: start }],
  };
}

/** Gives the listener the turn after one of Ajji's questions. @param {State} state @param {number} at @returns {Step} */
function waitAfter(state, at) {
  return {
    state: { ...state, mode: 'waiting', at, heard: Math.max(state.heard, at), between: true },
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
