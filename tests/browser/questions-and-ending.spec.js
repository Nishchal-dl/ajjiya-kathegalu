import { expect, test } from '@playwright/test';
import galigudda from '../invented-books/galigudda.js';
import holeyaDari from '../invented-books/holeya-dari.js';
import { text } from '../../app/text.js';
import { button, hearTo, hurryTo, line, mainLines, open } from './phone.js';

/** @typedef {import('@playwright/test').Page} Page */
/** @typedef {import('./phone.js').Episode} Episode */

const [first, second] = holeyaDari.episodes;
const marked = galigudda.episodes[0];
const MAROON = 'rgb(122, 31, 43)';
const INDIGO = 'rgb(228, 231, 239)';

/** @param {Page} page */
const screen = (page) => page.getByRole('main');
/** @param {Page} page @param {{ kn: string }} words */
const link = (page, words) => page.getByRole('link', { name: words.kn });
/** @param {Page} page */
const helpline = (page) => page.getByRole('link', { name: '14416' });
/** @param {Page} page */
const recording = (page) => page.evaluate(() => /** @type {any} */ (window).sound.src);

/** The places of Ajji's three questions. @param {Episode} episode */
const questions = (episode) => mainLines(episode).flatMap((l, place) => (l.question ? [place] : []));

/** Quickly to the wait after one of Ajji's questions, which then passes slowly. @param {Page} page @param {Episode} episode @param {number} place */
async function waitAfter(page, episode, place) {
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

/** Quickly to the last screen, once she is playing. @param {Page} page @param {Episode} episode */
async function finish(page, episode) {
  await waitAfter(page, episode, questions(episode)[2]);
  await hurryTo(page, 99);
  await button(page, text.carryOn).click();
  await expect(button(page, text.listenAgain)).toBeVisible({ timeout: 10_000 });
}

test('the screen turns maroon after each question, and she carries on without the sound starting again', async ({ page }) => {
  await open(page, '/holeya-dari/1', 0.5);
  const ajji = page.getByRole('img', { name: text.ajji.kn });
  const place = await ajji.boundingBox();
  await button(page, text.play).click();

  const [endOfAct1, beforeMoment, closing] = questions(first);
  for (const question of [endOfAct1, beforeMoment]) {
    // While she is still asking, it is not the listener's turn.
    await hearTo(page, first, question);
    await expect(screen(page)).toHaveCSS('background-color', INDIGO);
    await page.evaluate(() => {
      const phone = /** @type {any} */ (window);
      phone.touched = [];
      for (const news of ['play', 'pause', 'seeking', 'waiting']) phone.sound.addEventListener(news, () => phone.touched.push(news));
    });
    await expect(screen(page)).toHaveCSS('background-color', MAROON);
    await expect(line(page)).toContainText(mainLines(first)[question].kn);
    expect(await ajji.boundingBox()).toEqual(place);

    await hearTo(page, first, question + 1);
    await expect(screen(page)).not.toHaveCSS('background-color', MAROON);
    expect(await page.evaluate(() => /** @type {any} */ (window).touched)).toEqual([]);
  }
  await waitAfter(page, first, closing);
  await expect(screen(page)).toHaveCSS('background-color', MAROON);
  expect(await ajji.boundingBox()).toEqual(place);
});

test('after the closing question she waits 20 seconds, shows no countdown, and plays the teaser', async ({ page }) => {
  await page.clock.install();
  await open(page, '/holeya-dari/1');
  await button(page, text.play).click();
  await waitAfter(page, first, questions(first)[2]);
  expect(await recording(page)).toContain('/main-');
  const before = await screen(page).innerHTML();

  await page.clock.fastForward(17_000);
  await expect(button(page, text.carryOn)).toBeVisible();
  expect(await screen(page).innerHTML()).toBe(before);

  await page.clock.fastForward(3_000);
  await expect(line(page)).toContainText(first.ending.lines[0].kn);
  await expect(screen(page)).toHaveCSS('background-color', INDIGO);
  expect(await recording(page)).toContain('/ending-');
});

test('"carry on" skips the wait, inside the episode and after the closing question', async ({ page }) => {
  await open(page, '/holeya-dari/1');
  await button(page, text.play).click();
  const [endOfAct1, , closing] = questions(first);
  await waitAfter(page, first, endOfAct1);
  await button(page, text.carryOn).click();
  await expect(line(page)).toContainText(mainLines(first)[endOfAct1 + 1].kn);
  await expect(button(page, text.pause)).toBeVisible();

  await waitAfter(page, first, closing);
  await button(page, text.carryOn).click();
  await expect(line(page)).toContainText(first.ending.lines[0].kn);
  expect(await recording(page)).toContain('/ending-');
});

test('pausing the wait gives up the turn, and playing asks the question again', async ({ page }) => {
  await open(page, '/holeya-dari/1');
  await button(page, text.play).click();
  const [question] = questions(first);
  await waitAfter(page, first, question);
  await button(page, text.pause).click();
  await expect(button(page, text.play)).toBeVisible();
  await expect(screen(page)).toHaveCSS('background-color', INDIGO);

  await button(page, text.play).click();
  await expect(line(page)).toContainText(mainLines(first)[question].kn);
  await expect(button(page, text.carryOn)).toBeVisible();
  await button(page, text.previousLine).click();
  await expect(line(page)).toContainText(mainLines(first)[question - 1].kn);
  await expect(screen(page)).not.toHaveCSS('background-color', MAROON);
});

test('everything on the maroon screen can be read', async ({ page }) => {
  await open(page, '/holeya-dari/1');
  await button(page, text.play).click();
  await waitAfter(page, first, questions(first)[0]);
  const contrasts = await screen(page).evaluate((main) => {
    const rgb = (/** @type {string} */ colour) => (colour.match(/[\d.]+/g) ?? []).map(Number);
    const light = (/** @type {number[]} */ colour) => {
      const [r, g, b] = colour.map((c) => (c / 255 <= 0.04045 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const ground = rgb(getComputedStyle(main).backgroundColor);
    return [...main.querySelectorAll('h1, p, button, a, .captions-mark, .page-tag span')].map((part) => {
      let behind = ground;
      let seen = 1;
      for (let at = /** @type {Element | null} */ (part); at && at !== main; at = at.parentElement) {
        const style = getComputedStyle(at);
        seen *= Number(style.opacity);
        const [r, g, b, alpha = 1] = rgb(style.backgroundColor);
        if (alpha === 1 && behind === ground) behind = [r, g, b];
      }
      const ink = rgb(getComputedStyle(part).color).slice(0, 3).map((c, i) => c * seen + behind[i] * (1 - seen));
      const [low, high] = [light(ink), light(behind)].sort((a, b) => a - b);
      return { words: part.textContent || part.getAttribute('aria-label'), contrast: (high + 0.05) / (low + 0.05) };
    });
  });
  expect(contrasts.length).toBeGreaterThan(8);
  expect(contrasts.filter(({ contrast }) => contrast < 4.5)).toEqual([]);
});

test('after a teaser the last screen leads to the pages, then the next episode', async ({ page }) => {
  /** @type {Error[]} */
  const errors = [];
  page.on('pageerror', (error) => errors.push(error));
  await open(page, '/holeya-dari/1');
  const place = await page.getByRole('img', { name: text.ajji.kn }).boundingBox();
  await button(page, text.play).click();
  await finish(page, first);
  expect(errors).toEqual([]);
  await expect(link(page, text.readPages)).toHaveAttribute('href', '/holeya-dari/1/pages');
  expect(await page.getByRole('img', { name: text.ajji.kn }).boundingBox()).toEqual(place);
  await expect(helpline(page)).toHaveCount(0);

  // The next episode's name, and nothing else about it.
  await expect(link(page, second.title)).toHaveText(text.nextEpisode.kn + second.title.kn + second.title.en);

  await link(page, second.title).click();
  await expect(page).toHaveURL('/holeya-dari/2');
  await expect(line(page)).toContainText(second.opening[0].kn);
});

test('after a farewell the shelf takes the place of a next episode', async ({ page }) => {
  await open(page, '/holeya-dari/2');
  await button(page, text.play).click();
  await finish(page, second);
  await expect(link(page, text.readPages)).toHaveAttribute('href', '/holeya-dari/2/pages');
  await expect(page.getByText(text.nextEpisode.kn)).toHaveCount(0);
  await page.locator('.last').getByRole('link', { name: text.backToShelf.kn }).click();
  await expect(page).toHaveURL('/');
  await expect(page.getByText(text.aboutAjji.kn)).toBeVisible();
});

test('a marked book and episode say so with the helpline before playing, and the last screen has it too', async ({ page }) => {
  const note = marked.contentNote?.text ?? { kn: '', en: '' };
  await page.goto('/');
  const book = page.getByRole('article', { name: galigudda.woman.kn });
  await expect(book).toContainText(note.kn);
  await expect(book).toContainText(note.en);
  await expect(book.getByRole('link', { name: '14416' })).toHaveAttribute('href', 'tel:14416');
  await expect(helpline(page)).toHaveCount(1);
  await expect(page.locator('.content-note')).toHaveCount(1);

  await open(page, '/galigudda/1');
  await expect(page.getByText(note.kn)).toBeVisible();
  await expect(helpline(page)).toHaveAttribute('href', 'tel:14416');
  await link(page, text.chooseAnother).click();
  await expect(page).toHaveURL('/');

  // One tap plays: nothing asks for an age or an agreement.
  await page.goBack();
  await button(page, text.play).click();
  await finish(page, marked);
  await expect(helpline(page)).toHaveAttribute('href', 'tel:14416');
  await expect(page.getByText(note.kn)).toHaveCount(0);
});

test('"listen again" starts the episode from its first line', async ({ page }) => {
  await open(page, '/galigudda/1');
  await button(page, text.play).click();
  await finish(page, marked);
  await hurryTo(page, 0);
  await button(page, text.listenAgain).click();
  await expect(line(page)).toContainText(marked.opening[0].kn);
  await expect(button(page, text.pause)).toBeVisible();
});

test('an unmarked episode shows no note', async ({ page }) => {
  await open(page, '/holeya-dari/1');
  await expect(button(page, text.play)).toBeVisible();
  await expect(page.locator('.content-note')).toHaveCount(0);
  await expect(link(page, text.chooseAnother)).toHaveCount(0);
});

test('a note about another subject comes without the helpline, also in a book that needs it elsewhere', async ({ page }) => {
  /** @type {import('../../shared/published.js').ContentNote} */
  const note = { text: { kn: 'ಈ ಕಥೆಯಲ್ಲಿ ಮನೆಯೊಳಗಿನ ಹಿಂಸೆಯ ವಿಷಯ ಇದೆ', en: 'This story mentions domestic violence' }, subjects: ['domestic-violence'] };
  /** The published files, as if this episode had been marked differently. @param {any} file */
  const marking = (file) => ({ ...file, contentNote: note });
  await page.route('**/api/books', async (route) => {
    const { books } = await (await route.fetch()).json();
    await route.fulfill({ json: { books: [marking(books[0]), { ...books[1], contentNote: { ...books[1].contentNote, subjects: ['domestic-violence', 'self-harm'] } }] } });
  });
  await page.route('**/files/holeya-dari/1/episode-*.json', async (route) => route.fulfill({ json: marking(await (await route.fetch()).json()) }));

  await page.goto('/');
  const book = page.getByRole('article', { name: holeyaDari.woman.kn });
  await expect(book).toContainText(note.text.kn);
  await expect(book.getByRole('link', { name: '14416' })).toHaveCount(0);
  await expect(page.getByRole('article', { name: galigudda.woman.kn }).getByRole('link', { name: '14416' })).toHaveCount(1);

  await open(page, '/holeya-dari/1');
  await expect(page.getByText(note.text.kn)).toBeVisible();
  await expect(link(page, text.chooseAnother)).toBeVisible();
  await expect(helpline(page)).toHaveCount(0);
  await button(page, text.play).click();
  await finish(page, first);
  await expect(helpline(page)).toHaveCount(0);
});
