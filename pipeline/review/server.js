// The review page's server. It runs only on this laptop: it listens on 127.0.0.1 and is no part of the
// app that is deployed. Its screens are listed in `screens.js`.
//
// Any website open in the same browser can send requests to 127.0.0.1. So a request must name this
// server as its Host, which stops a site whose name was pointed here, and a save must also come from
// this page's own Origin as JSON. No other site can put the page in a frame to borrow a click.
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';
import * as v from 'valibot';
import { approvalsOf, printOf } from '../approvals.js';
import { bookNames, openBook } from '../books.js';
import { Refusal } from '../files.js';
import { screens as allScreens } from './screens.js';

/** @typedef {import('./screens.js').Screen} Screen */
/** @typedef {{ state: import('../approvals.js').ApprovalState, at: string | null, print: string, problems: string[] }} Approval */
/** @typedef {{ name: string, title: import('../../shared/published.js').Both, woman: import('../../shared/published.js').Both }} ShownBook */
/** What every screen gets. `book` is null on a screen about no book. @template [T=any] @typedef {{ screen: string, book: ShownBook, episode: number | null, data: T, approvals: Record<string, Approval> }} Shown */
/** `file` is sent from the disk in place of `body`. @typedef {{ status: number, type: string, body: string | Uint8Array, file?: string }} Reply */

/** Used when it is free, so that a page left open works again after a restart. */
const PORT = 4756;
const MOST = 1024 * 1024;

const HEADERS = {
  'Content-Security-Policy':
    "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
  'Cross-Origin-Resource-Policy': 'same-origin',
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
  'Cache-Control': 'no-store',
};

class WrongRequest extends Error {
  /** @param {number} status @param {string} message */
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

/** Serves the review page until the command is stopped. @param {import('../run.js').Context} context @param {string} [start] The screen to open, such as `choose/<book>`. */
export async function openReview({ root, print, stop, port }, start = '') {
  const review = await startReview({ root, port });
  print(`Open ${review.address}/#/${start}`);
  print('It runs only on this laptop, and saves as you go. Press Ctrl+C here when you have finished.');
  await new Promise((resolve) => (stop?.aborted ? resolve(null) : stop?.addEventListener('abort', resolve)));
  await review.close();
}

/** @param {{ root: string, port?: number, screens?: Screen[] }} options `port` 0 takes any free one. */
async function startReview({ root, port = PORT, screens = allScreens }) {
  /** Decisions are saved one at a time, since each reads a file, changes it and writes it back. @type {Promise<unknown>} */
  let saving = Promise.resolve();
  /** @type {Promise<Map<string, Reply>> | undefined} */
  let page;

  const server = createServer(async (request, response) => {
    /** @type {Reply} */
    let reply;
    try {
      reply = await answer(request);
    } catch (error) {
      const [status, message] = explain(error);
      if (status === 500) console.error(error);
      reply = json({ error: message }, status);
    }
    if (reply.file) return void (await sendFile(request, response, reply.file, reply.type));
    response.writeHead(reply.status, { ...HEADERS, 'Content-Type': reply.type });
    response.end(reply.body);
  });
  await listen(server, port);
  const own = `127.0.0.1:${/** @type {import('node:net').AddressInfo} */ (server.address()).port}`;

  /** @param {import('node:http').IncomingMessage} request @returns {Promise<Reply>} */
  async function answer(request) {
    if (request.headers.host !== own) throw new WrongRequest(403, `This page is only at http://${own}.`);
    const { pathname } = new URL(request.url ?? '/', `http://${own}`);
    const saves = request.method === 'POST';
    if (!saves && request.method !== 'GET') throw new WrongRequest(405, 'Only GET and POST are used here.');
    if (saves) {
      if (request.headers.origin !== `http://${own}`) throw new WrongRequest(403, 'Only the review page itself can save.');
      if (!/^application\/json(;|$)/.test(request.headers['content-type'] ?? '')) throw new WrongRequest(415, 'Send JSON.');
    }

    if (pathname.startsWith('/files/') && !saves) return fileFor(pathname.slice('/files/'.length).split('/').map(decode));
    if (!pathname.startsWith('/api/')) {
      const file = saves ? undefined : (await (page ??= buildPage())).get(pathname);
      if (!file) throw new WrongRequest(404, 'There is nothing here.');
      return file;
    }
    const [name, ...rest] = pathname.slice('/api/'.length).split('/').map(decode);
    if (name === 'books' && !rest.length && !saves) return json(await listBooks());

    const screen = screens.find((s) => s.name === name);
    const bookName = screen?.home ? null : rest.shift();
    if (!screen || (bookName !== null && !(await isBook(bookName)))) throw new WrongRequest(404, 'There is no such screen or book.');
    const episode = screen.episodes ? Number(rest.shift()) : null;
    if (episode !== null && !(Number.isInteger(episode) && episode > 0)) throw new WrongRequest(404, 'There is no such episode.');
    const [action, ...more] = rest;
    if (more.length || saves !== (action !== undefined)) throw new WrongRequest(404, 'There is nothing here.');
    if (!saves) return json(await show(screen, bookName, episode));

    const input = await jsonOf(request);
    const saved = saving.then(async () => {
      const book = await open(screen, bookName);
      if (action === 'approve') await approve(screen, book, episode, input);
      else {
        if (!Object.hasOwn(screen.actions, action)) throw new WrongRequest(404, `${screen.title} can't do "${action}".`);
        const { input: shape, run } = screen.actions[action];
        await run(book, v.parse(shape, input), episode);
      }
      return show(screen, bookName, episode);
    });
    saving = saved.catch(() => {});
    return json(await saved);
  }

  /** @param {string[]} path @returns {Promise<Reply>} */
  async function fileFor([name, ...rest]) {
    const screen = screens.find((s) => s.name === name);
    const bookName = screen?.home ? null : rest.shift();
    if (!screen?.file || (bookName !== null && !(await isBook(bookName)))) throw new WrongRequest(404, 'There is nothing here.');
    const episode = screen.episodes ? Number(rest.shift()) : null;
    const file = await screen.file(await open(screen, bookName), episode, rest.join('/'));
    const type = file && TYPES[extname(file).slice(1).toLowerCase()];
    if (!file || !type) throw new WrongRequest(404, 'There is nothing here.');
    return { status: 200, type, body: '', file };
  }

  /** @param {string | undefined} name */
  const isBook = async (name) => name !== undefined && (await bookNames(root)).includes(name);
  /** The book, or what stands in its place on a screen about no book. @param {Screen} screen @param {string | null | undefined} name */
  const open = async (screen, name) => (screen.home ? screen.home(root) : openBook(root, /** @type {string} */ (name)));

  const listBooks = async () =>
    Promise.all(
      (await bookNames(root)).map(async (name) => {
        const book = await openBook(root, name);
        /** @type {{ path: string, title: string }[]} */
        const links = [];
        for (const s of screens.filter((one) => !one.home)) {
          if (!s.episodes) links.push({ path: `${s.name}/${name}`, title: s.title });
          else for (const n of await s.episodes(book)) links.push({ path: `${s.name}/${name}/${n}`, title: `${s.title} ${n}` });
        }
        return { name, title: book.settings.title, links };
      }),
    );

  /** @param {Screen} screen @param {string | null | undefined} name @param {number | null} episode @returns {Promise<Shown>} */
  async function show(screen, name, episode) {
    const book = await open(screen, name);
    const { data, approvable } = await screen.show(book, episode);
    const approvals = await approvalsOf(book, episode);
    return {
      screen: screen.title,
      book: screen.home ? /** @type {any} */ (null) : { name: book.name, title: book.settings.title, woman: book.settings.woman },
      episode,
      data,
      approvals: Object.fromEntries(
        Object.entries(approvable).map(([what, { content, problems }]) => [
          what,
          { state: approvals.state(what, content), at: approvals.at(what), print: printOf(content), problems },
        ]),
      ),
    };
  }

  return {
    address: `http://${own}`,
    close: () =>
      new Promise((resolve) => {
        server.close(resolve);
        server.closeAllConnections();
      }),
  };
}

const Approve = v.strictObject({ what: v.string(), print: v.string() });

/** Approves what the person was shown, and nothing that has changed behind their back. @param {Screen} screen @param {import('../books.js').Book} book @param {number | null} episode @param {unknown} input */
async function approve(screen, book, episode, input) {
  const { what, print } = v.parse(Approve, input);
  const { approvable } = await screen.show(book, episode);
  if (!Object.hasOwn(approvable, what)) throw new WrongRequest(404, `There is no "${what}" to approve.`);
  const { content, problems, parts } = approvable[what];
  if (printOf(content) !== print) throw new Refusal('This has changed since the page showed it. Look at it again, then approve.');
  if (problems.length) throw new Refusal(`Not approved yet. ${problems.join(' ')}`);
  await (await approvalsOf(book, episode)).approve(what, content, parts);
}

/** @param {unknown} error @returns {[status: number, message: string]} */
function explain(error) {
  if (error instanceof WrongRequest) return [error.status, error.message];
  if (error instanceof Refusal) return [409, error.message];
  if (error instanceof v.ValiError) return [400, error.issues.map((issue) => `${v.getDotPath(issue) ?? 'input'}: ${issue.message}`).join('. ')];
  return [500, `Something went wrong here: ${error instanceof Error ? error.message : error}`];
}

/** @param {unknown} data @param {number} [status] @returns {Reply} */
const json = (data, status = 200) => ({ status, type: 'application/json; charset=utf-8', body: JSON.stringify(data) });

/** @param {string} part */
function decode(part) {
  try {
    return decodeURIComponent(part);
  } catch {
    throw new WrongRequest(400, 'That address is not valid.');
  }
}

/** @param {import('node:http').IncomingMessage} request */
async function jsonOf(request) {
  const parts = [];
  let size = 0;
  for await (const part of request) {
    size += part.length;
    if (size > MOST) throw new WrongRequest(413, 'That is too long to save.');
    parts.push(part);
  }
  try {
    return JSON.parse(Buffer.concat(parts).toString('utf8'));
  } catch {
    throw new WrongRequest(400, 'That is not JSON.');
  }
}

/** @param {import('node:http').Server} server @param {number} port @returns {Promise<void>} */
const listen = (server, port) =>
  new Promise((resolve, reject) => {
    server.once('error', (error) => {
      if (port && /** @type {NodeJS.ErrnoException} */ (error).code === 'EADDRINUSE') resolve(listen(server, 0));
      else reject(error);
    });
    server.listen(port, '127.0.0.1', resolve);
  });

/**
 * Sends a file, or the part of it that was asked for: a browser jumps within a recording that way. The
 * page may show it in a frame, as it does a PDF.
 * @param {import('node:http').IncomingMessage} request @param {import('node:http').ServerResponse} response @param {string} path @param {string} type
 */
async function sendFile(request, response, path, type) {
  const headers = { ...HEADERS, 'Content-Security-Policy': "frame-ancestors 'self'", 'Content-Type': type, 'Accept-Ranges': 'bytes' };
  const size = (await stat(path).catch(() => null))?.size;
  if (size === undefined) return void response.writeHead(404, HEADERS).end();
  const [, from = '', to = ''] = /^bytes=(\d*)-(\d*)$/.exec(request.headers.range ?? '') ?? [];
  if (!from && !to) response.writeHead(200, { ...headers, 'Content-Length': size });
  const start = from ? Number(from) : to ? Math.max(0, size - Number(to)) : 0;
  const end = from && to ? Math.min(Number(to), size - 1) : size - 1;
  if (start > end) return void response.writeHead(416, { ...headers, 'Content-Range': `bytes */${size}` }).end();
  if (from || to) response.writeHead(206, { ...headers, 'Content-Range': `bytes ${start}-${end}/${size}`, 'Content-Length': end - start + 1 });
  // The browser drops a request as soon as it has enough of a recording.
  await pipeline(createReadStream(path, { start, end }), response).catch(() => {});
}

const TYPES = /** @type {Record<string, string>} */ ({ html: 'text/html', js: 'text/javascript', css: 'text/css', woff2: 'font/woff2', woff: 'font/woff', svg: 'image/svg+xml', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', pdf: 'application/pdf', mp3: 'audio/mpeg', wav: 'audio/wav' });

/** Builds the page into memory, so nothing of it is ever written where the app is built. @returns {Promise<Map<string, Reply>>} */
async function buildPage() {
  const [{ build }, { default: preact }] = await Promise.all([import('vite'), import('@preact/preset-vite')]);
  const built = await build({
    configFile: false,
    root: fileURLToPath(new URL('page', import.meta.url)),
    plugins: [preact()],
    logLevel: 'warn',
    build: { write: false },
  });
  const { output } = /** @type {import('vite').Rolldown.RolldownOutput} */ (Array.isArray(built) ? built[0] : built);
  const files = new Map(
    output.map((file) => {
      const type = TYPES[file.fileName.split('.').at(-1) ?? ''] ?? 'application/octet-stream';
      return [`/${file.fileName}`, { status: 200, type: type.startsWith('text/') ? `${type}; charset=utf-8` : type, body: file.type === 'chunk' ? file.code : file.source }];
    }),
  );
  const index = files.get('/index.html');
  if (index) files.set('/', index);
  return files;
}
