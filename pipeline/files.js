// Plain files, written so that an interrupted command never leaves half a file behind.
import { createHash, randomUUID } from 'node:crypto';
import { createReadStream, existsSync } from 'node:fs';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

/** Something the project owner can put right. It is shown without a stack trace. */
export class Refusal extends Error {}

/** @param {string} path @param {string | Uint8Array} contents */
export async function writeWhole(path, contents) {
  await mkdir(dirname(path), { recursive: true });
  const part = `${path}.${randomUUID().slice(0, 8)}.part`;
  try {
    await writeFile(part, contents, { flush: true });
    await moveTo(part, path);
  } catch (error) {
    await rm(part, { force: true });
    throw error;
  }
}

/** @param {string} path @param {unknown} data */
export const writeJson = (path, data) => writeWhole(path, JSON.stringify(data, null, 2) + '\n');

/** Null when there is no such file. @param {string} path @returns {Promise<any>} */
export async function readJson(path) {
  let text;
  try {
    text = await readFile(path, 'utf8');
  } catch (error) {
    if (/** @type {NodeJS.ErrnoException} */ (error).code === 'ENOENT') return null;
    throw error;
  }
  try {
    return JSON.parse(text.replace(/^\uFEFF/, ''));
  } catch (error) {
    throw new Refusal(`${path} is not valid JSON: ${/** @type {Error} */ (error).message}`);
  }
}

/** Windows refuses a move for a moment while another program, such as a virus scanner, has the file open. @param {string} from @param {string} to */
export async function moveTo(from, to) {
  for (let tries = 0; ; tries++) {
    try {
      return await rename(from, to);
    } catch (error) {
      const { code } = /** @type {NodeJS.ErrnoException} */ (error);
      if (tries >= 10 || !['EPERM', 'EBUSY', 'EACCES'].includes(code ?? '') || !existsSync(from)) throw error;
      await sleep(20 * (tries + 1));
    }
  }
}

/** A short fingerprint of some data. @param {unknown} data */
export const fingerprint = (data) => createHash('sha256').update(JSON.stringify(data)).digest('hex').slice(0, 16);

/** @param {string} path @returns {Promise<string>} */
export async function fingerprintOfFile(path) {
  const hash = createHash('sha256');
  for await (const part of createReadStream(path)) hash.update(part);
  return hash.digest('hex').slice(0, 16);
}
