// Fetching what the screens show.
import { useEffect, useState } from 'preact/hooks';
import { fileUrl } from '../shared/published.js';

/** @typedef {import('../shared/published.js').BookForApp} BookForApp */
/** @typedef {import('../shared/published.js').EpisodeFile} EpisodeFile */
/** @template T @typedef {{ status: 'loading' | 'missing' | 'failed' } | { status: 'ready', value: T }} Loaded */

/** Null when none are published yet. @returns {Promise<import('../shared/published.js').RecordingList['recordings'] | null>} */
export const loadRecordings = async () => (await getJson('/api/recordings'))?.recordings ?? null;

/** @returns {Promise<BookForApp[] | null>} */
export const loadShelf = async () => (await getJson('/api/books'))?.books ?? null;

/** @param {string} bookName @param {number} number @returns {Promise<{ book: BookForApp, episode: EpisodeFile } | null>} */
export async function loadEpisode(bookName, number) {
  /** @type {BookForApp | null} */
  const book = await getJson(`/api/books/${bookName}`);
  const link = book?.episodes.find((e) => e.episode === number);
  const episode = link && (await getJson(fileUrl(link.file)));
  return book && episode ? { book, episode } : null;
}

/** Seconds between two looks for a personal opening, and how many there are: as long as making one can take. */
const LOOK_AGAIN = 3;
const LOOKS = 9;

/**
 * What she says to this listener before an episode they never started. It is made when they finish the
 * one before, so somebody who goes straight on may be here first. Whoever calls this doesn't wait for it.
 * @param {string} book @param {number} episode @param {AbortSignal} signal When it is no longer wanted.
 * @returns {Promise<import('../shared/live.js').VoicedLine[]>} Empty when there is none.
 */
export async function loadOpening(book, episode, signal) {
  try {
    for (let look = 0; look < LOOKS; look++) {
      if (look) await new Promise((resolve) => setTimeout(resolve, LOOK_AGAIN * 1000));
      if (signal.aborted) return [];
      const response = await fetch(`/api/opening/${book}/${episode}`, { signal });
      if (response.status === 200) return (await response.json()).lines;
      if (!response.ok) return [];
    }
  } catch {
    // The story starts without it.
  }
  return [];
}

/**
 * Null from `load` means there is no such thing; an error means it could not be fetched.
 * @template T
 * @param {() => Promise<T | null>} load
 * @param {string} key Loads again when this changes.
 */
export function useLoaded(load, key) {
  const [loaded, setLoaded] = useState(/** @type {Loaded<T>} */ ({ status: 'loading' }));
  useEffect(() => {
    let wanted = true;
    /** @param {Loaded<T>} result */
    const show = (result) => void (wanted && setLoaded(result));
    show({ status: 'loading' });
    load().then(
      (value) => show(value === null ? { status: 'missing' } : { status: 'ready', value }),
      () => show({ status: 'failed' }),
    );
    return () => void (wanted = false);
  }, [key]);
  return loaded;
}

/** @param {string} address */
async function getJson(address) {
  const response = await fetch(address);
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`${address} answered ${response.status}`);
  return response.json();
}
