// Worker entry for "wrangler deploy". Answers /api/* through the shared core;
// everything else is served from the ./public assets.
import core from './core/proxy.js';

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/')) {
      if (request.method !== 'GET') return new Response('Method not allowed', { status: 405 });
      const r = await core.handle(url.pathname, url.searchParams, env);
      return new Response(r.body, { status: r.status, headers: r.headers });
    }
    return env.ASSETS.fetch(request);
  },
};
