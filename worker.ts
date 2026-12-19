/**
 * RESTART AI — Cloudflare Workers Entry Point
 *
 * Bridges Cloudflare Workers Static Assets (`npx wrangler deploy`) with the
 * existing Web-standard API handler in `functions/api/[[path]].ts`.
 *  - Requests to `/api/*` are routed to the zero-key AI edge API handler.
 *  - All other requests are served from `./dist` with SPA fallback.
 */

import { onRequest } from './functions/api/[[path]]';

interface AssetsBinding {
  fetch(request: Request | string): Promise<Response>;
}

interface WorkerEnv {
  ASSETS: AssetsBinding;
  GEMINI_API_KEY?: string;
  GEMINI_API_KEYS?: string;
  GROQ_API_KEY?: string;
  GROQ_API_KEYS?: string;
  OPENROUTER_API_KEY?: string;
  RESTART_CACHE?: {
    get(key: string): Promise<string | null>;
    put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>;
  };
  AI?: {
    run(model: string, input: Record<string, unknown>): Promise<{ response?: string }>;
  };
}

interface ExecutionContextLike {
  waitUntil(promise: Promise<unknown>): void;
}

export default {
  async fetch(request: Request, env: WorkerEnv, ctx: ExecutionContextLike): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === '/api' || url.pathname.startsWith('/api/')) {
      const subPath = url.pathname
        .replace(/^\/api\/?/, '')
        .split('/')
        .filter(Boolean);

      return onRequest({
        request,
        env,
        params: { path: subPath },
        waitUntil: (promise: Promise<unknown>) => ctx.waitUntil(promise),
      });
    }

    return env.ASSETS.fetch(request);
  },
};
