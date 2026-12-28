// The command line: `node pipeline <step> <book>`.
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';
import { runPipeline } from './run.js';

const project = fileURLToPath(new URL('..', import.meta.url));
const envFile = join(project, '.env');
const env = { ...(existsSync(envFile) ? parseEnv(readFileSync(envFile, 'utf8')) : {}), ...process.env };
const root = resolve(env.PIPELINE_FOLDER || project);

/** An empty answer when there is nobody to ask. @param {string} question @returns {Promise<string>} */
const ask = (question) =>
  new Promise((answer) => {
    const lines = createInterface({ input: process.stdin, output: process.stdout });
    lines.once('close', () => answer(''));
    lines.question(question, (words) => {
      answer(words);
      lines.close();
    });
  });

process.exitCode = await runPipeline(process.argv.slice(2), {
  root,
  env,
  ask,
  print: (line) => console.log(line),
  isProject: root === resolve(project),
});
