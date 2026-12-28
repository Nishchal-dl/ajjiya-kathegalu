import { createServer } from 'node:net';
import { defineConfig, devices } from '@playwright/test';

// Playwright reads this file again in each of its own processes, so the port is handed on.
process.env.AJJI_TEST_PORT ??= String(await freePort());
// Browser tests control the stand-in with `standInAt()` from tests/stand-in/control.js at this port.
process.env.AJJI_STAND_IN_PORT ??= String(await freePort());
const baseURL = `http://127.0.0.1:${process.env.AJJI_TEST_PORT}`;

export default defineConfig({
  testDir: 'tests/browser',
  // Every test stands alone, so those in one file also share the two workers.
  fullyParallel: true,
  workers: 2,
  forbidOnly: Boolean(process.env.CI),
  use: {
    ...devices['Pixel 7'],
    baseURL,
    trace: 'retain-on-failure',
    // Chromium's own fake microphone, which beeps, and a listener who allows it.
    launchOptions: { args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] },
  },
  webServer: {
    command: `node scripts/serve-for-test.js ${process.env.AJJI_TEST_PORT} ${process.env.AJJI_STAND_IN_PORT}`,
    url: `${baseURL}/api/books`,
    timeout: 120_000,
    reuseExistingServer: false,
  },
});

/** @returns {Promise<number>} */
function freePort() {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = /** @type {import('node:net').AddressInfo} */ (server.address());
      server.close(() => resolve(port));
    });
  });
}
