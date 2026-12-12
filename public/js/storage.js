/*
 * Saving (localStorage), setups, custom minion types, and validated JSON import.
 * The Hypixel key is never stored in the browser: it lives on the server.
 */
(function (root) {
  'use strict';
  const KEY = 'skyminions.state.v1';
  const KEY_PRICES = 'skyminions.prices.v1';
  const Mech = root.Mech, Engine = root.Engine, Pricing = root.Pricing;

  const uid = () => Math.random().toString(36).slice(2, 10);
  const isObj = (x) => x && typeof x === 'object' && !Array.isArray(x);

  function newSetup(name, minions) {
    return {
      id: 's' + uid(), name: name || 'Main setup',
      minions: minions || [Engine.defaultMinion({ type: 'cobblestone', name: '' })],
      island: Engine.defaultIsland(), rareMult: 1,
    };
  }

  function defaultState() {
    const s = newSetup('Main setup');
    return {
      v: 2, active: s.id, setups: [s], customTypes: [],
      settings: {
        pricing: Pricing.DEFAULT_PRICING(), hpa: Mech.CONSTANTS.harvestsPerAction, speedCap: Mech.CONSTANTS.additiveSpeedCap,
        online: false, catalystOnExtras: false, hypixel: { name: '', uuid: '', profiles: [] },
      },
    };
  }

  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return defaultState();
      return sanitizeState(JSON.parse(raw)).state;
    } catch (e) {
      console.warn('Saved data could not be read; starting fresh.', e);
      return defaultState();
    }
  }
  function save(state) {
    try { localStorage.setItem(KEY, JSON.stringify(state)); return true; } catch (e) { return false; }
  }

  /* ------------------------------------------------------------ Validation */
  function sanitizeCustomType(t, problems) {
    if (!isObj(t) || typeof t.id !== 'string' || !String(t.name || '').trim()) { problems.push('A custom minion type was invalid and was skipped.'); return null; }
    const times = (Array.isArray(t.times) ? t.times : []).map(Number).filter((n) => isFinite(n) && n > 0);
    if (!times.length) { problems.push(`Custom minion "${t.name}" has no valid action times and was skipped.`); return null; }
    const drops = (Array.isArray(t.drops) ? t.drops : []).filter((d) => Array.isArray(d) && d[0] && isFinite(+d[1]) && +d[1] > 0).map((d) => [String(d[0]).trim(), +d[1]]);
    return { id: t.id, name: String(t.name).trim().slice(0, 40), cat: Mech.CATEGORIES[t.cat] ? t.cat : 'custom', times, drops, mob: !!t.mob };
  }

  function sanitizeMinion(m, custom, problems) {
    if (!isObj(m)) { problems.push('A minion entry was not valid and was skipped.'); return null; }
    const out = Engine.defaultMinion(Object.assign({}, m, { id: typeof m.id === 'string' ? m.id : undefined }), custom);
    if (!Mech.minionType(out.type, custom)) {
      problems.push(`Unknown minion type "${out.type}" was changed to Cobblestone.`);
      out.type = 'cobblestone'; out.tier = 12;
    }
    out.tier = Math.round(+out.tier) || 0;
    out.quantity = Math.max(0, Math.floor(+m.quantity));
    if (!isFinite(out.quantity)) out.quantity = 1;
    out.extraSpeedPct = +out.extraSpeedPct || 0;
    out.upgrades = Array.isArray(m.upgrades) ? m.upgrades.slice(0, 2).map((u) => (Mech.UPGRADES[u] ? u : 'none')) : ['none', 'none'];
    while (out.upgrades.length < 2) out.upgrades.push('none');
    if (!Mech.getFuel(out.fuel)) { problems.push(`Unknown fuel "${out.fuel}" on "${out.name || out.type}" was reset to no fuel.`); out.fuel = 'none'; }
    if (!['auto', 'craft', 'buy'].includes(out.fuelAcquire)) out.fuelAcquire = 'auto';
    out.name = String(out.name || '').slice(0, 60);
    out.notes = String(out.notes || '').slice(0, 500);
    return Engine.fixMinion(out, custom);
  }

  function sanitizeSetup(s, custom, problems) {
    if (!isObj(s)) { problems.push('A setup was not valid and was skipped.'); return null; }
    const base = newSetup(String(s.name || 'Imported setup').slice(0, 60), []);
    base.id = typeof s.id === 'string' ? s.id : base.id;
    base.minions = (Array.isArray(s.minions) ? s.minions : []).map((m) => sanitizeMinion(m, custom, problems)).filter(Boolean);
    if (isObj(s.island)) {
      const i = s.island;
      Object.assign(base.island, {
        countOverride: i.countOverride == null || i.countOverride === '' ? null : Math.max(0, +i.countOverride || 0),
        beaconTier: Math.min(5, Math.max(0, +i.beaconTier || 0)), scorchedCrystal: !!i.scorchedCrystal, postcard: !!i.postcard,
        extraSpeedPct: +i.extraSpeedPct || 0, farmCrystal: ['none', 'farm', 'cornucopia'].includes(i.farmCrystal) ? i.farmCrystal : 'none',
        woodcuttingCrystal: !!i.woodcuttingCrystal, mithrilCrystal: !!i.mithrilCrystal, winterCrystal: !!i.winterCrystal,
        uniqueFarming: i.uniqueFarming == null || i.uniqueFarming === '' ? null : Math.max(0, +i.uniqueFarming || 0),
      });
    }
    base.rareMult = +s.rareMult > 0 ? +s.rareMult : 1;
    return base;
  }

  /** Validates parsed JSON from an import or from storage. Throws if the data is unusable. */
  function sanitizeState(obj) {
    const problems = [];
    if (!isObj(obj)) throw new Error('The file must contain a JSON object.');
    const st = defaultState();
    const rawSetups = Array.isArray(obj.setups) ? obj.setups : Array.isArray(obj.minions) ? [obj] : null;
    if (!rawSetups) throw new Error('No "setups" list found. This is not an export from SkyMinions.');
    st.customTypes = (Array.isArray(obj.customTypes) ? obj.customTypes : []).map((t) => sanitizeCustomType(t, problems)).filter(Boolean);
    const setups = rawSetups.map((s) => sanitizeSetup(s, st.customTypes, problems)).filter(Boolean);
    if (!setups.length) throw new Error('The file contains no valid setups.');
    const seen = new Set();
    setups.forEach((s) => { while (seen.has(s.id)) s.id = 's' + uid(); seen.add(s.id); });
    st.setups = setups;
    st.active = setups.some((s) => s.id === obj.active) ? obj.active : setups[0].id;
    if (isObj(obj.settings)) {
      const o = obj.settings;
      if (isObj(o.pricing)) {
        const p = st.settings.pricing;
        if (Pricing.REVENUE_METHODS[o.pricing.revenueMethod]) p.revenueMethod = o.pricing.revenueMethod;
        if (Pricing.COST_METHODS[o.pricing.costMethod]) p.costMethod = o.pricing.costMethod;
        if (isObj(o.pricing.overrides)) p.overrides = o.pricing.overrides;
        if (isObj(o.pricing.manual)) p.manual = o.pricing.manual;
        if (isObj(o.pricing.idMap)) p.idMap = o.pricing.idMap;
        if (+o.pricing.tax >= 0 && +o.pricing.tax < 1) p.tax = +o.pricing.tax;
        if (+o.pricing.coinsPerBit > 0) p.coinsPerBit = +o.pricing.coinsPerBit;
      }
      if (+o.hpa > 0 && +o.hpa <= 1) st.settings.hpa = +o.hpa;
      if (+o.speedCap > 0) st.settings.speedCap = +o.speedCap;
      st.settings.online = !!o.online;
      st.settings.catalystOnExtras = !!o.catalystOnExtras;
    }
    return { state: st, problems };
  }

  function exportJSON(state, onlyActive) {
    const copy = JSON.parse(JSON.stringify(state));
    copy.settings.hypixel.profiles = [];
    if (onlyActive) copy.setups = copy.setups.filter((s) => s.id === copy.active);
    return JSON.stringify(Object.assign({ app: 'skyminions', exportedAt: new Date().toISOString() }, copy), null, 2);
  }

  function loadPrices() { try { return JSON.parse(localStorage.getItem(KEY_PRICES)) || null; } catch (e) { return null; } }
  function savePrices(p) { try { localStorage.setItem(KEY_PRICES, JSON.stringify(p)); } catch (e) { /* ignore */ } }

  root.Store = { uid, newSetup, defaultState, load, save, sanitizeState, exportJSON, loadPrices, savePrices };
})(window);
