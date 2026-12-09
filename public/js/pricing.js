/*
 * Bazaar price handling.
 *
 * Price types, from your side of the market:
 *   instantBuy  - pay the lowest sell offer now
 *   buyOrder    - bid just above the top bid and wait
 *   instantSell - receive the highest buy order now
 *   sellOrder   - list just under the lowest offer and wait
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./mechanics.js'));
  else root.Pricing = factory(root.Mech);
})(typeof self !== 'undefined' ? self : this, function (Mech) {
  'use strict';

  const REVENUE_METHODS = { sellOrder: 'Sell order', instantSell: 'Instant sell' };
  const COST_METHODS = { buyOrder: 'Buy order', instantBuy: 'Instant buy' };
  const TICK = 0.1;
  const num = (x) => (typeof x === 'number' && isFinite(x) && x > 0 ? x : null);

  /** Raw Bazaar response -> { ID: { instantBuy, buyOrder, instantSell, sellOrder } } */
  function buildPrices(raw) {
    const out = {};
    const products = (raw && raw.products) || {};
    for (const id of Object.keys(products)) {
      const p = products[id];
      const q = p.quick_status || {};
      let instantBuy = num(p.buy_summary && p.buy_summary[0] && p.buy_summary[0].pricePerUnit) || num(q.buyPrice);
      let instantSell = num(p.sell_summary && p.sell_summary[0] && p.sell_summary[0].pricePerUnit) || num(q.sellPrice);
      let swapped = false;
      // Hypixel names these from the buyer's side. Swap if the data looks inverted.
      if (instantBuy && instantSell && instantBuy < instantSell) {
        [instantBuy, instantSell] = [instantSell, instantBuy];
        swapped = true;
      }
      out[id] = {
        instantBuy, instantSell,
        buyOrder: instantSell ? instantSell + TICK : null,
        sellOrder: instantBuy ? Math.max(TICK, instantBuy - TICK) : null,
        swapped,
      };
    }
    return out;
  }

  const DEFAULT_PRICING = () => ({
    revenueMethod: 'sellOrder',
    costMethod: 'buyOrder',
    overrides: {},   // { ITEM: { revenue?, cost? } }
    manual: {},      // { ITEM: coins per unit }
    idMap: {},       // { ITEM: bazaar product id to use instead }
    tax: Mech.CONSTANTS.bazaarTax,
    coinsPerBit: null,
  });

  /**
   * Price for one unit. side: 'revenue' (selling) or 'cost' (buying).
   * Bazaar revenue is net of tax. Missing prices are flagged and counted as zero, never guessed.
   */
  function resolve(id, side, ctx) {
    const pr = ctx.pricing;
    const item = Mech.ITEMS[id] || {};
    if (pr.manual && num(pr.manual[id]) !== null) return { price: pr.manual[id], source: 'manual', method: 'manual', missing: false };
    if (item.bitsItem) {
      const cpb = num(pr.coinsPerBit);
      if (cpb) return { price: Mech.CONSTANTS.fuelBlockBits * cpb, source: 'bits', method: 'bits', missing: false };
      return { price: 0, source: 'none', method: null, missing: true, note: 'Set coins per Bit or enter a manual price.' };
    }
    const methods = side === 'revenue' ? REVENUE_METHODS : COST_METHODS;
    const ov = pr.overrides && pr.overrides[id] && pr.overrides[id][side];
    const method = ov && methods[ov] ? ov : side === 'revenue' ? pr.revenueMethod : pr.costMethod;
    const bzId = (pr.idMap && pr.idMap[id]) || id;
    const row = !item.manualOnly && ctx.prices ? ctx.prices[bzId] : null;
    let v = row ? row[method] : null;
    if (v) {
      if (side === 'revenue') v = v * (1 - (pr.tax || 0));
      return { price: v, source: 'bazaar', method, missing: false };
    }
    if (side === 'revenue' && item.npc) return { price: item.npc, source: 'npc', method: 'npc', missing: false, note: 'NPC sell price' };
    return { price: 0, source: 'none', method, missing: true, note: item.manualOnly ? 'Not sold on the Bazaar. Enter a manual price.' : 'No Bazaar price found for ' + bzId + '.' };
  }

  /** Cheapest way to obtain one unit: buy it or craft it. Recurses through Mech.RECIPES. */
  function craftCost(id, ctx, trail) {
    trail = trail || [];
    const buy = resolve(id, 'cost', ctx);
    const recipe = Mech.RECIPES[id];
    let best = { cost: buy.price, how: 'buy', parts: [], missing: buy.missing ? [id] : [], buyCost: buy.missing ? null : buy.price, craftCost: null };
    if (recipe && trail.indexOf(id) < 0) {
      let total = 0;
      const parts = [], miss = [];
      for (const [ing, qty] of recipe.ing) {
        const sub = craftCost(ing, ctx, trail.concat(id));
        total += sub.cost * qty;
        parts.push({ id: ing, qty, unit: sub.cost, how: sub.how, total: sub.cost * qty });
        miss.push(...sub.missing);
      }
      best.craftCost = miss.length ? null : total;
      if (buy.missing || (!miss.length && total < buy.price)) {
        best = { cost: total, how: 'craft', parts, missing: miss, buyCost: buy.missing ? null : buy.price, craftCost: miss.length ? null : total };
      } else {
        best.parts = parts;
      }
    }
    return best;
  }

  /** Raw ingredients needed for qty of an item, following the cheapest path. [{ id, qty }] */
  function leaves(id, qty, ctx, out) {
    out = out || {};
    const n = craftCost(id, ctx);
    if (n.how === 'craft') n.parts.forEach((p) => leaves(p.id, qty * p.qty, ctx, out));
    else out[id] = (out[id] || 0) + qty;
    return out;
  }

  return { REVENUE_METHODS, COST_METHODS, buildPrices, resolve, craftCost, leaves, DEFAULT_PRICING };
});
