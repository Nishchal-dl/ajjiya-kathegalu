// Deploys the app: `npm run deploy:preview` or `npm run deploy:live`.
// It uses the project owner's own Cloudflare login (`npx wrangler login`).
import { cloudOf } from '../pipeline/storage.js';
import { run } from './tools.js';

const version = process.argv[2];
if (version !== 'preview' && version !== 'live') stop('Say which version to deploy: npm run deploy:preview or npm run deploy:live');

const { isSetUp, howTo } = await cloudOf(version);
if (!isSetUp) stop(`${howTo}, and run this command again.`);

await run('vite', ['build']);
await run('wrangler', ['d1', 'migrations', 'apply', 'DB', '--remote', '--env', version]);
await run('wrangler', ['deploy', '--env', version]);

/** @param {string} message @returns {never} */
function stop(message) {
  console.error(message);
  process.exit(1);
}
