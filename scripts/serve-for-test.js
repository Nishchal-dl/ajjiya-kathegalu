// Serves the built app with freshly seeded local data for the browser run, in a folder of its own.
import { mkdtemp, readdir, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { startStandIn } from '../tests/stand-in/index.js';
import { seed } from './seed.js';
import { finished, start } from './tools.js';

const PREFIX = 'ajji-browser-run-';
const DAY = 24 * 60 * 60 * 1000;

// The run ends by stopping this program, so an old run's folder is removed by a later one.
for (const name of (await readdir(tmpdir())).filter((n) => n.startsWith(PREFIX))) {
  const old = join(tmpdir(), name);
  const { mtimeMs } = await stat(old);
  if (Date.now() - mtimeMs > DAY) await rm(old, { recursive: true, force: true }).catch(() => {});
}

const folder = await mkdtemp(join(tmpdir(), PREFIX));
await seed(folder);
const standIn = await startStandIn({ port: Number(process.argv[3]) });
const server = start('wrangler', ['dev', '--port', process.argv[2], '--inspector-port', '0', '--persist-to', folder, '--show-interactive-dev-session=false', '--var', `SARVAM_ADDRESS:${standIn.address}`, '--var', 'SARVAM_API_KEY:test-key'], {
  env: { WRANGLER_REGISTRY_PATH: join(folder, 'registry') },
});
process.exit(await finished(server));
