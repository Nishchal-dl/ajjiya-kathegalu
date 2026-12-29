// Runs the whole app locally with the invented books: `npm run dev [-- wrangler dev options]`.
// The stand-in answers for Sarvam. `npm run dev:real` calls Sarvam instead, with the key in `.env`, and
// SPENDS REAL CREDITS.
// The page is rebuilt when a file changes; reload the browser to see it.
import { startStandIn } from '../tests/stand-in/index.js';
import { seed } from './seed.js';
import { finished, run, start } from './tools.js';

await Promise.all([seed(), run('vite', ['build'])]);
const building = start('vite', ['build', '--watch', '--emptyOutDir=false'], { stdio: ['ignore', 'ignore', 'inherit'] });
const real = process.argv.includes('--real-sarvam');
const options = process.argv.slice(2).filter((option) => option !== '--real-sarvam');
const standIn = real ? null : await startStandIn();
if (standIn) options.push('--var', `SARVAM_ADDRESS:${standIn.address}`, '--var', 'SARVAM_API_KEY:stand-in');
console.log(standIn ? `Sarvam is the stand-in at ${standIn.address}` : 'Calling the real Sarvam: this spends credits.');
const code = await finished(start('wrangler', ['dev', ...options]));
await standIn?.close();
building.kill();
process.exit(code);
