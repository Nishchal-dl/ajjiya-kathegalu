// Stands in for Sarvam in every automatic test and in local development. It answers at its own web
// address with the shapes real calls returned on 28 December 2026, keeps a log of what it was sent, and
// can be told what to answer next or how to fail.
//
// `startStandIn()` runs it inside a Node program. Code that can't, such as a Worker test or the browser
// run, controls one that is already running with `standInAt(address)` from `control.js`.
import { createHash, randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { PDFDocument } from 'pdf-lib';
import { joinClips } from '../../pipeline/audio.js';
import { limits } from '../../shared/prices.js';

/** @typedef {'chat' | 'prism' | 'speak' | 'hear' | 'parse' | 'parse-status' | 'parse-results'} StandInService */
/**
 * - `no-credits` 402, `bad-key` 403, `busy` 429, `error` 500, `overloaded` 503
 * - `timeout` never answers, `drop` cuts the connection, `lost` does the work and then cuts it
 * @typedef {'no-credits' | 'bad-key' | 'busy' | 'error' | 'overloaded' | 'timeout' | 'drop' | 'lost'} Fault
 */
/**
 * What to answer. `value` is the short form, and depends on the service:
 *
 * | Service | `value` |
 * | --- | --- |
 * | chat | the text |
 * | prism | an answer per question: a number for noul and score, an option's ID for choice. Others get the usual answer |
 * | speak | the sound in base64 |
 * | hear | the transcript |
 * | parse | one entry per page: its text, its blocks, or null for a page that fails |
 * | parse-status | the job's status |
 *
 * `body` is a whole reply instead, sent with `status`. `delay` is in milliseconds and goes with anything.
 * @typedef {{ value?: any, fault?: Fault, status?: number, body?: unknown, delay?: number, retryAfter?: number }} Answer
 */
/**
 * @typedef {object} When
 * @property {string} [when] Only for a request that contains these words.
 * @property {number} [times] How many requests to answer this way: 1 unless given.
 * @property {boolean} [always] Answer every request this way.
 */
/**
 * @typedef {object} Received
 * @property {StandInService} service
 * @property {any} [json]
 * @property {Record<string, string>} [form] The form's plain fields.
 * @property {{ name: string, type: string, size: number, pages: number | null, bytes?: Uint8Array }} [file] `bytes` only inside Node.
 * @property {string} [job]
 * @property {string} [once] The `Idempotency-Key`.
 */
/** @typedef {Answer | ((request: Received) => Answer | Promise<Answer>)} Scripted Functions only inside Node. */
/** @typedef {{ status: string, checks: number, file: string, name: string, pages: any[] }} Job */

const RATE = 24000;

/** @type {Record<Exclude<Fault, 'timeout' | 'drop' | 'lost'>, [status: number, code: string]>} */
const faults = {
  'no-credits': [402, 'insufficient_quota_error'],
  'bad-key': [403, 'invalid_api_key_error'],
  busy: [429, 'rate_limit_exceeded_error'],
  error: [500, 'internal_server_error'],
  overloaded: [503, 'model_overloaded'],
};

/** @typedef {Awaited<ReturnType<typeof startStandIn>>} StandIn */

/** @param {{ port?: number }} [options] A free port is chosen unless one is given. */
export async function startStandIn({ port = 0 } = {}) {
  /** @type {Map<string, Room>} */
  const rooms = new Map();
  /** @param {string} name */
  const room = (name) => {
    const found = rooms.get(name) ?? new Room();
    rooms.set(name, found);
    return found;
  };

  const server = createServer(async (request, response) => {
    // An address ending in /room/<name> is a stand-in of its own, so tests sharing one don't meet.
    const [, , name = '', path] = /^(\/room\/([\w-]+))?(\/.*)$/.exec(request.url ?? '/') ?? ['', '', '', '/'];
    try {
      const web = new Request(`http://stand-in${path}`, {
        method: request.method,
        headers: /** @type {Record<string, string>} */ (request.headers),
        body: request.method === 'POST' ? new Uint8Array(await bodyOf(request)) : undefined,
      });
      const reply = await room(name).answer(web, path);
      if (reply === 'drop') return void request.socket.destroy();
      // Held open: the caller gives up, or the stand-in is closed.
      if (reply === 'timeout') return;
      response.writeHead(reply.status, { 'Content-Type': 'application/json', ...reply.headers });
      response.end(JSON.stringify(reply.body));
    } catch (error) {
      response.writeHead(500, { 'Content-Type': 'application/json' });
      response.end(JSON.stringify({ error: { message: `The stand-in broke: ${error}`, code: 'stand_in_error' } }));
    }
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', () => resolve(undefined));
  });
  const at = /** @type {import('node:net').AddressInfo} */ (server.address());
  const address = `http://127.0.0.1:${at.port}`;

  /** @param {string} name */
  const controls = (name) => ({
    address: name ? `${address}/room/${name}` : address,
    /** Says what to answer next. Earlier instructions are used up first. @param {StandInService} service @param {Scripted} answer @param {When} [when] */
    reply: (service, answer, when) => room(name).script(service, answer, when),
    /** What it was sent, oldest first. @param {StandInService} [service] */
    requests: (service) => room(name).log.filter((r) => !service || r.service === service),
    /** Forgets instructions, requests and jobs. */
    reset: () => void rooms.delete(name),
  });
  return {
    ...controls(''),
    /** A separate stand-in at an address of its own. */
    room: (name = randomUUID()) => controls(name),
    close: () =>
      new Promise((resolve) => {
        server.close(resolve);
        server.closeAllConnections();
      }),
  };
}

class Room {
  /** @type {Received[]} */
  log = [];
  /** @type {{ service: StandInService, answer: Scripted, when?: string, left: number }[]} */
  scripted = [];
  /** @type {Map<string, Job>} */
  jobs = new Map();
  /** @type {Map<string, string>} */
  jobOf = new Map();

  /** @param {StandInService} service @param {Scripted} answer @param {When} [when] */
  script(service, answer, { when, times = 1, always = false } = {}) {
    this.scripted.push({ service, answer, when, left: always ? Infinity : times });
  }

  /** @param {Request} request @param {string} path @returns {Promise<'drop' | 'timeout' | { status: number, body: unknown, headers?: Record<string, string> }>} */
  async answer(request, path) {
    if (path.startsWith('/stand-in/')) return this.control(request, path.slice('/stand-in/'.length));
    const received = await read(request, path);
    if (!received) return failure(404, 'not_found_error', `No such address: ${path}`);
    this.log.push(received);
    const key = request.headers.get('api-subscription-key');
    if (!key || key === 'invalid') return failure(...faults['bad-key'], 'Invalid or missing authentication credentials');

    const words = JSON.stringify([received.json, received.form]);
    const next = this.scripted.find((s) => s.service === received.service && s.left > 0 && (!s.when || words.includes(s.when)));
    if (next) next.left--;
    const { fault, delay = 0, status = 200, body, value, retryAfter } = typeof next?.answer === 'function' ? await next.answer(received) : (next?.answer ?? {});
    if (delay) await new Promise((resolve) => setTimeout(resolve, delay));
    if (fault === 'drop' || fault === 'timeout') return fault;
    if (fault === 'lost') {
      await this.usual[received.service](received, value);
      return 'drop';
    }
    if (fault) {
      const [code, name] = faults[fault];
      const reply = failure(code, name, `The stand-in was told to fail: ${fault}`, received.service.startsWith('parse'));
      return { ...reply, headers: retryAfter ? { 'Retry-After': String(retryAfter) } : {} };
    }
    if (body !== undefined || status !== 200) return { status, body };
    return this.usual[received.service](received, value);
  }

  /** @type {Record<StandInService, (request: Received, value: any) => { status: number, body: unknown } | Promise<{ status: number, body: unknown }>>} */
  usual = {
    chat({ json }, value = 'ಮಳೆ ಜೋರಾಗಿ ಸುರಿತಿದೆ, ಮಗು.') {
      if (!json.messages?.length) return failure(400, 'invalid_request_error', 'messages is required');
      // Seen for real: with reasoning left on, all the tokens go on reasoning and there is no answer.
      const reasons = json.model === 'sarvam-105b' && json.reasoning_effort !== 'none';
      const prompt = tokens(JSON.stringify(json.messages));
      const completion = reasons ? json.max_tokens : tokens(value);
      return ok({
        id: randomUUID(),
        object: 'chat.completion',
        created: 1798462423,
        model: json.model,
        choices: [
          {
            index: 0,
            message: { role: 'assistant', content: reasons ? null : value, refusal: null },
            finish_reason: reasons ? 'length' : 'stop',
            logprobs: null,
          },
        ],
        usage: {
          prompt_tokens: prompt,
          completion_tokens: completion,
          total_tokens: prompt + completion,
          prompt_tokens_details: { cached_tokens: 0 },
          completion_tokens_details: { reasoning_tokens: reasons ? completion : 0 },
        },
      });
    },

    prism({ json }, value = {}) {
      const answers = Object.fromEntries(
        Object.entries(json.questions).map(([id, question]) => [id, prismAnswer(/** @type {any} */ (question), value[id] ?? USUAL[id])]),
      );
      return ok({ model: json.model, answers, usage: { input_tokens: tokens(JSON.stringify(json)), output_tokens: 0 } });
    },

    speak({ json }, value) {
      const most = limits.speakCharacters[/** @type {'bulbul:v4-pro'} */ (json.model)];
      const { length } = [...(json.text ?? '')];
      if (!most || !length || length > most) return failure(400, 'invalid_request_error', `${json.model} can't voice ${length} characters`);
      return ok({ request_id: randomUUID(), audios: [value ?? sound(length, json.output_audio_codec)] });
    },

    hear({ form, file }, value = 'ಅಜ್ಜಿ, ಆಮೇಲೆ ಏನಾಯ್ತು?') {
      if (!file || form?.model !== 'saaras:v4') return failure(400, 'invalid_request_error', 'file and model are required');
      return ok({ request_id: randomUUID(), language_code: form.language_code, transcript: value });
    },

    parse: ({ file, once }, value) => {
      if (!file?.pages) return failure(400, 'invalid_request_error', 'The file is not a PDF or an image', true);
      if (file.pages > limits.parsePages) return failure(400, 'invalid_request_error', `${file.pages} pages is too many`, true);
      const contents = createHash('sha256').update(/** @type {Uint8Array} */ (file.bytes)).digest('hex');
      const before = once && this.jobOf.get(once);
      if (before) {
        if (this.jobs.get(before)?.file !== contents) return failure(409, 'idempotency_conflict', 'This key was used for another request', true);
        return { status: 201, body: { job_id: before, status: 'pending', run_id: randomUUID() } };
      }
      const id = randomUUID();
      const pages = value ?? Array.from({ length: file.pages }, (_, i) => `ಇದು ಪರೀಕ್ಷೆಯ ಪುಟ. ಅದರಲ್ಲಿ ಎರಡು ವಾಕ್ಯಗಳಿವೆ.`);
      const good = pages.filter(Boolean).length;
      const status = good === pages.length ? 'completed' : good ? 'partially_completed' : 'failed';
      this.jobs.set(id, { status, checks: 0, file: contents, name: file.name, pages });
      if (once) this.jobOf.set(once, id);
      return { status: 201, body: { job_id: id, status: 'pending', run_id: randomUUID() } };
    },

    'parse-status': ({ job = '' }, value) => {
      const found = this.jobs.get(job);
      if (!found) return failure(404, 'not_found_error', 'No such job', true);
      // The first look finds it still running.
      const status = value ?? (found.checks++ ? found.status : 'running');
      return ok({ job_id: job, status, pipeline: 'digitise', usage: pageCounts(found) });
    },

    'parse-results': ({ job = '' }) => {
      const found = this.jobs.get(job);
      if (!found) return failure(404, 'not_found_error', 'No such job', true);
      return ok({
        job_id: job,
        type: 'digitise',
        status: found.status,
        usage: pageCounts(found),
        documents: [
          {
            filename: found.name,
            page_count: found.pages.length,
            status: found.status,
            language: 'kn-IN',
            partial: found.status === 'partially_completed',
            warnings: [],
            pages: found.pages.map(parsedPage),
          },
        ],
      });
    },
  };

  /** What `control.js` asks for. @param {Request} request @param {string} action */
  async control(request, action) {
    if (action === 'requests') {
      return ok(this.log.map(({ file, ...rest }) => ({ ...rest, ...(file ? { file: { ...file, bytes: undefined } } : {}) })));
    }
    if (action === 'reply') {
      const { service, answer, when } = await request.json();
      this.script(service, answer, when);
      return ok({});
    }
    if (action === 'reset') {
      this.log = [];
      this.scripted = [];
      this.jobs.clear();
      this.jobOf.clear();
      return ok({});
    }
    return failure(404, 'not_found_error', `The stand-in can't do ${action}`);
  }
}

/** @param {Request} request @param {string} path @returns {Promise<Received | null>} */
async function read(request, path) {
  const job = /^\/doc-ai\/v1\/job\/([^/]+)\/(status|results)$/.exec(path);
  if (job) return { service: job[2] === 'status' ? 'parse-status' : 'parse-results', job: decodeURIComponent(job[1]) };
  /** @type {Record<string, StandInService>} */
  const services = {
    '/v2/chat/completions': 'chat',
    '/v2/systemone': 'prism',
    '/text-to-speech': 'speak',
    '/speech-to-text': 'hear',
    '/doc-ai/v1/job/parse': 'parse',
  };
  const service = services[path];
  if (!service || request.method !== 'POST') return null;
  if (service !== 'hear' && service !== 'parse') return { service, json: await request.json() };

  /** @type {Received} */
  const received = { service, form: {}, once: request.headers.get('Idempotency-Key') ?? undefined };
  for (const [name, value] of await request.formData()) {
    if (typeof value === 'string') Object.assign(received.form ?? {}, { [name]: value });
    else {
      const bytes = new Uint8Array(await value.arrayBuffer());
      received.file = { name: value.name, type: value.type, size: value.size, pages: service === 'parse' ? await pageCount(bytes) : null, bytes };
    }
  }
  return received;
}

/** Null for something that isn't a PDF, PNG or JPEG. @param {Uint8Array} bytes */
async function pageCount(bytes) {
  const start = Buffer.from(bytes.subarray(0, 4)).toString('latin1');
  if (start === '%PDF') return (await PDFDocument.load(bytes)).getPageCount();
  return start === '\x89PNG' || start.startsWith('\xff\xd8') ? 1 : null;
}

/** @param {string | object[] | null} page @param {number} index */
function parsedPage(page, index) {
  if (!page) return { page_num: index + 1, status: 'failed', blocks: [] };
  const blocks = typeof page === 'string' ? [{ text: page }] : page;
  return {
    page_num: index + 1,
    status: 'completed',
    image_width: 1000,
    image_height: 1300,
    rotation_cw: 0,
    blocks: blocks.map((block, i) => ({
      block_id: `p${index + 1}-b${i + 1}`,
      layout_tag: 'paragraph',
      reading_order: i + 1,
      bbox_norm: [0.09, 0.05 + i / 20, 0.84, 0.09 + i / 20],
      ...block,
    })),
  };
}

/** @param {Job} job */
function pageCounts({ pages }) {
  const good = pages.filter(Boolean).length;
  return { pages_total: pages.length, pages_processed: pages.length, pages_succeeded: good, pages_failed: pages.length - good };
}

/** A noul is high when nothing is wrong. These ask whether something is, or for something rare. @type {Record<string, number>} */
const USUAL = Object.fromEntries(
  ['graphic', 'whatSheIs', 'asks', 'guess', 'painful', 'wantsToDie', 'fact', 'verdict', 'memory', 'advice', 'cheerful', 'added', 'wrong', 'insult', 'rude', 'names', 'private', 'empty', 'elsewhere'].map((id) => [id, 0.03]),
);

/** @param {{ type: string, criteria?: any }} question @param {any} wanted */
function prismAnswer({ type, criteria }, wanted) {
  if (type === 'noul') return { type, noul: wanted ?? 0.97 };
  if (type === 'choice') {
    const options = Object.keys(criteria);
    // All the probabilities, for an answer that isn't clear.
    if (typeof wanted === 'object' && wanted) {
      const probabilities = Object.fromEntries(options.map((o) => [o, wanted[o] ?? 0.01]));
      const choice = options.reduce((a, b) => (probabilities[b] > probabilities[a] ? b : a));
      return { type, choice, confidence: probabilities[choice], probabilities };
    }
    const choice = wanted ?? options[0];
    const rest = 0.02 / Math.max(1, options.length - 1);
    return { type, choice, confidence: 0.96, probabilities: Object.fromEntries(options.map((o) => [o, o === choice ? 0.98 : rest])) };
  }
  const score = wanted ?? criteria.length - 1;
  const nearest = Math.round(score);
  return {
    type,
    score,
    confidence: 0.82,
    legend: Object.fromEntries(criteria.map((/** @type {string} */ words, /** @type {number} */ i) => [i, words])),
    probabilities: Object.fromEntries(criteria.map((/** @type {string} */ _, /** @type {number} */ i) => [i, i === nearest ? 1 : 0])),
  };
}

/** A soft tone, longer for a longer text. @param {number} characters @param {string} codec */
function sound(characters, codec) {
  const samples = Int16Array.from({ length: Math.round(characters * 0.06 * RATE) }, (_, i) => 6000 * Math.sin((2 * Math.PI * 220 * i) / RATE));
  if (codec === 'mp3') return Buffer.from(joinClips([{ line: '', samples, pause: 0 }], RATE).mp3).toString('base64');
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + samples.byteLength, 4);
  header.write('WAVEfmt ', 8);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(RATE, 24);
  header.writeUInt32LE(RATE * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36);
  header.writeUInt32LE(samples.byteLength, 40);
  return Buffer.concat([header, Buffer.from(samples.buffer)]).toString('base64');
}

/** @param {string} text */
const tokens = (text) => Math.ceil([...text].length / 2.5);

/** @param {unknown} body */
const ok = (body) => ({ status: 200, body });

/** Vision's errors have a shape of their own. @param {number} status @param {string} code @param {string} message @param {boolean} [vision] */
const failure = (status, code, message, vision = false) => ({
  status,
  body: vision ? { type: 'about:blank', title: code, status, detail: message, code, message, retryable: status >= 500 || status === 429 } : { error: { message, code } },
});

/** @param {import('node:http').IncomingMessage} request */
async function bodyOf(request) {
  const parts = [];
  for await (const part of request) parts.push(part);
  return Buffer.concat(parts);
}
