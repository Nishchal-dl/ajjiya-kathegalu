// The name screen, given events and checked for what she does next.
import { describe, expect, test } from 'vitest';
import { LONGEST_NAME, introduce, stepNaming } from '../../app/naming.js';
import { GIVE_UP_AFTER } from '../../shared/live.js';

/** @typedef {import('../../app/naming.js').NamingEvent} NamingEvent */

const recordings = /** @type {import('../../app/playback.js').Recordings} */ (
  Object.fromEntries(
    Object.entries({ introduction: 1, 'settling-on-child': 1, 'not-heard': 3 }).map(([kind, versions]) => [
      kind,
      Array.from({ length: versions }, (_, i) => ({ kn: `${kind} ${i + 1}`, en: kind, file: `public/recordings/${kind}-${i + 1}.mp3`, seconds: 1 })),
    ]),
  )
);
const voiced = (/** @type {string} */ kn) => ({ line: { type: /** @type {const} */ ('aside'), kn, en: kn }, mp3: kn, seconds: 1 });

/** @param {...NamingEvent} events */
function after(...events) {
  let { state, actions } = introduce(recordings, {});
  for (const event of events) ({ state, actions } = stepNaming(state, event));
  return { mode: state.mode, says: state.said.line.kn, speaking: state.speaking, named: state.named, actions, state };
}
const mic = /** @type {const} */ ({ type: 'mic' });
const no = /** @type {const} */ ({ type: 'no' });
const skip = /** @type {const} */ ({ type: 'skip' });
const timeUp = /** @type {const} */ ({ type: 'waitOver' });
const pause = /** @type {const} */ ({ type: 'pause' });
const hearing = (question = 1) => /** @type {const} */ ({ type: 'hearing', question });
const failed = (question = 1) => /** @type {const} */ ({ type: 'failed', question });
/** @param {string | null} name @returns {NamingEvent} */
const answered = (name, question = 1) => ({ type: 'answered', question, answer: name === null ? { name } : { name, said: voiced(`${name}?`), opening: voiced(`hello ${name}`) } });

const sent = (question = 1) => [hearing(question), mic];
const first = [mic, ...sent()];
/** The second try after one she couldn't hear, which needs a tap, and after a wrong name, which doesn't. */
const second = [mic, ...sent(2)];
const settled = { mode: 'settled', says: 'settling-on-child 1', speaking: true, named: null, actions: [{ type: 'drop' }, { type: 'say' }] };

test('she introduces herself, and only a tap on the microphone opens it', () => {
  expect(after()).toMatchObject({ mode: 'asking', says: 'introduction 1', speaking: true, actions: [{ type: 'say' }] });
  expect(after({ type: 'said' })).toMatchObject({ mode: 'asking', speaking: false, actions: [] });
  // Also in the middle of what she says.
  expect(after(mic)).toMatchObject({ mode: 'listening', speaking: false, actions: [{ type: 'stop' }, { type: 'listen', question: 1 }] });
});

test('when the phone lets nothing sound before a tap, a tap lets her say it', () => {
  expect(after(pause)).toMatchObject({ mode: 'asking', says: 'introduction 1', speaking: false, state: { silent: true } });
  expect(after(pause, { type: 'hear' })).toMatchObject({ says: 'introduction 1', speaking: true, state: { silent: false }, actions: [{ type: 'say' }] });
  expect(after(pause, mic)).toMatchObject({ mode: 'listening' });
});

test('she listens until a tap or ten seconds, then thinks for as long as in an episode', () => {
  expect(after(mic, mic)).toMatchObject({ mode: 'listening', actions: [] });
  expect(after(mic, hearing())).toMatchObject({ mode: 'listening', actions: [{ type: 'wait', seconds: LONGEST_NAME }] });
  for (const end of [mic, timeUp]) {
    expect(after(mic, hearing(), end)).toMatchObject({ mode: 'thinking', actions: [{ type: 'send', question: 1 }, { type: 'wait', seconds: GIVE_UP_AFTER }] });
  }
});

describe('a name', () => {
  test('is said back, and only a yes keeps it, with its greeting', () => {
    expect(after(...first, answered('ಅನು'))).toMatchObject({ mode: 'confirming', says: 'ಅನು?', speaking: true });
    expect(after(...first, answered('ಅನು'), { type: 'yes' })).toMatchObject({ mode: 'done', named: { name: 'ಅನು', opening: { mp3: 'hello ಅನು' } }, actions: [{ type: 'stop' }] });
  });

  test('that is wrong is thrown away, and she listens again at once', () => {
    expect(after(...first, answered('ಅನು'), no)).toMatchObject({ mode: 'listening', named: null, actions: [{ type: 'stop' }, { type: 'listen', question: 2 }] });
    expect(after(...first, answered('ಅನು'), no, ...sent(2), answered('ಮನು', 2), { type: 'yes' }).named?.name).toBe('ಮನು');
  });
});

describe('after two tries she settles for ಮಗು', () => {
  test.each([
    ['two wrong names', [...first, answered('ಅನು'), no, ...sent(2), answered('ಮನು', 2), no]],
    ['a failed request and one failed retry', [...first, failed(), ...second, failed(2)]],
    ['two that could not be made out', [...first, answered(null), ...second, answered(null, 2)]],
    ['a wrong name and a failed request', [...first, answered('ಅನು'), no, ...sent(2), failed(2)]],
    ['nothing coming back twice', [...first, timeUp, ...second, timeUp]],
    ['used-up credits, at once', [...first, /** @type {const} */ ({ type: 'noCredits', question: 1 })]],
  ])('%s', (_, events) => {
    expect(after(...events)).toMatchObject(settled);
    expect(after(...events, skip)).toMatchObject({ mode: 'done', named: null });
  });

  test('and after the first she says that she could not hear', () => {
    for (const missed of [failed(), answered(null), timeUp]) {
      expect(after(...first, missed)).toMatchObject({ mode: 'asking', says: 'not-heard 1', speaking: true, actions: [{ type: 'drop' }, { type: 'say' }] });
    }
  });
});

test('"no name" starts the story from everywhere, without a name', () => {
  const everywhere = [[], [pause], [mic], [mic, hearing()], first, [...first, answered('ಅನು')], [...first, failed()], [mic, /** @type {const} */ ({ type: 'noMicrophone', question: 1, why: 'refused' })]];
  for (const events of everywhere) expect(after(...events, skip)).toMatchObject({ mode: 'done', named: null, actions: [{ type: 'drop' }, { type: 'stop' }] });
});

test('a refused or missing microphone is said, and is no dead end', () => {
  for (const why of /** @type {const} */ (['refused', 'missing'])) {
    expect(after(mic, { type: 'noMicrophone', question: 1, why })).toMatchObject({ mode: 'refused', state: { noMicrophone: why } });
  }
});

test('a phone that is locked or rings while she listens costs no try', () => {
  expect(after(mic, { type: 'hidden' })).toMatchObject({ mode: 'listening', actions: [] });
  for (const event of [pause, /** @type {const} */ ({ type: 'hidden' })]) {
    expect(after(mic, hearing(), event)).toMatchObject({ mode: 'asking', actions: [{ type: 'drop' }, { type: 'stop' }], state: { misses: 0 } });
  }
});

test('what comes back too late is ignored', () => {
  expect(after(...first, timeUp, answered('ಅನು'))).toMatchObject({ mode: 'asking', named: null });
  expect(after(...first, timeUp, ...second, answered('ಅನು', 1))).toMatchObject({ mode: 'thinking' });
  expect(after(...first, skip, answered('ಅನು'))).toMatchObject({ mode: 'done', named: null });
});
