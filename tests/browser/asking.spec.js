import { expect, test } from '@playwright/test';
import holeyaDari from '../invented-books/holeya-dari.js';
import { recordings } from '../invented-books/recordings.js';
import { text } from '../../app/text.js';
import { GIVE_UP_AFTER } from '../../shared/live.js';
import { button, hearTo, hurryTo, line, mainLines, open } from './phone.js';

/** @typedef {import('@playwright/test').Page} Page */

const first = holeyaDari.episodes[0];
const lines = mainLines(first);
/** Several lines into the story, and followed by an ordinary line. */
const PLACE = 3;

/** @param {Page} page */
const said = (page) => page.getByTestId('said');
/** Any version of a shared recording. @param {import('../../shared/published.js').RecordingKind} kind */
const oneOf = (kind) => new RegExp(recordings[kind].map(([kn]) => kn.replace(/[.?]/g, '\\$&')).join('|'));
/** What the phone has: its sound, and every microphone track it was given. @param {Page} page */
const phone = (page) =>
  page.evaluate(() => {
    const { sound, tracks } = /** @type {any} */ (window);
    return { sound: sound.src, silent: sound.paused, open: tracks.filter((/** @type {MediaStreamTrack} */ t) => t.readyState === 'live').length, opened: tracks.length };
  });

/** Plays as far as a line. @param {Page} page @param {number} [place] */
async function playTo(page, place = PLACE) {
  await page.addInitScript(() => {
    const phone = /** @type {any} */ (window);
    phone.tracks = [];
    const real = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    navigator.mediaDevices.getUserMedia = async (wanted) => {
      const stream = await real(wanted);
      phone.tracks.push(...stream.getTracks());
      return stream;
    };
  });
  await open(page, '/holeya-dari/1');
  await button(page, text.play).click();
  await hearTo(page, first, place);
}

/** Taps the microphone during a line, and waits until she listens. @param {Page} page */
async function askNow(page) {
  await page.getByRole('button', { name: text.askAjji.kn }).click();
  await expect(page.getByText(text.listening.kn)).toBeVisible();
}
/** As long as a short question. Under 0.4 seconds counts as a slip of the finger, which a fast computer can manage. @param {Page} page */
const speak = (page) => page.waitForTimeout(1000);
/** The Worker's answer to every question of this test. @param {Page} page @param {import('@playwright/test').Route['fulfill'] extends (r: infer R) => any ? R : never} answer */
async function answers(page, answer) {
  const asked = { times: 0 };
  await page.route('**/api/question', async (route) => {
    asked.times++;
    await route.fulfill(answer);
  });
  return asked;
}
/** The story went on with the line after the question. @param {Page} page */
const goesOn = (page) => expect(line(page)).toContainText(lines[PLACE + 1].kn);

test('a question is heard, answered with a recording, and followed by the story', async ({ page }) => {
  /** @type {Error[]} */
  const errors = [];
  page.on('pageerror', (error) => errors.push(error));
  await playTo(page);
  const ajji = page.getByRole('img', { name: text.ajji.kn });
  const place = await ajji.boundingBox();
  await page.getByRole('button', { name: text.askAjji.kn }).click();
  // She ends her line first, with the microphone still closed.
  await expect(page.getByRole('button', { name: text.finishingLine.kn })).toBeVisible();
  await expect(line(page)).toContainText(lines[PLACE].kn);
  expect((await phone(page)).opened).toBe(0);

  await expect(page.getByText(text.listening.kn)).toBeVisible();
  expect(await phone(page)).toMatchObject({ silent: true, open: 1 });
  expect(await ajji.boundingBox()).toEqual(place);

  const sent = page.waitForRequest('**/api/question');
  await speak(page);
  await button(page, text.doneAsking).click();
  await expect(said(page)).toContainText(oneOf('thinking'));
  expect((await sent).headers()['content-type']).toMatch('multipart/form-data');
  expect(await phone(page)).toMatchObject({ open: 0, silent: false });

  // This one goes through the Worker to the stand-in: the book has an answer, but the stand-in's usual words are no line of one.
  await expect(said(page)).toContainText(oneOf('not-sure'), { timeout: GIVE_UP_AFTER * 1000 });
  await expect(said(page).locator('.caption')).toHaveText(new RegExp(recordings['not-sure'].map(([, en]) => en).join('|')));
  expect(await ajji.boundingBox()).toEqual(place);
  await expect(said(page)).toContainText(oneOf('bridging'));
  await goesOn(page);
  await expect(button(page, text.pause)).toBeVisible();
  expect(await ajji.boundingBox()).toEqual(place);
  expect(errors).toEqual([]);
});

test('a second tap while she finishes cancels, and no microphone is opened', async ({ page }) => {
  await playTo(page);
  await page.getByRole('button', { name: text.askAjji.kn }).click();
  await page.getByRole('button', { name: text.finishingLine.kn }).click();
  await expect(button(page, text.askAjji)).toBeVisible();
  await goesOn(page);
  expect((await phone(page)).opened).toBe(0);
});

test('"no, carry on" goes back to the story while she listens and while she thinks', async ({ page }) => {
  let asked = 0;
  /** @type {() => void} */
  let answer = () => {};
  await page.route('**/api/question', async (route) => {
    asked++;
    await new Promise((resolve) => (answer = () => resolve(undefined)));
    await route.fulfill({ json: { recording: 'off-topic' } }).catch(() => {});
  });
  await playTo(page);
  await askNow(page);
  await button(page, text.noCarryOn).click();
  await goesOn(page);
  expect(await phone(page)).toMatchObject({ open: 0, opened: 1 });
  expect(asked).toBe(0);

  await askNow(page);
  const wayBack = await button(page, text.noCarryOn).boundingBox();
  await button(page, text.doneAsking).click();
  await expect.poll(() => asked).toBe(1);
  expect(await button(page, text.noCarryOn).boundingBox()).toEqual(wayBack);
  await button(page, text.noCarryOn).click();
  await expect(line(page)).toContainText(lines[PLACE + 2].kn);
  answer();
  await hearTo(page, first, PLACE + 3);
  await expect(said(page)).toHaveCount(0);
});

test('a browser that cannot record says so', async ({ page }) => {
  await page.addInitScript(() => Reflect.deleteProperty(window, 'MediaRecorder'));
  await playTo(page);
  await page.getByRole('button', { name: text.askAjji.kn }).click();
  await expect(page.getByText(text.storyStillPlays.kn)).toBeVisible();
  await button(page, text.carryOnStory).click();
  await goesOn(page);
});

test('without the network she still says that she could not hear, offers one retry, then goes on', async ({ page }) => {
  await playTo(page);
  // Fetched ahead: the sound comes from the page itself.
  await expect.poll(() => page.evaluate(() => performance.getEntriesByType('resource').filter((r) => r.name.includes('/recordings/')).length)).toBeGreaterThanOrEqual(17);
  await page.route('**/files/recordings/**', (route) => route.abort());
  let asked = 0;
  await page.route('**/api/question', (route) => (asked++, route.abort()));
  await askNow(page);
  await button(page, text.doneAsking).click();
  await expect(said(page)).toContainText(oneOf('not-heard'));
  expect(await phone(page)).toMatchObject({ sound: expect.stringMatching(/^blob:/), silent: false });

  await button(page, text.sayAgain).click();
  await expect(page.getByText(text.listening.kn)).toBeVisible();
  await button(page, text.doneAsking).click();
  await expect(said(page)).toContainText(oneOf('apology'));
  await goesOn(page);
  expect(asked).toBe(2);
});

test('after 10 seconds she apologises and goes on', async ({ page }) => {
  await page.route('**/api/question', () => {});
  await page.clock.install();
  await playTo(page);
  await askNow(page);
  await button(page, text.doneAsking).click();
  await expect(said(page)).toContainText(oneOf('thinking'));
  await page.clock.fastForward(10_000);
  await expect(said(page)).toContainText(oneOf('apology'));
  await goesOn(page);
});

test('listening ends by itself after 25 seconds', async ({ page }) => {
  const asked = await answers(page, { json: { recording: 'off-topic' } });
  await page.clock.install();
  await playTo(page);
  await askNow(page);
  await page.clock.fastForward(24_000);
  await expect(button(page, text.doneAsking)).toBeVisible();
  await page.clock.fastForward(1_500);
  await expect(said(page)).toBeVisible();
  await expect.poll(() => asked.times).toBe(1);
});

test('used-up credits dim the microphone with a note, and the story plays on', async ({ page }) => {
  await answers(page, { status: 402 });
  await playTo(page);
  await askNow(page);
  await button(page, text.doneAsking).click();
  await expect(said(page)).toContainText(oneOf('apology'));
  await goesOn(page);
  await expect(button(page, text.noCredits)).toBeDisabled();
  await expect(button(page, text.pause)).toBeEnabled();
});

test('locking the phone while she listens closes the microphone and sends nothing', async ({ page }) => {
  const asked = await answers(page, { json: { recording: 'off-topic' } });
  await playTo(page);
  await askNow(page);
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { value: true, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect(button(page, text.play)).toBeVisible();
  expect((await phone(page)).open).toBe(0);
  expect(await page.evaluate(() => navigator.mediaSession.playbackState)).toBe('paused');

  // Play on the lock screen says the line before the question again.
  await page.evaluate(() => /** @type {any} */ (window).lockScreen.play());
  await expect(button(page, text.pause)).toBeVisible();
  await expect(line(page)).toContainText(lines[PLACE].kn);
  expect(asked.times).toBe(0);
});

test('the lock screen makes sense during a talk', async ({ page }) => {
  await answers(page, { json: { recording: 'coming-later' } });
  await playTo(page);
  await askNow(page);
  const lock = () => page.evaluate(() => ({ says: navigator.mediaSession.playbackState, title: navigator.mediaSession.metadata?.title }));
  // Nothing sounds, and play goes back to the story.
  expect(await lock()).toEqual({ says: 'paused', title: first.title.kn });
  await button(page, text.doneAsking).click();
  await expect(said(page)).toContainText(oneOf('coming-later'));
  expect(await lock()).toEqual({ says: 'playing', title: first.title.kn });

  await page.evaluate(() => /** @type {any} */ (window).lockScreen.pause());
  await expect(button(page, text.carryOn)).toBeVisible();
  await expect(said(page)).toContainText(oneOf('coming-later'));
  await page.evaluate(() => /** @type {any} */ (window).lockScreen.play());
  await expect(said(page)).toContainText(oneOf('bridging'));
  await goesOn(page);
});

test("a question after one of Ajji's own keeps the maroon screen until the story goes on", async ({ page }) => {
  // It may be a reply, so that is where it goes. The Worker found that it is a question.
  await page.route('**/api/reply', (route) => route.fulfill({ json: { recording: 'off-topic' } }));
  const question = lines.findIndex((l) => l.question);
  await playTo(page, question);
  const screen = page.getByRole('main');
  await button(page, text.askAjji).click();
  await expect(page.getByText(text.listeningToReply.kn)).toBeVisible();
  await expect(screen).toHaveCSS('background-color', 'rgb(122, 31, 43)');
  await speak(page);
  await button(page, text.doneAsking).click();
  await expect(said(page)).toContainText(oneOf('off-topic'));
  await expect(screen).toHaveCSS('background-color', 'rgb(122, 31, 43)');
  await hurryTo(page, 0);
  await expect(line(page)).toContainText(lines[question + 1].kn);
  await expect(screen).not.toHaveCSS('background-color', 'rgb(122, 31, 43)');
});
