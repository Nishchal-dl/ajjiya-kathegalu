import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { beforeEach, describe, expect, test } from 'vitest';
import { pages, settings } from '../invented-books/printed.js';
import { scanImage, scanPdf, workshop } from './workshop.js';

/** @type {import('./workshop.js').Workshop} */
let shop;
beforeEach(async () => {
  shop = await workshop();
});

const scans = Object.keys(pages).map(Number);
const seen = (/** @type {number} */ scan) => /** @type {any} */ (pages)[scan].blocks;

async function scanBook() {
  await shop.put('books/hole/settings.json', settings);
  await shop.put('work/hole/source/scan.pdf', await scanPdf(9));
  shop.print(seen);
}

async function textBook() {
  await shop.put('books/hole/settings.json', { ...settings, source: 'text' });
  for (const [scan, { text }] of Object.entries(pages)) await shop.put(`work/hole/source/page-000${scan}.txt`, text);
}

const PAGES = 'work/hole/unconfirmed/pages';
const sentences = (/** @type {any} */ record) => record.paragraphs.map((/** @type {any} */ p) => p.sentences.map((/** @type {any} */ s) => s.kn));

describe('page records', () => {
  test('a scan and a text of the same pages give the same records, but for the picture', async () => {
    await scanBook();
    expect(await shop.run('read hole --yes')).toMatchObject({ code: 0 });
    const fromScan = await shop.pages(PAGES);

    const scanShop = shop;
    shop = await workshop();
    await textBook();
    expect(await shop.run('read hole')).toMatchObject({ code: 0, asked: [] });
    const fromText = await shop.pages(PAGES);

    expect(fromScan.map((p) => p.picture)).toEqual(scans.map((n) => ({ file: 'source/scan.pdf', pdfPage: n })));
    expect(fromScan.map((p) => ({ ...p, picture: null }))).toEqual(fromText);
    expect(shop.sarvam.requests()).toEqual([]);
    expect(scanShop.sarvam.requests('parse')).toHaveLength(1);
  });

  test('each has its image number, and a printed number worked out from the ranges', async () => {
    await scanBook();
    await shop.run('read hole --yes');
    expect((await shop.pages(PAGES)).map((p) => [p.scan, p.page])).toEqual([[3, 1], [4, 2], [5, 3], [7, 105], [8, 106], [9, 107]]);
    expect(await shop.sent()).toEqual([[3, 4, 5, 7, 8, 9]]);
  });

  test("hold the book's words in numbered sentences, without the printed layout", async () => {
    await scanBook();
    await shop.run('read hole --yes');
    const [first, second, third] = await shop.pages(PAGES);
    expect(first).toEqual({
      scan: 3,
      page: 1,
      picture: { file: 'source/scan.pdf', pdfPage: 3 },
      runsOn: false,
      paragraphs: [
        { kind: 'heading', sentences: [{ id: '3.1', kn: 'ಮೊದಲ ದೋಣಿ' }] },
        {
          kind: 'body',
          sentences: [
            { id: '3.2', kn: 'ನಮ್ಮ ಊರು ಹೊಳೆಯ ದಡದಲ್ಲಿತ್ತು.' },
            { id: '3.3', kn: 'ಅಲ್ಲಿಗೆ ಸೇತುವೆ ಇರಲಿಲ್ಲ.' },
            { id: '3.4', kn: 'ತಂದೆ ಮತ್ತು ತಾಯಿ ದೋಣಿ ನಡೆಸುತ್ತಿದ್ದರು.' },
          ],
        },
        // This hyphen is part of the word, not a break at the end of a line.
        { kind: 'body', sentences: [{ id: '3.5', kn: 'ನನ್ನ ತಂದೆ-ತಾಯಿ ಓದಿದವರಲ್ಲ.' }] },
      ],
    });
    expect(sentences(second)).toEqual([['"ನೀನು ಹುಟ್ಟು ಹಿಡಿಯಬೇಡ!" ಎಂದು ಡಾ. ಕೆ. ರಾಯರು ಹೇಳಿದರು.', 'ನಾನು ಕೇಳಲಿಲ್ಲ.', '೧೯೪೨ರ ಮಳೆಗಾಲದಲ್ಲಿ']]);
    expect(second.runsOn).toBe(true);
    expect(sentences(third)).toEqual([['ನಾನೇ ದೋಣಿ ತೆಗೆದೆ.', 'ಹೊಳೆ ತುಂಬಿತ್ತು…ಭಯವಾಗಲಿಲ್ಲವೇ?', 'ಇಲ್ಲ.']]);
  });

  test("keep chapter titles that differ only in their number, and mark notes apart from the book's text", async () => {
    await scanBook();
    shop.sarvam.reset();
    shop.print((scan) => [
      { layout_tag: 'header', text: `ಅಧ್ಯಾಯ ${scan === 3 ? '೧' : '೨'}` },
      { text: `ಚಿತ್ರ ${scan} ಇದೆ.` },
      { layout_tag: 'footnote', text: 'ಹುಟ್ಟು: ದೋಣಿ ನಡೆಸುವ ಕೋಲು.' },
    ]);
    await shop.put('books/hole/settings.json', { ...settings, ranges: [{ images: [3, 5], pages: [1, 3] }], skip: [4] });
    await shop.run('read hole --yes');
    const [one, two] = await shop.pages(PAGES);
    expect([one, two].map((p) => sentences(p)[0])).toEqual([['ಅಧ್ಯಾಯ ೧'], ['ಅಧ್ಯಾಯ ೨']]);
    expect(one.paragraphs.map((/** @type {any} */ p) => p.kind)).toEqual(['heading', 'body', 'note']);
  });

  test('a different number read by the machine gives a warning and changes nothing', async () => {
    await scanBook();
    shop.sarvam.reset();
    shop.print((scan) => (scan === 7 ? [{ text: 'ಊರಿನವರು ಕರೆದರು.' }, { layout_tag: 'footer', text: '- ೧೦೮ -' }] : seen(scan)));
    const { code, said } = await shop.run('read hole --yes');
    expect(code).toBe(0);
    expect(said).toContain('WARNING: Image 7: the settings say page 105, but 108 seems to be printed on it.');
    expect(said.match(/seems to be printed/g)).toHaveLength(1);
    const page = (await shop.pages(PAGES))[3];
    expect([page.page, sentences(page)]).toEqual([105, [['ಊರಿನವರು ಕರೆದರು.']]]);
  });

  test("leave out the machine's descriptions of pictures, and say so", async () => {
    await scanBook();
    const { said } = await shop.run('read hole --yes');
    expect(said).toContain('Image 5 (page 3) has a picture, whose description was left out.');
    expect(JSON.stringify(await shop.pages(PAGES))).not.toContain('drawing');
  });

  test('a scan can be a folder of images, numbered by their names', async () => {
    await shop.put('books/hole/settings.json', settings);
    for (const scan of scans) await shop.put(`work/hole/source/IMG_${scan}.png`, scanImage(scan));
    shop.print(seen);
    expect(await shop.run('read hole --yes')).toMatchObject({ code: 0 });
    const records = await shop.pages(PAGES);
    expect(records.map((p) => [p.scan, p.page, p.picture])).toEqual(
      [[3, 1], [4, 2], [5, 3], [7, 105], [8, 106], [9, 107]].map(([scan, page]) => [scan, page, { file: `source/IMG_${scan}.png`, pdfPage: null }]),
    );
    expect(sentences(records[5])).toEqual([['ನಾನು ದಾಟಿಸಿದೆ.']]);
  });

  test('a text can be one file with a form feed between pages', async () => {
    await shop.put('books/hole/settings.json', { ...settings, source: 'text', ranges: [{ images: [2, 3], pages: [1, 2] }], skip: [] });
    await shop.put('work/hole/source/book.txt', 'ಮುಖಪುಟ\fಮೊದಲ ಪುಟ.\fಎರಡನೆಯ ಪುಟ.');
    await shop.run('read hole');
    expect((await shop.pages(PAGES)).map((p) => [p.scan, p.page, sentences(p)])).toEqual([[2, 1, [['ಮೊದಲ ಪುಟ.']]], [3, 2, [['ಎರಡನೆಯ ಪುಟ.']]]]);
  });

  test("a rerun keeps a person's words unless told to replace them, and then keeps the old version", async () => {
    await textBook();
    await shop.run('read hole');
    const file = `${PAGES}/0009.json`;
    const record = await shop.json(file);
    record.paragraphs[0].sentences[0].kn = 'ನಾನೇ ದಾಟಿಸಿದೆ.';
    await shop.put(file, record);

    await shop.put('books/hole/settings.json', { ...settings, source: 'text', ranges: [settings.ranges[0], { images: [6, 9], pages: [204, 207] }] });
    expect((await shop.run('read hole')).said).toContain("Kept a person's words on images 9.");
    expect(await shop.json(file)).toMatchObject({ page: 207, paragraphs: record.paragraphs });

    await shop.run('read hole --replace');
    expect(sentences(await shop.json(file))).toEqual([['ನಾನು ದಾಟಿಸಿದೆ.']]);
    const [old] = await shop.files('work/hole/replaced');
    expect(await shop.json(old)).toMatchObject({ paragraphs: record.paragraphs });
  });
});

describe('settings', () => {
  test('are shown by example when there are none', async () => {
    const { code, said } = await shop.run('read hole');
    expect(code).toBe(1);
    for (const word of ['settings.json', '"source"', '"translator"', '"from"', '"shortened"', '"ranges"', '"skip"']) expect(said).toContain(word);
  });

  test('every mistake is named before anything is sent', async () => {
    await scanBook();
    const { translation, ...edition } = settings.edition;
    await shop.put('books/hole/settings.json', { ...settings, edition });
    expect((await shop.run('read hole --yes')).said).toContain('edition.translation');
    await shop.put('books/hole/settings.json', { ...settings, ranges: [{ images: [3, 5], pages: [1, 4] }, { images: [5, 7], pages: [4, 6] }] });
    const { code, said } = await shop.run('read hole --yes');
    expect(code).toBe(1);
    expect(said).toContain('images 3–5 and pages 1–4 are not the same number of pages');
    expect(said).toContain('images 3–5 and 5–7 overlap');
    expect(shop.sarvam.requests()).toEqual([]);
  });

  test('images that are not in the scan are named, and nothing is sent', async () => {
    await scanBook();
    await shop.put('books/hole/settings.json', { ...settings, ranges: [{ images: [8, 11], pages: [1, 4] }], skip: [] });
    const { code, said } = await shop.run('read hole --yes');
    expect([code, shop.sarvam.requests()]).toEqual([1, []]);
    expect(said).toContain('10–11');
  });

  test("a book's name can't lead out of the folder", async () => {
    expect(await shop.run('read ../hole')).toMatchObject({ code: 1, said: expect.stringContaining("can't be a book's name") });
  });
});

describe('rights', () => {
  test('until they are confirmed, only settings and the spending log are outside the folder git ignores', async () => {
    await scanBook();
    await shop.run('read hole --yes');
    await shop.run('check-pages hole', { answers: ['yes'] });
    expect(await shop.files('books')).toEqual(['books/hole/settings.json', 'books/spending.jsonl']);
    expect(JSON.stringify(await shop.spending())).not.toMatch(/\p{Script=Kannada}/u);

    const repo = fileURLToPath(new URL('../..', import.meta.url));
    const inWork = await shop.files('work');
    const ignored = execFileSync('git', ['check-ignore', '--stdin', '--no-index'], { cwd: repo, input: inWork.join('\n'), encoding: 'utf8' });
    expect(ignored.trim().split('\n')).toEqual(inWork);
  });

  test('anything but a typed yes moves nothing', async () => {
    await textBook();
    await shop.run('read hole');
    for (const answers of [[], ['y'], ['no'], ['yes please']]) expect(await shop.run('confirm-rights hole', { answers })).toMatchObject({ code: 1 });
    expect(await shop.run('confirm-rights hole --yes')).toMatchObject({ code: 1, asked: [] });
    expect(await shop.files('books')).toEqual(['books/hole/settings.json']);
  });

  test('a yes moves the text into books/ and leaves the scan and raw replies behind', async () => {
    await scanBook();
    await shop.run('read hole --yes');
    const before = await shop.pages(PAGES);
    expect(await shop.run('confirm-rights hole', { answers: ['yes'] })).toMatchObject({ code: 0 });
    expect(await shop.pages('books/hole/pages')).toEqual(before);
    expect(await shop.files('work/hole/unconfirmed')).toEqual([]);
    expect(await shop.files('work/hole')).toContain('work/hole/source/scan.pdf');
    expect((await shop.files('books/hole')).filter((f) => !f.includes('/pages/'))).toEqual(['books/hole/rights.json', 'books/hole/settings.json', 'books/hole/steps.json']);
    expect((await shop.run('status hole')).said).toMatch(/read +done/);
    // The next run works on the moved files, and pays nothing.
    expect(await shop.run('read hole')).toMatchObject({ code: 0, asked: [] });
    expect(await shop.files('work/hole/unconfirmed')).toEqual([]);
  });

  test('another edition needs them confirmed again', async () => {
    await textBook();
    await shop.run('read hole');
    await shop.run('confirm-rights hole', { answers: ['yes'] });
    await shop.put('books/hole/settings.json', { ...settings, source: 'text', edition: { ...settings.edition, shortened: true } });
    expect((await shop.run('status hole')).said).toMatch(/confirm-rights +waiting for a person: .*changed/);
  });
});

describe('status', () => {
  const status = async () => (await shop.run('status hole')).said;

  test('follows a book from its settings to confirmed rights', async () => {
    await shop.put('books/hole/settings.json', settings);
    expect(await status()).toMatch(/read +waiting for a person: put the scan in/);
    await scanBook();
    expect(await status()).toMatch(/read +to do: 6 pages[^]*Next: node pipeline read hole/);

    expect(await shop.run('check-pages hole')).toMatchObject({ code: 1, said: expect.stringContaining("check-pages can't start: read is to do") });
    await shop.run('read hole --yes');
    expect(await status()).toMatch(/read +done: 6 pages, 1 warnings\n +check-pages +waiting for a person[^]*Next: node pipeline check-pages hole/);

    const check = await shop.run('check-pages hole', { answers: ['yes'] });
    expect(check.said).toContain('Printed page 1 is image 3: "ಮೊದಲ ದೋಣಿ"');
    expect(check.said).toContain('Printed page 107 is image 9: "ನಾನು ದಾಟಿಸಿದೆ."');
    expect(await status()).toMatch(/check-pages +done[^]*Next: node pipeline confirm-rights hole/);
    await shop.run('confirm-rights hole', { answers: ['yes'] });
    expect(await status()).toMatch(/confirm-rights +done[^]*Next: node pipeline map hole/);
  });

  test('a changed range makes the pages out of date, and then needs a person again', async () => {
    await textBook();
    await shop.run('read hole');
    await shop.run('check-pages hole', { answers: ['yes'] });
    await shop.put('books/hole/settings.json', { ...settings, source: 'text', skip: [6, 9] });
    expect(await status()).toMatch(/read +out of date[^]*Next: node pipeline read hole/);
    await shop.run('read hole');
    expect((await shop.pages(PAGES)).map((p) => p.scan)).toEqual([3, 4, 5, 7, 8]);
    expect(await status()).toMatch(/read +done[^]*check-pages +waiting for a person/);
  });

  test('without a name it shows every book and what has been spent', async () => {
    await scanBook();
    await shop.run('read hole --yes');
    await shop.put('books/galigudda/settings.json', { ...settings, title: { kn: 'ಗಾಳಿಗುಡ್ಡ', en: 'Windy Hill' } });
    const { said } = await shop.run('status');
    expect(said).toContain('hole: The Way of the River');
    expect(said).toContain('galigudda: Windy Hill');
    expect(said).toContain('The pipeline has used ₹3.00 of ₹700.');
  });
});
