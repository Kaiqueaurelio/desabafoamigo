// Stub usado apenas fora da Cloudflare (ex.: Vercel), onde o módulo
// "cloudflare:workers" não existe. Nesse ambiente, getServerEnv lê de
// process.env, então os bindings vazios são suficientes.
export const env: Record<string, unknown> = {};
