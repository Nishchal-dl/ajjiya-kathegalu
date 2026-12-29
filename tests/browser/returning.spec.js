import { expect, test } from '@playwright/test';
import galigudda from '../invented-books/galigudda.js';
import holeyaDari from '../invented-books/holeya-dari.js';
import { text } from '../../app/text.js';
import { allLines, button, hearTo, hurryTo, line, mainLines, open, preparePhone } from './phone.js';

/** @typedef {import('@playwright/test').Page} Page */
/** @typedef {import('./phone.js').Episode} Episode */

const [first, second] = holeyaDari.episodes;
const marked = galigudda.episodes[0];

/** Where a scene starts, by its place in the episode. @param {Episode} episode @param {number} act @param {number} scene Both from 0. */
const startOf = (episode, act, scene) => mainLines(episode).indexOf(episode.acts[act].scenes[scene].lines[0]);
/** @param {Page} page @param {{ kn: string }} words */
const link = (page, words) => page.getByRole('link', { name: words.kn });
/** @param {Page} page @returns {Promise<import('../../worker/listeners.js').Me>} */
const me = async (page) => (await page.request.get('/api/me')).json();
/** Waits until the Worker has saved a place. @param {Page} page @param {Record<string, unknown>} place */
const savedPlace = (page, place) => expect.poll(async () => (await me(page)).places[0]).toMatchObject(place);

/** Marks an episode as heard to its end, as the app would. @param {Page} page @param {string} book @param {Episode} episode */
async function finished(page, book, episode) {
  const origin = new URL(test.info().project.use.baseURL ?? '').origin;
  const response = await page.request.put('/api/progress', {
    headers: { Origin: origin },
    data: { book, episode: episode.episode, act: null, scene: null, line: episode.ending.lines[1].id, finished: true },
  });
  expect(response.status()).toBe(204);
}

test('closing the page and coming back starts at the scene reached, with earlier lines still there', async ({ page }) => {
  await open(page, '/holeya-dari/1');
  expect((await me(page)).places).toEqual([]);
  await button(page, text.play).click();
  const start = startOf(first, 0, 1);
  await hearTo(page, first, start + 1);
  // Closing the page is all that says which line was the furthest: no pause, no new scene.
  await page.close({ runBeforeUnload: true });

  const later = await page.context().newPage();
  await savedPlace(later, { scene: first.acts[0].scenes[1].id, line: mainLines(first)[start + 1].id, finished: false });
  await open(later, '/holeya-dari/1');
  await expect(line(later)).toContainText(mainLines(first)[start].kn);
  await expect(button(later, text.play)).toBeVisible();
  await expect(later.getByRole('listitem').filter({ hasText: mainLines(first)[0].kn })).toHaveCount(1);
  await button(later, text.play).click();
  await expect(button(later, text.pause)).toBeVisible();
  await expect(line(later)).toContainText(mainLines(first)[start].kn);
});

test('the place is saved when she starts, on a pause and when the page is hidden', async ({ page }) => {
  await open(page, '/holeya-dari/1');
  const lines = mainLines(first);
  await button(page, text.play).click();
  await savedPlace(page, { scene: null, line: lines[0].id });
  await hearTo(page, first, 1);
  await button(page, text.pause).click();
  await savedPlace(page, { scene: null, line: lines[1].id });

  await button(page, text.play).click();
  await hearTo(page, first, 3);
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { value: true, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await savedPlace(page, { scene: first.acts[0].scenes[0].id, line: lines[3].id });
});

test('when a save fails, she goes on', async ({ page }) => {
  await page.route('**/api/progress', (route) => route.abort());
  await open(page, '/holeya-dari/1', 0.5);
  await button(page, text.play).click();
  await hearTo(page, first, startOf(first, 0, 1) + 1);
  await expect(button(page, text.pause)).toBeVisible();
  await expect(page.getByText(text.connectionDropped.kn)).toHaveCount(0);
});

test('the private link is copied from the shelf and opens the last book on another device', async ({ page, browser, context, baseURL }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/');
  await expect(page.getByText(text.aboutAjji.kn)).toBeVisible();
  await expect(button(page, text.copyLink)).toHaveCount(0);
  expect(await me(page)).toEqual({ link: null, name: null, places: [] });

  await link(page, second.title).click();
  await button(page, text.noName).click();
  await savedPlace(page, { episode: 2 });
  await link(page, text.backToShelf).click();
  await expect(button(page, text.copyLink)).toHaveText('');
  await button(page, text.copyLink).click();
  await expect(page.getByRole('status')).toHaveText(text.linkCopied.kn);
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied).toMatch(new RegExp(`^${baseURL}/l/[0-9a-f]{40}$`));
  // Nothing on the page or in its storage holds the code.
  expect(await page.evaluate(() => document.documentElement.outerHTML + document.cookie + JSON.stringify(localStorage))).not.toContain(copied.slice(-40));

  const other = await browser.newContext({ ...test.info().project.use });
  const phone = await other.newPage();
  /** @type {(string | undefined)[]} */
  const referrers = [];
  phone.on('request', (request) => void (request.isNavigationRequest() || referrers.push(request.headers().referer)));
  await phone.goto(copied);
  await expect(line(phone)).toContainText(second.opening[0].kn);
  await expect(button(phone, text.play)).toBeVisible();
  await expect(phone).toHaveURL(copied);
  expect(referrers.length).toBeGreaterThan(3);
  expect(referrers.join()).not.toContain('/l/');
  const [cookie] = await other.cookies();
  expect(cookie).toMatchObject({ httpOnly: true, sameSite: 'Lax' });
  await link(phone, text.backToShelf).click();
  await expect(phone).toHaveURL('/');
  await expect(button(phone, text.copyLink)).toBeVisible();
  await other.close();
});

test('a private link that matches nobody opens the shelf, with no message', async ({ page }) => {
  await page.goto(`/l/${'0'.repeat(40)}`);
  await expect(page.getByText(text.aboutAjji.kn)).toBeVisible();
  await expect(page).toHaveURL('/');
  await expect(page.getByRole('status')).toHaveCount(0);
});

test('the reading pages stay closed until the episode is finished, and nothing of them is loaded', async ({ page }) => {
  /** @type {string[]} */
  const files = [];
  await open(page, '/holeya-dari/1');
  await button(page, text.play).click();
  await savedPlace(page, { finished: false });
  page.on('request', (request) => void files.push(new URL(request.url()).pathname));
  await page.route('**/files/**/episode-*.json', async (route) => {
    // Only the listening screen may ask for the episode.
    expect(new URL(page.url()).pathname).toBe('/holeya-dari/1');
    await route.continue();
  });
  await page.goto('/holeya-dari/1/pages');
  await expect(page).toHaveURL('/holeya-dari/1');
  await expect(line(page)).toContainText(first.opening[0].kn);
  await expect(page.locator('.reading')).toHaveCount(0);
  expect(files.filter((file) => file.endsWith('.jpg'))).toEqual([]);
  await page.goto('/');
  await expect(page.getByText(text.aboutAjji.kn)).toBeVisible();
  await expect(link(page, text.readPages)).toHaveCount(0);
});

test('finishing opens the pages, and closing them returns to the last screen', async ({ page }) => {
  await open(page, '/holeya-dari/1');
  await button(page, text.play).click();
  await hearTo(page, first, mainLines(first).length - 1);
  await hurryTo(page, 99);
  await button(page, text.carryOn).click();
  await expect(button(page, text.listenAgain)).toBeVisible({ timeout: 10_000 });
  await link(page, text.readPages).click();
  await expect(page).toHaveURL('/holeya-dari/1/pages');
  await expect(page.getByRole('article')).toHaveCount(first.readingPages.length);
  await button(page, text.close).click();
  await expect(page).toHaveURL('/holeya-dari/1');
  await expect(button(page, text.listenAgain)).toBeVisible();

  // The shelf now leads to them too, and closing returns there.
  await page.locator('.top').getByRole('link').click();
  await link(page, text.readPages).click();
  await expect(page.getByRole('article')).toHaveCount(first.readingPages.length);
  await button(page, text.close).click();
  await expect(page).toHaveURL('/');

  // Starting it again does not close them.
  await link(page, first.title).click();
  await expect(line(page)).toContainText(allLines(first)[0].kn);
  await button(page, text.play).click();
  await savedPlace(page, { finished: true });
});

test('the pages are in her own words, in English and as a photo', async ({ page }) => {
  await finished(page, 'holeya-dari', first);
  await page.goto('/holeya-dari/1/pages');
  const printed = page.getByRole('article', { name: text.pages([17]).kn });
  await expect(printed).toContainText('ನಾನು ಹುಟ್ಟನ್ನು ಕೈಗೆತ್ತಿಕೊಂಡೆ.');
  await expect(printed).toContainText(text.herOwnWords.en);
  await expect(printed).toContainText(`${holeyaDari.title.kn} · ${holeyaDari.edition.name.kn} · ${text.pages([17]).kn}`);

  // Sentences the story used are underlined, and tapping one does nothing.
  const used = printed.getByText('ನಾನು ಹುಟ್ಟನ್ನು ಕೈಗೆತ್ತಿಕೊಂಡೆ.');
  await expect(used).toHaveCSS('text-decoration-line', 'underline');
  await expect(used.locator('xpath=ancestor-or-self::*[self::a or self::button]')).toHaveCount(0);

  const english = button(page, text.inEnglish);
  await english.click();
  await expect(english).toHaveAttribute('aria-pressed', 'true');
  await expect(printed).toContainText('I took the oar in my hands.');
  await expect(printed).toContainText(text.translatedByMachine.en);
  await expect(printed).toContainText('The River Road · First printing · Page 17');
  await expect(printed).not.toContainText('ನಾನು ಹುಟ್ಟನ್ನು');

  await english.click();
  await button(page, text.showPhoto).first().click();
  const photo = page.getByRole('img', { name: text.pagePhoto.kn });
  await expect(photo).toHaveCount(1);
  await expect.poll(() => photo.evaluate((img) => /** @type {HTMLImageElement} */ (img).naturalWidth)).toBeGreaterThan(300);
  await button(page, text.showWords).click();
  await expect(printed).toContainText('ನಾನು ಹುಟ್ಟನ್ನು ಕೈಗೆತ್ತಿಕೊಂಡೆ.');

  // Neither Ajji nor her indigo.
  await expect(page.locator('.ajji')).toHaveCount(0);
  const colours = await page.getByRole('main').evaluate((main) => [main, ...main.querySelectorAll('*')].flatMap((e) => [getComputedStyle(e).color, getComputedStyle(e).backgroundColor]));
  expect(colours).not.toContain('rgb(52, 64, 111)');
  expect(colours).not.toContain('rgb(228, 231, 239)');
});

test('a marked, translated episode shows its note once above the pages and names the translator on each', async ({ page }) => {
  await finished(page, 'galigudda', marked);
  await page.goto('/galigudda/1/pages');
  const pages = page.getByRole('article');
  await expect(pages).toHaveCount(2);
  await expect(page.locator('.content-note')).toHaveCount(1);
  expect(await page.locator('.content-note').evaluate((note) => note.nextElementSibling?.tagName)).toBe('ARTICLE');
  for (const each of await pages.all()) await expect(each).toContainText('Kannada translation by Vanamala Kadaluru, from English.');
  // This book has no photos.
  await expect(button(page, text.showPhoto)).toHaveCount(0);
  // Closing leads to the shelf, for someone who came straight here.
  await button(page, text.close).click();
  await expect(page).toHaveURL('/');
});

test.describe('one screen says that the connection dropped', () => {
  const dropped = [
    { what: 'the shelf', address: '/', lost: '**/api/books' },
    { what: 'an episode', address: '/holeya-dari/1', lost: '**/episode-*.json' },
    { what: 'the audio', address: '/holeya-dari/1', lost: '**/main-*.mp3' },
    { what: 'the reading pages', address: '/holeya-dari/1/pages', lost: '**/episode-*.json' },
    { what: 'who is listening', address: '/holeya-dari/1/pages', lost: '**/api/me' },
  ];
  for (const { what, address, lost } of dropped) {
    test(`for ${what}`, async ({ page }) => {
      await finished(page, 'holeya-dari', first);
      await page.route(lost, (route) => route.abort());
      await page.goto(address);
      await expect(page.getByText(text.connectionDropped.kn)).toBeVisible();
      await expect(page.getByText(text.connectionDropped.en)).toBeVisible();
      await page.unroute(lost);
      await button(page, text.tryAgain).click();
      await expect(page.getByText(text.connectionDropped.kn)).toHaveCount(0);
      await expect(page.getByRole('main').getByRole('heading', { level: 1 })).toBeVisible();
    });
  }

  test('for a photo of a page', async ({ page }) => {
    await finished(page, 'holeya-dari', first);
    await page.route('**/*.jpg', (route) => route.abort());
    await page.goto('/holeya-dari/1/pages');
    await button(page, text.showPhoto).first().click();
    await expect(page.getByText(text.connectionDropped.kn)).toBeVisible();
  });
});
