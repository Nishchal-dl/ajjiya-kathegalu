import { describe, expect, test } from 'vitest';
import { canAsk, currentLine, isTheirTurn, openEpisode, saidNow, step } from '../../app/playback.js';
import { episode } from './small-episode.js';

/** @typedef {import('../../app/playback.js').PlaybackEvent} PlaybackEvent */
/** @typedef {import('../../app/playback.js').State} State */

const recordings = /** @type {import('../../app/playback.js').Recordings} */ (
  Object.fromEntries(
    ['thinking', 'not-heard', 'not-in-book', 'ai-character', 'apology', 'reaction', 'bridging'].map((kind) => [
      kind,
      [1, 2, 3].map((i) => ({ kn: `${kind} ${i}`, en: kind, file: `public/recordings/${kind}-${i}.mp3`, seconds: 1 })),
    ]),
  )
);

/** @param {State} state @param {PlaybackEvent[]} events */
function send(state, events) {
  /** @type {import('../../app/playback.js').Action[]} */
  let actions = [];
  for (const event of events) ({ state, actions } = step(state, event));
  return { mode: state.mode, line: currentLine(state).id, says: saidNow(state)?.line.kn, actions, state, theirTurn: isTheirTurn(state) };
}
/** @param {...PlaybackEvent} events */
const after = (...events) => send(openEpisode(episode, undefined, { recordings }), events);

/** @param {number} at @param {'main' | 'ending'} [audio] */
const clock = (at, audio = 'main') => /** @type {const} */ ({ type: 'clock', audio, at });
const play = /** @type {const} */ ({ type: 'play' });
const mic = /** @type {const} */ ({ type: 'mic' });
const said = /** @type {const} */ ({ type: 'said' });
const carryOn = /** @type {const} */ ({ type: 'carryOn' });
const timeUp = /** @type {const} */ ({ type: 'waitOver' });
const hearing = (question = 1) => /** @type {const} */ ({ type: 'hearing', question });
const failed = (question = 1) => /** @type {const} */ ({ type: 'failed', question });
/** @param {import('../../shared/live.js').Answered} answer */
const answered = (answer, question = 1) => /** @type {const} */ ({ type: 'answered', question, answer });
/** @type {import('../../shared/live.js').VoicedLine[]} */
const lines = ['r1', 'r2'].map((kn) => ({ line: { type: 'aside', kn, en: kn }, mp3: `sound of ${kn}`, seconds: 2 }));
const reaction = (question = 1) => answered({ lines, replied: true }, question);

// The wait after a1, the question at the end of act 1, is from 5 to 6 seconds. a2 comes next.
const waiting = [play, clock(5)];
const thinking = [...waiting, mic, hearing(), mic];
const goesOn = { mode: 'playing', line: 'a2', theirTurn: false, actions: [{ type: 'drop' }, { type: 'playFrom', audio: 'main', at: 6 }] };

describe('the microphone during a wait', () => {
  test('listens at once, and stops the wait', () => {
    expect(canAsk(after(...waiting).state)).toBe(true);
    const listening = after(...waiting, mic);
    expect(listening).toMatchObject({ mode: 'listening', line: 'a1', theirTurn: true, actions: [{ type: 'stop' }, { type: 'listen', question: 1 }] });
    // The recording was stopped, and nothing late moves the story while the phone may be asking.
    expect(send(listening.state, [clock(6), timeUp])).toMatchObject({ mode: 'listening', line: 'a1', actions: [] });
    // The wait after the closing question is a clock of its own. `stop` ends it.
    expect(after(play, clock(14), mic)).toMatchObject({ mode: 'listening', line: 'c1', actions: [{ type: 'stop' }, { type: 'listen' }] });
  });

  test('sends the reply with the question it answers, and the furthest line heard', () => {
    expect(after(...thinking).actions[0]).toEqual({ type: 'send', question: 1, line: 'a1', replyTo: 'a1' });
    // An earlier question, played again.
    expect(after(play, clock(8.5), { type: 'replay', place: 2 }, clock(5), mic, hearing(), mic).actions[0]).toEqual({ type: 'send', question: 1, line: 'a3', replyTo: 'a1' });
    // Tapped while she still asks.
    expect(after(play, clock(6.5), mic, clock(7), hearing(), mic).actions[0]).toEqual({ type: 'send', question: 1, line: 'a2', replyTo: 'a2' });
  });

  test('after any other line it sends no reply', () => {
    expect(after(play, clock(3.2), mic, hearing(), mic).actions[0]).toEqual({ type: 'send', question: 1, line: 'o2' });
  });

  test('does nothing without her recordings or without credits', () => {
    const mute = send(openEpisode(episode), [...waiting, mic]);
    expect(mute).toMatchObject({ mode: 'waiting', actions: [] });
    const empty = after(...thinking, said, { type: 'noCredits', question: 1 }, said, clock(7));
    expect(send(empty.state, [mic])).toMatchObject({ mode: 'waiting', actions: [] });
    // The wait still ends by itself.
    expect(send(empty.state, [clock(8)])).toMatchObject({ mode: 'playing', line: 'a3' });
  });
});

describe('a reaction', () => {
  test('is said line by line on their turn, and then the story goes on without a bridging line', () => {
    const first = after(...thinking, said, reaction());
    expect(first).toMatchObject({ mode: 'answering', says: 'r1', theirTurn: true });
    const second = send(first.state, [said]);
    expect(second).toMatchObject({ mode: 'answering', says: 'r2', theirTurn: true });
    expect(send(second.state, [said])).toMatchObject({ mode: 'playing', line: 'a2', theirTurn: false, actions: [{ type: 'playFrom', audio: 'main', at: 6 }] });
  });

  test('can be a recorded one', () => {
    const recorded = after(...thinking, said, answered({ recording: 'reaction', replied: true }));
    expect(recorded).toMatchObject({ says: 'reaction 1', theirTurn: true });
    expect(send(recorded.state, [said])).toMatchObject({ mode: 'playing', line: 'a2' });
  });

  test('to somebody who wants to die shows the helpline, which stays for the rest of the episode', () => {
    const help = answered({ recording: 'reaction', replied: true, helpline: true });
    expect(after(...thinking, said, reaction()).state.helpline).toBe(false);
    const told = after(...thinking, said, help);
    expect(told).toMatchObject({ says: 'reaction 1', state: { helpline: true } });
    const story = send(told.state, [said]);
    expect(story).toMatchObject({ mode: 'playing', line: 'a2', state: { helpline: true } });
    const next = send(story.state, [clock(8), mic, hearing(2), mic, said, answered({ recording: 'not-in-book', asked: 'q' }, 2)]);
    expect(next.state.helpline).toBe(true);
    expect(send(story.state, [{ type: 'audioEnded', audio: 'main' }, timeUp, { type: 'audioEnded', audio: 'ending' }])).toMatchObject({ mode: 'ended', state: { helpline: true } });
    // Told after a question of their own, no bridging line hurries on from it.
    const asked = after(play, clock(3.2), mic, hearing(), mic, said, help);
    expect(send(asked.state, [said])).toMatchObject({ mode: 'playing', state: { helpline: true } });
  });

  test('to the closing question is followed by the teaser', () => {
    const closing = after(play, clock(14), mic, hearing(), mic, said, reaction());
    expect(closing).toMatchObject({ says: 'r1', line: 'c1', theirTurn: true });
    expect(send(closing.state, [said, said])).toMatchObject({ mode: 'playing', line: 't1', actions: [{ type: 'playFrom', audio: 'ending' }] });
  });

  test('ends the reply: what they say next is a question, with nothing before it', () => {
    const next = send(after(...thinking, said, reaction()).state, [mic, hearing(2), mic]);
    expect(next.actions[0]).toEqual({ type: 'send', question: 2, line: 'a1' });
    expect(next.theirTurn).toBe(true);
  });
});

describe('a question in place of a reply', () => {
  test('is answered as one, still on their turn, with a bridging line', () => {
    const answer = after(...thinking, said, answered({ recording: 'not-in-book', asked: 'why?' }));
    expect(answer).toMatchObject({ says: 'not-in-book 1', theirTurn: true });
    const bridge = send(answer.state, [said]);
    expect(bridge).toMatchObject({ says: 'bridging 1', theirTurn: true });
    expect(send(bridge.state, [said])).toMatchObject({ mode: 'playing', line: 'a2' });
  });

  test('leaves the reply open, so what they say next may still be it', () => {
    const answer = after(...thinking, said, answered({ recording: 'not-in-book', asked: 'why?' }));
    expect(send(answer.state, [mic, hearing(2), mic]).actions[0]).toEqual({ type: 'send', question: 2, line: 'a1', replyTo: 'a1', previous: { question: 'why?', answer: 'not-in-book 1' } });
  });
});

describe('when a reply fails', () => {
  test.each([['a failed request', failed], ['nothing heard', (question = 1) => answered({ recording: 'not-heard' }, question)]])('%s gets one retry as the same reply, and then the story goes on', (_, bad) => {
    const first = after(...thinking, said, bad(), said);
    expect(first).toMatchObject({ mode: 'answering', says: 'not-heard 1', theirTurn: true, actions: [{ type: 'wait', seconds: 10 }] });
    // Nobody answers.
    expect(send(first.state, [timeUp])).toMatchObject({ mode: 'playing', line: 'a2', theirTurn: false });

    const again = send(first.state, [mic, hearing(2), mic]);
    expect(again.actions[0]).toEqual({ type: 'send', question: 2, line: 'a1', replyTo: 'a1' });
    expect(send(again.state, [said, reaction(2)]).says).toBe('r1');
    const over = send(again.state, [said, bad(2)]);
    expect(over.says).toBe('apology 1');
    expect(send(over.state, [said])).toMatchObject({ mode: 'playing', line: 'a2', theirTurn: false });
  });

  test('after ten seconds she apologises, and the story goes on', () => {
    const late = after(...thinking, said, timeUp);
    expect(late).toMatchObject({ says: 'apology 1', theirTurn: true });
    expect(send(late.state, [reaction()])).toMatchObject({ says: 'apology 1', actions: [] });
    expect(send(late.state, [said])).toMatchObject({ mode: 'playing', line: 'a2' });
  });

  test('"no, carry on" works at every step, and ignores what comes later', () => {
    for (const events of [[...waiting, mic], thinking, [...thinking, said, reaction()]]) {
      const left = after(...events, carryOn);
      expect(left).toMatchObject(goesOn);
      expect(send(left.state, [reaction()])).toMatchObject({ mode: 'playing', actions: [] });
    }
  });

  test('without a microphone they can carry on', () => {
    const refused = after(...waiting, mic, { type: 'noMicrophone', question: 1, why: 'refused' });
    expect(refused).toMatchObject({ mode: 'refused', theirTurn: true });
    expect(send(refused.state, [carryOn])).toMatchObject(goesOn);
  });

  test('a locked phone gives up the reply, and playing asks the question again', () => {
    const left = after(...waiting, mic, hearing(), { type: 'hidden' });
    expect(left).toMatchObject({ mode: 'paused', theirTurn: false, actions: [{ type: 'drop' }, { type: 'stop' }] });
    expect(send(left.state, [play])).toMatchObject({ mode: 'playing', line: 'a1' });
  });
});
