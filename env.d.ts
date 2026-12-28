import type { D1Migration } from '@cloudflare/vitest-plugin';

declare module 'vitest' {
  interface ProvidedContext {
    /** The address of the stand-in every Worker test shares. */
    standIn: string;
  }
}

declare global {
  /** What the Worker is given by wrangler.jsonc. */
  interface WorkerEnv {
    DB: import('@cloudflare/workers-types').D1Database;
    FILES: import('@cloudflare/workers-types').R2Bucket;
    /** The built app. */
    ASSETS: import('@cloudflare/workers-types').Fetcher;
    /** A secret when deployed. */
    SARVAM_API_KEY?: string;
    /** Set only for tests and local development, to the stand-in's address. */
    SARVAM_ADDRESS?: string;
  }
  namespace Cloudflare {
    interface Env extends WorkerEnv {
      /** Only in tests. */
      TEST_MIGRATIONS: D1Migration[];
    }
  }
}
