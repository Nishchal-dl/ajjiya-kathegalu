// One archive of several files, as a plain tar: a header of 512 bytes before each file, which any
// system can open. It is written part by part, since an episode's clips are too many to hold at once.
import { createReadStream } from 'node:fs';
import { mkdir, open, rm, stat } from 'node:fs/promises';
import { dirname } from 'node:path';
import { moveTo } from './files.js';

const BLOCK = 512;

/** @param {string} path @param {{ name: string, path: string }[]} files `name` is the one in the archive, of at most 100 letters. */
export async function writeArchive(path, files) {
  await mkdir(dirname(path), { recursive: true });
  const part = `${path}.part`;
  const archive = await open(part, 'w');
  try {
    for (const file of files) {
      const { size, mtimeMs } = await stat(file.path);
      await archive.write(headerOf(file.name, size, Math.floor(mtimeMs / 1000)));
      let written = 0;
      for await (const some of createReadStream(file.path)) {
        await archive.write(some);
        written += some.length;
      }
      if (written !== size) throw new Error(`${file.path} changed while it was being read`);
      await archive.write(Buffer.alloc((BLOCK - (size % BLOCK)) % BLOCK));
    }
    await archive.write(Buffer.alloc(BLOCK * 2));
    await archive.close();
    await moveTo(part, path);
  } catch (error) {
    await archive.close().catch(() => {});
    await rm(part, { force: true });
    throw error;
  }
}

/** @param {string} name @param {number} size @param {number} changed In seconds. */
function headerOf(name, size, changed) {
  if (Buffer.byteLength(name) > 100) throw new Error(`${name} is too long a name for an archive`);
  const header = Buffer.alloc(BLOCK);
  const octal = (/** @type {number} */ n, /** @type {number} */ length) => `${n.toString(8).padStart(length - 1, '0')}\0`;
  header.write(name, 0);
  header.write(octal(0o644, 8), 100);
  header.write(octal(0, 8), 108);
  header.write(octal(0, 8), 116);
  header.write(octal(size, 12), 124);
  header.write(octal(changed, 12), 136);
  header.write('        ', 148);
  header.write('0', 156);
  header.write('ustar\x0000', 257, 'latin1');
  header.write(`${header.reduce((sum, byte) => sum + byte, 0).toString(8).padStart(6, '0')}\0 `, 148);
  return header;
}
