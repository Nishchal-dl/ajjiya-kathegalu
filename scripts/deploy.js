// Deploys the app: `npm run deploy:preview` or `npm run deploy:live`.
// It uses the project owner's own Cloudflare login (`npx wrangler login`).
import { unstable_readConfig } from 'wrangler';
import { join } from 'node:path';
import { root, run } from './tools.js';

const version = process.argv[2];
if (version !== 'preview' && version !== 'live') stop('Say which version to deploy: npm run deploy:preview or npm run deploy:live');

const config = unstable_readConfig({ config: join(root, 'wrangler.jsonc'), env: version }, { hideWarnings: true });
const database = config.d1_databases[0];
const bucket = config.r2_buckets[0];
if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(database.database_id ?? '')) {
  stop(`The ${version} version has no database yet. Once, with the project owner's Cloudflare login:

  npx wrangler login
  npx wrangler d1 create ${database.database_name}
  npx wrangler r2 bucket create ${bucket.bucket_name}

Then put the database_id it prints into wrangler.jsonc, under env.${version}, in place of
"${database.database_id}", and run this command again.`);
}

await run('vite', ['build']);
await run('wrangler', ['d1', 'migrations', 'apply', 'DB', '--remote', '--env', version]);
await run('wrangler', ['deploy', '--env', version]);

/** @param {string} message @returns {never} */
function stop(message) {
  console.error(message);
  process.exit(1);
}
