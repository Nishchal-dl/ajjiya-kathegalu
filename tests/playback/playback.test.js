import { describe, expect, test } from 'vitest';
import { currentLine, openEnded, openEpisode, placeOf, progress, reachedPlace, shownLines, step } from '../../app/playback.js';

/**
 * Two lines in the opening, one in each act, a closing question and a teaser of two lines. The lines
 * of acts 1 and 2 and the closing are Ajji's questions, and act 3 is the moment.
 */
const episode = /** @type {import('../../shared/published.js').EpisodeFile} */ (
  /** @type {unknown} */ ({
    opening: [line('o1'), line('o2', 'book')],
    acts: [line('a1', 'aside', 'act-1'), line('a2', 'aside', 'before-moment'), line('a3', 'book'), line('a4', 'book')].map((l) => ({
      id: `act-${l.id}`,
      scenes: [{ id: `scene-${l.id}`, lines: [l] }],
    })),
    closing: [line('c1', 'aside', 'closing')],
    momentLine: 'a3',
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

/** @param {string} id @param {'book' | 'aside'} [type] @param {string} [question] */
function line(id, type = 'aside', question) {
  return { type, id, kn: id, en: id, ...(question && { question }) };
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
const waitOver = /** @type {const} */ ({ type: 'waitOver' });
const carryOn = /** @type {const} */ ({ type: 'carryOn' });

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

  test('the teaser follows from its own recording after the closing question', () => {
    expect(after(play, clock(12), mainOver, waitOver)).toMatchObject({
      mode: 'playing',
      line: 't1',
      actions: [{ type: 'playFrom', audio: 'ending', at: 0.2 }],
    });
  });

  test('late news from the main recording does not disturb the teaser', () => {
    expect(after(play, clock(12), mainOver, waitOver, clock(14.9))).toMatchObject({ mode: 'playing', line: 't1', actions: [] });
    expect(after(play, clock(12), mainOver, waitOver, mainOver)).toMatchObject({ mode: 'playing', line: 't1', actions: [] });
  });

  test('pausing in the teaser restarts its line from its own recording', () => {
    expect(after(play, clock(12), mainOver, waitOver, clock(1.5, 'ending'), pause, play).actions).toEqual([
      { type: 'playFrom', audio: 'ending', at: 1.4 },
    ]);
  });

  test('the episode ends when the teaser is over', () => {
    expect(after(play, mainOver, waitOver, clock(1.5, 'ending'), endingOver)).toMatchObject({ mode: 'ended', line: 't2', actions: [] });
  });
});

test('playing again after the end starts from the first line', () => {
  expect(after(play, mainOver, waitOver, endingOver, play)).toMatchObject({
    mode: 'playing',
    line: 'o1',
    actions: [{ type: 'playFrom', audio: 'main', at: 0.5 }],
  });
});

/** Places in the episode: o1 is 0, o2 is 1, a1 to a4 are 2 to 5, c1 is 6, t1 and t2 are 7 and 8. */
const replay = (/** @type {number} */ place) => /** @type {const} */ ({ type: 'replay', place });
const openPassage = (/** @type {number} */ place) => /** @type {const} */ ({ type: 'openPassage', place });
const closePassage = /** @type {const} */ ({ type: 'closePassage' });
const previousLine = /** @type {const} */ ({ type: 'previousLine' });
const nextLine = /** @type {const} */ ({ type: 'nextLine' });
const seek = (/** @type {number} */ at) => /** @type {const} */ ({ type: 'seek', audio: 'main', at });

describe('looking back', () => {
  test('a heard line replays from its start, and the furthest line heard is kept', () => {
    const back = after(play, clock(8), replay(1));
    expect(back).toMatchObject({ mode: 'playing', line: 'o2', actions: [{ type: 'playFrom', audio: 'main', at: 2 }] });
    expect(back.state.heard).toBe(4);
    expect(after(play, clock(8), replay(1), clock(4.1)).state.heard).toBe(4);
    expect(after(play, clock(8), replay(1), replay(4)).line).toBe('a3');
  });

  test('a line not heard yet cannot be reached', () => {
    expect(after(play, clock(2), replay(2))).toMatchObject({ line: 'o2', actions: [] });
    expect(after(play, clock(2), replay(99))).toMatchObject({ line: 'o2', actions: [] });
    expect(after(play, clock(2), replay(-1))).toMatchObject({ line: 'o2', actions: [] });
  });

  test('the previous line plays, and on the first line that line starts again', () => {
    expect(after(play, clock(4), previousLine)).toMatchObject({ line: 'o2', actions: [{ type: 'playFrom', at: 2 }] });
    expect(after(play, clock(1), previousLine)).toMatchObject({ line: 'o1', actions: [{ type: 'playFrom', at: 0.5 }] });
    expect(after(play, clock(4), pause, previousLine)).toMatchObject({ mode: 'playing', line: 'o2' });
  });

  test('the next line plays only as far as already heard', () => {
    expect(after(play, clock(4), nextLine)).toMatchObject({ line: 'a1', actions: [] });
    expect(after(play, clock(4), previousLine, nextLine)).toMatchObject({ mode: 'playing', line: 'a1', actions: [{ type: 'playFrom', at: 4 }] });
    expect(after(play, clock(4), previousLine, nextLine, nextLine)).toMatchObject({ line: 'a1', actions: [] });
  });

  test('going back from the teaser returns to the main recording', () => {
    expect(after(play, clock(12), mainOver, waitOver, previousLine)).toMatchObject({
      line: 'c1',
      actions: [{ type: 'playFrom', audio: 'main', at: 12 }],
    });
  });

  test('everything stays heard after the end', () => {
    expect(after(play, mainOver, waitOver, clock(1.5, 'ending'), endingOver, replay(4))).toMatchObject({ mode: 'playing', line: 'a3' });
    expect(after(play, mainOver, waitOver, clock(1.5, 'ending'), endingOver, play).state.heard).toBe(8);
  });

  test('a jump made by the phone lands on the start of a line, never past the furthest one heard', () => {
    expect(after(play, clock(8), seek(2.6))).toMatchObject({ line: 'o2', actions: [{ type: 'playFrom', at: 2 }] });
    expect(after(play, clock(4), seek(12.5))).toMatchObject({ line: 'a1', actions: [{ type: 'playFrom', at: 4 }] });
    expect(after(play, clock(4), seek(0))).toMatchObject({ line: 'o1', actions: [{ type: 'playFrom', at: 0.5 }] });
  });
});

describe("waiting after one of Ajji's questions", () => {
  // Inside the episode the wait is the silence in the recording: a1 ends at 5 and a2 starts at 6.
  test('a question inside the episode is followed by a wait, and the recording is left alone', () => {
    expect(after(play, clock(4.9))).toMatchObject({ mode: 'playing', line: 'a1' });
    expect(after(play, clock(4.9), clock(5))).toMatchObject({ mode: 'waiting', line: 'a1', actions: [] });
    expect(after(play, clock(5.9))).toMatchObject({ mode: 'waiting', line: 'a1', actions: [] });
    expect(after(play, clock(5), clock(5.9))).toMatchObject({ mode: 'waiting', line: 'a1', actions: [] });
  });

  test('she carries on when the recording reaches the next line, again without touching it', () => {
    expect(after(play, clock(5), clock(6))).toMatchObject({ mode: 'playing', line: 'a2', actions: [], state: { heard: 3 } });
    expect(after(play, clock(7), clock(8))).toMatchObject({ mode: 'playing', line: 'a3', actions: [] });
  });

  test('a clock that comes late, as on a locked phone, still ends up in the right place', () => {
    expect(after(play, clock(5), clock(7.5))).toMatchObject({ mode: 'waiting', line: 'a2', actions: [] });
    expect(after(play, clock(5), clock(9))).toMatchObject({ mode: 'playing', line: 'a3', actions: [] });
  });

  test('"carry on" jumps to the next line', () => {
    expect(after(play, clock(5), carryOn)).toMatchObject({ mode: 'playing', line: 'a2', actions: [{ type: 'playFrom', audio: 'main', at: 6 }] });
    expect(after(play, clock(14), carryOn)).toMatchObject({ mode: 'playing', line: 't1', actions: [{ type: 'playFrom', audio: 'ending', at: 0.2 }] });
  });

  test('"carry on" does nothing while she speaks', () => {
    expect(after(play, clock(4), carryOn)).toMatchObject({ mode: 'playing', line: 'a1', actions: [] });
    expect(after(play, clock(5), pause, carryOn)).toMatchObject({ mode: 'paused', line: 'a1', actions: [] });
  });

  test('the closing question asks for a wait of 20 seconds, once', () => {
    expect(after(play, clock(14))).toMatchObject({ mode: 'waiting', line: 'c1', actions: [{ type: 'wait', seconds: 20 }] });
    expect(after(play, clock(14), clock(14.9))).toMatchObject({ mode: 'waiting', actions: [] });
    expect(after(play, clock(14), mainOver)).toMatchObject({ mode: 'waiting', line: 'c1', actions: [] });
  });

  test('the closing question also waits when the recording ends before a clock says so', () => {
    const waiting = { mode: 'waiting', line: 'c1', actions: [{ type: 'wait', seconds: 20 }], state: { heard: 6 } };
    expect(after(play, clock(12), mainOver)).toMatchObject(waiting);
    expect(after(play, clock(10), mainOver)).toMatchObject(waiting);
  });

  test('when that wait is over the teaser plays', () => {
    expect(after(play, clock(14), waitOver)).toMatchObject({ mode: 'playing', line: 't1', actions: [{ type: 'playFrom', audio: 'ending', at: 0.2 }] });
  });

  test('news of a wait that no longer matters is ignored', () => {
    expect(after(play, clock(14), pause, waitOver)).toMatchObject({ mode: 'paused', line: 'c1', actions: [] });
    expect(after(play, clock(14), replay(1), waitOver)).toMatchObject({ mode: 'playing', line: 'o2', actions: [] });
    expect(after(play, clock(5), waitOver)).toMatchObject({ mode: 'waiting', line: 'a1', actions: [] });
  });

  test('pausing, or a call, stops the wait, and playing asks the question again', () => {
    expect(after(play, clock(5.5), pause)).toMatchObject({ mode: 'paused', line: 'a1', actions: [{ type: 'stop' }] });
    expect(after(play, clock(5.5), pause, clock(6))).toMatchObject({ mode: 'paused', line: 'a1' });
    expect(after(play, clock(5.5), pause, play)).toMatchObject({ mode: 'playing', line: 'a1', actions: [{ type: 'playFrom', audio: 'main', at: 4 }] });
    expect(after(play, clock(14), pause)).toMatchObject({ mode: 'paused', line: 'c1', actions: [{ type: 'stop' }] });
    expect(after(play, clock(14), pause, play)).toMatchObject({ mode: 'playing', line: 'c1', actions: [{ type: 'playFrom', audio: 'main', at: 12 }] });
  });

  test('play from the lock screen during a wait carries on', () => {
    expect(after(play, clock(14), play)).toMatchObject({ mode: 'playing', line: 't1', actions: [{ type: 'playFrom', audio: 'ending' }] });
  });

  test('looking back leaves the wait, and coming to the question again waits again', () => {
    expect(after(play, clock(5), previousLine)).toMatchObject({ mode: 'playing', line: 'o2', actions: [{ type: 'playFrom', at: 2 }] });
    expect(after(play, clock(5), previousLine, clock(4), clock(5))).toMatchObject({ mode: 'waiting', line: 'a1', actions: [] });
    expect(after(play, clock(5), replay(2))).toMatchObject({ mode: 'playing', line: 'a1', actions: [{ type: 'playFrom', at: 4 }] });
    expect(after(play, clock(5), replay(2), clock(5))).toMatchObject({ mode: 'waiting', line: 'a1' });
    expect(after(play, clock(14), replay(6), clock(14)).actions).toEqual([{ type: 'wait', seconds: 20 }]);
  });

  test('the next line can only be reached by carrying on, unless it was heard before', () => {
    expect(after(play, clock(7), nextLine)).toMatchObject({ mode: 'waiting', line: 'a2', actions: [] });
    expect(after(play, clock(8), replay(3), clock(7), nextLine)).toMatchObject({ mode: 'playing', line: 'a3' });
  });

  test('checking a page during a wait pauses it, and closing the passage asks the question again', () => {
    expect(after(play, clock(5), openPassage(1))).toMatchObject({ mode: 'paused', line: 'a1', actions: [{ type: 'stop' }], state: { passage: { place: 1 } } });
    expect(after(play, clock(5), openPassage(1), closePassage)).toMatchObject({ mode: 'playing', line: 'a1', actions: [{ type: 'playFrom', at: 4 }] });
    expect(after(play, clock(14), openPassage(1), closePassage)).toMatchObject({ mode: 'playing', line: 'c1', actions: [{ type: 'playFrom', audio: 'main', at: 12 }] });
  });

  test('a jump made by the phone during a wait lands on a line already heard', () => {
    expect(after(play, clock(7), seek(2.5))).toMatchObject({ mode: 'playing', line: 'o2', actions: [{ type: 'playFrom', at: 2 }] });
    expect(after(play, clock(7), seek(9))).toMatchObject({ mode: 'playing', line: 'a2', actions: [{ type: 'playFrom', at: 6 }] });
  });

  test('the moment stays hidden during the wait before it', () => {
    expect(shownLines(after(play, clock(7)).state).map((l) => l.line.id)).toEqual(['o1', 'o2', 'a1', 'a2']);
  });
});

describe('a passage', () => {
  test('opening one pauses at once, and closing it restarts the line she was on', () => {
    const open = after(play, clock(6), openPassage(1));
    expect(open).toMatchObject({ mode: 'paused', line: 'a2', actions: [{ type: 'stop' }] });
    expect(open.state.passage).toMatchObject({ place: 1 });
    const closed = after(play, clock(6), openPassage(1), closePassage);
    expect(closed).toMatchObject({ mode: 'playing', line: 'a2', actions: [{ type: 'playFrom', audio: 'main', at: 6 }] });
    expect(closed.state.passage).toBeNull();
  });

  test('while she was already silent, closing it leaves her silent', () => {
    const closed = after(play, clock(2), pause, openPassage(1), closePassage);
    expect(closed).toMatchObject({ mode: 'paused', line: 'o2', actions: [] });
    expect(closed.state.passage).toBeNull();
    expect(after(play, mainOver, waitOver, endingOver, openPassage(1), closePassage)).toMatchObject({ mode: 'ended', actions: [] });
  });

  test('playing from the lock screen closes it', () => {
    const { mode, state } = after(play, clock(2), openPassage(1), play);
    expect(mode).toBe('playing');
    expect(state.passage).toBeNull();
  });

  test('only a book line that was heard opens one', () => {
    expect(after(play, clock(2), openPassage(0))).toMatchObject({ mode: 'playing', actions: [] });
    expect(after(play, clock(6), openPassage(4))).toMatchObject({ mode: 'playing', actions: [], state: { passage: null } });
  });
});

describe('the lines to show', () => {
  /** @param {ReturnType<typeof after>} result */
  const shown = ({ state }) => shownLines(state).map((l) => l.line.id);

  test('every line heard, and the next one', () => {
    expect(shown(after())).toEqual(['o1', 'o2']);
    expect(shown(after(play, clock(8)))).toEqual(['o1', 'o2', 'a1', 'a2', 'a3', 'a4']);
    expect(shownLines(after(play, clock(8), previousLine).state).map(({ now, heard }) => [now, heard])).toEqual([
      [false, true],
      [false, true],
      [false, true],
      [true, true],
      [false, true],
      [false, false],
    ]);
  });

  test("the next line is hidden when it is one of Ajji's questions", () => {
    expect(shown(after(play, clock(2)))).toEqual(['o1', 'o2']);
    expect(shown(after(play, clock(10)))).not.toContain('c1');
    expect(shown(after(play, clock(12)))).toContain('c1');
  });

  test('the next line is hidden when it is the moment, also when an earlier line replays', () => {
    expect(shown(after(play, clock(6)))).toEqual(['o1', 'o2', 'a1', 'a2']);
    expect(shown(after(play, clock(6), replay(0)))).toEqual(['o1', 'o2', 'a1', 'a2']);
  });

  test('there is no next line after the last', () => {
    expect(shown(after(play, mainOver, waitOver, clock(1.5, 'ending'))).at(-1)).toBe('t2');
  });
});

describe('how far she has got', () => {
  test('the opening comes before any act, with the whole episode left', () => {
    expect(progress(after().state)).toEqual({ act: null, acts: [0, 0, 0, 0], secondsLeft: 18.5 });
  });

  test('the closing question belongs to act 4', () => {
    expect(progress(after(play, clock(10)).state)).toEqual({ act: 3, acts: [1, 1, 1, 0], secondsLeft: 9 });
    expect(progress(after(play, clock(12)).state)).toEqual({ act: 3, acts: [1, 1, 1, 0.5], secondsLeft: 7 });
  });

  test('the teaser comes after every act', () => {
    expect(progress(after(play, mainOver, waitOver, clock(1.5, 'ending')).state)).toEqual({ act: null, acts: [1, 1, 1, 1], secondsLeft: 2.6 });
  });

  test('nothing is left at the end, and going back shows the line being told', () => {
    const over = /** @type {const} */ ([play, mainOver, waitOver, clock(1.5, 'ending'), endingOver]);
    expect(progress(after(...over).state)).toEqual({ act: null, acts: [1, 1, 1, 1], secondsLeft: 0 });
    expect(progress(after(...over, replay(2)).state)).toEqual({ act: 0, acts: [0, 0, 0, 0], secondsLeft: 15 });
  });
});

describe('the saved place', () => {
  /** @param {string} a @param {string | null} [line] */
  const inScene = (a, line = a) => ({ act: `act-${a}`, scene: `scene-${a}`, line });
  /** What is saved while these events happen, in order. @param {...import('../../app/playback.js').PlaybackEvent} events */
  const saves = (...events) => {
    let state = openEpisode(episode);
    return events.flatMap((event) => {
      const before = state;
      ({ state } = step(state, event));
      return reachedPlace(before, state) ? [placeOf(state)] : [];
    });
  };
  const beginning = { act: null, scene: null, line: 'o1', finished: false };

  test('is not saved before she starts, and is from then on', () => {
    expect(saves({ type: 'openPassage', place: 0 }, { type: 'closePassage' }, { type: 'nextLine' }, clock(3))).toEqual([]);
    expect(saves(play)).toEqual([beginning]);
  });

  test('is saved at each new scene and not at the lines between', () => {
    expect(saves(play, clock(2), clock(4), clock(4.5), clock(5), clock(6), clock(8))).toEqual([
      beginning,
      { ...inScene('a1'), finished: false },
      { ...inScene('a2'), finished: false },
      { ...inScene('a3'), finished: false },
    ]);
  });

  test('is saved on a pause, also for reading a passage', () => {
    expect(saves(play, clock(2), pause)).toEqual([beginning, { ...beginning, line: 'o2' }]);
    expect(saves(play, clock(2), { type: 'openPassage', place: 1 })).toHaveLength(2);
  });

  test('going back saves the earlier scene but keeps the furthest line', () => {
    expect(saves(play, clock(8), { type: 'replay', place: 2 }).at(-1)).toEqual({ ...inScene('a1', 'a3'), finished: false });
  });

  test('stays in the last scene through the closing question and the teaser', () => {
    expect(saves(play, clock(10), clock(12), pause).at(-1)).toEqual({ ...inScene('a4', 'c1'), finished: false });
    expect(saves(play, clock(12), mainOver, carryOn, pause).at(-1)).toEqual({ ...inScene('a4', 't1'), finished: false });
  });

  test('the end saves that it is finished and starts from the beginning next time; listening again is saved too', () => {
    const toTheEnd = /** @type {const} */ ([play, clock(12), mainOver, carryOn, endingOver]);
    expect(saves(...toTheEnd).at(-1)).toEqual({ act: null, scene: null, line: 't2', finished: true });
    expect(saves(...toTheEnd, play).at(-1)).toEqual({ act: null, scene: null, line: 't2', finished: false });
  });
});

describe('returning', () => {
  /** @param {Parameters<typeof openEpisode>[1]} saved */
  const opened = (saved) => {
    const state = openEpisode(episode, saved);
    return { mode: state.mode, line: currentLine(state).id, furthest: state.cues[state.heard].line.id };
  };

  test('starts at the beginning of the saved scene, waiting for play', () => {
    const saved = { act: 'act-a3', scene: 'scene-a3', line: 'a4' };
    expect(opened(saved)).toEqual({ mode: 'ready', line: 'a3', furthest: 'a4' });
    expect(step(openEpisode(episode, saved), play).actions).toEqual([{ type: 'playFrom', audio: 'main', at: 8 }]);
  });

  test('lines heard before can be shown and replayed, and nothing after them', () => {
    const state = openEpisode(episode, { act: 'act-a1', scene: 'scene-a1', line: 'a1' });
    expect(shownLines(state).map((l) => l.line.id)).toEqual(['o1', 'o2', 'a1']);
    expect(currentLine(step(state, { type: 'replay', place: 0 }).state).id).toBe('o1');
    expect(step(state, { type: 'replay', place: 4 }).state).toBe(state);
  });

  test('restarts the act if the scene is gone, and the episode if the act is gone too', () => {
    expect(opened({ act: 'act-a3', scene: 'gone', line: 'a3' })).toMatchObject({ line: 'a3' });
    expect(opened({ act: 'gone', scene: 'gone', line: 'a3' })).toEqual({ mode: 'ready', line: 'o1', furthest: 'a3' });
  });

  test('a furthest line that is gone leaves the start of the scene as the furthest', () => {
    expect(opened({ act: 'act-a2', scene: 'scene-a2', line: 'gone' })).toMatchObject({ line: 'a2', furthest: 'a2' });
  });

  test('to the last screen finds everything heard, and can start again', () => {
    const state = openEnded(episode);
    expect(state.mode).toBe('ended');
    expect(shownLines(state)).toHaveLength(state.cues.length);
    expect(currentLine(step(state, play).state).id).toBe('o1');
  });
});
