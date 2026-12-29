// Runs pipeline commands on invented books in a temporary folder, with the stand-in as Sarvam. Nothing
// here belongs to one test runner: `workshop.js` is the same for Vitest, and tidies up by itself.
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { deflateSync, crc32 } from 'node:zlib';
import { PDFDocument } from 'pdf-lib';
import { runPipeline } from '../../pipeline/run.js';
import { startStandIn } from '../stand-in/index.js';

/** @typedef {Awaited<ReturnType<typeof openWorkshop>>} Workshop */
/** @typedef {Partial<Parameters<typeof runPipeline>[1]>} Given */

/** Folders that several tests of a file begin with, held in memory. @type {Map<string, Promise<[path: string, bytes: Uint8Array][]>>} */
export const starts = new Map();

/** A page's width gives its image number away, so a page that is sent or matched wrongly shows. */
const WIDTH = 400;

export async function openWorkshop() {
  const root = await mkdtemp(join(tmpdir(), 'ajji-pipeline-'));
  const sarvam = await startStandIn();
  /** Moves on by itself whenever something waits. */
  const clock = {
    time: Date.parse('2026-12-29T10:00:00Z'),
    waits: /** @type {number[]} */ ([]),
    now: () => clock.time,
    /** @param {number} ms */
    async wait(ms) {
      clock.waits.push(ms);
      clock.time += ms;
    },
  };
  const env = { SARVAM_ADDRESS: sarvam.address, SARVAM_API_KEY: 'test-key' };

  const shop = {
    root,
    sarvam,
    clock,
    env,
    async close() {
      await sarvam.close();
      // Windows holds on to files for a moment after a program that used them has ended.
      await rm(root, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 });
    },
    /** @param {string[]} path */
    path: (...path) => join(root, ...path),
    /**
     * Runs a command to its end.
     * @param {string} command @param {{ answers?: string[] } & Given} [given]
     */
    async run(command, { answers = [], ...given } = {}) {
      /** @type {string[]} */
      const lines = [];
      /** @type {string[]} */
      const asked = [];
      const code = await runPipeline(command.split(' '), {
        root,
        env,
        clock,
        print: (line) => void lines.push(line),
        ask: async (question) => {
          asked.push(question);
          return answers.shift() ?? '';
        },
        ...given,
      });
      return { code, said: lines.join('\n'), asked };
    },
    /**
     * Makes the folder with `make`, or copies what it made for an earlier test of this file. Whatever
     * the test wants of the stand-in or the review page it must set up itself, after this.
     * @param {string} name @param {() => Promise<unknown>} make
     */
    async startFrom(name, make) {
      const start = starts.get(name);
      if (!start) {
        await make();
        const all = Promise.all((await shop.files('.')).map(async (path) => /** @type {[string, Uint8Array]} */ ([path, await readFile(join(root, path))])));
        starts.set(name, all);
        await all;
        return;
      }
      const files = await start;
      for (const folder of new Set(files.map(([path]) => dirname(path)))) await mkdir(join(root, folder), { recursive: true });
      await Promise.all(files.map(([path, bytes]) => writeFile(join(root, path), bytes)));
    },
    /** @param {string} path @param {unknown} data */
    async put(path, data) {
      const full = join(root, path);
      await mkdir(dirname(full), { recursive: true });
      await writeFile(full, typeof data === 'string' || data instanceof Uint8Array ? data : JSON.stringify(data));
    },
    /** @param {string} path */
    json: async (path) => JSON.parse(await readFile(join(root, path), 'utf8')),
    /** @param {string} path */
    text: (path) => readFile(join(root, path), 'utf8'),
    /** Every page record of a book, in order. @param {string} folder */
    async pages(folder) {
      const names = (await readdir(join(root, folder))).sort();
      return Promise.all(names.map((name) => shop.json(`${folder}/${name}`)));
    },
    /** Every file under a folder. @param {string} folder @returns {Promise<string[]>} */
    async files(folder) {
      if (!existsSync(join(root, folder))) return [];
      const found = await readdir(join(root, folder), { recursive: true, withFileTypes: true });
      return found.filter((f) => f.isFile()).map((f) => join(f.parentPath, f.name).slice(root.length + 1).replaceAll('\\', '/')).sort();
    },
    /** @returns {Promise<any[]>} */
    async spending() {
      const text = existsSync(join(root, 'books/spending.jsonl')) ? await readFile(join(root, 'books/spending.jsonl'), 'utf8') : '';
      return text.split('\n').filter(Boolean).map((line) => JSON.parse(line));
    },
    /** Says what the stand-in sees on each image, however the pages are grouped. @param {(scan: number) => any} page */
    print(page) {
      sarvam.reply(
        'parse',
        async ({ file }) => ({ value: (await PDFDocument.load(/** @type {Uint8Array} */ (file?.bytes))).getPages().map((p) => page(p.getWidth() - WIDTH)) }),
        { always: true },
      );
    },
    /** The image numbers in each request Vision was sent. */
    sent: () =>
      Promise.all(
        sarvam.requests('parse').map(async ({ file }) => (await PDFDocument.load(/** @type {Uint8Array} */ (file?.bytes))).getPages().map((p) => p.getWidth() - WIDTH)),
      ),
  };
  return shop;
}

/** The review page, opened by a command. @param {Workshop} shop @param {string} command @param {string} screen Such as `choose/<book>`. */
export async function openReviewPage(shop, command, screen) {
  const stop = new AbortController();
  /** @type {(address: string) => void} */
  let opened;
  const address = new Promise((resolve) => (opened = resolve));
  const ended = shop.run(command, { stop: stop.signal, port: 0, print: (line) => /http:\S+?(?=\/#)/.exec(line)?.[0] && opened(/** @type {any} */ (/http:\S+?(?=\/#)/.exec(line))[0]) });
  const at = /** @type {string} */ (await Promise.race([address, ended.then(({ code }) => Promise.reject(new Error(`It ended with ${code}`)))]));
  return {
    address: at,
    async close() {
      stop.abort();
      await ended;
    },
    /** @param {string} [path] */
    async look(path = screen) {
      const response = await fetch(`${at}/api/${path}`);
      return { status: response.status, ...(await response.json()) };
    },
    /** @param {string} action @param {unknown} input @param {Record<string, string>} [headers] */
    async save(action, input, headers = {}) {
      const response = await fetch(`${at}/api/${screen}/${action}`, {
        method: 'POST',
        headers: { Origin: at, 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify(input),
      });
      return { status: response.status, ...(await response.json()) };
    },
  };
}
/** @typedef {Awaited<ReturnType<typeof openReviewPage>>} ReviewPage */

/** @param {number} count @param {(scan: number) => Uint8Array} [picture] The JPEG that fills a page, as in a real scan. */
export async function scanPdf(count, picture) {
  const pdf = await PDFDocument.create();
  for (let n = 1; n <= count; n++) {
    const page = pdf.addPage([WIDTH + n, 600]);
    if (picture) page.drawImage(await pdf.embedJpg(picture(n)), { width: WIDTH + n, height: 600 });
  }
  return pdf.save();
}

/** A grey PNG, as wide as its image number says. @param {number} scan */
export function scanImage(scan) {
  const width = WIDTH + scan;
  const size = Buffer.alloc(13);
  size.writeUInt32BE(width, 0);
  size.writeUInt32BE(2, 4);
  size[8] = 8;
  /** @param {string} type @param {Buffer} data */
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    const ends = Buffer.alloc(8);
    ends.writeUInt32BE(data.length, 0);
    ends.writeUInt32BE(crc32(body), 4);
    return Buffer.concat([ends.subarray(0, 4), body, ends.subarray(4)]);
  };
  const rows = deflateSync(Buffer.alloc((width + 1) * 2));
  return Buffer.concat([Buffer.from('\x89PNG\r\n\x1a\n', 'latin1'), chunk('IHDR', size), chunk('IDAT', rows), chunk('IEND', Buffer.alloc(0))]);
}

const RATE = 24000;
/** A WAV clip in base64: silence, a tone, silence. @param {{ before?: number, sound?: number, after?: number, loud?: number }} [of] */
export function clip({ before = 0.5, sound = 0.6, after = 0.7, loud = 6000 } = {}) {
  const samples = Int16Array.from({ length: Math.round((before + sound + after) * RATE) }, (_, i) => {
    const at = i / RATE - before;
    return at >= 0 && at < sound ? loud * Math.sin(2 * Math.PI * 300 * at + 1) : 0;
  });
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + samples.byteLength, 4);
  header.write('WAVEfmt ', 8);
  header.writeUInt32LE(16, 16);
  for (const [at, n] of [[20, 1], [22, 1], [32, 2], [34, 16]]) header.writeUInt16LE(n, at);
  header.writeUInt32LE(RATE, 24);
  header.writeUInt32LE(RATE * 2, 28);
  header.write('data', 36);
  header.writeUInt32LE(samples.byteLength, 40);
  return Buffer.concat([header, Buffer.from(samples.buffer)]).toString('base64');
}
