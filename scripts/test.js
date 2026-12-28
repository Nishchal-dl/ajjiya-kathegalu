// Runs the type check and every group of tests at the same time, then reports each result.
import { start } from './tools.js';

const groups = {
  typecheck: () => output(start('typescript', [], { stdio: 'pipe' })),
  playback: () => vitest('playback'),
  pipeline: () => vitest('pipeline'),
  worker: () => vitest('worker'),
  async browser() {
    const built = await output(start('vite', ['build'], { stdio: 'pipe' }));
    return built.code ? built : output(start('playwright', ['test'], { stdio: 'pipe' }));
  },
};

/** @param {string} project */
const vitest = (project) => output(start('vitest', ['run', '--project', project], { stdio: 'pipe' }));

/** @param {import('node:child_process').ChildProcess} child @returns {Promise<{ code: number, text: string }>} */
const output = (child) =>
  new Promise((resolve, reject) => {
    let text = '';
    child.stdout?.on('data', (data) => (text += data));
    child.stderr?.on('data', (data) => (text += data));
    child.once('error', reject);
    child.once('close', (code) => resolve({ code: code ?? 1, text }));
  });

const results = await Promise.all(
  Object.entries(groups).map(async ([name, group]) => {
    const { code, text } = await group();
    console.log(`\n===== ${name}: ${code === 0 ? 'passed' : 'FAILED'}\n${text.trim()}`);
    return { name, code };
  }),
);

console.log('\n' + results.map(({ name, code }) => `${code === 0 ? 'passed' : 'FAILED'}  ${name} (exit ${code})`).join('\n'));
process.exitCode = results.some(({ code }) => code !== 0) ? 1 : 0;
