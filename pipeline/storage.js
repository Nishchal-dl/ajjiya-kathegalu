// Where published files go: the preview or the live version, each with its own R2 bucket and database.
//
// The real project reaches them through wrangler, with the project owner's own Cloudflare login. Any
// other folder, such as one for trying the steps out, has both versions on this laptop, in
// `storage/preview/` and `storage/live/`. So nothing invented can ever reach Cloudflare.
import { spawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Refusal } from './files.js';

/** @typedef {'preview' | 'live'} Version */
/**
 * @typedef {object} Storage
 * @property {string} where For messages.
 * @property {(key: string) => Promise<Uint8Array | null>} get Null when there is no such file.
 * @property {(key: string, path: string, type: string) => Promise<void>} put Uploads a file from this laptop.
 * @property {() => Promise<number>} spent Rupees in the app's own `spending` table.
 * @property {() => Promise<void>} close
 */

const project = fileURLToPath(new URL('..', import.meta.url));
const CONFIG = join(project, 'wrangler.jsonc');
const SPENT = 'SELECT coalesce(sum(rupees), 0) AS rupees FROM spending';

const named = (/** @type {Version} */ version) => (version === 'live' ? 'the live version' : 'the preview');

/** @param {string} root @param {boolean} isProject @returns {(version: Version) => Promise<Storage>} */
export const storageOf = (root, isProject) => (version) => (isProject ? cloudStorage(version) : laptopStorage(version, join(root, 'storage', version)));

/** @param {Version} version @param {string} folder @returns {Promise<Storage>} */
async function laptopStorage(version, folder) {
  const { getPlatformProxy } = await import('wrangler');
  const { env, dispose } = await getPlatformProxy({ configPath: CONFIG, persist: { path: join(folder, 'v3') } });
  const { FILES, DB } = /** @type {WorkerEnv} */ (/** @type {unknown} */ (env));
  return {
    where: `${named(version)} on this laptop, in ${folder}`,
    async get(key) {
      const file = await FILES.get(key);
      return file && new Uint8Array(await file.arrayBuffer());
    },
    put: async (key, path, type) => void (await FILES.put(key, await readFile(path), { httpMetadata: { contentType: type } })),
    async spent() {
      const row = await DB.prepare(SPENT).first().catch(() => {
        throw new Refusal(`${named(version)} on this laptop has no database`);
      });
      return Number(row?.rupees);
    },
    close: dispose,
  };
}

/** What a version is called on Cloudflare. `isSetUp` is false until the owner has put in its database. @param {Version} version @param {string} [config] */
export async function cloudOf(version, config = CONFIG) {
  const { unstable_readConfig } = await import('wrangler');
  const { d1_databases: [database], r2_buckets: [bucket] } = unstable_readConfig({ config, env: version }, { hideWarnings: true });
  const isSetUp = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(database.database_id ?? '');
  return {
    bucket: /** @type {string} */ (bucket.bucket_name),
    isSetUp,
    howTo: `The ${version} version has no database yet. Once, with the project owner's Cloudflare login:

  npx wrangler login
  npx wrangler d1 create ${database.database_name}
  npx wrangler r2 bucket create ${bucket.bucket_name}

Then put the database_id it prints into wrangler.jsonc, under env.${version}, in place of
"${database.database_id}"`,
  };
}

/**
 * @param {Version} version
 * @param {{ config?: string, target?: string[] }} [given] `target`: wrangler's own local storage in place of the real one, to test this without a login.
 * @returns {Promise<Storage>}
 */
export async function cloudStorage(version, { config = CONFIG, target = ['--remote'] } = {}) {
  const { bucket, isSetUp, howTo } = await cloudOf(version, config);
  if (!isSetUp) throw new Refusal(`${howTo}, run npm run deploy:${version}, and run this command again.`);
  const common = ['--config', config, '--env', version, ...target];
  /** @param {string} error */
  const refusal = (error) => {
    if (/CLOUDFLARE_API_TOKEN|did not login|not logged in|authentication error/i.test(error)) return new Refusal(`Cloudflare doesn't know who you are. Run: npx wrangler login`);
    if (/bucket does not exist/i.test(error)) return new Refusal(`The ${version} version has no bucket yet. Run: npx wrangler r2 bucket create ${bucket}`);
    if (/no such table/i.test(error)) return new Refusal(`the ${version} database has no tables yet. Run: npm run deploy:${version}`);
    return new Refusal(`Cloudflare's own tool, wrangler, stopped: ${error}`);
  };
  return {
    where: named(version),
    async get(key) {
      const { code, output, error } = await wrangler(['r2', 'object', 'get', `${bucket}/${key}`, '--pipe', ...common]);
      if (code === 0) return output;
      if (/key does not exist/i.test(error)) return null;
      throw refusal(error);
    },
    async put(key, path, type) {
      const { code, error } = await wrangler(['r2', 'object', 'put', `${bucket}/${key}`, '--file', path, '--content-type', type, ...common]);
      if (code !== 0) throw refusal(error);
    },
    async spent() {
      const { code, output, error } = await wrangler(['d1', 'execute', 'DB', '--command', SPENT, '--json', '--yes', ...common]);
      const text = new TextDecoder().decode(output);
      if (code !== 0) throw refusal(`${error} ${text}`.trim());
      const rupees = JSON.parse(text)[0]?.results?.[0]?.rupees;
      if (typeof rupees !== 'number') throw new Refusal('the answer has no sum in it');
      return rupees;
    },
    close: async () => {},
  };
}

/** Nobody can be asked anything here, so wrangler never opens its login by itself. @param {string[]} args @returns {Promise<{ code: number, output: Uint8Array, error: string }>} */
function wrangler(args) {
  const child = spawn(process.execPath, [join(project, 'node_modules/wrangler/bin/wrangler.js'), ...args], {
    cwd: project,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, WRANGLER_SEND_METRICS: 'false', FORCE_COLOR: '0' },
  });
  /** @type {Buffer[]} */
  const output = [];
  /** @type {Buffer[]} */
  const errors = [];
  child.stdout.on('data', (part) => output.push(part));
  child.stderr.on('data', (part) => errors.push(part));
  return new Promise((resolve, reject) => {
    child.once('error', reject);
    child.once('close', (code) => {
      const lines = Buffer.concat(errors).toString('utf8').replace(/\u001b\[[\d;]*m/g, '').split('\n');
      const said = lines.map((line) => line.trim()).filter((line) => line && !/Logs were written|^🪵|^─|⛅️/u.test(line));
      resolve({ code: code ?? 1, output: Buffer.concat(output), error: said.join(' ') });
    });
  });
}
