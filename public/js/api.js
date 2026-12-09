/*
 * Client for the server's /api routes. Bazaar data is cached for a minute in localStorage
 * and kept if the server cannot be reached.
 */
(function (root) {
  'use strict';
  const MIN_INTERVAL = 60 * 1000;
  const AUTO_REFRESH = 5 * 60 * 1000;

  async function getJson(url) {
    let r;
    try {
      r = await fetch(url);
    } catch (e) {
      throw Object.assign(new Error('The calculator server is not responding. Start it and reload this page.'), { code: 'no_server' });
    }
    let body = null;
    try { body = await r.json(); } catch (e) { /* not JSON */ }
    if (!r.ok) {
      throw Object.assign(new Error((body && body.message) || 'Request failed (HTTP ' + r.status + ').'), { code: (body && body.error) || 'http_' + r.status, status: r.status });
    }
    return { body, headers: r.headers };
  }

  async function loadBazaar(force) {
    const cached = root.Store.loadPrices();
    if (cached && !force && Date.now() - cached.fetchedAt < MIN_INTERVAL) {
      return Object.assign({ stale: false, fromCache: true }, cached);
    }
    if (cached && force && Date.now() - cached.fetchedAt < 10000) {
      return Object.assign({ stale: false, fromCache: true }, cached);
    }
    try {
      const { body, headers } = await getJson('/api/bazaar');
      const prices = root.Pricing.buildPrices(body);
      const n = Object.keys(prices).length;
      if (!n) throw new Error('The Bazaar response contained no products.');
      const fetchedAt = +headers.get('x-fetched-at') || Date.now();
      const stale = headers.get('x-cache') === 'STALE';
      const out = { prices, fetchedAt, products: n };
      root.Store.savePrices(out);
      return Object.assign({ stale, error: stale ? 'Hypixel Bazaar API is unreachable; showing the last copy the server has.' : null }, out);
    } catch (e) {
      if (cached) return Object.assign({ stale: true, fromCache: true, error: e.message }, cached);
      return { prices: {}, fetchedAt: null, stale: true, error: e.message };
    }
  }

  const getStatus = () => getJson('/api/status').then((r) => r.body).catch(() => ({}));
  const lookupName = (name) => getJson('/api/mojang?name=' + encodeURIComponent(name)).then((r) => r.body);
  const loadProfiles = (uuid) => getJson('/api/hypixel/profiles?uuid=' + encodeURIComponent(uuid)).then((r) => r.body);

  root.Api = { loadBazaar, getStatus, lookupName, loadProfiles, AUTO_REFRESH };
})(window);
