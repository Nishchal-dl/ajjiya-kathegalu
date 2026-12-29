// Fills the local D1 and R2 with the invented books: `npm run seed [folder]`.
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { getPlatformProxy } from 'wrangler';
import { publishedFiles } from '../tests/invented-books/index.js';
import { root, run } from './tools.js';

/** Where wrangler keeps local data unless told otherwise. */
export const localState = join(root, '.wrangler', 'state');

/** @param {string} [folder] */
export async function seed(folder = localState) {
  const migrated = run('wrangler', ['d1', 'migrations', 'apply', 'DB', '--local', '--persist-to', folder], { stdio: ['ignore', 'ignore', 'inherit'] });
  // Encoding the recordings takes seconds too, so both happen at once.
  const [files] = await Promise.all([publishedFiles(), migrated]);
  const { env, dispose } = await getPlatformProxy({
    configPath: join(root, 'wrangler.jsonc'),
    persist: { path: join(folder, 'v3') },
  });
  try {
    const { FILES } = /** @type {WorkerEnv} */ (/** @type {unknown} */ (env));
    for (const { key, body, contentType } of files) await FILES.put(key, body, { httpMetadata: { contentType } });
    console.log(`Put ${files.length} files of the invented books in ${folder}`);
  } finally {
    await dispose();
  }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await seed(process.argv[2]);
