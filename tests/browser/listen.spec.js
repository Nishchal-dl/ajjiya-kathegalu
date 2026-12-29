import { expect, test } from '@playwright/test';
import holeyaDari from '../invented-books/holeya-dari.js';
import { text } from '../../app/text.js';
import { allLines, button, hearTo, knownListener, mainLines, open, preparePhone } from './phone.js';

const [first, second] = holeyaDari.episodes;

test('a listener picks a book from the shelf and hears an episode to its end', async ({ page }) => {
  await preparePhone(page, 2);
  await knownListener(page);
  await page.goto('/');
  await expect(page.getByText(text.aboutAjji.kn)).toBeVisible();
  await expect(page.getByText(text.aboutAjji.en)).toBeVisible();

  const original = page.getByRole('article', { name: 'ತುಂಗವ್ವ ಹೊಳೆಕೊಪ್ಪ' });
  await expect(original).toContainText('ಹುಟ್ಟು ಹಿಡೀಬೇಡ ಅಂದ್ರು, ಊರನ್ನೇ ದಾಟಿಸಿದಳು');
  await expect(original).not.toContainText('translation');
  const translated = page.getByRole('article', { name: 'ಎಲಿನಾ ಮಾರ್ವಿಕ್' });
  await expect(translated).toContainText('Kannada translation by Vanamala Kadaluru, from English.');
  await expect(translated).toContainText('This edition is shortened.');

  await original.getByRole('link', { name: 'The First Boat' }).click();
  await expect(page).toHaveURL('/holeya-dari/1');
  await expect(page.getByTestId('line')).toContainText(first.opening[0].kn);

  // Keeps every text and caption pair the screen shows, in order.
  await page.getByRole('main').evaluate((screen) => {
    const seen = /** @type {string[][]} */ ([]);
    const note = () => {
      if (!screen.querySelector('[data-testid=line]')) return; // the last screen has no lines
      const pair = ['.kannada', '.caption'].map((part) => screen.querySelector(`[data-testid=line] ${part}`)?.textContent?.trim() ?? '');
      if (pair.join() !== seen.at(-1)?.join()) seen.push(pair);
    };
    note();
    new MutationObserver(note).observe(screen, { subtree: true, childList: true, characterData: true, attributes: true });
    Object.assign(window, { seen });
  });
  await page.getByRole('button', { name: text.play.kn }).click();
  // Inside the episode she carries on by herself; the wait after the closing question is a long one.
  await expect(page.getByTestId('line')).toContainText(first.closing[0].kn, { timeout: 30_000 });
  await button(page, text.carryOn).click();
  await expect(page.getByRole('button', { name: text.listenAgain.kn })).toBeVisible({ timeout: 60_000 });
  expect(await page.evaluate(() => /** @type {any} */ (window).seen)).toEqual(allLines(first).map((l) => [l.kn, l.en]));
});

test('any episode opens at its own address, and pausing keeps its line', async ({ page }) => {
  await open(page, '/holeya-dari/2', 0.5);
  const line = page.getByTestId('line');
  await expect(line).toContainText(second.opening[0].kn);

  await page.getByRole('button', { name: text.play.kn }).click();
  await expect(line).toContainText(second.opening[1].kn);
  await page.getByRole('button', { name: text.pause.kn }).click();
  const paused = await line.textContent();
  await expect(page.getByRole('button', { name: text.play.kn })).toBeVisible();

  await page.getByRole('button', { name: text.play.kn }).click();
  await expect(page.getByRole('button', { name: text.pause.kn })).toBeVisible();
  expect(paused).toContain(second.opening[1].kn);
  await hearTo(page, second, mainLines(second).indexOf(second.closing[0]));
});

test('an address with no episode leads back to the shelf', async ({ page }) => {
  await page.goto('/holeya-dari/9');
  await expect(page.getByText(text.notFound.en)).toBeVisible();
  await page.getByRole('link', { name: text.backToShelf.kn }).click();
  await expect(page.getByText(text.aboutAjji.kn)).toBeVisible();
});
