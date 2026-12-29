// The app's own Worker, on what a test's folder has published: `storage/preview/` or `storage/live/`.
import { getPlatformProxy } from 'wrangler';
import worker from '../../worker/index.js';

/** @param {import('./shop.js').Workshop} shop @param {'preview' | 'live'} [version] */
export async function theApp(shop, version = 'preview') {
  const { env, ctx, dispose } = await getPlatformProxy({ configPath: 'wrangler.jsonc', persist: { path: shop.path('storage', version, 'v3') } });
  const { FILES, DB } = /** @type {WorkerEnv} */ (/** @type {unknown} */ (env));
  /** @param {string} path */
  const ask = (path) => worker.fetch(new Request(`http://app.test${path}`), /** @type {any} */ (env), /** @type {any} */ (ctx));
  return {
    ask,
    /** @param {string} path @returns {Promise<any>} */
    json: async (path) => (await ask(path)).json(),
    DB,
    /** Every key in the storage. @param {string} [prefix] */
    keys: async (prefix = '') => (await FILES.list({ prefix })).objects.map((o) => o.key),
    /** @param {string} key */
    text: async (key) => (await FILES.get(key))?.text(),
    /** @param {string} key */
    archive: (key) => FILES.get(key),
    close: dispose,
  };
}
