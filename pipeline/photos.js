// Photos of the reading pages, for the app. In this order:
//
//   1. one that the owner supplies: `work/<book>/photos/<image number>.jpg` or `.png`
//   2. the page's own image in `work/<book>/source/`
//   3. the picture inside its page of the scan's PDF, when the page is nothing but one JPEG
//
// A phone writes where and when a photo was taken into its file, and these files are public. So
// everything goes but the picture itself, its colours and which way up it is.
import { readdir, readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { PDFArray, PDFDict, PDFDocument, PDFName, PDFRawStream } from 'pdf-lib';
import { Refusal } from './files.js';

/** @typedef {{ bytes: Uint8Array, extension: 'jpg' | 'png', type: string }} Photo */

/** Larger than this takes long to open on a phone. */
export const LARGE = 1_500_000;

/**
 * @param {import('./books.js').Book} book @param {{ scan: number, picture: import('./source.js').Picture | null, isHere: boolean }[]} pages
 * @returns {Promise<{ photos: Map<number, Photo>, missing: { scan: number, why: string }[] }>}
 */
export async function photosOf(book, pages) {
  const supplied = await suppliedIn(book.work('photos'));
  /** @type {Map<number, Photo>} */
  const photos = new Map();
  /** @type {{ scan: number, why: string }[]} */
  const missing = [];
  /** @type {Map<string, Promise<PDFDocument>>} */
  const pdfs = new Map();
  for (const { scan, picture, isHere } of pages) {
    const own = supplied.get(scan);
    if (own) photos.set(scan, clean(await readFile(own), own));
    else if (!picture) missing.push({ scan, why: 'the book came as text' });
    else if (!isHere) missing.push({ scan, why: `${picture.file} is not on this laptop` });
    else if (picture.pdfPage === null) photos.set(scan, clean(await readFile(book.work(picture.file)), picture.file));
    else {
      const path = book.work(picture.file);
      if (!pdfs.has(path)) pdfs.set(path, readFile(path).then((bytes) => PDFDocument.load(bytes, { updateMetadata: false })));
      const found = pictureIn(await /** @type {Promise<PDFDocument>} */ (pdfs.get(path)), picture.pdfPage);
      if (found) photos.set(scan, found);
      else missing.push({ scan, why: `page ${picture.pdfPage} of the PDF is not one plain JPEG picture` });
    }
  }
  return { photos, missing };
}

/** @param {string} folder @returns {Promise<Map<number, string>>} */
async function suppliedIn(folder) {
  const names = await readdir(folder).catch(() => []);
  return new Map(
    names.flatMap((name) => {
      const number = Number(/(\d+)\D*$/.exec(name.slice(0, -extname(name).length))?.[1]);
      return number && ['.jpg', '.jpeg', '.png'].includes(extname(name).toLowerCase()) ? [[number, join(folder, name)]] : [];
    }),
  );
}

/** @param {PDFDocument} pdf @param {number} number @returns {Photo | null} */
function pictureIn(pdf, number) {
  const page = pdf.getPage(number - 1);
  const objects = page.node.Resources()?.lookupMaybe(PDFName.of('XObject'), PDFDict);
  const all = objects?.keys().map((key) => objects.lookup(key)) ?? [];
  const [only] = all;
  // With more than one, the page may be a background under a layer of letters, and neither is the page.
  if (all.length !== 1 || !(only instanceof PDFRawStream) || only.dict.lookup(PDFName.of('Subtype')) !== PDFName.of('Image')) return null;
  const filter = only.dict.lookup(PDFName.of('Filter'));
  const [first] = filter instanceof PDFArray && filter.size() === 1 ? [filter.lookup(0)] : [filter];
  // Browsers show the inks of a printer's JPEG as other colours.
  if (first !== PDFName.of('DCTDecode') || only.dict.lookup(PDFName.of('ColorSpace')) === PDFName.of('DeviceCMYK')) return null;
  const turned = { 0: 1, 90: 6, 180: 3, 270: 8 }[((page.getRotation().angle % 360) + 360) % 360] ?? 1;
  return { bytes: cleanJpeg(only.getContents(), turned), extension: 'jpg', type: 'image/jpeg' };
}

/** @param {Uint8Array} bytes @param {string} name @returns {Photo} */
function clean(bytes, name) {
  if (bytes[0] === 0xff && bytes[1] === 0xd8) return { bytes: cleanJpeg(bytes), extension: 'jpg', type: 'image/jpeg' };
  if (bytes[0] === 0x89 && bytes[1] === 0x50) return { bytes: cleanPng(bytes), extension: 'png', type: 'image/png' };
  throw new Refusal(`${name} is neither a JPEG nor a PNG picture.`);
}

/** @param {Uint8Array} bytes @param {number} [turned] Which way up it is, as EXIF counts: 1 is upright. From the picture itself if not given. */
function cleanJpeg(bytes, turned) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const broken = new Refusal('A photo of a page is not a whole JPEG picture.');
  /** @type {Uint8Array[]} */
  const kept = [];
  let way = 1;
  let at = 2;
  // What follows the picture's end, such as a second picture that a phone added, goes too.
  for (;;) {
    while (bytes[at] === 0xff && bytes[at + 1] === 0xff) at++;
    const marker = bytes[at + 1];
    if (bytes[at] !== 0xff || marker === undefined) throw broken;
    if (marker === 0xd9) break;
    if (at + 4 > bytes.length) throw broken;
    let end = at + 2 + view.getUint16(at + 2);
    if (end > bytes.length) throw broken;
    const starts = (/** @type {string} */ words) => [...words].every((letter, i) => bytes[at + 4 + i] === letter.charCodeAt(0));
    if (marker === 0xe1 && starts('Exif\0\0')) way = orientationIn(bytes.subarray(at + 10, end));
    // After a scan's own header come its data, up to the next marker that is no part of them.
    if (marker === 0xda) while (end < bytes.length && !(bytes[end] === 0xff && bytes[end + 1] !== 0 && !(bytes[end + 1] >= 0xd0 && bytes[end + 1] <= 0xd7))) end++;
    const isAbout = marker === 0xfe || (marker >= 0xe1 && marker <= 0xef && marker !== 0xee && !(marker === 0xe2 && starts('ICC_PROFILE')));
    if (!isAbout) kept.push(bytes.subarray(at, end));
    at = end;
  }
  way = turned ?? way;
  // The smallest EXIF there is, with nothing but the orientation.
  const exif = [0xff, 0xe1, 0, 34, ...Buffer.from('Exif\0\0MM\0*\0\0\0\x08\0\x01\x01\x12\0\x03\0\0\0\x01\0', 'latin1'), way, 0, 0, 0, 0, 0, 0];
  return Buffer.concat([Uint8Array.of(0xff, 0xd8), ...(way === 1 ? [] : [Uint8Array.from(exif)]), ...kept, Uint8Array.of(0xff, 0xd9)]);
}

/** @param {Uint8Array} tiff @returns {number} */
function orientationIn(tiff) {
  const view = new DataView(tiff.buffer, tiff.byteOffset, tiff.byteLength);
  try {
    const little = view.getUint16(0) === 0x4949;
    const start = view.getUint32(4, little);
    for (let i = 0; i < view.getUint16(start, little); i++) {
      const entry = start + 2 + i * 12;
      if (view.getUint16(entry, little) !== 0x0112) continue;
      const way = view.getUint16(entry + 8, little);
      return way >= 1 && way <= 8 ? way : 1;
    }
  } catch {
    // Cut short: then nothing in it can be trusted.
  }
  return 1;
}

/** @param {Uint8Array} bytes */
function cleanPng(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const kept = [bytes.subarray(0, 8)];
  for (let at = 8; at + 12 <= bytes.length; ) {
    const end = at + 12 + view.getUint32(at);
    const name = String.fromCharCode(...bytes.subarray(at + 4, at + 8));
    if (!['eXIf', 'tEXt', 'zTXt', 'iTXt', 'tIME'].includes(name)) kept.push(bytes.subarray(at, end));
    if (name === 'IEND') return Buffer.concat(kept);
    at = end;
  }
  throw new Refusal('A photo of a page is not a whole PNG picture.');
}
