// The Worker's own runtime module, as far as the tests use it.
declare module 'cloudflare:workers' {
  export const env: Cloudflare.Env;
  export const exports: { default: { fetch(request: Request): Promise<Response> } };
}
