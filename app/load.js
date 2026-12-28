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
