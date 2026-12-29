import { cloudflareTest, readD1Migrations } from '@cloudflare/vitest-plugin';
import { defineConfig } from 'vitest/config';

// One project per test point. The browser run is Playwright's: see playwright.config.js.
export default defineConfig({
  test: {
    maxWorkers: 2,
    projects: [
      { test: { name: 'playback', include: ['tests/playback/**/*.test.js'] } },
      // Commands write real files and one test starts a program, which is slow on a busy laptop.
      { test: { name: 'pipeline', include: ['tests/pipeline/**/*.test.js'], testTimeout: 30_000, hookTimeout: 30_000 } },
      {
        plugins: [
          cloudflareTest(async ({ inject }) => ({
            wrangler: { configPath: './wrangler.jsonc' },
            miniflare: {
              // These tests need no build: this page stands for the app.
              assets: { directory: 'tests/worker/app', binding: 'ASSETS' },
              bindings: {
                TEST_MIGRATIONS: await readD1Migrations('worker/migrations'),
                SARVAM_ADDRESS: inject('standIn'),
                SARVAM_API_KEY: 'test-key',
              },
            },
          })),
        ],
        test: {
          name: 'worker',
          include: ['tests/worker/**/*.test.js'],
          globalSetup: ['tests/worker/stand-in.js'],
          setupFiles: ['tests/worker/setup.js'],
        },
      },
    ],
  },
});
