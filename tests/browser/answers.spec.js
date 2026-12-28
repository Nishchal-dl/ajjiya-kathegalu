import { expect, test } from '@playwright/test';
import galigudda from '../invented-books/galigudda.js';
import { recordings } from '../invented-books/recordings.js';
import { text } from '../../app/text.js';
import { GIVE_UP_AFTER } from '../../shared/live.js';
import { standInAt } from '../stand-in/control.js';
import { button, hearTo, mainLines, open } from './phone.js';

/** @typedef {import('@playwright/test').Page} Page */

const [episode] = galigudda.episodes;
const standIn = standInAt(`http://127.0.0.1:${process.env.AJJI_STAND_IN_PORT}`);

const said = (/** @type {Page} */ page) => page.getByTestId('said');

/** Plays to a line and asks something with the fake microphone. @param {Page} page @param {number} place */
async function askAt(page, place) {
  await open(page, '/galigudda/1', 0.5);
  await button(page, text.play).click();
  await hearTo(page, episode, place);
  await button(page, text.askAjji).click();
}
/** Speaks, sends it, and returns what goes to the Worker. @param {Page} page */
async function send(page) {
  await expect(page.getByText(text.listening.kn)).toBeVisible();
  // Under 0.4 seconds counts as a slip of the finger.
  await page.waitForTimeout(1000);
  const sent = page.waitForRequest('**/api/question');
  await button(page, text.doneAsking).click();
  return (await sent).postDataBuffer()?.toString('utf8') ?? '';
}

test('a written answer has captions and opens the pages behind it', async ({ page }) => {
  const kn = ['ಅವಳು ರೂತಳ ಪುಸ್ತಕಾನೇ ಓದಿದ್ಲು ಮಗು.', 'ಆಮೇಲೆ ಕಿಟಕಿ ಎಲ್ಲಾ ತೆಗ್ದಿಟ್ಲು.'];
  // Only for this book, because other tests share the stand-in.
  await standIn.reply('chat', { value: `book | 7 | ${kn[0]}\nbook | 7,8 | ${kn[1]}` }, { when: episode.sentences[2].spoken, always: true });
  await standIn.reply('chat', { value: "1 | She read from Ruth's own book, child.\n2 | Then she left all the windows open." }, { when: `1 | ${kn[0]}`, always: true });
  // The last scene is over with this line, so everything it was made from is told.
  await askAt(page, mainLines(episode).length - 2);
  await send(page);
  await expect(said(page)).toContainText(kn[0], { timeout: GIVE_UP_AFTER * 1000 });
  await expect(said(page).locator('.caption')).toHaveText("She read from Ruth's own book, child.");

  // A line of the episode shows this passage too, so its translation was approved.
  const { sentences } = episode;
  const dialog = page.getByRole('dialog');
  const tag = said(page).getByRole('button');
  await tag.click();
  await expect(dialog).toContainText(sentences[6].kn);
  await expect(dialog).not.toContainText(text.translationUnchecked.en);
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(tag).toBeFocused();

  // She says the first line again, then the second, with a passage that only answers use.
  await expect(said(page)).toContainText(kn[1], { timeout: 10_000 });
  await tag.click();
  const passages = dialog.locator('.passage');
  await expect(passages).toHaveCount(2);
  await expect(passages.first()).not.toContainText(text.translationUnchecked.en);
  await expect(passages.last()).toContainText(sentences[7].kn);
  await expect(passages.last()).toContainText(sentences[7].en);
  await expect(passages.last()).toContainText(text.translationUnchecked.kn);
  await expect(dialog).not.toContainText(sentences[7].spoken);
});

test('"another question" sends the one before it and what she said', async ({ page }) => {
  const asked = 'ಅವಳು ಏನು ಓದಿದ್ಲು?';
  await page.route('**/api/question', (route) => route.fulfill({ json: { recording: 'coming-later', asked } }));
  await askAt(page, 2);
  expect(await send(page)).not.toContain('previous');
  await expect(button(page, text.anotherQuestion)).toBeVisible();
  await button(page, text.anotherQuestion).click();
  const next = await send(page);
  expect(next).toMatch(new RegExp(`name="previousQuestion"\\s+${asked.replace('?', '\\?')}\\s`));
  expect(recordings['coming-later'].some(([kn]) => next.includes(kn))).toBe(true);
});
