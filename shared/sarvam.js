// The one way this project calls Sarvam, on the laptop and in the Worker. It paces and retries requests,
// gives every failure a kind, and tells a `meter` about each request that can cost money.
import { cost, limits, services } from './prices.js';

/** @typedef {import('./prices.js').Service} Service */
/** @typedef {import('./prices.js').Usage} Usage */
/** @typedef {{ now(): number, wait(ms: number, signal?: AbortSignal): Promise<void> }} Clock */

export const SARVAM_ADDRESS = 'https://api.sarvam.ai';

/**
 * - `no-credits`: status 402, the only failure that means the credits are used up
 * - `bad-key`, `busy` (429), `refused` (any other 4xx), `service` (5xx or an unreadable reply)
 * - `timeout`, `network`, `cancelled` (by the caller's signal)
 * - `unusable`: the request worked and was charged, but gave no whole answer
 * @typedef {'no-credits' | 'bad-key' | 'busy' | 'refused' | 'service' | 'timeout' | 'network' | 'cancelled' | 'unusable'} FailureKind
 */

/** The message is safe to log: it never holds what was sent. `detail` holds Sarvam's own words, which might. */
export class SarvamError extends Error {
  /** @param {FailureKind} kind @param {Service} service @param {{ status?: number, code?: string, detail?: string, retryAfter?: number, cause?: unknown }} [more] */
  constructor(kind, service, { status, code, detail, retryAfter = 0, cause } = {}) {
    super(`${service}: ${kind}${status ? ` (${[status, code].filter(Boolean).join(' ')})` : ''}`, { cause });
    this.name = 'SarvamError';
    this.kind = kind;
    this.service = service;
    this.status = status;
    this.code = code;
    this.detail = detail;
    this.retryAfter = retryAfter;
  }
  get retryable() {
    return ['busy', 'service', 'timeout', 'network'].includes(this.kind);
  }
}

/**
 * One request that can cost money. Each retry is its own request.
 * @typedef {object} PaidRequest
 * @property {Service} service
 * @property {Usage} usage The most it can use.
 * @property {number} rupees The most it can cost.
 * @property {string} [once] Requests with the same value are charged only once between them.
 */
/**
 * @typedef {object} PaidResult
 * @property {Service} service
 * @property {'ok' | FailureKind} result
 * @property {number} [status]
 * @property {number} ms
 * @property {'yes' | 'no' | 'maybe'} charged `maybe` when it failed in a way that may still be charged.
 * @property {Usage} usage
 * @property {number} rupees Its cost, or the most it can have cost when `charged` is `maybe`.
 * @property {unknown} ticket What `before` returned for this request.
 */
/**
 * @typedef {object} Meter
 * @property {(request: PaidRequest) => unknown} [before] May throw to stop the request.
 * @property {(result: PaidResult) => unknown} [after]
 */

/** @type {Clock} */
export const realClock = {
  now: () => Date.now(),
  wait: (ms, signal) =>
    new Promise((resolve, reject) => {
      if (signal?.aborted) return reject(signal.reason);
      const stop = () => {
        clearTimeout(timer);
        reject(signal?.reason);
      };
      const timer = setTimeout(() => {
        signal?.removeEventListener('abort', stop);
        resolve();
      }, ms);
      signal?.addEventListener('abort', stop, { once: true });
    }),
};

const TIMEOUTS = { chat: 120_000, prism: 65_000, speech: 60_000, hearing: 45_000, parse: 180_000, jobs: 30_000 };

/** @typedef {ReturnType<typeof createSarvam>} Sarvam */

/**
 * @param {object} options
 * @param {string} options.key
 * @param {string} [options.address] Where Sarvam is. Tests and local development point it at the stand-in.
 * @param {(url: string, init: RequestInit) => Promise<Response>} [options.fetch]
 * @param {Clock} [options.clock]
 * @param {Meter} [options.meter]
 * @param {number[]} [options.retryWaits] Milliseconds before each retry, so its length is the number of retries.
 * @param {Partial<typeof TIMEOUTS>} [options.timeouts]
 */
export function createSarvam({
  key,
  address = SARVAM_ADDRESS,
  fetch = (url, init) => globalThis.fetch(url, init),
  clock = realClock,
  meter = {},
  retryWaits = [2_000, 6_000, 18_000],
  timeouts: changed = {},
}) {
  const timeouts = { ...TIMEOUTS, ...changed };
  const pace = pacer(clock);

  /**
   * @template T
   * @param {object} request
   * @param {Service} request.service
   * @param {string} request.path
   * @param {unknown} [request.json]
   * @param {FormData} [request.form]
   * @param {Usage} [request.most] The most it can use. Left out for a request that is free.
   * @param {string} [request.once] Sent as Sarvam's `Idempotency-Key`: a repeat returns the first result.
   * @param {number} request.timeout
   * @param {AbortSignal} [request.signal]
   * @param {(reply: any) => { value: T, usage?: Usage }} request.read
   * @returns {Promise<T>}
   */
  async function send({ service, path, json, form, most, once, timeout, signal, read }) {
    /** @type {RequestInit} */
    const init = {
      method: json || form ? 'POST' : 'GET',
      headers: {
        'api-subscription-key': key,
        ...(json ? { 'Content-Type': 'application/json' } : {}),
        ...(once ? { 'Idempotency-Key': once } : {}),
      },
      body: json ? JSON.stringify(json) : form,
    };

    /** @returns {Promise<{ value: T, usage?: Usage } | { error: SarvamError, usage?: Usage }>} */
    async function attempt() {
      const late = AbortSignal.timeout(timeout);
      try {
        const response = await fetch(address.replace(/\/$/, '') + path, { ...init, signal: signal ? AbortSignal.any([signal, late]) : late });
        const text = await response.text();
        if (!response.ok) return { error: failure(service, response, text) };
        const reply = parsed(text);
        if (!reply) return { error: new SarvamError('service', service, { status: response.status, detail: 'The reply was not JSON.' }) };
        try {
          return read(reply);
        } catch (cause) {
          if (cause instanceof Unusable) {
            return { error: new SarvamError('unusable', service, { status: response.status, detail: cause.message }), usage: cause.usage };
          }
          return { error: new SarvamError('service', service, { status: response.status, detail: 'The reply had an unexpected shape.', cause }) };
        }
      } catch (cause) {
        const kind = signal?.aborted ? 'cancelled' : late.aborted ? 'timeout' : 'network';
        return { error: new SarvamError(kind, service, { cause }) };
      }
    }

    for (let tries = 0; ; tries++) {
      await pace(service, signal);
      if (signal?.aborted) throw new SarvamError('cancelled', service, { cause: signal.reason });
      const highest = most ? cost(service, most) : 0;
      const ticket = most && (await meter.before?.({ service, usage: most, rupees: highest, once }));
      const started = clock.now();
      const outcome = await attempt();
      const error = 'error' in outcome ? outcome.error : null;
      if (most) {
        const charged = error ? chargedFor(error) : 'yes';
        const usage = charged === 'no' ? {} : (outcome.usage ?? most);
        await meter.after?.({
          service,
          result: error?.kind ?? 'ok',
          status: error ? error.status : 200,
          ms: clock.now() - started,
          charged,
          usage,
          rupees: cost(service, usage),
          ticket,
        });
      }
      if (!('error' in outcome)) return outcome.value;
      if (!outcome.error.retryable || tries >= retryWaits.length) throw outcome.error;
      await clock.wait(Math.max(retryWaits[tries], Math.min(outcome.error.retryAfter, 60_000)), signal).catch((cause) => {
        throw new SarvamError('cancelled', service, { cause });
      });
    }
  }

  return {
    /**
     * Writes text. Reasoning is off: with it on, a reply can be all reasoning and no answer.
     * @param {object} ask
     * @param {'sarvam-105b' | 'sarvam-105b-conversations'} [ask.model]
     * @param {{ role: 'system' | 'user' | 'assistant', content: string }[]} ask.messages
     * @param {number} ask.maxTokens Also what the estimate counts on, so keep it close.
     * @param {number} [ask.temperature]
     * @param {AbortSignal} [ask.signal]
     * @returns {Promise<string>}
     */
    chat: ({ model = 'sarvam-105b', messages, maxTokens, temperature, signal }) =>
      send({
        service: model,
        path: '/v2/chat/completions',
        json: { model, messages, max_tokens: maxTokens, temperature, ...(model === 'sarvam-105b' ? { reasoning_effort: 'none' } : {}) },
        most: usageOf.chat(messages, maxTokens),
        timeout: timeouts.chat,
        signal,
        read(reply) {
          const usage = {
            inputTokens: reply.usage.prompt_tokens,
            cachedTokens: reply.usage.prompt_tokens_details?.cached_tokens ?? 0,
            outputTokens: reply.usage.completion_tokens,
          };
          const { finish_reason, message } = reply.choices[0];
          if (!message.content?.trim()) throw new Unusable('The answer was empty.', usage);
          if (finish_reason === 'length') throw new Unusable(`The answer was cut off at ${maxTokens} tokens.`, usage);
          return { value: message.content, usage };
        },
      }),

    /**
     * Answers questions about one state. Ask them together: the state is charged once per request.
     * @param {object} ask
     * @param {unknown} ask.state
     * @param {Record<string, PrismQuestion>} ask.questions
     * @param {AbortSignal} [ask.signal]
     * @returns {Promise<Record<string, PrismAnswer>>}
     */
    prism: ({ state, questions, signal }) =>
      send({
        service: 'sarvam-prism',
        path: '/v2/systemone',
        json: { model: 'sarvam-prism', state, questions },
        most: usageOf.prism(state, questions),
        timeout: timeouts.prism,
        signal,
        read(reply) {
          const missing = Object.keys(questions).filter((id) => !reply.answers[id]);
          if (missing.length) throw new Error(`No answer to ${missing.join(', ')}`);
          return { value: reply.answers, usage: { inputTokens: reply.usage.input_tokens } };
        },
      }),

    /**
     * Voices one text. The sound comes back in base64: `bytesOf()` turns it into bytes.
     * @param {object} ask
     * @param {'bulbul:v4-pro' | 'bulbul:v4-flash'} ask.model
     * @param {string} ask.text
     * @param {string} ask.speaker
     * @param {number} ask.pace
     * @param {'wav' | 'mp3'} [ask.codec]
     * @param {AbortSignal} [ask.signal]
     * @returns {Promise<string>}
     */
    speak({ model, text, speaker, pace: speed, codec = 'wav', signal }) {
      const { characters } = usageOf.speak(text);
      const most = limits.speakCharacters[model];
      if (characters > most) throw new RangeError(`${model} takes at most ${most} characters at a time, not ${characters}`);
      return send({
        service: model,
        path: '/text-to-speech',
        json: { model, text, speaker, pace: speed, language_code: 'kn-IN', speech_sample_rate: 24000, output_audio_codec: codec },
        most: { characters },
        timeout: timeouts.speech,
        signal,
        read(reply) {
          if (!reply.audios[0]) throw new Error('No sound');
          return { value: reply.audios[0], usage: { characters } };
        },
      });
    },

    /**
     * Turns Kannada speech into text. Silence can come back as a short filler such as "ಹ್ಞೂ.", not as nothing.
     * @param {object} ask
     * @param {Blob} ask.recording
     * @param {string} ask.name A file name with the right extension.
     * @param {number} ask.seconds How long it is. Sarvam charges for this and doesn't report it.
     * @param {AbortSignal} [ask.signal]
     * @returns {Promise<string>}
     */
    hear({ recording, name, seconds, signal }) {
      if (seconds > limits.hearSeconds) throw new RangeError(`A recording can be at most ${limits.hearSeconds} seconds, not ${seconds}`);
      const form = new FormData();
      form.append('file', recording, name);
      form.append('model', 'saaras:v4');
      form.append('language_code', 'kn-IN');
      return send({
        service: 'saaras:v4',
        path: '/speech-to-text',
        form,
        most: { seconds },
        timeout: timeouts.hearing,
        signal,
        read(reply) {
          if (typeof reply.transcript !== 'string') throw new Error('No transcript');
          return { value: reply.transcript, usage: { seconds } };
        },
      });
    },

    /**
     * Starts reading printed Kannada pages and returns the job's ID. Asking again with the same `once`
     * and the same file returns the same job, and is not charged again.
     * @param {{ file: Blob, name: string, pages: number, once: string, signal?: AbortSignal }} ask
     * @returns {Promise<string>}
     */
    startParse({ file, name, pages, once, signal }) {
      if (pages > limits.parsePages) throw new RangeError(`At most ${limits.parsePages} pages at a time, not ${pages}`);
      const form = new FormData();
      form.append('file', file, name);
      form.append('language', 'kn-IN');
      form.append('output_format', 'json');
      form.append('content_type', 'printed');
      return send({
        service: 'vision-parse',
        path: '/doc-ai/v1/job/parse',
        form,
        most: { pages },
        once,
        timeout: timeouts.parse,
        signal,
        read(reply) {
          if (typeof reply.job_id !== 'string') throw new Error('No job ID');
          return { value: reply.job_id, usage: { pages } };
        },
      });
    },

    /** Free. @param {string} job @param {AbortSignal} [signal] @returns {Promise<'pending' | 'running' | 'completed' | 'partially_completed' | 'failed' | 'rejected'>} */
    parseStatus: (job, signal) =>
      send({
        service: 'vision-parse',
        path: `/doc-ai/v1/job/${encodeURIComponent(job)}/status`,
        timeout: timeouts.jobs,
        signal,
        read(reply) {
          if (typeof reply.status !== 'string') throw new Error('No status');
          return { value: reply.status };
        },
      }),

    /** Free. The pages that were read, numbered from 1 within the file. @param {string} job @param {AbortSignal} [signal] @returns {Promise<ParsedPage[]>} */
    parseResults: (job, signal) =>
      send({
        service: 'vision-parse',
        path: `/doc-ai/v1/job/${encodeURIComponent(job)}/results`,
        timeout: timeouts.jobs,
        signal,
        read: (reply) => ({ value: reply.documents.flatMap((/** @type {any} */ d) => d.pages ?? []) }),
      }),
  };
}

/** @typedef {{ type: 'noul', instructions: string, criteria?: { true: string, false: string } } | { type: 'choice', instructions: string, criteria: Record<string, string> } | { type: 'score', instructions: string, criteria: string[] }} PrismQuestion */
/** @typedef {{ type: 'noul', noul: number } | { type: 'choice', choice: string, confidence: number, probabilities: Record<string, number> } | { type: 'score', score: number, confidence: number, legend: Record<string, string>, probabilities: Record<string, number> }} PrismAnswer */
/** @typedef {{ page_num: number, status: string, blocks?: { text: string, layout_tag: string, reading_order: number, bbox_norm?: number[] }[] }} ParsedPage */

/**
 * The most a request can use, for estimates. It counts a token per character, which is more than the
 * real calls used.
 */
export const usageOf = {
  /** @param {{ content: string }[]} messages @param {number} maxTokens @returns {Usage} */
  chat: (messages, maxTokens) => ({
    inputTokens: messages.reduce((sum, m) => sum + [...m.content].length + 20, 0),
    outputTokens: maxTokens,
  }),
  /** @param {unknown} state @param {unknown} questions @returns {Usage} */
  prism: (state, questions) => ({ inputTokens: [...JSON.stringify([state, questions])].length + 20 }),
  /** @param {string} text */
  speak: (text) => ({ characters: [...text].length }),
};

/** @param {string} base64 */
export const bytesOf = (base64) => Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));

/** The request was charged, but there is nothing to use in the reply. */
class Unusable extends Error {
  /** @param {string} message @param {Usage} usage */
  constructor(message, usage) {
    super(message);
    this.usage = usage;
  }
}

/** Vision puts `code` and `message` at the top; every other service puts them in `error`. @param {Service} service @param {Response} response @param {string} text */
function failure(service, response, text) {
  const { status } = response;
  const reply = parsed(text);
  const { code, message } = reply?.error ?? reply ?? {};
  /** @type {FailureKind} */
  const kind =
    status === 402 ? 'no-credits' : status === 429 ? 'busy' : status === 401 || status === 403 ? 'bad-key' : status >= 500 ? 'service' : 'refused';
  return new SarvamError(kind, service, {
    status,
    code: typeof code === 'string' ? code : undefined,
    detail: typeof message === 'string' ? message : undefined,
    retryAfter: (Number(response.headers.get('Retry-After')) || 0) * 1000,
  });
}

/** A request that never reached Sarvam. Node gives these codes; elsewhere it can't be known. */
const UNSENT = ['ECONNREFUSED', 'ENOTFOUND', 'EAI_AGAIN', 'UND_ERR_CONNECT_TIMEOUT'];

/** @param {SarvamError} error @returns {PaidResult['charged']} */
function chargedFor(error) {
  if (error.kind === 'unusable') return 'yes';
  if (error.kind === 'network' && UNSENT.includes(/** @type {any} */ (error.cause)?.cause?.code)) return 'no';
  return ['no-credits', 'bad-key', 'busy', 'refused'].includes(error.kind) ? 'no' : 'maybe';
}

/** Keeps each group of services within its requests per minute. @param {Clock} clock */
function pacer(clock) {
  /** @type {Map<string, number[]>} */
  const sent = new Map();
  return async (/** @type {Service} */ service, /** @type {AbortSignal | undefined} */ signal) => {
    const { together, perMinute } = services[service];
    const times = sent.get(together) ?? [];
    sent.set(together, times);
    const now = clock.now();
    const at = times.length < perMinute ? now : Math.max(now, times[times.length - perMinute] + 60_000);
    times.push(at);
    if (times.length > perMinute) times.shift();
    if (at > now) {
      await clock.wait(at - now, signal).catch((cause) => {
        throw new SarvamError('cancelled', service, { cause });
      });
    }
  };
}

/** @param {string} text @returns {any} */
function parsed(text) {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}
