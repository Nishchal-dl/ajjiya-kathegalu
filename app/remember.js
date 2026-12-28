// What the Worker remembers of this listener: their places and their private link. The cookie that
// says who they are is out of reach here. The link is only for copying: it is never stored or put on
// the page. If a save fails, listening goes on.

/** @typedef {import('../worker/listeners.js').Me} Me */
/** @typedef {import('./playback.js').Place} Place */

/** Milliseconds after which a save has failed. */
const GIVE_UP = 8000;

/** The latest place that is waiting for the save before it. @type {string | null} */
let waiting = null;
/** @type {Promise<void> | null} */
let saving = null;
/** The last place saved, so that nothing is saved twice. */
let saved = '';
/** Whether the Worker is known to remember this listener already. */
let remembered = false;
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
  saving ??= sendWaiting().finally(() => (saving = null));
}

async function sendWaiting() {
  while (waiting !== null) {
    const body = waiting;
    waiting = null;
    await send(body);
  }
}

/** @param {string} body */
async function send(body) {
  if (body === saved) return;
  try {
    const response = await fetch('/api/progress', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body,
      keepalive: true,
      signal: AbortSignal.timeout(GIVE_UP),
    });
    if (!response.ok) return;
    saved = body;
    remembered = true;
  } catch {
    // The next save may work. Until then they would return to an earlier scene.
  }
}
