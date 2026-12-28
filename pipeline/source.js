// What the project owner put in `work/<book>/source/`: a scan or text, looked at page by page.
//
// | Settings say | The folder holds | Image number |
// | --- | --- | --- |
// | scan | one PDF | the page's position in the PDF, from 1 |
// | scan | JPEG or PNG images | the last number in the file's name |
// | text | one .txt with a form feed between pages | the page's position, from 1 |
// | text | one .txt per page, and optionally images | the last number in the file's name |
import { readdir, readFile, stat } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { EncryptedPDFError, PDFDocument } from 'pdf-lib';
import { limits } from '../shared/prices.js';
import { fingerprint, fingerprintOfFile, readJson, Refusal, writeJson } from './files.js';

/**
 * Where to see a printed page: an image, or one page of a PDF. The file is in `work/<book>/`.
 * @typedef {{ file: string, pdfPage: number | null }} Picture
 */
/** @typedef {NonNullable<Awaited<ReturnType<typeof openSource>>>} Source */

const IMAGES = ['.jpg', '.jpeg', '.png'];

/** Null when the folder is missing or empty. @param {import('./books.js').Book} book */
export async function openSource(book) {
  const folder = book.work('source');
  const names = (await readdir(folder).catch(() => [])).filter((name) => !name.startsWith('.') && !['Thumbs.db', 'desktop.ini'].includes(name)).sort();
  if (!names.length) return null;
  /** @param {string[]} types */
  const ofType = (...types) => names.filter((name) => types.includes(extname(name).toLowerCase()));
  const [pdfs, images, texts] = [ofType('.pdf'), ofType(...IMAGES), ofType('.txt')];
  const isText = book.settings.source === 'text';
  const others = names.filter((name) => ![...images, ...(isText ? texts : pdfs)].includes(name));
  if (others.length) throw new Refusal(`${folder} holds ${others.join(', ')}, which can't be used for a ${book.settings.source}.`);

  const prints = await fingerprints(book, folder, names);
  /** @type {Map<number, Picture>} */
  const pictures = new Map();
  /** One per image number: the same for the same page, whatever its number. @type {Map<number, string>} */
  const ids = new Map();
  /** @type {(scans: number[]) => Promise<{ bytes: Uint8Array<ArrayBuffer>, size: number }>} */
  let asPdf;
  /** @type {Map<number, string>} */
  let text = new Map();

  if (pdfs.length) {
    if (pdfs.length > 1 || images.length) throw new Refusal(`${folder} must hold one PDF, or only images.`);
    const [name] = pdfs;
    const whole = await loadPdf(join(folder, name), name);
    for (let n = 1; n <= whole.getPageCount(); n++) {
      pictures.set(n, { file: `source/${name}`, pdfPage: n });
      ids.set(n, `${prints[name]}-${n}`);
    }
    asPdf = (scans) =>
      newPdf(async (part) => {
        for (const page of await part.copyPages(whole, scans.map((n) => n - 1))) part.addPage(page);
      });
  } else {
    for (const [n, name] of byNumber(images)) {
      pictures.set(n, { file: `source/${name}`, pdfPage: null });
      if (!isText) ids.set(n, prints[name]);
    }
    asPdf = (scans) =>
      newPdf(async (part) => {
        for (const n of scans) {
          const name = /** @type {Picture} */ (pictures.get(n)).file;
          const bytes = await readFile(book.work(name));
          const image = await (bytes[0] === 0x89 ? part.embedPng(bytes) : part.embedJpg(bytes)).catch((error) => {
            throw new Refusal(`${name} can't be read as an image: ${error.message}`);
          });
          part.addPage([image.width, image.height]).drawImage(image);
        }
      });
  }
  if (isText) {
    if (!texts.length) throw new Refusal(`${folder} has no .txt file.`);
    text = await readText(folder, texts);
    for (const [n, words] of text) ids.set(n, fingerprint(words));
  }

  return {
    folder,
    /** Changes when any page does. */
    fingerprint: fingerprint([...ids]),
    ids,
    pictures,
    /** The words of each image, for a book supplied as text. */
    text,
    asPdf,
  };
}

/** @param {Source} source @param {number[]} scans @returns {Promise<number[][]>} Groups that each fit in one request. */
export async function inRequests(source, scans) {
  /** @type {number[][]} */
  const groups = [];
  for (let i = 0; i < scans.length; i += limits.parsePages) groups.push(...(await smallEnough(scans.slice(i, i + limits.parsePages))));
  return groups;

  /** @param {number[]} group @returns {Promise<number[][]>} */
  async function smallEnough(group) {
    if (group.length === 1 || (await source.asPdf(group)).size <= limits.parseBytes) return [group];
    const half = Math.ceil(group.length / 2);
    return [...(await smallEnough(group.slice(0, half))), ...(await smallEnough(group.slice(half)))];
  }
}

/** @param {string[]} names @returns {[number, string][]} */
function byNumber(names) {
  /** @type {Map<number, string>} */
  const found = new Map();
  for (const name of names) {
    const number = Number(/(\d+)\D*$/.exec(name.slice(0, -extname(name).length))?.[1]);
    if (!number) throw new Refusal(`source/${name} needs its image number in its name, such as 0046${extname(name)}.`);
    const other = found.get(number);
    if (other) throw new Refusal(`source/${other} and source/${name} both have image number ${number}.`);
    found.set(number, name);
  }
  return [...found].sort(([a], [b]) => a - b);
}

/** @param {string} folder @param {string[]} names @returns {Promise<Map<number, string>>} */
async function readText(folder, names) {
  /** @param {string} name */
  const read = async (name) => {
    try {
      return new TextDecoder('utf-8', { fatal: true }).decode(await readFile(join(folder, name)));
    } catch {
      throw new Refusal(`source/${name} is not UTF-8 text. Save it again as UTF-8.`);
    }
  };
  const [only] = names;
  if (names.length === 1) {
    const pages = (await read(only)).split('\f');
    if (pages.length > 1) return new Map(pages.map((page, i) => [i + 1, page]));
  }
  return new Map(await Promise.all(byNumber(names).map(async ([n, name]) => /** @type {[number, string]} */ ([n, await read(name)]))));
}

/** @param {string} path @param {string} name */
async function loadPdf(path, name) {
  try {
    return await PDFDocument.load(await readFile(path), { updateMetadata: false });
  } catch (error) {
    if (error instanceof EncryptedPDFError) throw new Refusal(`source/${name} is locked. Save a copy without a password and use that.`);
    throw new Refusal(`source/${name} can't be read as a PDF: ${/** @type {Error} */ (error).message}`);
  }
}

/** The same pages always give the same bytes, so a repeated request is recognised as the same. @param {(pdf: PDFDocument) => Promise<void>} fill */
async function newPdf(fill) {
  const pdf = await PDFDocument.create({ updateMetadata: false });
  await fill(pdf);
  const bytes = /** @type {Uint8Array<ArrayBuffer>} */ (await pdf.save());
  return { bytes, size: bytes.length };
}

/** Fingerprints of files, remembered until a file's size or date changes. @param {import('./books.js').Book} book @param {string} folder @param {string[]} names */
async function fingerprints(book, folder, names) {
  const path = book.work('source-fingerprints.json');
  const before = (await readJson(path)) ?? {};
  /** @type {Record<string, { size: number, changed: number, print: string }>} */
  const now = {};
  for (const name of names) {
    const { size, mtimeMs: changed } = await stat(join(folder, name));
    const known = before[name];
    now[name] = known?.size === size && known.changed === changed ? known : { size, changed, print: await fingerprintOfFile(join(folder, name)) };
  }
  if (JSON.stringify(now) !== JSON.stringify(before)) await writeJson(path, now);
  return Object.fromEntries(Object.entries(now).map(([name, { print }]) => [name, print]));
}
