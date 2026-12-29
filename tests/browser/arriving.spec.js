// A new listener's arrival: the name screen, and the personal openings after it. Every test arrives as
// somebody the Worker has never seen.
import { expect, test } from '@playwright/test';
import galigudda from '../invented-books/galigudda.js';
import holeyaDari from '../invented-books/holeya-dari.js';
import { recordings } from '../invented-books/recordings.js';
import { text } from '../../app/text.js';
import { standInAt } from '../stand-in/control.js';
import { button, line, preparePhone } from './phone.js';

/** @typedef {import('@playwright/test').Page} Page */

const [first, second] = holeyaDari.episodes;
const marked = galigudda.episodes[0];
const MAROON = 'rgb(122, 31, 43)';
const standIn = standInAt(`http://127.0.0.1:${process.env.AJJI_STAND_IN_PORT}`);
const [[introduction]] = recordings.introduction;
const [[settling]] = recordings['settling-on-child'];
const NOT_HEARD = new RegExp(recordings['not-heard'].map(([kn]) => kn.replace(/[.?]/g, '\\$&')).join('|'));

const said = (/** @type {Page} */ page) => page.getByTestId('said');
const screen = (/** @type {Page} */ page) => page.getByRole('main');
/** @param {Page} page @returns {Promise<import('../../worker/listeners.js').Me>} */
const me = async (page) => (await page.request.get('/api/me')).json();

/** Arrives on a phone that notes every time a page asks for its microphone. @param {Page} page @param {string} address @param {number} [rate] */
async function arrive(page, address, rate) {
  await preparePhone(page, rate);
  await page.addInitScript(() => {
    const phone = /** @type {any} */ (window);
    phone.asked = 0;
    const real = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    navigator.mediaDevices.getUserMedia = (wanted) => {
      phone.asked++;
      return real(wanted);
    };
  });
  await page.goto(address);
}
const microphoneAsked = (/** @type {Page} */ page) => page.evaluate(() => /** @type {any} */ (window).asked);
/** @param {Page} page */
async function speak(page) {
  await expect(page.getByText(text.listeningToReply.kn)).toBeVisible();
  // Under 0.4 seconds counts as a slip of the finger.
  await page.waitForTimeout(1000);
  await button(page, text.doneAsking).click();
}
/** The story started by itself. @param {Page} page @param {import('./phone.js').Episode} episode */
async function storyStarts(page, episode) {
  await expect(line(page)).toContainText(episode.opening[0].kn);
  await expect(button(page, text.pause)).toBeVisible();
}

test('somebody new picks an episode, says a name, confirms it and is greeted with it before the story', async ({ page }) => {
  // Every test hears this from now on, and none depends on the words. Only a name is asked for this way.
  await standIn.reply('hear', { value: 'ನನ್ನ ಹೆಸರು ಅನು.' }, { always: true });
  await standIn.reply('chat', { value: 'name | ಅನು' }, { when: 'THEY SAID:', always: true });
  await arrive(page, '/', 1);
  await page.getByRole('link', { name: first.title.en }).click();

  // She speaks by herself, and says in writing too what she is.
  await expect(said(page)).toContainText(introduction);
  await expect(page.getByText(text.aboutAjji.kn)).toBeVisible();
  await expect(screen(page)).toHaveCSS('background-color', MAROON);
  await expect.poll(() => page.evaluate(() => /** @type {any} */ (window).sound.src)).toContain('introduction');
  await expect(button(page, text.hearAjji)).toHaveCount(0);
  const ajji = page.getByRole('img', { name: text.ajji.kn, exact: true });
  const place = await ajji.boundingBox();

  expect(await microphoneAsked(page)).toBe(0);
  await button(page, text.sayName).click();
  await speak(page);
  expect(await microphoneAsked(page)).toBe(1);
  await expect(said(page)).toContainText('ಅನು, ಸರಿನಾ?');
  expect(await me(page)).toEqual({ link: null, name: null, places: [] });

  await button(page, text.yesStartStory).click();
  await expect(said(page)).toContainText('ಬಂದ್ಯಾ ಅನು, ಖುಷಿ ಆಯ್ತು!');
  expect(await ajji.boundingBox()).toEqual(place);
  await expect(line(page)).toContainText(first.opening[0].kn);
  await expect.poll(() => me(page)).toMatchObject({ name: 'ಅನು', places: [{ episode: 1, line: first.opening[0].id }] });

  // Never again, for any episode.
  await page.goto('/holeya-dari/2');
  await expect(button(page, text.play)).toBeVisible();
});

test('a direct visitor sees who she is and the note of a marked episode, and hears her after a tap', async ({ page }) => {
  // As on an iPhone: nothing may sound before the first tap.
  await page.addInitScript(() => {
    let tapped = false;
    addEventListener('click', () => (tapped = true), true);
    const { play } = HTMLMediaElement.prototype;
    HTMLMediaElement.prototype.play = function () {
      return tapped ? play.call(this) : Promise.reject(new DOMException('', 'NotAllowedError'));
    };
  });
  await arrive(page, '/galigudda/1');
  await expect(said(page)).toContainText(introduction);
  await expect(page.getByText(text.aboutAjji.kn)).toBeVisible();
  await expect(page.getByText(marked.contentNote?.text.kn ?? '-')).toBeVisible();
  await expect(page.getByRole('link', { name: '14416' })).toHaveAttribute('href', 'tel:14416');
  await button(page, text.hearAjji).click();
  await expect(button(page, text.hearAjji)).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => /** @type {any} */ (window).sound.src)).toContain('introduction');

  await page.getByRole('link', { name: text.chooseAnother.kn }).click();
  await expect(page).toHaveURL('/');
  await page.goBack();
  await button(page, text.noName).click();
  await storyStarts(page, marked);
  expect(await microphoneAsked(page)).toBe(0);
  await expect.poll(() => me(page)).toMatchObject({ link: expect.any(String), name: null });
});

test('"no name" starts the story also while she listens and while she thinks, and is not asked again', async ({ page }) => {
  await page.route('**/api/name', () => {});
  await page.route('**/api/progress', (route) => route.abort());
  await arrive(page, '/holeya-dari/1');
  await button(page, text.sayName).click();
  await speak(page);
  await expect(page.getByText(text.understandingName.kn)).toBeVisible();
  await button(page, text.noName).click();
  await storyStarts(page, first);
  // Although nothing could be saved of this listener.
  await page.getByRole('link', { name: text.backToShelf.kn }).click();
  await page.getByRole('link', { name: second.title.en }).click();
  await expect(button(page, text.play)).toBeVisible();

  await page.goto('/holeya-dari/1');
  await button(page, text.sayName).click();
  await expect(page.getByText(text.listeningToReply.kn)).toBeVisible();
  await button(page, text.noName).click();
  await storyStarts(page, first);
});

test('a refused microphone is explained and never blocks the story', async ({ page }) => {
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('', 'NotAllowedError'));
  });
  await preparePhone(page);
  await page.goto('/holeya-dari/1');
  await button(page, text.sayName).click();
  await expect(page.getByText(text.microphoneRefused.kn)).toBeVisible();
  await button(page, text.startStory).click();
  await storyStarts(page, first);
});

test('after a wrong name and a failed request she settles for ಮಗು, and nothing is saved', async ({ page }) => {
  // No sound at all: her words are on the screen all the same.
  const voiced = (/** @type {string} */ kn) => ({ line: { type: 'aside', kn, en: '' }, mp3: 'AAAA', seconds: 0.2 });
  let requests = 0;
  await page.route('**/api/name', (route) => (requests++ ? route.fulfill({ status: 502 }) : route.fulfill({ json: { name: 'ಮನು', said: voiced('ಮನು, ಸರಿನಾ?'), opening: voiced('ಬಂದ್ಯಾ ಮನು') } })));
  await arrive(page, '/holeya-dari/1', 1);
  await button(page, text.sayName).click();
  await speak(page);
  await expect(said(page)).toContainText('ಮನು, ಸರಿನಾ?');
  // She listens again without another tap.
  await button(page, text.wrongName).click();
  await speak(page);
  await expect(said(page)).toContainText(settling);
  expect((await me(page)).link).toBeNull();
  await button(page, text.startStory).click();
  await storyStarts(page, first);
  await expect(page.getByText('ಮನು')).toHaveCount(0);
});

test('a failed request can be tried once more', async ({ page }) => {
  await page.route('**/api/name', (route) => route.fulfill({ status: 502 }));
  await arrive(page, '/holeya-dari/1');
  await button(page, text.sayName).click();
  await speak(page);
  await expect(said(page)).toContainText(NOT_HEARD);
  await button(page, text.sayName).click();
  await speak(page);
  await expect(said(page)).toContainText(settling);
});

test('after an episode the next one opens with her greeting, once', async ({ page, baseURL }) => {
  await preparePhone(page, 1);
  const headers = { Origin: baseURL ?? '' };
  await page.request.put('/api/me', { headers, data: { name: 'ಅನು' } });
  await page.request.put('/api/progress', { headers, data: { book: 'holeya-dari', episode: 1, act: null, scene: null, line: first.ending.lines[1].id, finished: true } });
  await expect.poll(async () => (await page.request.get('/api/opening/holeya-dari/2')).status()).toBe(200);

  const arrived = page.waitForResponse('**/api/opening/holeya-dari/2');
  await page.goto('/holeya-dari/2');
  await expect(line(page)).toContainText(second.opening[0].kn);
  await (await arrived).finished();
  await button(page, text.play).click();
  await expect(said(page)).toContainText('ಬಂದ್ಯಾ ಅನು, ಖುಷಿ ಆಯ್ತು!');
  await storyStarts(page, second);
  await expect.poll(async () => (await page.request.get('/api/opening/holeya-dari/2')).status()).toBe(204);
  await page.reload();
  await button(page, text.play).click();
  await storyStarts(page, second);
});
