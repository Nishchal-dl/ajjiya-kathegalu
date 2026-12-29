// The short form the invented books are written in. `index.js` turns it into published files.

/** @typedef {import('../../shared/published.js').Both} Both */
/** @typedef {[act: number, scene: number]} SceneAt Counted from 1. */
/** @typedef {{ number: number, page: number, from: SceneAt, kn: string, spoken: string, en: string, editionNote?: Both }} Sentence */
/** @typedef {{ kn: string, en: string, pages: number[], from: SceneAt | null, isComing?: true }} MapEntry `isComing`: a later episode tells it. */
/**
 * @typedef {{ type: 'book' | 'dramatised' | 'aside', id: string, kn: string, en: string,
 *   cites?: number[], moment?: boolean, question?: 'act-1' | 'before-moment' | 'closing' }} InventedLine
 */
/**
 * @typedef {object} InventedEpisode
 * @property {number} episode
 * @property {Both} title
 * @property {import('../../shared/published.js').ContentNote | null} contentNote
 * @property {Sentence[]} sentences Every source sentence; lines and reading pages cite them by number.
 * @property {InventedLine[]} opening
 * @property {{ id: string, title: Both, scenes: { id: string, lines: InventedLine[] }[] }[]} acts
 * @property {InventedLine[]} closing
 * @property {{ kind: 'teaser' | 'farewell', lines: InventedLine[] }} ending
 * @property {{ page: number, paragraphs: number[][] }[]} readingPages
 * @property {{ people: MapEntry[], places: MapEntry[], timeline: MapEntry[], moments: MapEntry[] }} lifeMap
 */
/**
 * @typedef {Omit<import('../../shared/published.js').BookFile, 'format' | 'episodes'>
 *   & { scanOffset: number, photos: boolean, episodes: InventedEpisode[] }} InventedBook
 */

/** @param {string} id @param {string} kn @param {string} en @param {InventedLine['question']} [question] @returns {InventedLine} */
export const aside = (id, kn, en, question) => ({ type: 'aside', id, kn, en, question });

/** @param {string} id @param {string} kn @param {string} en @returns {InventedLine} */
export const dramatised = (id, kn, en) => ({ type: 'dramatised', id, kn, en });

/** @param {string} id @param {string} kn @param {string} en @param {number[]} cites @param {'moment'} [moment] @returns {InventedLine} */
export const bookLine = (id, kn, en, cites, moment) => ({ type: 'book', id, kn, en, cites, moment: Boolean(moment) });
