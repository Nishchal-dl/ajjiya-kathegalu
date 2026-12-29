import { expect, test } from '@playwright/test';
import holeyaDari from '../invented-books/holeya-dari.js';
import { recordings } from '../invented-books/recordings.js';
import { text } from '../../app/text.js';
import { GIVE_UP_AFTER } from '../../shared/live.js';
import { standInAt } from '../stand-in/control.js';
import { button, line, mainLines, open, questions, waitAfter } from './phone.js';

/** @typedef {import('@playwright/test').Page} Page */

const [episode] = holeyaDari.episodes;
const lines = mainLines(episode);
const [endOfAct1] = questions(episode);
const MAROON = 'rgb(122, 31, 43)';
const standIn = standInAt(`http://127.0.0.1:${process.env.AJJI_STAND_IN_PORT}`);

/** @param {Page} page */
const screen = (page) => page.getByRole('main');
/** @param {Page} page */
const said = (page) => page.getByTestId('said');
/** Any version of a shared recording. @param {import('../../shared/published.js').RecordingKind} kind */
const oneOf = (kind) => new RegExp(recordings[kind].map(([kn]) => kn.replace(/[.?]/g, '\\$&')).join('|'));

/** Plays to the wait after the first of her questions. @param {Page} page */
async function toTheWait(page) {
  await open(page, '/holeya-dari/1', 0.5);
  await button(page, text.play).click();
  await waitAfter(page, episode, endOfAct1);
}
/** Says something and sends it. @param {Page} page */
async function speak(page) {
  await expect(page.getByText(text.listeningToReply.kn)).toBeVisible();
  // Under 0.4 seconds counts as a slip of the finger.
  await page.waitForTimeout(1000);
  await button(page, text.doneAsking).click();
}
/** @param {Page} page */
async function goesOn(page) {
  await expect(line(page)).toContainText(lines[endOfAct1 + 1].kn);
  await expect(screen(page)).not.toHaveCSS('background-color', MAROON);
}

test('a reply is heard on the maroon screen, gets a reaction there, and the story goes on', async ({ page }) => {
  const kn = ['ಹಾಗಂದ್ರೂ ನೀನು ಬಿಡ್ಲಿಲ್ಲ ಮಗು.', 'ಆ ಹಟ ನಂಗೆ ಇಷ್ಟ.'];
  // Only the writer of reactions is asked this way, and only this test sends a reply to the Worker.
  await standIn.reply('chat', { value: kn.map((one) => `aside | - | ${one}`).join('\n') }, { when: 'THE LISTENER REPLIED', always: true });
  await standIn.reply('chat', { value: '1 | And still you did not give up, child.\n2 | I like that stubbornness.' }, { when: `1 | ${kn[0]}`, always: true });
  await toTheWait(page);
  const ajji = page.getByRole('img', { name: text.ajji.kn });
  const place = await ajji.boundingBox();

  await button(page, text.tellAjji).click();
  await speak(page);
  await expect(said(page)).toContainText(oneOf('thinking'));
  await expect(screen(page)).toHaveCSS('background-color', MAROON);

  for (const [i, caption] of ['And still you did not give up, child.', 'I like that stubbornness.'].entries()) {
    await expect(said(page)).toContainText(kn[i], { timeout: GIVE_UP_AFTER * 1000 });
    await expect(said(page).locator('.caption')).toHaveText(caption);
    // Her own words have no page to open.
    await expect(said(page).getByRole('button')).toHaveCount(0);
    await expect(screen(page)).toHaveCSS('background-color', MAROON);
  }
  expect(await ajji.boundingBox()).toEqual(place);
  await goesOn(page);
  expect(await ajji.boundingBox()).toEqual(place);
});

test('a question in place of a reply is answered on the maroon screen, and leads back to the story', async ({ page }) => {
  await page.route('**/api/reply', (route) => route.fulfill({ json: { recording: 'not-in-book', asked: 'ಯಾಕೆ?' } }));
  await toTheWait(page);
  await button(page, text.tellAjji).click();
  const sent = page.waitForRequest('**/api/reply');
  await speak(page);
  // Which of her questions they reply to.
  expect((await sent).postDataBuffer()?.toString('utf8')).toMatch(new RegExp(`name="replyTo"\\s+${lines[endOfAct1].id}\\s`));
  await expect(said(page)).toContainText(oneOf('not-in-book'));
  await expect(screen(page)).toHaveCSS('background-color', MAROON);
  await expect(said(page)).toContainText(oneOf('bridging'));
  await goesOn(page);
});

test('somebody who says that they want to die sees the helpline, also after the story goes on', async ({ page }) => {
  await page.route('**/api/reply', (route) => route.fulfill({ json: { recording: 'reaction', replied: true, helpline: true } }));
  await toTheWait(page);
  const helpline = page.getByRole('link', { name: '14416' });
  await expect(helpline).toHaveCount(0);
  await button(page, text.tellAjji).click();
  await speak(page);
  await expect(said(page)).toContainText(oneOf('reaction'));
  await expect(helpline).toHaveAttribute('href', 'tel:14416');
  await expect(helpline).toBeInViewport({ ratio: 1 });
  await goesOn(page);
  await expect(helpline).toBeInViewport({ ratio: 1 });
  await expect(button(page, text.askAjji)).toBeInViewport({ ratio: 1 });
});

test('a reply that fails can be said once more, and then the story goes on', async ({ page }) => {
  await page.route('**/api/reply', (route) => route.fulfill({ status: 502 }));
  await toTheWait(page);
  await button(page, text.tellAjji).click();
  await speak(page);
  await expect(said(page)).toContainText(oneOf('not-heard'));
  await expect(screen(page)).toHaveCSS('background-color', MAROON);
  await button(page, text.sayAgain).click();
  await speak(page);
  await expect(said(page)).toContainText(oneOf('apology'));
  await goesOn(page);
});
