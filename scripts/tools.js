// Runs the project's command-line tools the same way on every system.
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const root = fileURLToPath(new URL('..', import.meta.url));

const programs = {
  playwright: 'node_modules/@playwright/test/cli.js',
  typescript: 'node_modules/typescript/bin/tsc',
  vite: 'node_modules/vite/bin/vite.js',
  vitest: 'node_modules/vitest/vitest.mjs',
  wrangler: 'node_modules/wrangler/bin/wrangler.js',
};

/** @param {keyof typeof programs} program @param {string[]} args @param {import('node:child_process').SpawnOptions} [options] */
export const start = (program, args, options) =>
  spawn(process.execPath, [programs[program], ...args], {
    cwd: root,
    stdio: 'inherit',
    ...options,
    env: { ...process.env, WRANGLER_SEND_METRICS: 'false', ...options?.env },
  });

/** Runs a program to its end and throws if it fails. @type {(...args: Parameters<typeof start>) => Promise<void>} */
export async function run(...args) {
  const code = await finished(start(...args));
  if (code !== 0) throw new Error(`${args[0]} ${args[1].join(' ')} failed with code ${code}`);
}

/** @param {import('node:child_process').ChildProcess} child @returns {Promise<number>} */
export const finished = (child) =>
  new Promise((resolve, reject) => {
    child.once('error', reject);
    child.once('exit', (code) => resolve(code ?? 1));
  });
