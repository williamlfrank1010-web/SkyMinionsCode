// Worker entry for wrangler deploy. Profile calls may be forwarded to a non-Cloudflare host.
import core from './core/proxy.js';

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/')) {
      if (request.method !== 'GET') return new Response('Method not allowed', { status: 405 });
      if (url.pathname === '/api/hypixel/profiles' && env.PROFILE_API_URL) {
        const secret = String(env.PROFILE_PROXY_SECRET || '');
        if (!secret) return Response.json({ error: 'proxy_not_configured', message: 'PROFILE_PROXY_SECRET is missing from Worker settings.' }, { status: 503 });
        try {
          const target = new URL(env.PROFILE_API_URL);
          target.searchParams.set('uuid', url.searchParams.get('uuid') || '');
          const upstream = await fetch(target.toString(), { headers: { 'x-skyminions-proxy-token': secret }, signal: AbortSignal.timeout(20000) });
          return new Response(await upstream.text(), { status: upstream.status, headers: { 'content-type': upstream.headers.get('content-type') || 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
        } catch (error) {
          return Response.json({ error: 'profile_proxy_unavailable', message: 'The external profile service could not be reached: ' + error.message }, { status: 502 });
        }
      }
      const r = await core.handle(url.pathname, url.searchParams, env);
      return new Response(r.body, { status: r.status, headers: r.headers });
    }
    return env.ASSETS.fetch(request);
  },
};
