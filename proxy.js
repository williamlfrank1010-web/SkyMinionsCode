'use strict';
/*
 * Server logic shared by the local and Cloudflare builds.
 *
 * Only uses fetch, URL and AbortController, so the same file runs on Node 18+ and on
 * Cloudflare Workers. The Hypixel key is read from env.HYPIXEL_API_KEY on the server and is
 * never included in any response.
 */

const URLS = {
  bazaar: 'https://api.hypixel.net/v2/skyblock/bazaar',
  hypixel: 'https://api.hypixel.net/v2',
  mojang: 'https://corsjangapi.b-cdn.net',
};
const TTL = { bazaar: 60 * 1000, profiles: 5 * 60 * 1000, mojang: 60 * 60 * 1000 };
const cache = new Map();

const JSON_HEADERS = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' };

function reply(status, body, extra) {
  return {
    status,
    headers: Object.assign({}, JSON_HEADERS, extra || {}),
    body: typeof body === 'string' ? body : JSON.stringify(body),
  };
}

function getCached(key, ttl) {
  const c = cache.get(key);
  return c && Date.now() - c.t < ttl ? c : null;
}

function putCached(key, body) {
  const t = Date.now();
  cache.set(key, { t, body });
  return t;
}

async function fetchJson(url, headers) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 15000);
  try {
    const res = await fetch(url, {
      headers: Object.assign({ 'user-agent': 'skyminions' }, headers || {}),
      signal: ctl.signal,
    });
    const text = await res.text();
    let data = null;
    try { data = JSON.parse(text); } catch (e) { data = null; }
    return { status: res.status, data, retryAfter: res.headers.get('retry-after'), contentType: res.headers.get('content-type') || '' };
  } finally {
    clearTimeout(timer);
  }
}

// Treat the example placeholder from config.example.json as 'not set'.
function hypixelKey(env) {
  const k = String((env && env.HYPIXEL_API_KEY) || '').trim();
  return k.startsWith('PASTE-') ? '' : k;
}

function profileLookupEnabled(env) {
  return String((env && env.DISABLE_PROFILE_LOOKUP) || '').toLowerCase() !== 'true';
}

/* ------------------------------------------------------------------ Bazaar */
async function bazaar() {
  const hit = getCached('bazaar', TTL.bazaar);
  if (hit) return reply(200, hit.body, { 'x-cache': 'HIT', 'x-fetched-at': String(hit.t) });
  try {
    const r = await fetchJson(URLS.bazaar);
    if (r.status !== 200 || !r.data || !r.data.success) {
      throw new Error('Bazaar API returned HTTP ' + r.status);
    }
    const body = JSON.stringify(r.data);
    const t = putCached('bazaar', body);
    return reply(200, body, { 'x-cache': 'MISS', 'x-fetched-at': String(t) });
  } catch (e) {
    // Serve the last good copy rather than failing the whole page.
    const stale = cache.get('bazaar');
    if (stale) return reply(200, stale.body, { 'x-cache': 'STALE', 'x-fetched-at': String(stale.t) });
    return reply(502, { error: 'bazaar_unavailable', message: 'Could not reach the Hypixel Bazaar API: ' + e.message });
  }
}

/* ------------------------------------------------------------------ Mojang */
async function mojang(name) {
  name = String(name || '').trim();
  if (!/^[A-Za-z0-9_]{1,16}$/.test(name)) {
    return reply(400, { error: 'bad_name', message: 'Enter a valid Minecraft username (1-16 letters, digits or underscores).' });
  }
  const key = 'mojang:' + name.toLowerCase();
  const hit = getCached(key, TTL.mojang);
  if (hit) return reply(200, hit.body);
  try {
  const r = await fetchJson('https://api.minecraftservices.com/minecraft/profile/lookup/name/' + encodeURIComponent(name));
    if (r.status === 404 || r.status === 204) {
      return reply(404, { error: 'no_such_player', message: 'No Minecraft account named "' + name + '".' });
    }
    if (r.status !== 200 || !r.data) {
      return reply(502, { error: 'mojang_error', message: 'Mojang lookup failed (HTTP ' + r.status + ').' });
    }
    const body = JSON.stringify({ uuid: r.data.id, name: r.data.name });
    putCached(key, body);
    return reply(200, body);
  } catch (e) {
    return reply(502, { error: 'mojang_unreachable', message: 'Could not reach Mojang: ' + e.message });
  }
}

/* ---------------------------------------------------------------- Hypixel */
// The API does not expose placed minions. crafted_generators lists the tiers the player has
// crafted, which is the only minion data available.
function summarize(profiles, uuid) {
  const plain = uuid.replace(/-/g, '');
  return (profiles || []).map((p) => {
    const mem = (p.members && (p.members[plain] || p.members[uuid])) || {};
    const gens = (mem.player_data && mem.player_data.crafted_generators) || mem.crafted_generators || [];
    const inferno = gens.filter((g) => /^INFERNO_\d+$/.test(g)).map((g) => Number(g.split('_')[1]));
    return {
      id: p.profile_id,
      name: p.cute_name,
      selected: !!p.selected,
      gameMode: p.game_mode || 'normal',
      infernoMaxTierCrafted: inferno.length ? Math.max.apply(null, inferno) : 0,
      uniqueMinionsCrafted: new Set(gens.map((g) => g.replace(/_\d+$/, ''))).size,
    };
  });
}

async function profiles(uuid, env) {
  if (!profileLookupEnabled(env)) {
    return reply(403, { error: 'lookup_disabled', message: 'Profile lookup is turned off on this server.' });
  }
  const key = hypixelKey(env);
  if (!key) {
    return reply(503, { error: 'key_not_configured', message: 'The Hypixel API key is not set on this server.' });
  }
  uuid = String(uuid || '').trim();
  if (!/^[0-9a-fA-F-]{32,36}$/.test(uuid)) return reply(400, { error: 'bad_uuid', message: 'Invalid UUID.' });

  const ck = 'profiles:' + uuid;
  const hit = getCached(ck, TTL.profiles);
  if (hit) return reply(200, hit.body, { 'x-cache': 'HIT' });
  try {
    const r = await fetchJson(URLS.hypixel + '/skyblock/profiles?uuid=' + uuid, { 'API-Key': key });
    if (r.status === 403) {
      const cause = String((r.data && r.data.cause) || '').toLowerCase();
      if (r.data && (cause.includes('invalid api key') || cause.includes('invalid key'))) {
        return reply(403, { error: 'invalid_key', message: 'Hypixel rejected the API key. Verify that the current key from the Hypixel Developer Dashboard is stored in the backend HYPIXEL_API_KEY secret.' });
      }
      return reply(502, { error: 'hypixel_edge_block', message: 'Hypixel returned a non-standard HTTP 403 response. This is commonly a Cloudflare security challenge blocking requests from Cloudflare Workers, not an invalid API key. Route profile lookups through the external Node proxy described in README-PROFILE-LOOKUP.md.' });
    }
    if (r.status === 429) {
      return reply(429, { error: 'rate_limited', message: 'Hypixel rate limit reached. Try again in a minute.' },
        r.retryAfter ? { 'retry-after': r.retryAfter } : {});
    }
    if (r.status >= 500) return reply(502, { error: 'hypixel_down', message: 'The Hypixel API is having problems (HTTP ' + r.status + ').' });
    if (r.status !== 200 || !r.data || !r.data.success) {
      return reply(502, { error: 'hypixel_error', message: 'Unexpected Hypixel response (HTTP ' + r.status + ').' });
    }
    if (!Array.isArray(r.data.profiles)) return reply(404, { error: 'no_profiles', message: 'No SkyBlock profiles found for this player.' });
    const body = JSON.stringify({ uuid, profiles: summarize(r.data.profiles, uuid) });
    putCached(ck, body);
    return reply(200, body);
  } catch (e) {
    return reply(502, { error: 'hypixel_unreachable', message: 'Could not reach Hypixel: ' + e.message });
  }
}

/* ----------------------------------------------------------------- Router */
async function handle(pathname, query, env) {
  if (pathname === '/api/status') {
    return reply(200, { hypixelKeyConfigured: !!hypixelKey(env) || !!String((env && env.PROFILE_API_URL) || '').trim(), profileLookup: profileLookupEnabled(env) });
  }
  if (pathname === '/api/bazaar') return bazaar();
  if (pathname === '/api/mojang') return mojang(query.get('name'));
  if (pathname === '/api/hypixel/profiles') return profiles(query.get('uuid'), env);
  return reply(404, { error: 'not_found', message: 'Unknown API route.' });
}

module.exports = { handle, summarize };
