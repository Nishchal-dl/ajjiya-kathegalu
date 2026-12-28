// A person checks that the settings give the right printed numbers, at both ends of every range.
import { fingerprint, Refusal } from '../files.js';
import { saysYes } from '../paid.js';
import { readPages } from './read.js';

/** @typedef {import('../books.js').Book} Book */

/** @type {import('../steps.js').Step} */
export default {
  name: 'check-pages',
  needs: ['read'],
  summary: 'A person checks the first and last page of each range of page numbers',
  options: {},

  async run({ print, ask }, book) {
    const pages = await readPages(book);
    for (const { images } of book.settings.ranges) {
      const inRange = pages.filter((p) => images[0] <= p.scan && p.scan <= images[1]);
      print(`\nImages ${images.join('–')}`);
      for (const p of new Set([inRange[0], inRange.at(-1)])) {
        if (!p) continue;
        const start = p.paragraphs[0]?.sentences[0]?.kn ?? '(no text)';
        const where = p.picture ? `${book.work(p.picture.file)}${p.picture.pdfPage ? `, page ${p.picture.pdfPage} of the PDF` : ''}` : 'no picture';
        print(`  Printed page ${p.page} is image ${p.scan}: "${start.length > 80 ? `${start.slice(0, 80)}…` : start}"\n    ${where}`);
      }
    }
    if (!saysYes(await ask('\nCompare these with the book. Type "yes" if every number is right: '))) {
      throw new Refusal(`Not confirmed. Correct "ranges" in ${book.settingsPath}, run read again, then this.`);
    }
    await book.saveRecord('check-pages', { inputs: await inputsOf(book) });
    print('Confirmed.');
  },

  async status(book) {
    const record = await book.record('check-pages');
    if (!record) return { state: 'waiting', note: 'compare the first and last page of each range with the book' };
    if (record.inputs !== (await inputsOf(book))) return { state: 'waiting', note: 'the pages have been read again since they were checked' };
    return { state: 'done' };
  },
};

/** @param {Book} book */
const inputsOf = async (book) => fingerprint([book.settings.ranges, (await book.record('read'))?.inputs]);
