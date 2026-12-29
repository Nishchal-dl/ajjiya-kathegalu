// A person's edits win over reruns. A step remembers a fingerprint of what it last wrote; if the file
// no longer matches, a person has changed it, and it is left alone unless `--replace` is given.
import { existsSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fingerprint, moveTo, readJson, writeJson } from './files.js';

/**
 * @param {Pick<import('./run.js').Context, 'print' | 'flags'>} context
 * @param {import('./books.js').Book} book
 * @param {string} file Inside the book's folder.
 * @param {unknown} data
 * @param {string | undefined} written What this returned last time.
 * @returns {Promise<string>} To remember until the next run.
 */
export async function writeKeepingEdits({ print, flags }, book, file, data, written) {
  const old = await readJson(book.at(file));
  if (old && written && fingerprint(old) !== written) {
    if (!flags.replace) {
      print(`Kept ${book.at(file)}, because a person has edited it. Use --replace to write over it.`);
      return written;
    }
    await setAside(book, [file]);
  }
  await writeJson(book.at(file), data);
  return fingerprint(data);
}

/** Moves files out of the book's folder, and keeps them. @param {import('./books.js').Book} book @param {string[]} files @returns {Promise<string | null>} Where they are now, or null if there were none. */
export async function setAside(book, files) {
  const there = files.filter((file) => existsSync(book.at(file)));
  if (!there.length) return null;
  const folder = book.work('replaced', new Date().toISOString().replace(/\D/g, ''));
  for (const file of there) {
    await mkdir(dirname(join(folder, file)), { recursive: true });
    await moveTo(book.at(file), join(folder, file));
  }
  return folder;
}
