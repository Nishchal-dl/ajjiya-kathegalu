// An invented book from its settings to an episode playing in the app, through every command of the
// pipeline and the app's own Worker. The two books differ in everything that a book's settings can say.
import { once } from 'node:events';
import { createServer } from 'node:net';
import { expect, test } from '@playwright/test';
import { text } from '../../app/text.js';
import { run, start } from '../../scripts/tools.js';
import { GIVE_UP_AFTER } from '../../shared/live.js';
import galigudda from '../invented-books/galigudda.js';
import holeyaDari from '../invented-books/holeya-dari.js';
import { openWorkshop } from '../pipeline/shop.js';
import { takeTheWholeWay } from '../pipeline/whole-way.js';
import { button, hearTo, line, mainLines, preparePhone } from './phone.js';

/** @returns {Promise<number>} */
async function freePort() {
  const server = createServer().listen(0, '127.0.0.1');
  await once(server, 'listening');
  const { port } = /** @type {import('node:net').AddressInfo} */ (server.address());
  server.close();
  await once(server, 'close');
  return port;
}

/** The app on what a workshop has published to its preview. @param {import('../pipeline/shop.js').Workshop} shop */
async function serve(shop) {
  const storage = shop.path('storage', 'preview');
  await run('wrangler', ['d1', 'migrations', 'apply', 'DB', '--local', '--persist-to', storage], { stdio: ['ignore', 'ignore', 'inherit'] });
  const port = await freePort();
  const server = start('wrangler', ['dev', '--port', String(port), '--inspector-port', '0', '--persist-to', storage, '--show-interactive-dev-session=false', '--var', `SARVAM_ADDRESS:${shop.sarvam.address}`, '--var', 'SARVAM_API_KEY:test-key'], {
    stdio: ['ignore', 'ignore', 'inherit'],
    env: { WRANGLER_REGISTRY_PATH: shop.path('registry') },
  });
  const address = `http://127.0.0.1:${port}`;
  await expect.poll(() => fetch(`${address}/api/books`).then((r) => r.status, () => 0), { timeout: 60_000 }).toBe(200);
  return {
    address,
    async close() {
      if (server.exitCode !== null) return;
      server.kill();
      await once(server, 'exit');
    },
  };
}

for (const { invented, source } of /** @type {const} */ ([{ invented: holeyaDari, source: 'text' }, { invented: galigudda, source: 'scan' }])) {
  test(`${invented.title.en} goes from its settings to an episode with passages, pages and answers`, async ({ page }) => {
    test.setTimeout(240_000);
    const shop = await openWorkshop();
    /** @type {Awaited<ReturnType<typeof serve>> | null} */
    let app = null;
    try {
      const published = await takeTheWholeWay(shop, invented, source);
      expect(published).toContain('This is version 1');
      // Every reading page has its photo, and Ajji's shared recordings are the approved ones.
      expect(published).not.toContain('WARNING');
      app = await serve(shop);

      await preparePhone(page, 1);
      await page.goto(app.address);
      const card = page.getByRole('article', { name: invented.woman.kn });
      await expect(card).toContainText(invented.hook.kn);
      for (const words of ['Kannada translation by', 'This edition is shortened.', 'This story mentions suicide']) {
        await expect(card.getByText(words)).toHaveCount(invented === galigudda ? 1 : 0);
      }
      const shown = page.waitForResponse('**/episode-*.json');
      await card.getByRole('link', { name: invented.episodes[0].title.en }).click();
      const episode = await (await shown).json();

      // Nobody knows this listener, so she introduces herself first, with one of the shared recordings.
      const wording = await shop.json('recordings/wording.json');
      const said = page.getByTestId('said');
      await expect(said).toContainText(wording.introduction[0].kn);
      await button(page, text.noName).click();
      // Then the story starts by itself.
      await expect(line(page)).toContainText(episode.opening[0].kn);

      // To the moment, and the passage behind it.
      const lines = mainLines(episode);
      const moment = lines.findIndex((l) => /** @type {any} */ (l).id === episode.momentLine);
      await hearTo(page, episode, moment);
      await button(page, text.pause).click();
      await line(page).getByRole('button', { name: /ಪುಟ/ }).click();
      const passage = page.getByRole('dialog').locator('.passage');
      await expect(passage).toContainText('ಪುಟ 26 ರಲ್ಲಿ ಹೇಳಿದ 4 ನೆಯ ಮಾತು ಇದು');
      await expect(passage).toContainText('This is what sentence 26.4 says');
      await page.keyboard.press('Escape');

      // A question, answered from the book with the sentence of the moment, the 204th.
      const kn = 'ಅವಳೇ ಹುಟ್ಟು ಹಿಡಿದ್ಲು ಮಗು.';
      shop.sarvam.reset();
      shop.sarvam.reply('chat', ({ json }) => ({ value: JSON.stringify(json).includes(`1 | ${kn}`) ? '1 | She took the oar herself, child.' : `book | 204 | ${kn}` }), { always: true });
      await button(page, text.play).click();
      await hearTo(page, episode, moment + 1);
      await button(page, text.askAjji).click();
      await expect(page.getByText(text.listening.kn)).toBeVisible();
      // Under 0.4 seconds counts as a slip of the finger.
      await page.waitForTimeout(1000);
      await button(page, text.doneAsking).click();
      await expect(said).toContainText(kn, { timeout: GIVE_UP_AFTER * 1000 });
      await expect(said.locator('.caption')).toHaveText('She took the oar herself, child.');
      await said.getByRole('button').click();
      await expect(page.getByRole('dialog')).toContainText('ಪುಟ 26 ರಲ್ಲಿ ಹೇಳಿದ 4 ನೆಯ ಮಾತು ಇದು');
      await page.keyboard.press('Escape');

      // To the end, and the real pages with their photos.
      await button(page, text.carryOnStory).click();
      await hearTo(page, episode, lines.length - 1);
      await button(page, text.carryOn).click({ timeout: 20_000 });
      await page.getByRole('link', { name: text.readPages.kn }).click({ timeout: 20_000 });
      const pages = page.getByRole('article');
      await expect(pages).toHaveCount(3);
      await expect(pages.first()).toContainText('ಪುಟ 25 ರಲ್ಲಿ ಹೇಳಿದ 2 ನೆಯ ಮಾತು ಇದು');
      for (const one of await pages.all()) await one.getByRole('button', { name: text.showPhoto.kn }).click();
      const photos = pages.getByRole('img');
      await expect(photos).toHaveCount(3);
      for (const photo of await photos.all()) await expect.poll(() => photo.evaluate((img) => /** @type {HTMLImageElement} */ (img).naturalWidth)).toBe(480);
    } finally {
      await app?.close();
      await shop.close();
    }
  });
}
