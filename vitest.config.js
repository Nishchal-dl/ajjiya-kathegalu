import { cloudflareTest, readD1Migrations } from '@cloudflare/vitest-plugin';
import { defineConfig } from 'vitest/config';

// One project per test point. The browser run is Playwright's: see playwright.config.js.
export default defineConfig(async () => ({
  test: {
    maxWorkers: 2,
    projects: [
      { test: { name: 'playback', include: ['tests/playback/**/*.test.js'] } },
      { test: { name: 'pipeline', include: ['tests/pipeline/**/*.test.js'] } },
      {
        plugins: [
          cloudflareTest({
            wrangler: { configPath: './wrangler.jsonc' },
            miniflare: { bindings: { TEST_MIGRATIONS: await readD1Migrations('worker/migrations') } },
          }),
        ],
        test: {
          name: 'worker',
          include: ['tests/worker/**/*.test.js'],
          setupFiles: ['tests/worker/setup.js'],
        },
      },
    ],
  },
}));
