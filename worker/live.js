// What every request shares in which a listener speaks to Ajji: taking the recording, turning it into
// words, one limit on the time, and counting what it costs.
//
// Recordings are never stored. Words are stored only when they are a reply (`replies.js`) or a name the
// listener confirmed (`listeners.js`). None of it is ever logged, and neither are Sarvam's own error
// texts, which may repeat it. Only numbers are.
import * as v from 'valibot';
import { GIVE_UP_AFTER, LARGEST_RECORDING, LONGEST_SPEECH, recordingTypes } from '../shared/live.js';
import { SarvamError, createSarvam } from '../shared/sarvam.js';

/** @typedef {import('@cloudflare/workers-types').ExecutionContext} ExecutionContext */
/** @typedef {import('../shared/sarvam.js').Sarvam} Sarvam */
/** @typedef {v.InferOutput<typeof Recording>} Recording */

/** Milliseconds for all of the Worker's work. The app counts from sending, so this ends a little before. */
const TIME = (GIVE_UP_AFTER - 1) * 1000;
/** How much of it is kept for giving words a voice: what to say is decided before. */
const TIME_TO_VOICE = 2_500;
/** Room for the fields around the recording. */
const LARGEST_BODY = LARGEST_RECORDING + 10_000;
/** Seconds. Anything shorter is a slip of the finger. */
const SHORTEST_SPEECH = 0.4;

/** The first bytes of each kind of file, and where they are. @type {Record<string, [at: number, bytes: number[]]>} */
const signatures = {
  'audio/webm': [0, [0x1a, 0x45, 0xdf, 0xa3]],
  'audio/mp4': [4, [0x66, 0x74, 0x79, 0x70]],
  'audio/ogg': [0, [0x4f, 0x67, 0x67, 0x53]],
};
/** Without the codec, which some phones add. @param {Blob} file */
const typeOf = (file) => file.type.split(';')[0].trim().toLowerCase();

/** A field of the request's form that holds a recording. An empty one is a phone that recorded nothing. */
export const Recording = v.pipe(
  v.instance(File),
  v.check((file) => file.size <= LARGEST_RECORDING && typeOf(file) in signatures, 'must be a recording from a phone'),
);
/** A little more than the longest, because the phone takes a moment to stop. */
export const SpokenSeconds = v.pipe(v.string(), v.regex(/^\d{1,2}(\.\d{1,3})?$/), v.transform(Number), v.maxValue(LONGEST_SPEECH + 3));

/**
 * The request's form if it has exactly the right shape. If not, the refusal to send.
 * @template {v.GenericSchema} S
 * @param {Request} request @param {S} shape @returns {Promise<{ form: v.InferOutput<S> } | { refusal: Response }>}
 */
export async function formOf(request, shape) {
  const refuse = (/** @type {number} */ status) => ({ refusal: new Response(null, { status }) });
  const type = request.headers.get('Content-Type') ?? '';
  if (!/^multipart\/form-data\b/i.test(type)) return refuse(415);
  if (Number(request.headers.get('Content-Length') ?? 0) > LARGEST_BODY) return refuse(413);
  const body = await limited(request, LARGEST_BODY);
  if (!body) return refuse(413);
  try {
    const entries = [...(await new Response(body, { headers: { 'Content-Type': type } }).formData())];
    const fields = Object.fromEntries(entries);
    const result = v.safeParse(shape, fields);
    if (!result.success || entries.length !== Object.keys(fields).length) return refuse(400);
    return { form: result.output };
  } catch {
    return refuse(400);
  }
}

/**
 * Sarvam as every live request uses it, with each call counted.
 * @param {WorkerEnv} env @param {ExecutionContext} context
 */
export const sarvamFor = (env, context) =>
  createSarvam({
    key: env.SARVAM_API_KEY ?? '',
    address: env.SARVAM_ADDRESS,
    // The listener is waiting, and is offered a retry of their own.
    retryWaits: [],
    meter: { after: (call) => context.waitUntil(count(env, call)) },
  });

/**
 * Does the work of one request with Sarvam, and answers with what it returns. The work stops when its
 * time is up or the listener is gone; `signal` tells. `decideBy` ends earlier, when it is time to voice
 * what there is. The app needs to tell apart only used-up credits (402), no time left (504) and any
 * other failure (502).
 * @template {object} [T=import('../shared/live.js').Answered]
 * @param {Request} request @param {WorkerEnv} env @param {ExecutionContext} context
 * @param {(sarvam: Sarvam, time: { signal: AbortSignal, decideBy: AbortSignal }, headers: Headers) => Promise<T>} work
 *   `headers` go with whatever is answered, also when the work fails after adding one.
 */
export async function answerLive(request, env, context, work) {
  const late = new AbortController();
  const timer = setTimeout(() => late.abort(), TIME);
  const signal = AbortSignal.any([late.signal, request.signal]);
  const decide = new AbortController();
  const deciding = setTimeout(() => decide.abort(), TIME - TIME_TO_VOICE);
  const decideBy = AbortSignal.any([decide.signal, signal]);
  const sarvam = sarvamFor(env, context);
  const headers = new Headers({ 'Cache-Control': 'no-store' });
  const status = async () => {
    try {
      return Response.json(await work(sarvam, { signal, decideBy }, headers), { headers });
    } catch (error) {
      const kind = error instanceof SarvamError ? error.kind : 'broken';
      if (kind === 'broken') console.error(`A live request broke: ${error instanceof Error ? error.name : 'unknown'}`);
      return new Response(null, { status: kind === 'no-credits' ? 402 : kind === 'cancelled' ? 504 : 502, headers });
    } finally {
      clearTimeout(timer);
      clearTimeout(deciding);
      // Without credits, other calls may still be going on for nothing.
      late.abort();
    }
  };
  const answered = status();
  // So that a listener who leaves doesn't stop the counting.
  context.waitUntil(answered);
  return answered;
}

/**
 * The words in a recording, or null when nobody can be heard in it.
 * @param {Sarvam} sarvam @param {Recording} recording @param {number} seconds @param {AbortSignal} signal
 */
export async function hear(sarvam, recording, seconds, signal) {
  if (recording.size === 0 || seconds < SHORTEST_SPEECH) return null;
  const type = typeOf(recording);
  const extension = recordingTypes.find((one) => one.type === type)?.extension;
  const words = await sarvam.hear({ recording: new Blob([recording], { type }), name: `speech.${extension}`, seconds, signal });
  return onlyFillers(words) ? null : words.trim();
}

/** Whether a file is what its type says. An empty one is. @param {Recording} recording */
export async function isGenuine(recording) {
  const [at, bytes] = signatures[typeOf(recording)];
  const start = new Uint8Array(await recording.slice(at, at + bytes.length).arrayBuffer());
  return recording.size === 0 || bytes.every((byte, i) => start[i] === byte);
}

/**
 * Silence doesn't come back empty: two seconds of it came back as "ಹ್ಞೂ.". Calling her without asking
 * anything says nothing either.
 */
const FILLER = /^([ಅಆಇಉಊಎಏಒಓ]ಂ?|[ಅಉ](ಮ್)+|ಉಹೂಂ?|ಹ್?(ಮ್)+|ಹ್?ಞ?[ಾುೂೇೋ]*ಂ?|ಅಜ್ಜಿ|ಮಗು|h+m+|u+[hm]+|a+h+|o+h+)$/iu;

/** @param {string} transcript */
const onlyFillers = (transcript) =>
  transcript
    .normalize('NFC')
    .replace(/[\u200b-\u200d]/g, '')
    .split(/[^\p{L}\p{M}\p{N}]+/u)
    .every((word) => word === '' || FILLER.test(word));

/** Adds one Sarvam call to the day's row, as numbers only, whether it worked or not. @param {WorkerEnv} env @param {import('../shared/sarvam.js').PaidResult} call */
async function count(env, { service, result, ms, usage, rupees }) {
  // Input tokens include the cached ones. The other units are never mixed within a service.
  const { inputTokens = 0, outputTokens = 0, characters = 0, seconds = 0, pages = 0 } = usage;
  const amount = inputTokens + outputTokens + characters + seconds + pages;
  console.log(JSON.stringify({ service, result, ms, amount, rupees }));
  try {
    await env.DB.prepare(
      `INSERT INTO spending (day, service, calls, failures, amount, rupees) VALUES (?1, ?2, 1, ?3, ?4, ?5)
       ON CONFLICT (day, service) DO UPDATE SET
         calls = calls + 1, failures = failures + excluded.failures, amount = amount + excluded.amount, rupees = rupees + excluded.rupees`,
    )
      .bind(new Date().toISOString().slice(0, 10), service, Number(result !== 'ok'), amount, rupees)
      .run();
  } catch {
    // The listener's answer doesn't depend on it, and the line above was logged.
    console.error('A call was not added to the spending table');
  }
}

/** The whole body, or null as soon as it is larger than allowed. @param {Request} request @param {number} most */
export async function limited(request, most) {
  if (!request.body) return new Uint8Array();
  /** @type {Uint8Array[]} */
  const parts = [];
  let size = 0;
  const reader = request.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > most) {
      await reader.cancel();
      return null;
    }
    parts.push(value);
  }
  const whole = new Uint8Array(size);
  let at = 0;
  for (const part of parts) {
    whole.set(part, at);
    at += part.byteLength;
  }
  return whole;
}
