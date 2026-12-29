// Reads a book into page records, one file per page in `pages/`. Sarvam Vision reads a scan; a text is
// loaded as it is. This is the only step that knows which one it was.
import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { inWords, wantedPages } from '../books.js';
import { fingerprint, moveTo, readJson, Refusal, writeJson } from '../files.js';
import { pageRecords } from '../page-text.js';
import { paidRun, savedResults } from '../paid.js';
import { inRequests, openSource } from '../source.js';
import { SarvamError } from '../../shared/sarvam.js';

/** @typedef {import('../books.js').Book} Book */
/** @typedef {import('../source.js').Source} Source */
/** @typedef {import('../page-text.js').PageRecord} PageRecord */
/** @typedef {import('../page-text.js').Block} Block */
/** A request for up to 20 pages. `images` are page IDs from `source.ids`, in the order they were sent. @typedef {{ images: string[], once: string, job?: string }} Sent */
/** @typedef {{ pages: Record<string, Block[]>, failed: string[] }} ReadPages Blocks by page ID. */

const POLL = 3_000;
const POLLS = 400;

/** @type {import('../steps.js').Step} */
export default {
  name: 'read',
  needs: [],
  summary: 'Read the scan or load the text, and write one record per page. A scan is paid for',
  options: { yes: 'Spend the estimate without asking', replace: 'Also write over pages a person has edited; the old ones are kept' },

  async run(context, book) {
    const source = await openSource(book);
    if (!source) throw new Refusal(`Put the book's ${book.settings.source} in ${book.work('source')} first.`);
    const wanted = wantedPages(book.settings);
    const missing = wanted.filter(({ scan }) => !source.ids.has(scan)).map(({ scan }) => scan);
    if (missing.length) throw new Refusal(`The settings ask for images that are not in ${source.folder}: ${inWords(missing)}.`);
    const unused = [...source.ids.keys()].filter((scan) => !wanted.some((w) => w.scan === scan));
    if (unused.length) context.print(`Left out, because they are skipped or in no range: images ${inWords(unused)}.`);

    const blocks = book.settings.source === 'text' ? blocksOfText(source) : await readScan(context, book, source, wanted.map((w) => w.scan));
    const { records, warnings } = pageRecords(
      wanted.map(({ scan, page }) => ({ scan, page, blocks: blocks.get(/** @type {string} */ (source.ids.get(scan))) ?? [] })),
    );
    const written = await writeRecords(
      context,
      book,
      records.map((r) => ({ scan: r.scan, page: r.page, picture: source.pictures.get(r.scan) ?? null, runsOn: r.runsOn, paragraphs: r.paragraphs })),
    );
    await book.saveRecord('read', { inputs: inputsOf(book, source), pages: wanted.length, warnings, written });
    for (const warning of warnings) context.print(`WARNING: ${warning}`);
    context.print(`${wanted.length} pages are in ${book.at('pages')}.`);
  },

  async status(book) {
    const record = await book.record('read');
    const source = await openSource(book);
    const total = wantedPages(book.settings).length;
    if (!record) {
      if (!source) return { state: 'waiting', note: `put the ${book.settings.source} in ${book.work('source')}` };
      const { results, unfinished } = await savedResults(book, 'read');
      const read = [...results.values()].flatMap((r) => Object.keys(r.pages)).length;
      if (!read && !unfinished.size) return { state: 'to do', note: `${total} pages` };
      return { state: 'to do', note: `was stopped with ${read} pages read; running it again goes on from there` };
    }
    // Without the source, as in a fresh copy of the repo, there is nothing to compare with.
    if (source && record.inputs !== inputsOf(book, source)) return { state: 'out of date', note: 'the source or the settings have changed' };
    const { length } = await recordFiles(book);
    if (length !== record.pages) return { state: 'out of date', note: `${length} of ${record.pages} page files are there` };
    return { state: 'done', note: `${record.pages} pages${record.warnings.length ? `, ${record.warnings.length} warnings` : ''}` };
  },
};

/** The records of each open book. A book is opened afresh for every command and every request of the review page. @type {WeakMap<Book, Promise<PageRecord[]>>} */
const opened = new WeakMap();

/** Every page record, in order. The files are read once for each opened book. @param {Book} book @returns {Promise<PageRecord[]>} */
export function readPages(book) {
  const records = opened.get(book) ?? readRecords(book);
  opened.set(book, records);
  return records;
}

/** @param {Book} book @returns {Promise<PageRecord[]>} */
async function readRecords(book) {
  const folder = book.at('pages');
  return Promise.all((await recordFiles(book)).map((name) => readJson(join(folder, name))));
}

/** @param {Book} book @param {Source} source */
const inputsOf = (book, source) => fingerprint([book.settings.source, wantedPages(book.settings), source.fingerprint]);

// ---------- text

/** Paragraphs are parted by empty lines. A line starting with "# " is a heading, and a last line that is only a number is the page's. @param {Source} source */
function blocksOfText(source) {
  /** @type {Map<string, Block[]>} */
  const blocks = new Map();
  for (const [scan, text] of source.text) {
    const paragraphs = text.replace(/\r\n?/g, '\n').replace(/\n[ \t]*([0-9೦-೯]{1,4})\s*$/, '\n\n$1').split(/\n\s*\n/);
    const page = paragraphs
      .map((p) => p.trim())
      .filter(Boolean)
      .map((p, i, all) => {
        if (p.startsWith('# ')) return { tag: 'section-title', text: p.slice(2) };
        return { tag: i === all.length - 1 && /^[0-9೦-೯]{1,4}$/.test(p) ? 'page-number' : 'paragraph', text: p };
      });
    blocks.set(/** @type {string} */ (source.ids.get(scan)), page);
  }
  return blocks;
}

// ---------- scan

/** @param {import('../run.js').Context} context @param {Book} book @param {Source} source @param {number[]} scans @returns {Promise<Map<string, Block[]>>} */
async function readScan(context, book, source, scans) {
  /** @type {Map<string, number>} */
  const scanOf = new Map([...source.ids].map(([scan, id]) => [id, scan]));
  const idOf = (/** @type {number} */ scan) => /** @type {string} */ (source.ids.get(scan));
  /** @type {Map<string, Block[]>} */
  const blocks = new Map();
  /** @param {Iterable<ReadPages>} results */
  const collect = (results) => {
    for (const { pages } of results) for (const [id, page] of Object.entries(pages)) blocks.set(id, page);
  };

  const results = await paidRun(context, {
    step: 'read',
    book,
    doing: `Read ${scans.length} scanned pages with Sarvam Vision`,
    async jobs(saved) {
      collect(saved.results.values());
      // Requests cut short are taken up again just as they were, so Sarvam returns the same job.
      const again = [...saved.unfinished]
        .map(([key, sent]) => ({ key, sent: /** @type {Sent} */ (sent) }))
        .filter(({ sent }) => sent.images.every((id) => scanOf.has(id)));
      const taken = new Set(again.flatMap(({ sent }) => sent.images));
      const left = scans.filter((scan) => !blocks.has(idOf(scan)) && !taken.has(idOf(scan)));
      const fresh = (await inRequests(source, left)).map((group) => {
        const once = randomUUID();
        return { key: `images-${group[0]}-${group.at(-1)}-${once.slice(0, 8)}`, sent: /** @type {Sent} */ ({ images: group.map(idOf), once }) };
      });
      if (blocks.size) context.print(`${scans.filter((scan) => blocks.has(idOf(scan))).length} pages were read before and cost nothing now.`);
      return [...again, ...fresh].map(({ key, sent }) => ({
        key,
        estimate: sent.job ? [] : [['vision-parse', { pages: sent.images.length }]],
        run: (tools) => readImages(context, tools, sent, source, sent.images.map((id) => /** @type {number} */ (scanOf.get(id)))),
      }));
    },
  });

  collect(results.values());
  const failed = scans.filter((scan) => !blocks.has(idOf(scan)));
  if (failed.length) {
    throw new Refusal(`Sarvam couldn't read images ${inWords(failed)}. Every other page is saved. Run this again to try only those, or add them to "skip" in the settings.`);
  }
  return blocks;
}

/**
 * @param {import('../run.js').Context} context
 * @param {Parameters<import('../paid.js').Job['run']>[0]} tools
 * @param {Sent} sent @param {Source} source @param {number[]} scans
 * @returns {Promise<ReadPages>}
 */
async function readImages({ clock }, { sarvam, notes }, sent, source, scans) {
  let { job } = sent;
  if (!job) {
    await notes.save(sent);
    const { bytes } = await source.asPdf(scans);
    try {
      job = await sarvam.startParse({ file: new Blob([bytes], { type: 'application/pdf' }), name: 'pages.pdf', pages: scans.length, once: sent.once });
    } catch (error) {
      // Refused outright: there is no job to come back to.
      if (error instanceof SarvamError && !error.retryable) await notes.drop();
      throw error;
    }
    await notes.save({ ...sent, job });
  }

  const what = `images ${inWords(scans)}`;
  try {
    let status = await sarvam.parseStatus(job);
    for (let polls = 0; status === 'pending' || status === 'running'; polls++) {
      if (polls === POLLS) throw new Refusal(`Sarvam is still reading ${what}. Run this again later to collect them; they are already paid for.`);
      await clock.wait(POLL);
      status = await sarvam.parseStatus(job);
    }
    if (status === 'failed' || status === 'rejected') {
      await notes.drop();
      throw new Refusal(`Sarvam's reading of ${what} ${status === 'failed' ? 'failed' : 'was rejected'}. Running this again sends them again, as a new request.`);
    }
    const parsed = await sarvam.parseResults(job);
    /** @type {ReadPages} */
    const read = { pages: {}, failed: [] };
    sent.images.forEach((id, i) => {
      const page = parsed.find((p) => p.page_num === i + 1);
      if (page?.status !== 'completed') return read.failed.push(id);
      read.pages[id] = [...(page.blocks ?? [])]
        .sort((a, b) => a.reading_order - b.reading_order)
        .map(({ layout_tag, text, bbox_norm }) => ({ tag: layout_tag, text: text ?? '', height: bbox_norm && bbox_norm[3] - bbox_norm[1] }));
    });
    return read;
  } catch (error) {
    if (!(error instanceof SarvamError) || error.status !== 404) throw error;
    await notes.drop();
    throw new Refusal(`Sarvam no longer has its reading of ${what}. Running this again sends them again, as a new request.`);
  }
}

// ---------- records

/** A page's record, inside the book's folder. @param {number} scan */
export const pageFile = (scan) => join('pages', fileOf(scan));
/** @param {number} scan */
const fileOf = (scan) => `${String(scan).padStart(4, '0')}.json`;

/** @param {Book} book */
async function recordFiles(book) {
  const names = existsSync(book.at('pages')) ? await readdir(book.at('pages')) : [];
  return names.filter((name) => /^\d+\.json$/.test(name)).sort((a, b) => parseInt(a) - parseInt(b));
}

/**
 * Writes the records, leaving the words of any page a person has edited since. Returns a fingerprint
 * of each page's words, by which the next run can tell.
 * @param {import('../run.js').Context} context @param {Book} book @param {PageRecord[]} records
 */
async function writeRecords({ print, flags }, book, records) {
  opened.delete(book);
  /** @type {Record<string, string>} */
  const before = (await book.record('read'))?.written ?? {};
  /** @type {Record<string, string>} */
  const written = {};
  const replaced = book.work('replaced', `pages-${new Date().toISOString().replace(/\D/g, '').slice(0, 14)}`);
  /** @type {number[]} */
  const edited = [];

  for (const record of records) {
    const file = fileOf(record.scan);
    const old = await readJson(book.at('pages', file));
    const isEdited = old && before[record.scan] && fingerprint(old.paragraphs) !== before[record.scan];
    if (isEdited && !flags.replace) {
      edited.push(record.scan);
      written[record.scan] = before[record.scan];
      await writeJson(book.at('pages', file), { ...record, runsOn: old.runsOn, paragraphs: old.paragraphs });
      continue;
    }
    if (isEdited) await writeJson(join(replaced, file), old);
    written[record.scan] = fingerprint(record.paragraphs);
    await writeJson(book.at('pages', file), record);
  }
  const keep = new Set(records.map((r) => fileOf(r.scan)));
  // Pages the settings no longer ask for. A person may have edited them, so they are not deleted.
  for (const file of (await recordFiles(book)).filter((name) => !keep.has(name))) {
    await mkdir(replaced, { recursive: true });
    await moveTo(book.at('pages', file), join(replaced, file));
  }
  if (edited.length) print(`Kept a person's words on images ${inWords(edited)}. Use --replace to write over them.`);
  return written;
}
