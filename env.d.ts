import type { D1Migration } from '@cloudflare/vitest-plugin';

declare global {
  /** What the Worker is given by wrangler.jsonc. */
  interface WorkerEnv {
    DB: import('@cloudflare/workers-types').D1Database;
    FILES: import('@cloudflare/workers-types').R2Bucket;
  }
  namespace Cloudflare {
    interface Env extends WorkerEnv {
      /** Only in tests. */
      TEST_MIGRATIONS: D1Migration[];
    }
  }
}
