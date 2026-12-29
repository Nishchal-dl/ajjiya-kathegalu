// The workshop of `shop.js`, tidied up after each test.
import { afterAll, onTestFinished } from 'vitest';
import { openReviewPage, openWorkshop, starts } from './shop.js';

/** @typedef {import('./shop.js').Workshop} Workshop */
/** @typedef {import('./shop.js').ReviewPage} ReviewPage */
export { clip, scanImage, scanPdf } from './shop.js';

afterAll(() => starts.clear());

export async function workshop() {
  const shop = await openWorkshop();
  onTestFinished(shop.close);
  return shop;
}

/** @type {typeof openReviewPage} */
export async function reviewPage(...given) {
  const page = await openReviewPage(...given);
  onTestFinished(page.close);
  return page;
}
