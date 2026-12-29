// What the browser specs share: a phone whose sound and lock screen a test can reach, and a way to
// get to a line without sitting through the ones before it.
import { expect, test } from '@playwright/test';
import { text } from '../../app/text.js';

/** @typedef {import('@playwright/test').Page} Page */
/** @typedef {import('../invented-books/parts.js').InventedEpisode} Episode */

/** @param {Episode} episode */
export const mainLines = (episode) => [...episode.opening, ...episode.acts.flatMap((a) => a.scenes.flatMap((s) => s.lines)), ...episode.closing];

/** Both recordings. @param {Episode} episode */
export const allLines = (episode) => [...mainLines(episode), ...episode.ending.lines];

/** @param {Page} page */
export const line = (page) => page.getByTestId('line');
/** @param {Page} page @param {{ kn: string }} words */
export const button = (page, words) => page.getByRole('button', { name: words.kn, exact: true });

/**
 * Keeps the phone's own part, its sound and its lock screen, where a test can reach it. The recordings play at `rate`, slowly unless told otherwise, so that there is time to do
 * something during a line; `hurryTo` passes quickly over the lines a test is not about.
 * @param {Page} page @param {number} [rate]
 */
export const preparePhone = (page, rate = 0.25) =>
  page.addInitScript((rate) => {
    const phone = /** @type {any} */ (window);
    phone.lockScreen = {};
    phone.Audio = class extends Audio {
      constructor() {
        super();
        this.defaultPlaybackRate = rate;
        phone.sound = this;
      }
    };
    navigator.mediaSession.setActionHandler = (name, handler) => void (phone.lockScreen[name] = handler);
    navigator.mediaSession.setPositionState = (position) => void (phone.position = position);

    phone.place = () => [...document.querySelectorAll('.lines > li')].findIndex((li) => li.hasAttribute('aria-current'));
    phone.hurryTo = 0;
    // The line just before the wanted one plays at its own speed, so that the wanted one is never missed.
    phone.setSpeed = () => {
      // Without lines on the screen she is talking with the listener, and nothing is hurried.
      const left = phone.place() < 0 ? 0 : phone.hurryTo - phone.place();
      const speed = left > 3 ? 8 : left > 1 ? 4 : left === 1 ? 1 : rate;
      if (phone.sound && phone.sound.playbackRate !== speed) phone.sound.playbackRate = speed;
    };
    new MutationObserver(phone.setSpeed).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ['aria-current'] });
  }, rate);

/** Makes a listener that Ajji knows already, who isn't asked for a name. The name screen has tests of its own. @param {Page} page */
export async function knownListener(page) {
  const origin = new URL(test.info().project.use.baseURL ?? '').origin;
  const response = await page.request.put('/api/me', { headers: { Origin: origin }, data: { name: 'ಅನು' } });
  // 409: they are known already.
  expect([204, 409]).toContain(response.status());
}

/** Opens an episode on such a phone, as somebody she knows. @param {Page} page @param {string} address @param {number} [rate] */
export async function open(page, address, rate) {
  await preparePhone(page, rate);
  await knownListener(page);
  await page.goto(address);
  await expect(line(page)).toBeVisible();
}

/** Plays quickly as far as a line, by its place in the episode. She must be playing, or about to. @param {Page} page @param {number} place */
export const hurryTo = (page, place) =>
  page.evaluate((place) => {
    const phone = /** @type {any} */ (window);
    phone.hurryTo = place;
    phone.setSpeed();
  }, place);

/** Waits until she says a line, quickly. @param {Page} page @param {Episode} episode @param {number} place */
export async function hearTo(page, episode, place) {
  await hurryTo(page, place);
  await page.waitForFunction((place) => /** @type {any} */ (window).place() >= place, place, { timeout: 20_000 });
  await expect(line(page)).toContainText(allLines(episode)[place].kn);
}

/** The places of Ajji's three questions. @param {Episode} episode */
export const questions = (episode) => mainLines(episode).flatMap((l, place) => (l.question ? [place] : []));

/** Quickly to the wait after one of Ajji's questions, which then passes slowly. @param {Page} page @param {Episode} episode @param {number} place */
export async function waitAfter(page, episode, place) {
  await hearTo(page, episode, place);
  await hurryTo(page, place + 1);
  await page.waitForFunction((place) => {
    if (!document.querySelector('.your-turn')) return false;
    const phone = /** @type {any} */ (window);
    phone.hurryTo = place;
    phone.setSpeed();
    return true;
  }, place);
  await expect(button(page, text.carryOn)).toBeVisible();
}
