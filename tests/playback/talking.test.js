import { describe, expect, test } from 'vitest';
import { canAsk, currentLine, isSpeaking, isTheirTurn, openEpisode, openedLine, placeOf, reachedPlace, saidNow, step } from '../../app/playback.js';
import { episode } from './small-episode.js';

/** @typedef {import('../../app/playback.js').PlaybackEvent} PlaybackEvent */
/** @typedef {import('../../app/playback.js').State} State */

/** Three versions of everything, and eight bridging lines. */
const recordings = /** @type {import('../../app/playback.js').Recordings} */ (
  Object.fromEntries(
    ['thinking', 'not-in-book', 'coming-later', 'off-topic', 'not-heard', 'not-sure', 'wont-say', 'ai-character', 'apology', 'reaction', 'bridging'].map((kind) => [
      kind,
      Array.from({ length: kind === 'bridging' ? 8 : 3 }, (_, i) => ({ kn: `${kind} ${i + 1}`, en: kind, file: `public/recordings/${kind}-${i + 1}.mp3`, seconds: 1 })),
    ]),
  )
);

/** @param {State} state @param {PlaybackEvent[]} events */
function send(state, events) {
  /** @type {import('../../app/playback.js').Action[]} */
  let actions = [];
  for (const event of events) ({ state, actions } = step(state, event));
  return { mode: state.mode, line: currentLine(state).id, says: saidNow(state)?.line.kn, actions, state };
}
/** Sends the events to an opened episode; returns the last state and the actions of the last event. @param {...PlaybackEvent} events */
const after = (...events) => send(openEpisode(episode, undefined, { recordings }), events);

/** @param {number} at @param {'main' | 'ending'} [audio] */
const clock = (at, audio = 'main') => /** @type {const} */ ({ type: 'clock', audio, at });
const play = /** @type {const} */ ({ type: 'play' });
const pause = /** @type {const} */ ({ type: 'pause' });
const mic = /** @type {const} */ ({ type: 'mic' });
const said = /** @type {const} */ ({ type: 'said' });
const carryOn = /** @type {const} */ ({ type: 'carryOn' });
const timeUp = /** @type {const} */ ({ type: 'waitOver' });
const hidden = /** @type {const} */ ({ type: 'hidden' });
const previousLine = /** @type {const} */ ({ type: 'previousLine' });
const hearing = (question = 1) => /** @type {const} */ ({ type: 'hearing', question });
const failed = (question = 1) => /** @type {const} */ ({ type: 'failed', question });
const noCredits = (question = 1) => /** @type {const} */ ({ type: 'noCredits', question });
/** @param {import('../../app/playback.js').RecordingKind} recording */
const answered = (recording, question = 1) => /** @type {const} */ ({ type: 'answered', question, answer: { recording } });

// The question comes between o2 (2 to 3 seconds) and a1 (from 4).
const listening = [play, clock(3.2), mic, hearing()];
const thinking = [...listening, mic];
const goesOn = { mode: 'playing', line: 'a1', actions: [{ type: 'drop' }, { type: 'playFrom', audio: 'main', at: 4 }], state: { talk: null } };

describe('the microphone while she tells the story', () => {
  test('during a line she finishes it first, and the sound goes on', () => {
    expect(after(play, clock(2.5), mic)).toMatchObject({ mode: 'finishing', line: 'o2', actions: [] });
    expect(after(play, clock(2.5), mic, clock(2.9))).toMatchObject({ mode: 'finishing', actions: [] });
    expect(after(play, clock(2.5), mic, clock(3))).toMatchObject({ mode: 'listening', line: 'o2', actions: [{ type: 'stop' }, { type: 'listen', question: 1 }] });
  });

  test('between two lines she listens at once', () => {
    expect(after(play, clock(3), mic)).toMatchObject({ mode: 'listening', line: 'o2', actions: [{ type: 'stop' }, { type: 'listen', question: 1 }] });
    expect(after(play, clock(3.99), mic)).toMatchObject({ mode: 'listening', line: 'o2' });
    expect(after(play, clock(3.99), clock(4), mic)).toMatchObject({ mode: 'finishing', line: 'a1' });
  });

  test('a line played again after its end is finished again first', () => {
    expect(after(play, clock(3.2), { type: 'replay', place: 1 }, mic)).toMatchObject({ mode: 'finishing', line: 'o2' });
  });

  test('a second tap while she finishes cancels, and the story goes on untouched', () => {
    const cancelled = after(play, clock(2.5), mic, mic);
    expect(cancelled).toMatchObject({ mode: 'playing', line: 'o2', actions: [], state: { talk: null } });
    expect(send(cancelled.state, [clock(3), clock(4)])).toMatchObject({ mode: 'playing', line: 'a1', actions: [] });
  });

  test('a late clock, as on a locked phone, never loses a line', () => {
    // It comes in the middle of a1, or in the pause after a4.
    const late = after(play, clock(2.5), mic, clock(4.3));
    expect(late).toMatchObject({ mode: 'listening', line: 'o2' });
    expect(send(late.state, [carryOn])).toMatchObject({ mode: 'playing', line: 'a1' });
    expect(after(play, clock(2.5), mic, clock(11.5))).toMatchObject({ mode: 'listening', line: 'a4' });
  });

  test('at the end of an act she listens, then begins the next act', () => {
    // a3 is the last line of act 3, and a4 begins act 4.
    expect(after(play, clock(8.5), mic, clock(9), carryOn)).toMatchObject({ mode: 'playing', line: 'a4', actions: [{ type: 'drop' }, { type: 'playFrom', at: 10 }] });
  });

  test("during one of Ajji's questions she listens in place of waiting, and it is their turn", () => {
    const heard = after(play, clock(4.5), mic, clock(5));
    expect(heard).toMatchObject({ mode: 'listening', line: 'a1' });
    expect(isTheirTurn(heard.state)).toBe(true);
    expect(isTheirTurn(send(heard.state, [hearing(), mic]).state)).toBe(true);
    expect(isTheirTurn(after(...listening).state)).toBe(false);
    expect(send(heard.state, [carryOn])).toMatchObject({ mode: 'playing', line: 'a2' });
  });

  test('at the end of the main recording she listens, then the teaser follows', () => {
    for (const over of [clock(14), /** @type {const} */ ({ type: 'audioEnded', audio: 'main' })]) {
      const heard = after(play, clock(12.5), mic, over);
      expect(heard).toMatchObject({ mode: 'listening', line: 'c1' });
      expect(send(heard.state, [carryOn])).toMatchObject({ mode: 'playing', line: 't1', actions: [{ type: 'drop' }, { type: 'playFrom', audio: 'ending', at: 0.2 }] });
    }
  });

  test('after the very last line the answer has no bridging line, and the episode ends', () => {
    const last = [play, clock(14), timeUp, clock(1.5, 'ending'), mic, /** @type {const} */ ({ type: 'audioEnded', audio: 'ending' })];
    expect(after(...last)).toMatchObject({ mode: 'listening', line: 't2' });
    expect(after(...last, carryOn)).toMatchObject({ mode: 'ended', state: { talk: null } });
    const answer = after(...last, hearing(), mic, said, answered('off-topic'));
    expect(answer).toMatchObject({ mode: 'answering', says: 'off-topic 1' });
    expect(send(answer.state, [said])).toMatchObject({ mode: 'ended', state: { talk: null } });
  });

  test('does nothing before she starts, while paused, after the end, or without her recordings', () => {
    expect(after(mic)).toMatchObject({ mode: 'ready', actions: [] });
    expect(after(play, pause, mic)).toMatchObject({ mode: 'paused', actions: [] });
    expect(after(play, clock(14), timeUp, { type: 'audioEnded', audio: 'ending' }, mic)).toMatchObject({ mode: 'ended', actions: [] });
    const mute = send(openEpisode(episode), [play, mic]);
    expect(mute).toMatchObject({ mode: 'playing', actions: [] });
    expect(canAsk(mute.state)).toBe(false);
  });

  test.each([
    ['pausing', pause, { mode: 'paused', actions: [{ type: 'stop' }] }],
    ['the previous line', previousLine, { mode: 'playing', line: 'o1' }],
    ['a line played again', { type: 'replay', place: 0 }, { mode: 'playing', line: 'o1' }],
    ['a page tag', { type: 'openPassage', place: 1 }, { mode: 'paused', actions: [{ type: 'stop' }], state: { passage: { place: 1 } } }],
  ])('while she finishes, %s cancels the question', (_, event, expected) => {
    const left = after(play, clock(2.5), mic, /** @type {PlaybackEvent} */ (event));
    expect(left).toMatchObject(expected);
    expect(send(left.state, [play, clock(3), clock(3.5)]).mode).toBe('playing');
  });

  test('locking the phone while she finishes changes nothing', () => {
    expect(after(play, clock(2.5), mic, hidden)).toMatchObject({ mode: 'finishing', actions: [] });
  });
});

describe('listening', () => {
  test('the 25 seconds start when the microphone is open, not while the phone asks', () => {
    expect(after(play, clock(3), mic, timeUp)).toMatchObject({ mode: 'listening', actions: [] });
    expect(after(...listening)).toMatchObject({ mode: 'listening', actions: [{ type: 'wait', seconds: 25 }] });
  });

  test.each([['a tap', mic], ['25 seconds', timeUp]])('ends with %s: it is sent, and she says that she is thinking', (_, over) => {
    expect(after(...listening, over)).toMatchObject({
      mode: 'thinking',
      says: 'thinking 1',
      actions: [
        { type: 'send', question: 1, line: 'o2' },
        { type: 'say', said: { sound: { file: 'public/recordings/thinking-1.mp3' }, seconds: 1 } },
        { type: 'wait', seconds: 10 },
      ],
    });
  });

  test('a tap before the microphone is open sends nothing', () => {
    expect(after(play, clock(3), mic, mic)).toMatchObject({ mode: 'listening', actions: [] });
  });

  test('what is sent names the furthest line heard, also when an earlier one was played again', () => {
    expect(after(play, clock(8.5), { type: 'replay', place: 0 }, clock(1.6), mic, hearing(), mic).actions[0]).toEqual({ type: 'send', question: 1, line: 'a3' });
  });

  test('"no, carry on" goes on with the next line and throws the recording away', () => {
    expect(after(...listening, carryOn)).toMatchObject(goesOn);
    // Also while the phone is still asking.
    expect(after(play, clock(3), mic, carryOn)).toMatchObject(goesOn);
  });

  test('a microphone that opens after that is not taken for the next question', () => {
    expect(after(play, clock(3), mic, carryOn, hearing())).toMatchObject({ mode: 'playing', actions: [] });
    expect(after(play, clock(3), mic, carryOn, clock(5.5), { type: 'nextLine' }, carryOn, clock(7.2), carryOn, clock(9.1), mic, hearing(1))).toMatchObject({ mode: 'listening', actions: [], state: { talk: { question: 2, hearing: false } } });
  });

  test.each([['refused'], ['missing']])('without a microphone (%s) she stays silent until the listener carries on', (why) => {
    const no = /** @type {PlaybackEvent} */ ({ type: 'noMicrophone', question: 1, why });
    const refused = after(play, clock(3), mic, no);
    expect(refused).toMatchObject({ mode: 'refused', actions: [], state: { talk: { noMicrophone: why } } });
    expect(send(refused.state, [hidden, timeUp, mic])).toMatchObject({ mode: 'refused', actions: [] });
    expect(send(refused.state, [carryOn])).toMatchObject(goesOn);
    expect(send(refused.state, [play])).toMatchObject(goesOn);
    // They may have allowed it since.
    expect(send(refused.state, [carryOn, clock(4.5), mic]).mode).toBe('finishing');
  });

  test('a recording that breaks counts as not heard', () => {
    expect(after(...listening, failed())).toMatchObject({ mode: 'answering', says: 'not-heard 1' });
  });

  test('a call or a locked phone sends nothing and pauses', () => {
    for (const event of [pause, hidden]) {
      const left = after(...listening, event);
      expect(left).toMatchObject({ mode: 'paused', actions: [{ type: 'drop' }, { type: 'stop' }], state: { talk: null } });
      expect(send(left.state, [play])).toMatchObject({ mode: 'playing', line: 'o2', actions: [{ type: 'playFrom', at: 2 }] });
    }
    // The question the phone asks may cover the page.
    expect(after(play, clock(3), mic, hidden)).toMatchObject({ mode: 'listening', actions: [] });
  });
});

describe('thinking', () => {
  test('what comes back waits until she has said that she is thinking', () => {
    const early = after(...thinking, answered('not-in-book'));
    expect(early).toMatchObject({ mode: 'thinking', says: 'thinking 1', actions: [] });
    expect(send(early.state, [said])).toMatchObject({ mode: 'answering', says: 'not-in-book 1', actions: [{ type: 'say' }] });
    expect(after(...thinking, said, answered('not-in-book'))).toMatchObject({ mode: 'answering', says: 'not-in-book 1' });
  });

  test('"no, carry on" ignores whatever comes back later, also during the next question', () => {
    const left = after(...thinking, said, carryOn);
    expect(left).toMatchObject(goesOn);
    for (const late of [answered('off-topic'), failed(), noCredits(), said, timeUp]) {
      expect(send(left.state, [late])).toMatchObject({ mode: 'playing', line: 'a1', actions: [], state: { noCredits: false } });
    }
    const next = send(left.state, [clock(4.5), mic, clock(5), hearing(2), mic, said]);
    expect(next.mode).toBe('thinking');
    expect(send(next.state, [answered('off-topic', 1)])).toMatchObject({ mode: 'thinking', actions: [] });
    expect(send(next.state, [answered('off-topic', 2)])).toMatchObject({ mode: 'answering' });
  });

  test('after 10 seconds she apologises and goes on, without a bridging line', () => {
    const late = after(...thinking, said, timeUp);
    expect(late).toMatchObject({ mode: 'answering', says: 'apology 1', actions: [{ type: 'drop' }, { type: 'say' }] });
    expect(send(late.state, [answered('off-topic')])).toMatchObject({ says: 'apology 1', actions: [] });
    expect(send(late.state, [said])).toMatchObject({ mode: 'playing', line: 'a1' });
  });

  test.each([['a failed request', failed], ['a recording she could not hear', (question = 1) => answered('not-heard', question)]])('%s gets one retry', (_, bad) => {
    const first = after(...thinking, said, bad());
    expect(first).toMatchObject({ mode: 'answering', says: 'not-heard 1' });
    const offered = send(first.state, [said]);
    expect(offered).toMatchObject({ mode: 'answering', actions: [{ type: 'wait', seconds: 10 }] });
    expect(isSpeaking(offered.state)).toBe(false);

    // Nobody answers: the story goes on.
    expect(send(offered.state, [timeUp])).toMatchObject({ mode: 'playing', line: 'a1' });
    // They need not wait until she has said it.
    expect(send(first.state, [mic])).toMatchObject({ mode: 'listening', actions: [{ type: 'stop' }, { type: 'listen', question: 2 }] });

    const again = send(offered.state, [mic, hearing(2), mic, said, bad(2)]);
    expect(again).toMatchObject({ mode: 'answering', says: 'apology 1' });
    expect(send(again.state, [said])).toMatchObject({ mode: 'playing', line: 'a1' });
    // The next question has a retry of its own.
    expect(send(again.state, [said, clock(4.5), mic, clock(5), hearing(3), mic, said, bad(3)])).toMatchObject({ says: 'not-heard 2' });
  });

  test('a retry that works is answered as usual', () => {
    expect(after(...thinking, said, failed(), said, mic, hearing(2), mic, said, answered('off-topic', 2), said)).toMatchObject({ says: 'bridging 1' });
  });

  test('used-up credits offer no retry, and only the microphone is lost', () => {
    const empty = after(...thinking, said, noCredits());
    expect(empty).toMatchObject({ mode: 'answering', says: 'apology 1', state: { noCredits: true } });
    expect(canAsk(empty.state)).toBe(false);
    expect(send(empty.state, [mic])).toMatchObject({ mode: 'answering', actions: [] });
    const on = send(empty.state, [said]);
    expect(on).toMatchObject({ mode: 'playing', line: 'a1' });
    expect(send(on.state, [mic])).toMatchObject({ mode: 'playing', actions: [] });
    expect(send(on.state, [clock(5), clock(6), clock(8)])).toMatchObject({ mode: 'playing', line: 'a3' });
  });

  test('locking the phone lets her go on; a call pauses, and the line before the question is said again', () => {
    expect(after(...thinking, hidden)).toMatchObject({ mode: 'thinking', actions: [] });
    const paused = after(...thinking, pause);
    expect(paused).toMatchObject({ mode: 'paused', actions: [{ type: 'drop' }, { type: 'stop' }] });
    expect(send(paused.state, [answered('off-topic')])).toMatchObject({ mode: 'paused', actions: [] });
    expect(send(paused.state, [play])).toMatchObject({ mode: 'playing', line: 'o2' });
  });
});

describe('answering', () => {
  const answering = [...thinking, said, answered('coming-later')];
  /** @type {import('../../shared/live.js').VoicedLine[]} */
  const lines = ['b1', 'b2'].map((kn) => ({ line: { type: 'book', kn, en: kn, passages: [{ page: 1, scan: 7, kn, en: kn, editionNote: null, unchecked: true }] }, mp3: `sound of ${kn}`, seconds: 2 }));

  test('a bridging line leads back to the next line', () => {
    const bridge = after(...answering, said);
    expect(bridge).toMatchObject({ mode: 'answering', says: 'bridging 1', actions: [{ type: 'say' }] });
    expect(send(bridge.state, [said])).toMatchObject({ mode: 'playing', line: 'a1', actions: [{ type: 'playFrom', at: 4 }] });
  });

  test('written lines are said one after another, then a bridging line', () => {
    const first = after(...thinking, said, { type: 'answered', question: 1, answer: { lines } });
    expect(first).toMatchObject({ says: 'b1', actions: [{ type: 'say', said: { line: lines[0].line, sound: { mp3: 'sound of b1' } } }] });
    expect(send(first.state, [said])).toMatchObject({ mode: 'answering', says: 'b2' });
    expect(send(first.state, [said, said])).toMatchObject({ mode: 'answering', says: 'bridging 1' });
  });

  /** She says the first of the two written lines. */
  const written = [...thinking, said, /** @type {const} */ ({ type: 'answered', question: 1, answer: { lines, asked: 'why?' } })];
  const openSaid = /** @type {const} */ ({ type: 'openSaidPassage' });
  const closePassage = /** @type {const} */ ({ type: 'closePassage' });

  test('the page tag of a written line stops her, and closing the passage says that line again', () => {
    const opened = after(...written, said, openSaid);
    expect(opened).toMatchObject({ mode: 'paused', says: 'b2', actions: [{ type: 'stop' }] });
    expect(openedLine(opened.state)).toEqual(lines[1].line);
    const closed = send(opened.state, [closePassage]);
    expect(closed).toMatchObject({ mode: 'answering', says: 'b2', actions: [{ type: 'say', said: { line: { kn: 'b2' } } }] });
    expect(openedLine(closed.state)).toBe(null);
    expect(send(closed.state, [said])).toMatchObject({ says: 'bridging 1' });
    // Play on the lock screen closes it too.
    expect(openedLine(send(opened.state, [play]).state)).toBe(null);
  });

  test('a passage opened while the answer is paused leaves it paused', () => {
    const opened = after(...written, pause, openSaid);
    expect(openedLine(opened.state)).toEqual(lines[0].line);
    expect(send(opened.state, [closePassage])).toMatchObject({ mode: 'paused', says: 'b1', actions: [] });
  });

  test('her own words have no passage to open', () => {
    for (const events of [answering, [...answering, pause]]) {
      const { state } = after(...events, openSaid);
      expect(openedLine(state)).toBe(null);
      expect(state.mode).toBe(after(...events).mode);
    }
  });

  test('"another question" is sent with the one before it and what she said, until the story goes on', () => {
    expect(after(...thinking).actions[0]).toEqual({ type: 'send', question: 1, line: 'o2' });
    const next = send(after(...written).state, [mic, hearing(2), mic]);
    expect(next.actions[0]).toEqual({ type: 'send', question: 2, line: 'o2', previous: { question: 'why?', answer: 'b1 b2' } });
    // A question she couldn't hear was not the one before.
    const again = send(next.state, [said, answered('not-heard', 2), mic, hearing(3), mic]);
    expect(again.actions[0]).toMatchObject({ type: 'send', question: 3, previous: { question: 'why?' } });
    // Also during the bridging line, and after a shared recording.
    const recorded = send(again.state, [said, { type: 'answered', question: 3, answer: { recording: 'off-topic', asked: 'and rain?' } }, said, mic, hearing(4), mic]);
    expect(recorded.actions[0]).toMatchObject({ question: 4, previous: { question: 'and rain?', answer: 'off-topic 1' } });
    const later = send(after(...written).state, [carryOn, clock(4.5), mic, clock(5), hearing(2), mic]);
    // She had just asked them something herself.
    expect(later.actions[0]).toEqual({ type: 'send', question: 2, line: 'a1', replyTo: 'a1' });
  });

  test('no shared recording is said twice in a row, also not in the next episode', () => {
    let { state } = after(play);
    const bridges = [];
    for (let question = 1; question <= 9; question++) {
      state = send(state, [clock(state.cues[state.at].start + 0.1), mic, clock(state.cues[state.at].end), hearing(question), mic, said, answered('off-topic', question), said]).state;
      bridges.push(saidNow(state)?.line.kn);
      state = send(state, [said, { type: 'replay', place: 0 }]).state;
    }
    expect(new Set(bridges.slice(0, 8)).size).toBe(8);
    expect(bridges[8]).not.toBe(bridges[7]);
    const next = openEpisode(episode, undefined, { recordings, turns: state.turns });
    expect(send(next, [play, clock(1.6), mic, hearing(), mic, said, answered('off-topic'), said]).says).not.toBe(bridges[8]);
  });

  test('"another question" listens again, and the story still goes on from the same place', () => {
    const another = after(...answering, mic);
    expect(another).toMatchObject({ mode: 'listening', line: 'o2', actions: [{ type: 'stop' }, { type: 'listen', question: 2 }] });
    expect(send(another.state, [carryOn])).toMatchObject(goesOn);
    // It is a new question, with a retry of its own.
    expect(send(another.state, [hearing(2), mic, said, failed(2)]).says).toBe('not-heard 1');
  });

  test('"carry on" cuts her short', () => {
    expect(after(...answering, carryOn)).toMatchObject(goesOn);
  });

  test('pausing keeps the answer, and playing says that line of it again', () => {
    const paused = after(...answering, pause);
    expect(paused).toMatchObject({ mode: 'paused', says: 'coming-later 1', actions: [{ type: 'stop' }] });
    expect(send(paused.state, [play])).toMatchObject({ mode: 'answering', says: 'coming-later 1', actions: [{ type: 'say' }] });
    expect(send(paused.state, [play, said])).toMatchObject({ says: 'bridging 1' });
    expect(send(paused.state, [carryOn])).toMatchObject({ mode: 'playing', line: 'a1' });
    expect(send(paused.state, [{ type: 'replay', place: 0 }])).toMatchObject({ mode: 'playing', line: 'o1', state: { talk: null } });
  });

  test('locking the phone lets her go on', () => {
    expect(after(...answering, hidden)).toMatchObject({ mode: 'answering', actions: [] });
  });

  test('the previous line, from the lock screen, leaves the talk for the line before it', () => {
    for (const talk of [listening, thinking, answering]) {
      expect(after(...talk, previousLine)).toMatchObject({ mode: 'playing', line: 'o2', actions: [{ type: 'drop' }, { type: 'playFrom', at: 2 }] });
    }
  });

  test('the story cannot be moved or its passages opened during the talk', () => {
    for (const talk of [listening, thinking, answering]) {
      for (const event of /** @type {PlaybackEvent[]} */ ([clock(6), { type: 'seek', audio: 'main', at: 1 }, { type: 'replay', place: 0 }, { type: 'openPassage', place: 1 }, { type: 'audioEnded', audio: 'main' }])) {
        expect(after(...talk, event)).toMatchObject({ mode: after(...talk).mode, line: 'o2', actions: [] });
      }
    }
  });
});

test('she is drawn speaking only while her voice is heard', () => {
  const speaking = (/** @type {PlaybackEvent[]} */ ...events) => isSpeaking(after(...events).state);
  expect([speaking(play), speaking(play, mic), speaking(...listening), speaking(...thinking), speaking(...thinking, said), speaking(...thinking, said, answered('off-topic'))]).toEqual([true, true, false, true, false, true]);
});

test('the place saved during a talk is the scene of the line before it', () => {
  const before = after(play, clock(8.5), mic, clock(9), hearing()).state;
  const paused = step(before, pause).state;
  expect(reachedPlace(before, paused)).toBe(true);
  expect(placeOf(paused)).toEqual({ act: 'act-a3', scene: 'scene-a3', line: 'a3', finished: false });
});

test('a listener returning by private link can ask, with everything heard before as their place', () => {
  const state = openEpisode(episode, { act: 'act-a2', scene: 'scene-a2', line: 'a4' }, { recordings });
  expect(send(state, [mic])).toMatchObject({ mode: 'ready', actions: [] });
  const asked = send(state, [play, clock(6.5), mic, clock(7), hearing(), mic]);
  expect(asked.actions[0]).toEqual({ type: 'send', question: 1, line: 'a4', replyTo: 'a2' });
  expect(send(asked.state, [carryOn])).toMatchObject({ mode: 'playing', line: 'a3' });
});
