// The personal opening: said before the first line, only when an episode starts, and nobody waits for it.
import { expect, test } from 'vitest';
import { canAsk, currentLine, isSpeaking, openEpisode, placeOf, progress, reachedPlace, saidNow, shownLines, step } from '../../app/playback.js';
import { episode } from './small-episode.js';

/** @typedef {import('../../app/playback.js').PlaybackEvent} PlaybackEvent */

const lines = ['hello', 'you told me'].map((kn) => ({ line: { type: /** @type {const} */ ('aside'), kn, en: kn }, mp3: kn, seconds: 2 }));
const arrives = /** @type {const} */ ({ type: 'opening', lines });
/** @param {...PlaybackEvent} events */
function after(...events) {
  let state = openEpisode(episode);
  /** @type {import('../../app/playback.js').Action[]} */
  let actions = [];
  for (const event of events) ({ state, actions } = step(state, event));
  return { mode: state.mode, says: saidNow(state)?.line.kn, line: currentLine(state).id, actions, state };
}
const play = /** @type {const} */ ({ type: 'play' });
const said = /** @type {const} */ ({ type: 'said' });
const pause = /** @type {const} */ ({ type: 'pause' });
const says = (/** @type {string} */ kn) => ({ mode: 'opening', says: kn, actions: [{ type: 'say', said: { sound: { mp3: kn } } }] });
const story = { mode: 'playing', says: undefined, line: 'o1', actions: [{ type: 'playFrom', audio: 'main', at: 0.5 }] };

test('it is said line by line, and then the story starts at its first line', () => {
  expect(after(arrives)).toMatchObject({ mode: 'ready', says: undefined, actions: [] });
  expect(after(arrives, play)).toMatchObject(says('hello'));
  expect(after(arrives, play, said)).toMatchObject(says('you told me'));
  expect(after(arrives, play, said, said)).toMatchObject(story);
  expect(isSpeaking(after(arrives, play).state)).toBe(true);
});

test('one that comes after the start, or is empty, is left out', () => {
  expect(after(play)).toMatchObject(story);
  expect(after(play, arrives)).toMatchObject({ mode: 'playing', says: undefined, actions: [] });
  expect(after({ type: 'opening', lines: [] }, play)).toMatchObject(story);
});

test('it can be passed over, paused and begun again', () => {
  expect(after(arrives, play, { type: 'carryOn' })).toMatchObject(story);
  expect(after(arrives, play, said, pause)).toMatchObject({ mode: 'paused', actions: [{ type: 'stop' }] });
  expect(after(arrives, play, said, pause, play)).toMatchObject(says('you told me'));
  expect(after(arrives, play, said, pause, play, said)).toMatchObject(story);
  expect(after(arrives, play, pause, { type: 'carryOn' })).toMatchObject(story);
  expect(after(arrives, play, said, { type: 'previousLine' })).toMatchObject(says('hello'));
});

test('there is nothing to ask yet, and the phone being locked changes nothing', () => {
  const { state } = after(arrives, play);
  expect(canAsk({ ...state, recordings: /** @type {any} */ ({}) })).toBe(false);
  for (const type of /** @type {const} */ (['mic', 'hidden'])) expect(step(state, { type })).toEqual({ state, actions: [] });
});

test('the story stays at its beginning meanwhile, and the start is saved with the opening', () => {
  const [opened, greeting, told] = [after(arrives).state, after(arrives, play).state, after(arrives, play, said, said).state];
  expect(progress(greeting)).toEqual(progress(opened));
  expect(shownLines(greeting)).toEqual(shownLines(opened));
  expect(reachedPlace(opened, greeting)).toBe(true);
  expect(placeOf(greeting)).toEqual({ act: null, scene: null, line: 'o1', finished: false, opening: true });
  expect(reachedPlace(greeting, told)).toBe(false);
  expect(placeOf(told)).toEqual({ act: null, scene: null, line: 'o1', finished: false });
});

test('it never comes again: not after "listen again", nor from an earlier line', () => {
  const ended = after(arrives, play, said, said, { type: 'audioEnded', audio: 'main' }, { type: 'waitOver' }, { type: 'audioEnded', audio: 'ending' }, play);
  expect(ended).toMatchObject(story);
  expect(after(arrives, { type: 'replay', place: 0 }, pause, play)).toMatchObject(story);
});
