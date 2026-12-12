/*
 * SkyMinions app shell: state, navigation, events and shared formatting helpers.
 * Each tab is a view in views-*.js with render(App) and optional after(App, host).
 */
(function (root) {
  'use strict';
  const { Mech, Store, Api } = root;
  const DASH = '-';

  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function coins(x) {
    if (x == null || !isFinite(x)) return DASH;
    const a = Math.abs(x), s = x < 0 ? '-' : '';
    if (a >= 1e9) return s + (a / 1e9).toFixed(2) + 'B';
    if (a >= 1e6) return s + (a / 1e6).toFixed(2) + 'M';
    if (a >= 1e4) return s + (a / 1e3).toFixed(1) + 'K';
    if (a < 100) return s + a.toFixed(2);
    return s + Math.round(a).toLocaleString();
  }
  const full = (x) => (x == null || !isFinite(x) ? '' : Math.round(x).toLocaleString() + ' coins');
  const num = (x, d = 2) => (x == null || !isFinite(x) ? DASH : (+x).toLocaleString(undefined, { maximumFractionDigits: d }));
  const pct = (x, d = 1) => (x == null || !isFinite(x) ? DASH : (x * 100).toFixed(d) + '%');
  const sci = (x) => (x == null || !isFinite(x) ? DASH : x === 0 ? '0' : x < 0.001 ? x.toExponential(2) : num(x, x < 1 ? 4 : 2));
  const oneIn = (p) => (p > 0 && p < 1 ? '1 in ' + Math.round(1 / p).toLocaleString() : p >= 1 ? '100%' : DASH);
  const signCls = (x) => (x > 0 ? 'pos' : x < 0 ? 'neg' : '');
  const timeAgo = (t) => {
    if (!t) return 'never';
    const s = Math.max(0, (Date.now() - t) / 1000);
    if (s < 90) return 'just now';
    if (s < 5400) return Math.round(s / 60) + ' min ago';
    return (s / 3600).toFixed(1) + ' h ago';
  };
  const dur = (sec) => (!isFinite(sec) ? DASH : sec < 120 ? sec.toFixed(1) + ' s' : sec < 7200 ? (sec / 60).toFixed(1) + ' min' : (sec / 3600).toFixed(1) + ' h');
  const options = (map, sel) => Object.keys(map).map((k) => `<option value="${esc(k)}" ${String(k) === String(sel) ? 'selected' : ''}>${esc(typeof map[k] === 'string' ? map[k] : map[k].name)}</option>`).join('');
  const itemName = (id) => (Mech.getFuel(id) && Mech.getFuel(id).name) || Mech.itemName(id);

  const App = {
    state: Store.load(),
    prices: { prices: {}, fetchedAt: null, stale: true, error: null },
    server: {},
    tab: (location.hash || '').replace('#', '') || 'dashboard',
    actions: {},
    toastTimer: null,
  };

  App.setup = () => App.state.setups.find((s) => s.id === App.state.active) || App.state.setups[0];
  App.ctx = () => {
    const st = App.state, su = App.setup();
    return {
      pricing: st.settings.pricing, prices: App.prices.prices || {}, island: su.island, rareMult: su.rareMult,
      harvestsPerAction: st.settings.hpa, speedCap: st.settings.speedCap, online: st.settings.online,
      catalystOnExtras: st.settings.catalystOnExtras, customTypes: st.customTypes,
    };
  };
  App.ctxFor = (setup) => Object.assign(App.ctx(), { island: setup.island, rareMult: setup.rareMult });
  App.evalIsland = (setup) => root.Engine.evaluateIsland((setup || App.setup()).minions, setup ? App.ctxFor(setup) : App.ctx());
  App.minion = (id) => App.setup().minions.find((m) => m.id === id);

  App.toast = (msg, kind) => {
    const el = document.getElementById('toast');
    el.textContent = msg;
    el.className = 'show ' + (kind || '');
    clearTimeout(App.toastTimer);
    App.toastTimer = setTimeout(() => (el.className = ''), kind === 'err' ? 6000 : 2500);
  };

  /** Set a dotted path. 'setup' means the active setup; 'undefined' deletes the key. */
  App.setPath = (path, val) => {
    const parts = path.split('.');
    let o = parts[0] === 'setup' ? App.setup() : App.state[parts[0]];
    for (let i = 1; i < parts.length - 1; i++) {
      if (o[parts[i]] == null || typeof o[parts[i]] !== 'object') o[parts[i]] = {};
      o = o[parts[i]];
    }
    const last = parts[parts.length - 1];
    if (val === undefined) delete o[last]; else o[last] = val;
  };

  function coerce(el) {
    const t = el.dataset.type || 'str';
    if (t === 'bool') return el.checked;
    if (t === 'int') { const v = Math.floor(+el.value); return isFinite(v) ? v : 0; }
    if (t === 'num') { const v = +el.value; return isFinite(v) ? v : 0; }
    if (t === 'numOrNull') return el.value === '' || !isFinite(+el.value) ? null : +el.value;
    if (t === 'numOrDel') return el.value === '' || !(+el.value > 0) ? undefined : +el.value;
    return el.value;
  }

  App.update = () => {
    Store.save(App.state);
    App.renderHeader();
    App.renderView();
  };

  const TABS = [['dashboard', 'Dashboard'], ['minions', 'Minions'], ['materials', 'Materials'], ['fuel', 'Fuel'], ['prices', 'Prices'], ['settings', 'Settings']];
  App.go = (tab) => {
    App.tab = tab;
    location.hash = tab;
    App.renderHeader();
    App.renderView();
    window.scrollTo(0, 0);
  };

  App.renderHeader = () => {
    document.getElementById('nav').innerHTML = TABS.map(([k, l]) =>
      `<button class="tab${App.tab === k ? ' active' : ''}" data-action="go" data-tab="${k}">${l}</button>`).join('');
    document.getElementById('setup-select').innerHTML = App.state.setups.map((s) =>
      `<option value="${esc(s.id)}" ${s.id === App.state.active ? 'selected' : ''}>${esc(s.name)}</option>`).join('');
    const p = App.prices;
    const el = document.getElementById('price-status');
    el.className = 'status' + (!p.fetchedAt ? ' bad' : p.stale ? ' warn' : '');
    el.textContent = !p.fetchedAt ? 'No Bazaar data' : (p.stale ? 'Stale, ' : 'Updated ') + timeAgo(p.fetchedAt);
    el.title = p.error || (p.fetchedAt ? 'Bazaar prices: ' + new Date(p.fetchedAt).toLocaleTimeString() : '');
  };

  App.renderView = () => {
    const v = root.Views[App.tab] || root.Views.dashboard;
    const host = document.getElementById('view');
    const y = window.scrollY;
    host.innerHTML = `<section class="view">${v.render(App)}</section>`;
    if (v.after) v.after(App, host);
    window.scrollTo(0, y);
  };

  App.refreshPrices = async (force) => {
    const btn = document.getElementById('refresh-btn');
    btn.disabled = true;
    const r = await Api.loadBazaar(force);
    App.prices = r;
    btn.disabled = false;
    if (force) App.toast(r.error ? 'Bazaar: ' + r.error : 'Prices updated', r.error ? 'err' : 'ok');
    App.update();
  };

  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-action]');
    if (!el) return;
    const fn = App.actions[el.dataset.action];
    if (fn) { e.preventDefault(); fn(el.dataset, el, e); }
  });

  document.addEventListener('change', (e) => {
    const el = e.target;
    if (el.id === 'setup-select') { App.state.active = el.value; App.update(); return; }
    if (el.dataset.mid) {
      const m = App.minion(el.dataset.mid);
      if (!m) return;
      const f = el.dataset.field;
      if (f === 'up0' || f === 'up1') m.upgrades[+f.slice(2)] = el.value;
      else m[f] = coerce(el);
      if (f === 'type') m.tier = 0;
      root.Engine.fixMinion(m, App.state.customTypes);
      App.update();
      return;
    }
    if (el.dataset.set) { App.setPath(el.dataset.set, coerce(el)); App.update(); return; }
    if (el.dataset.custom && App.actions[el.dataset.custom]) App.actions[el.dataset.custom](el.dataset, el, e);
  });

  App.actions.go = (d) => App.go(d.tab);
  document.getElementById('refresh-btn').addEventListener('click', () => App.refreshPrices(true));
  window.addEventListener('hashchange', () => {
    const t = location.hash.replace('#', '');
    if (TABS.some(([k]) => k === t) && t !== App.tab) { App.tab = t; App.renderHeader(); App.renderView(); }
  });

  App.esc = esc; App.coins = coins; App.full = full; App.num = num; App.pct = pct; App.sci = sci; App.oneIn = oneIn;
  App.signCls = signCls; App.timeAgo = timeAgo; App.dur = dur; App.options = options; App.itemName = itemName;
  root.App = App;

  window.addEventListener('DOMContentLoaded', async () => {
    App.renderHeader();
    App.renderView();
    App.server = await Api.getStatus();
    App.renderView();
    await App.refreshPrices(false);
    setInterval(() => App.refreshPrices(false), Api.AUTO_REFRESH);
    setInterval(App.renderHeader, 30000);
  });
})(window);
