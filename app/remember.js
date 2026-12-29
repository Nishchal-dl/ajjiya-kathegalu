// What the Worker remembers of this listener: their name, their places and their private link. The cookie that
// says who they are is out of reach here. The link is only for copying: it is never stored or put on
// the page. If a save fails, listening goes on.

/** @typedef {import('../worker/listeners.js').Me} Me */
/** @typedef {import('./playback.js').Place} Place */

/** Milliseconds after which a save has failed. */
const GIVE_UP = 8000;

/** The latest place that is waiting for the save before it. @type {string | null} */
let waiting = null;
/** A confirmed name that isn't saved yet, which goes before any place. @type {string | null} */
let newName = null;
/** @type {Promise<void> | null} */
let saving = null;
/** The last place saved, so that nothing is saved twice. */
let saved = '';
/** Whether the Worker is known to remember this listener already. */
let remembered = false;
/** Whether they were asked for a name since the page was loaded, in case nothing could be saved. */
let asked = false;
/** Episodes finished since the page was loaded, in case saving that failed. @type {Set<string>} */
const finishedNow = new Set();

/** @returns {Promise<Me>} */
export async function loadMe() {
  // What was just saved belongs in the answer.
  await saving;
  const response = await fetch('/api/me');
  if (!response.ok) throw new Error(`/api/me answered ${response.status}`);
  /** @type {Me} */
  const me = await response.json();
  remembered = me.link !== null;
  return me;
}

/** Whether Ajji should ask what to call them: only somebody new, and only once. @param {Me} me */
export const isNew = (me) => me.link === null && !asked;

/**
 * Remembers what came of asking. The name is saved in the same row as the places, since the first save
 * of either makes the listener. If it fails twice the story goes on without it.
 * @param {string | null} name
 */
export function saveName(name) {
  asked = true;
  newName = name;
  if (name !== null) saveWaiting();
}

/** @param {Me} me @param {string} book @param {number} episode */
export const placeIn = (me, book, episode) => me.places.find((p) => p.book === book && p.episode === episode);

/** @param {Me} me @param {string} book @param {number} episode */
export const isFinished = (me, book, episode) => finishedNow.has(`${book}/${episode}`) || Boolean(placeIn(me, book, episode)?.finished);

/**
 * Saves one after another, so that a first save is answered with a cookie before the next is sent.
 * Every save outlives the page.
 * @param {string} book @param {number} episode @param {Place} place @param {{ leaving?: boolean }} [when]
 *   `leaving`: the page may be about to close, so nothing can wait its turn.
 */
export function savePlace(book, episode, place, { leaving = false } = {}) {
  const key = `${book}/${episode}`;
  if (place.finished) finishedNow.add(key);
  const body = JSON.stringify({ book, episode, ...place, finished: finishedNow.has(key) });
  if (leaving && remembered) {
    waiting = null;
    void send(body);
    return;
  }
  waiting = body;
  saveWaiting();
}

function saveWaiting() {
  saving ??= sendWaiting().finally(() => (saving = null));
}

async function sendWaiting() {
  while (newName !== null || waiting !== null) {
    if (newName !== null) {
      const body = JSON.stringify({ name: newName });
      newName = null;
      if ((await put('/api/me', body)) || (await put('/api/me', body))) remembered = true;
    } else {
      const body = /** @type {string} */ (waiting);
      waiting = null;
      await send(body);
    }
  }
}

/** @param {string} body */
async function send(body) {
  // When it fails, the next save may work. Until then they would return to an earlier scene.
  if (body === saved || !(await put('/api/progress', body))) return;
  saved = body;
  remembered = true;
}

/** Whether it was saved. @param {string} address @param {string} body */
async function put(address, body) {
  try {
    const response = await fetch(address, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body,
      keepalive: true,
      signal: AbortSignal.timeout(GIVE_UP),
    });
    return response.ok;
  } catch {
    return false;
  }
}
