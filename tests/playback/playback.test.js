import { describe, expect, test } from 'vitest';
import { currentLine, openEpisode, step } from '../../app/playback.js';

/** Two lines in the opening, one in each act, a closing question and a teaser of two lines. */
const episode = /** @type {import('../../shared/published.js').EpisodeFile} */ (
  /** @type {unknown} */ ({
    opening: [line('o1'), line('o2')],
    acts: ['a1', 'a2', 'a3', 'a4'].map((id) => ({ id: `act-${id}`, scenes: [{ id: `scene-${id}`, lines: [line(id)] }] })),
    closing: [line('c1')],
    ending: { kind: 'teaser', lines: [line('t1'), line('t2')] },
    audio: {
      main: {
        file: 'public/x/1/main.mp3',
        seconds: 15,
        times: [
          { line: 'o1', start: 0.5, end: 1.5 },
          { line: 'o2', start: 2, end: 3 },
          { line: 'a1', start: 4, end: 5 },
          { line: 'a2', start: 6, end: 7 },
          { line: 'a3', start: 8, end: 9 },
          { line: 'a4', start: 10, end: 11 },
          { line: 'c1', start: 12, end: 14 },
        ],
      },
      ending: {
        file: 'public/x/1/ending.mp3',
        seconds: 4,
        times: [
          { line: 't1', start: 0.2, end: 1 },
          { line: 't2', start: 1.4, end: 3 },
        ],
      },
    },
  })
);

/** @param {string} id */
function line(id) {
  return { type: 'aside', id, kn: id, en: id };
}

/**
 * Sends the events one after another; returns the last state and the actions of the last event.
 * @param {...import('../../app/playback.js').PlaybackEvent} events
 */
function after(...events) {
  let state = openEpisode(episode);
  /** @type {import('../../app/playback.js').Action[]} */
  let actions = [];
  for (const event of events) ({ state, actions } = step(state, event));
  return { mode: state.mode, line: currentLine(state).id, actions, state };
}

/** @param {number} at @param {'main' | 'ending'} [audio] */
const clock = (at, audio = 'main') => /** @type {const} */ ({ type: 'clock', audio, at });
const play = /** @type {const} */ ({ type: 'play' });
const pause = /** @type {const} */ ({ type: 'pause' });
const mainOver = /** @type {const} */ ({ type: 'audioEnded', audio: 'main' });
const endingOver = /** @type {const} */ ({ type: 'audioEnded', audio: 'ending' });

describe('ready', () => {
  test('an opened episode waits on its first line', () => {
    expect(after()).toMatchObject({ mode: 'ready', line: 'o1' });
  });

  test('play starts at the start of the first line', () => {
    expect(after(play)).toMatchObject({
      mode: 'playing',
      line: 'o1',
      actions: [{ type: 'playFrom', audio: 'main', at: 0.5 }],
    });
  });
});

describe('playing', () => {
  test('a line stays until the next one starts, through the gap between them', () => {
    expect(after(play, clock(1.4)).line).toBe('o1');
    expect(after(play, clock(1.8)).line).toBe('o1');
    expect(after(play, clock(2))).toMatchObject({ mode: 'playing', line: 'o2', actions: [] });
  });

  test('a late clock catches up over several lines', () => {
    expect(after(play, clock(8.3)).line).toBe('a3');
  });

  test('a clock just short of the line never moves the text back', () => {
    expect(after(play, clock(2.1), clock(1.99)).line).toBe('o2');
  });

  test('nothing changes on a clock within the same line', () => {
    const { state } = after(play);
    expect(step(state, clock(1)).state).toBe(state);
  });

  test('pausing stops at once, and playing restarts that line', () => {
    expect(after(play, clock(2.7), pause)).toMatchObject({ mode: 'paused', line: 'o2', actions: [{ type: 'stop' }] });
    expect(after(play, clock(2.7), pause, play)).toMatchObject({
      mode: 'playing',
      line: 'o2',
      actions: [{ type: 'playFrom', audio: 'main', at: 2 }],
    });
  });

  test('a clock that arrives after pausing is ignored', () => {
    expect(after(play, pause, clock(5))).toMatchObject({ mode: 'paused', line: 'o1' });
  });

  test('the teaser follows from its own recording when the main one is over', () => {
    expect(after(play, clock(12), mainOver)).toMatchObject({
      mode: 'playing',
      line: 't1',
      actions: [{ type: 'playFrom', audio: 'ending', at: 0.2 }],
    });
  });

  test('late news from the main recording does not disturb the teaser', () => {
    expect(after(play, clock(12), mainOver, clock(14.9))).toMatchObject({ mode: 'playing', line: 't1', actions: [] });
    expect(after(play, clock(12), mainOver, mainOver)).toMatchObject({ mode: 'playing', line: 't1', actions: [] });
  });

  test('pausing in the teaser restarts its line from its own recording', () => {
    expect(after(play, clock(12), mainOver, clock(1.5, 'ending'), pause, play).actions).toEqual([
      { type: 'playFrom', audio: 'ending', at: 1.4 },
    ]);
  });

  test('the episode ends when the teaser is over', () => {
    expect(after(play, mainOver, clock(1.5, 'ending'), endingOver)).toMatchObject({ mode: 'ended', line: 't2', actions: [] });
  });
});

test('playing again after the end starts from the first line', () => {
  expect(after(play, mainOver, endingOver, play)).toMatchObject({
    mode: 'playing',
    line: 'o1',
    actions: [{ type: 'playFrom', audio: 'main', at: 0.5 }],
  });
});
