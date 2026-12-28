// How long a person has worked on an episode's script on the review page: `review-time.json`.
//
// The page counts only seconds in which it is in front, some act still needs approving, and the person
// moved the mouse, scrolled, typed or tapped within the last two minutes. It sends them every little
// while. So a page left open overnight adds at most those two minutes.
import * as v from 'valibot';
import { readJson, writeJson } from './files.js';

const Time = v.strictObject({ seconds: v.record(v.string(), v.number()), first: v.string(), last: v.string() });

/** @param {import('./books.js').Book} book @param {number} episode */
const fileOf = (book, episode) => book.at('episodes', String(episode), 'review-time.json');

/** Seconds by act ID, and all together. @param {import('./books.js').Book} book @param {number} episode */
export async function reviewTime(book, episode) {
  const file = await readJson(fileOf(book, episode));
  const seconds = file ? v.parse(Time, file).seconds : {};
  return { byAct: seconds, total: Object.values(seconds).reduce((sum, s) => sum + s, 0) };
}

/** @param {import('./books.js').Book} book @param {number} episode @param {string} act @param {number} seconds */
export async function addReviewTime(book, episode, act, seconds) {
  const file = await readJson(fileOf(book, episode));
  const now = new Date().toISOString();
  const time = file ? v.parse(Time, file) : { seconds: {}, first: now, last: now };
  time.seconds[act] = (time.seconds[act] ?? 0) + seconds;
  await writeJson(fileOf(book, episode), { ...time, last: now });
}

/** @param {number} seconds */
export const inMinutes = (seconds) => `${seconds > 0 && seconds < 60 ? 'under 1' : Math.round(seconds / 60)} minute${Math.round(seconds / 60) === 1 && seconds >= 60 ? '' : 's'}`;
