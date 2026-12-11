// Cloudflare Pages Function. Profile lookups can be delegated to a small Node service
// outside Cloudflare because Hypixel may challenge requests originating from Cloudflare IPs.
const core = require('../../core/proxy.js');

export async function onRequest(context) {
  if (context.request.method !== 'GET') {
    return new Response('Method not allowed', { status: 405 });
  }

  const url = new URL(context.request.url);
  if (url.pathname === '/api/hypixel/profiles' && context.env.PROFILE_API_URL) {
    const secret = String(context.env.PROFILE_PROXY_SECRET || '');
    if (!secret) {
      return Response.json({ error: 'proxy_not_configured', message: 'PROFILE_PROXY_SECRET is missing from Cloudflare Pages settings.' }, { status: 503 });
    }
    try {
      const target = new URL(context.env.PROFILE_API_URL);
      target.searchParams.set('uuid', url.searchParams.get('uuid') || '');
      const upstream = await fetch(target.toString(), {
        headers: { 'x-skyminions-proxy-token': secret },
        signal: AbortSignal.timeout(20000),
      });
      const body = await upstream.text();
      return new Response(body, { status: upstream.status, headers: {
        'content-type': upstream.headers.get('content-type') || 'application/json; charset=utf-8',
        'cache-control': 'no-store',
      } });
    } catch (error) {
      return Response.json({ error: 'profile_proxy_unavailable', message: 'The external profile service could not be reached: ' + error.message }, { status: 502 });
    }
  }

  const r = await core.handle(url.pathname, url.searchParams, context.env);
  return new Response(r.body, { status: r.status, headers: r.headers });
}
