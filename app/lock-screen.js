// What the phone shows while it is locked: the episode, play, pause and previous line.
import { text } from './text.js';

/** @typedef {import('./playback.js').State} State */
/** @typedef {import('./playback.js').PlaybackEvent} PlaybackEvent */

/** @type {[MediaSessionAction, PlaybackEvent][]} */
const buttons = [
  ['play', { type: 'play' }],
  ['pause', { type: 'pause' }],
  ['previoustrack', { type: 'previousLine' }],
];

/**
 * @param {{ book: import('../shared/published.js').BookForApp, episode: import('../shared/published.js').EpisodeFile }} story
 * @param {(event: PlaybackEvent) => void} send
 */
export function createLockScreen({ book, episode }, send) {
  const session = navigator.mediaSession;
  if (!session) return { show() {}, close() {} };

  /** @param {MediaSessionAction} button @param {(() => void) | null} handler */
  const on = (button, handler) => {
    try {
      session.setActionHandler(button, handler);
    } catch {
      // This browser does not know the button.
    }
  };
  session.metadata = new MediaMetadata({ title: episode.title.kn, artist: book.woman.kn, album: text.appName.kn });
  for (const [button, event] of buttons) on(button, () => send(event));

  return {
    /**
     * She always starts at the start of a line, and waits from the end of one. During a talk it stays
     * the story's, stopped after that line: while she listens it says paused, and play carries on.
     * A personal opening comes before the first line, so then it is still at its start.
     * @param {State} state
     */
    show({ mode, cues, at, seconds, talk }) {
      const silent = ['paused', 'listening', 'refused'].includes(mode);
      session.playbackState = mode === 'ready' || mode === 'ended' ? 'none' : silent ? 'paused' : 'playing';
      const { audio, start, end } = cues[at];
      const position = mode === 'waiting' || (talk && talk.then !== 'start') ? end : start;
      session.setPositionState?.({ duration: seconds[audio], position: Math.min(position, seconds[audio]), playbackRate: 1 });
    },
    close() {
      for (const [button] of buttons) on(button, null);
      session.metadata = null;
      session.playbackState = 'none';
    },
  };
}
