// Cloudflare Pages Function: answers every /api/* request through the shared core.
// The Hypixel key comes from the HYPIXEL_API_KEY secret in the Pages project settings.
const core = require('../../core/proxy.js');

export async function onRequest(context) {
  if (context.request.method !== 'GET') {
    return new Response('Method not allowed', { status: 405 });
  }
  const url = new URL(context.request.url);
  const r = await core.handle(url.pathname, url.searchParams, context.env);
  return new Response(r.body, { status: r.status, headers: r.headers });
}
