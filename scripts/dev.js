// Runs the whole app locally with the invented books: `npm run dev [-- wrangler dev options]`.
// The page is rebuilt when a file changes; reload the browser to see it.
import { seed } from './seed.js';
import { finished, run, start } from './tools.js';

await Promise.all([seed(), run('vite', ['build'])]);
const building = start('vite', ['build', '--watch', '--emptyOutDir=false'], { stdio: ['ignore', 'ignore', 'inherit'] });
const code = await finished(start('wrangler', ['dev', ...process.argv.slice(2)]));
building.kill();
process.exit(code);
