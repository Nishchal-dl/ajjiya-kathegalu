import { expect, test } from '@playwright/test';
import holeyaDari from '../invented-books/holeya-dari.js';
import { text } from '../../app/text.js';
import { button, hearTo, line, mainLines, open } from './phone.js';

// A listener who refuses. It needs a browser of its own, so it is a file of its own.
test.use({ launchOptions: { args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream=deny'] } });

const [first] = holeyaDari.episodes;

test('a refused microphone shows how to allow it, and the story can carry on', async ({ page }) => {
  await open(page, '/holeya-dari/1');
  await button(page, text.play).click();
  await hearTo(page, first, 3);
  await button(page, text.askAjji).click();
  await expect(page.getByText(text.howToAllow.kn)).toBeVisible();
  expect(await page.evaluate(() => /** @type {any} */ (window).sound.paused)).toBe(true);
  await button(page, text.carryOnStory).click();
  await expect(line(page)).toContainText(mainLines(first)[4].kn);
});
