// Asks Sarvam 105B for plain lines, such as `EVENT | 60.3-60.7 | …`, and lets nothing in unchecked.
// The model invents source IDs and adds stray words, so every line is read by the caller's own checks.
// A line that fails is dropped and counted; a reply with too many of them is asked for again.
import { fingerprint, Refusal } from './files.js';
import { otherLetters } from '../shared/kannada.js';
import { SarvamError, usageOf } from '../shared/sarvam.js';

/** What is wrong with one line. The model is told, if it is asked again. */
export class BadLine extends Error {}

/** `line` is its number in the reply. @typedef {{ line: number, text: string, why: string }} Dropped */
/**
 * @template T
 * @typedef {{ lines: T[], dropped: Dropped[], missing: number }} Reply `missing` counts what was asked for and never came.
 */
/**
 * @template T
 * @typedef {object} Request
 * @property {string} system
 * @property {string} prompt
 * @property {string} [example] Lines of a good answer about another story. Without them the real model often leaves out the first word.
 * @property {number} maxTokens
 * @property {Record<string, (...fields: string[]) => T>} kinds Reads the fields of each kind of line, or throws a `BadLine`.
 * @property {(lines: T[]) => string[]} [missing] What the reply still lacks.
 */

/** As often as the client retries a failed request. */
const RETRIES = 3;
/** More than this share of bad lines and the reply is asked for again. */
const BAD_SHARE = 0.2;

/** The line for a reply with nothing to list, so that an empty list is never a guess. */
export const NOTHING = 'NONE';

/** @template T @param {Request<T>} request */
const messagesOf = ({ system, prompt, example, kinds }) => [
  { role: /** @type {const} */ ('system'), content: system },
  { role: /** @type {const} */ ('user'), content: example ? `${prompt}

Begin every line with ${Object.keys(kinds).join(' or ')}. This is the form of an answer about another story. Use none of its words:
${example}` : prompt },
];

/**
 * A job for `paidRun()` whose result is a `Reply`.
 * @template T @param {string} name @param {Request<T>} request @returns {import('./paid.js').Job}
 */
export function linesJob(name, request) {
  const messages = messagesOf(request);
  return {
    key: `${name}-${fingerprint(messages)}`,
    // For one request. Asking again is counted by the spending log, which stops at the limits.
    estimate: [['sarvam-105b', usageOf.chat(messages, request.maxTokens)]],
    run: ({ sarvam }) => askForLines(sarvam, name, request),
  };
}

/** @template T @param {import('../shared/sarvam.js').Sarvam} sarvam @param {string} name @param {Request<T>} request @returns {Promise<Reply<T>>} */
async function askForLines(sarvam, name, request) {
  /** @type {Reply<T> | undefined} */
  let best;
  /** @type {string[]} */
  let faults = [];
  for (let tries = 0; tries <= RETRIES; tries++) {
    const [system, user] = messagesOf(request);
    if (faults.length) user.content += `\n\nYour last answer had these faults. Answer again in full, without them:\n${faults.slice(0, 12).map((f) => `- ${f}`).join('\n')}`;
    let text;
    try {
      text = await sarvam.chat({ messages: [system, user], maxTokens: request.maxTokens, temperature: 0.2 });
    } catch (error) {
      if (!(error instanceof SarvamError) || error.kind !== 'unusable') throw error;
      faults = ['It was empty or far too long.'];
      continue;
    }
    const { lines, dropped, saidNothing } = readLines(text, request.kinds, true);
    const missing = request.missing?.(lines) ?? [];
    faults = [...dropped.map((d) => `"${d.text.slice(0, 80)}": ${d.why}`), ...missing];
    if (!lines.length && !saidNothing) {
      faults.push(`It had no usable line. If there is nothing to list, write only ${NOTHING}.`);
      continue;
    }
    const reply = { lines, dropped, missing: missing.length };
    const bad = (/** @type {Reply<T>} */ r) => r.dropped.length + r.missing;
    if (!best || lines.length - bad(reply) > best.lines.length - bad(best)) best = reply;
    if (!missing.length && dropped.length <= BAD_SHARE * (lines.length + dropped.length)) return reply;
  }
  if (best) return best;
  throw new Refusal(`Sarvam gave no usable answer for ${name}, even after ${RETRIES} more tries: ${faults[0]} What had arrived is saved, so running this again goes on from there.`);
}

/**
 * Reads lines in the caller's form. Those that fail its checks come back in `dropped`.
 * @template T @param {string} text @param {Request<T>['kinds']} kinds
 * @param {boolean} [isLenient] Whether to read a line that only lacks its first word, or has a number in its
 *   place, when it can be of one kind only. Its fields are checked like any others.
 */
export function readLines(text, kinds, isLenient = false) {
  /** @type {T[]} */
  const lines = [];
  /** @type {Dropped[]} */
  const dropped = [];
  /** @type {Set<string>} */
  const seen = new Set();
  let saidNothing = false;
  for (const [i, raw] of text.normalize('NFC').split('\n').entries()) {
    const line = raw.replace(/\*\*/g, '').replace(/^\s*(?:[-*•]\s+|\d+[.)]\s+)?/, '').trim();
    if (!line || line.startsWith('```')) continue;
    if (line === NOTHING) {
      saidNothing = true;
      continue;
    }
    const [kind, ...fields] = inForm(line.split('|').map((field) => field.trim()), kinds, isLenient);
    // "CONTENT | NONE": there is none of that kind, beside others.
    if (isLenient && fields.length && fields.every((field) => field === NOTHING)) continue;
    try {
      const reader = Object.hasOwn(kinds, kind) ? kinds[kind] : undefined;
      if (!reader) throw new BadLine(`it does not start with ${Object.keys(kinds).join(', ')}`);
      if (fields.length > reader.length && fields.at(-1) === '') fields.pop();
      if (fields.length !== reader.length) throw new BadLine(`${kind} needs ${reader.length} parts after it, not ${fields.length}`);
      if (seen.has(line)) throw new BadLine('it is repeated');
      seen.add(line);
      lines.push(reader(...fields));
    } catch (error) {
      if (!(error instanceof BadLine)) throw error;
      dropped.push({ line: i + 1, text: line, why: error.message });
    }
  }
  return { lines, dropped, saidNothing };
}

/** What the real model does to the start of a line, undone. @param {string[]} parts @param {Record<string, Function>} kinds @param {boolean} isLenient */
function inForm(parts, kinds, isLenient) {
  const [first] = parts;
  if (!isLenient || Object.hasOwn(kinds, first)) return parts;
  // "ACT 1 | …" for "ACT | 1 | …"
  const [, word, rest] = /^([A-Z]+)[ :]+(\S+)$/.exec(first) ?? [];
  if (word && Object.hasOwn(kinds, word)) return [word, rest, ...parts.slice(1)];
  const [[only, reader], ...others] = Object.entries(kinds);
  if (others.length) return parts;
  if (parts.length === reader.length) return [only, ...parts];
  return parts.length === reader.length + 1 && /^([\dIVX]+[.)]?|)$/.test(first) ? [only, ...parts.slice(1)] : parts;
}

// ---------- fields

/**
 * Sentence IDs, singly or as first and last: "60.3, 60.5-60.7". Every one must have been given.
 * @param {string} field @param {string[]} given In the book's order. @returns {string[]} In the same order.
 */
export function sentenceIds(field, given) {
  /** @type {Set<string>} */
  const found = new Set();
  for (const part of field.split(/[,;]/)) {
    const [, first, last = first] = /^\s*(\d+\.\d+)(?:\s*[-–—]\s*(\d+\.\d+))?\s*$/.exec(part) ?? [];
    if (!first) throw new BadLine(`"${part.trim()}" is not a sentence ID`);
    const [from, to] = [first, last].map((id) => {
      const at = given.indexOf(id);
      if (at < 0) throw new BadLine(`it cites ${id}, which was not given`);
      return at;
    });
    if (from > to) throw new BadLine(`${first}-${last} runs backwards`);
    for (const id of given.slice(from, to + 1)) found.add(id);
  }
  return given.filter((id) => found.has(id));
}

/** IDs from a list of our own, such as "P3, P17". @param {string} field @param {ReadonlySet<string> | ReadonlyMap<string, unknown>} given */
export function listedIds(field, given) {
  const ids = [...new Set(field.split(/[,;]/).map((id) => id.trim()))];
  const unknown = ids.find((id) => !given.has(id));
  if (unknown !== undefined) throw new BadLine(`"${unknown}" is not in the list`);
  return ids;
}

/** @param {string} field @param {string} what */
export function inEnglish(field, what) {
  if (!/[a-z]/i.test(field) || /\p{Script=Kannada}/u.test(field)) throw new BadLine(`${what} must be in English`);
  return field;
}

/** @param {string} field @param {string} what */
export function inKannada(field, what) {
  if (!/\p{Script=Kannada}/u.test(field)) throw new BadLine(`${what} must be in Kannada`);
  const other = otherLetters(field);
  if (other) throw new BadLine(`"${other}" is not in Kannada letters`);
  return field;
}

/** "-" when the book doesn't say. @param {string} field @param {string} what */
export const inEnglishOrNull = (field, what) => (/^[-–—]?$/.test(field) ? null : /^\d[\d\s–-]*$/.test(field) ? field : inEnglish(field, what));

/** @template {string} T @param {string} field @param {readonly T[]} allowed @returns {T} */
export function oneOf(field, allowed) {
  const found = allowed.find((a) => a.toLowerCase() === field.toLowerCase());
  if (!found) throw new BadLine(`"${field}" is not one of ${allowed.join(', ')}`);
  return found;
}
