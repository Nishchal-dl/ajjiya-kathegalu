import { expect, test } from '@playwright/test';
import galigudda from '../invented-books/galigudda.js';
import holeyaDari from '../invented-books/holeya-dari.js';
import { text } from '../../app/text.js';

/** @typedef {import('@playwright/test').Page} Page */
/** @typedef {typeof holeyaDari.episodes[number]} Episode */

const first = holeyaDari.episodes[0];
const translated = galigudda.episodes[0];
/** @param {Episode} episode */
const mainLines = (episode) => [...episode.opening, ...episode.acts.flatMap((a) => a.scenes.flatMap((s) => s.lines)), ...episode.closing];

/** @param {Page} page */
const line = (page) => page.getByTestId('line');
/** @param {Page} page @param {{ kn: string }} words */
const button = (page, words) => page.getByRole('button', { name: words.kn, exact: true });

/**
 * Opens an episode with the invented lines spoken more slowly, so that there is time to do something
 * during one. The phone's own part, its sound and its lock screen, is kept where a test can reach it.
 * @param {Page} page @param {string} address @param {number} [rate]
 */
async function open(page, address, rate = 0.25) {
  await page.addInitScript((rate) => {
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
  }, rate);
  await page.goto(address);
  await expect(line(page)).toBeVisible();
}

/** Plays from the start until a line, then pauses on it. @param {Page} page @param {Episode} episode @param {number} place */
async function pauseAt(page, episode, place) {
  await button(page, text.play).click();
  await expect(line(page)).toContainText(mainLines(episode)[place].kn, { timeout: 20_000 });
  await button(page, text.pause).click();
  await expect(line(page)).toContainText(mainLines(episode)[place].kn);
}

/** How far the current line is from the middle of the space for lines, in pixels. @param {Page} page */
const offCentre = (page) =>
  line(page).evaluate((now) => {
    const box = /** @type {Element} */ (now.parentElement).getBoundingClientRect();
    const { top, height } = now.getBoundingClientRect();
    return Math.abs(top + height / 2 - (box.top + box.height / 2));
  });

test('the top shows the act, the minutes left and a bar for each act', async ({ page }) => {
  await open(page, '/holeya-dari/1', 1);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(first.title.kn);
  await expect(page.getByText(text.minutesLeft(1).kn)).toBeVisible();
  await expect(page.locator('.acts > *')).toHaveCount(4);

  await button(page, text.play).click();
  for (const [i, act] of first.acts.entries()) {
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(act.title.kn, { timeout: 20_000 });
    await expect(page.getByRole('img', { name: text.act(i + 1).kn })).toBeVisible();
  }
});

test('the current line stays in the middle, and Ajji never grows or moves', async ({ page }) => {
  await open(page, '/holeya-dari/1', 1);
  const ajji = page.getByRole('img', { name: text.ajji.kn });
  const place = await ajji.boundingBox();
  await button(page, text.play).click();
  for (const { kn } of mainLines(first).slice(1, 8)) {
    await expect(line(page)).toContainText(kn);
    expect(await ajji.boundingBox()).toEqual(place);
  }
  await button(page, text.pause).click();
  await expect.poll(() => offCentre(page)).toBeLessThan(2);
  expect(await ajji.boundingBox()).toEqual(place);

  await page.getByRole('button', { name: /ಪುಟ/ }).last().click();
  await expect(page.getByRole('dialog')).toBeVisible();
  expect(await ajji.boundingBox()).toEqual(place);
});

test('looking back does not stop her, and one tap returns to her line', async ({ page }) => {
  await open(page, '/holeya-dari/1', 0.5);
  await button(page, text.play).click();
  await expect(line(page)).toContainText(mainLines(first)[4].kn, { timeout: 20_000 });
  const back = button(page, text.backToAjji);
  await expect(back).toBeHidden();

  await line(page).hover();
  await page.mouse.wheel(0, -600);
  await expect(back).toBeVisible();
  const earlier = page.getByRole('listitem').filter({ hasText: mainLines(first)[0].kn });
  await expect(earlier).toBeInViewport();
  await expect(earlier).toHaveCSS('opacity', '1');

  // She goes on, and the screen stays where the listener is reading.
  await expect(line(page)).toContainText(mainLines(first)[6].kn, { timeout: 20_000 });
  await expect(button(page, text.pause)).toBeVisible();
  await expect(earlier).toBeInViewport();

  await back.click();
  await expect(back).toBeHidden();
  await button(page, text.pause).click();
  await expect.poll(() => offCentre(page)).toBeLessThan(2);
});

test('tapping a heard line replays from it, and what was heard stays reachable', async ({ page }) => {
  await open(page, '/holeya-dari/1');
  const lines = mainLines(first);
  await pauseAt(page, first, 3);
  await expect(button(page, text.nextLine)).toBeDisabled();
  // The next line shows, but it is not a button yet.
  await expect(page.getByText(lines[4].kn)).toBeVisible();
  await expect(page.getByRole('button', { name: lines[4].kn })).toHaveCount(0);

  await page.getByRole('button', { name: lines[1].kn }).click();
  await expect(line(page)).toContainText(lines[1].kn);
  await button(page, text.pause).click();
  await expect(page.getByRole('button', { name: lines[3].kn })).toBeVisible();

  await button(page, text.nextLine).click();
  await expect(line(page)).toContainText(lines[2].kn);
  await button(page, text.previousLine).click();
  await expect(line(page)).toContainText(lines[1].kn);
});

test("the moment and Ajji's questions are nowhere in the page before she says them", async ({ page }) => {
  await open(page, '/holeya-dari/1', 1);
  const secret = mainLines(first).filter((l) => l.question || l.moment);
  expect(secret).toHaveLength(4);
  await page.evaluate((secret) => {
    const early = /** @type {string[]} */ ([]);
    const look = () => {
      const now = document.querySelector('[aria-current]');
      for (const words of secret) {
        const holder = [...document.querySelectorAll('li')].find((li) => li.textContent?.includes(words));
        if (holder && now && now.compareDocumentPosition(holder) & Node.DOCUMENT_POSITION_FOLLOWING) early.push(words);
        if (!holder && document.documentElement.outerHTML.includes(words)) early.push(words);
      }
    };
    look();
    new MutationObserver(look).observe(document, { subtree: true, childList: true, characterData: true, attributes: true });
    Object.assign(window, { early });
  }, secret.map((l) => l.kn));
  await button(page, text.play).click();
  await expect(line(page)).toContainText(first.ending.lines[1].kn, { timeout: 40_000 });
  expect(await page.evaluate(() => /** @type {any} */ (window).early)).toEqual([]);
  await expect(page.getByText(secret[3].kn)).toHaveCount(1);
});

test("Ajji's own words and her imagination fill the screen with indigo and say what they are", async ({ page }) => {
  await open(page, '/holeya-dari/1');
  const screen = page.getByRole('main');
  await expect(screen).toHaveCSS('background-color', 'rgb(228, 231, 239)');
  await expect(line(page)).toContainText(text.ajjisWords.kn);

  await button(page, text.play).click();
  await expect(line(page)).toContainText(mainLines(first)[1].kn);
  await expect(screen).toHaveCSS('background-color', 'rgb(246, 247, 244)');
  await expect(line(page)).not.toContainText(text.ajjisWords.kn);

  await expect(line(page)).toContainText(mainLines(first)[3].kn, { timeout: 20_000 });
  await expect(screen).toHaveCSS('background-color', 'rgb(228, 231, 239)');
  await expect(line(page)).toContainText(text.ajjiImagines.kn);
});

test('captions start on, turn off with one tap, and stay off', async ({ page }) => {
  await open(page, '/holeya-dari/1');
  const caption = page.getByText(first.opening[0].en);
  await expect(caption).toBeVisible();
  await button(page, text.captions).click();
  await expect(caption).toHaveCount(0);

  await page.reload();
  await expect(line(page)).toBeVisible();
  await expect(caption).toHaveCount(0);
  await button(page, text.captions).click();
  await expect(caption).toBeVisible();
});

test('a page tag pauses her and shows the passage, and closing it restarts the line', async ({ page }) => {
  await open(page, '/holeya-dari/1');
  await button(page, text.play).click();
  await line(page).getByRole('button', { name: text.seeInBook([12]).kn }).click();

  const passage = page.getByRole('dialog', { name: text.inTheBook.kn });
  await expect(passage).toContainText(first.sentences[0].kn);
  await expect(passage).toContainText(first.sentences[0].en);
  await expect(passage).toContainText(text.pages([12]).kn);
  await expect(passage).not.toContainText('ಅನುವಾದ');
  const sound = () => page.evaluate(() => /** @type {any} */ (window).sound.paused);
  expect(await sound()).toBe(true);

  await passage.getByRole('button', { name: text.close.kn }).click();
  await expect(passage).toBeHidden();
  await expect(line(page)).toContainText(mainLines(first)[1].kn);
  await expect(button(page, text.pause)).toBeVisible();
  await expect.poll(sound).toBe(false);
});

test('a passage names the translator, the language, the shortening and what this edition changes', async ({ page }) => {
  await open(page, '/galigudda/1', 0.5);
  const noted = mainLines(translated).findIndex((l) => l.cites?.includes(5));
  await pauseAt(page, translated, noted);
  await line(page).getByRole('button', { name: text.seeInBook([43]).kn }).click();
  const passage = page.getByRole('dialog');
  await expect(passage).toContainText('Kannada translation by Vanamala Kadaluru, from English.');
  await expect(passage).toContainText('This edition is shortened.');
  await expect(passage).toContainText('The original says four children.');

  // She was paused before, so she stays paused.
  await page.keyboard.press('Escape');
  await expect(passage).toBeHidden();
  await expect(button(page, text.play)).toBeVisible();
});

test('the lock screen plays, pauses and goes back a line', async ({ page }) => {
  await open(page, '/holeya-dari/1');
  /** @param {string} name */
  const press = (name) => page.evaluate((name) => /** @type {any} */ (window).lockScreen[name]({ action: name }), name);
  const shown = () => page.evaluate(() => ({ state: navigator.mediaSession.playbackState, title: navigator.mediaSession.metadata?.title, at: /** @type {any} */ (window).position?.position }));

  await press('play');
  await expect(line(page)).toContainText(mainLines(first)[2].kn, { timeout: 20_000 });
  const third = await shown();
  expect(third).toMatchObject({ state: 'playing', title: first.title.kn });
  await press('pause');
  await expect(button(page, text.play)).toBeVisible();
  expect((await shown()).state).toBe('paused');
  await press('previoustrack');
  await expect(line(page)).toContainText(mainLines(first)[1].kn);
  await expect(button(page, text.pause)).toBeVisible();
  const second = await shown();
  expect(second.state).toBe('playing');
  expect(second.at).toBeLessThan(third.at);
});

test('the screen follows when the phone stops, starts or moves the sound itself', async ({ page }) => {
  await open(page, '/holeya-dari/1');
  /** @param {string} change */
  const phone = (change) => page.evaluate((change) => void new Function('sound', change)(/** @type {any} */ (window).sound), change);
  await button(page, text.play).click();
  await expect(line(page)).toContainText(mainLines(first)[2].kn, { timeout: 20_000 });

  await phone('sound.pause()');
  await expect(button(page, text.play)).toBeVisible();
  await phone('sound.play()');
  await expect(button(page, text.pause)).toBeVisible();
  await expect(line(page)).toContainText(mainLines(first)[2].kn);

  await phone('sound.currentTime = 9');
  await expect.poll(() => page.evaluate(() => /** @type {any} */ (window).sound.currentTime)).toBeLessThan(4);
  await expect(line(page)).toContainText(mainLines(first)[2].kn);
  await phone('sound.currentTime = 0');
  await expect(line(page)).toContainText(mainLines(first)[0].kn);
});

test('tapping a page tag while the lines still move does not count as looking back', async ({ page }) => {
  await open(page, '/holeya-dari/1');
  await button(page, text.play).click();
  await expect(line(page)).toContainText(mainLines(first)[1].kn);
  await line(page).getByRole('button', { name: text.seeInBook([12]).kn }).click();
  await page.keyboard.press('Escape');
  await expect(line(page)).toContainText(mainLines(first)[2].kn, { timeout: 20_000 });
  await button(page, text.pause).click();
  await expect(button(page, text.backToAjji)).toBeHidden();
  await expect.poll(() => offCentre(page)).toBeLessThan(2);
});
