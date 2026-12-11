/* Prices tab: Bazaar status, price methods, and prices for the items the current setup uses. */
(function (root) {
  'use strict';
  const V = (root.Views = root.Views || {});
  const { Mech, Pricing, Engine } = root;
  let search = '';

  const methodSel = (id, side, methods, cur) =>
    `<select class="mini" data-set="settings.pricing.overrides.${id}.${side}"><option value="">Global</option>${Object.keys(methods).map((k) => `<option value="${k}" ${cur === k ? 'selected' : ''}>${methods[k]}</option>`).join('')}</select>`;

  V.prices = {
    render(A) {
      const pr = A.state.settings.pricing, ctx = A.ctx(), P = A.prices;
      const isl = A.evalIsland();
      const ids = Engine.usedItems(isl).sort((a, b) => A.itemName(a).localeCompare(A.itemName(b)));
      const rows = ids.map((id) => {
        const it = Mech.ITEMS[id] || {}, bzId = pr.idMap[id] || id, row = ctx.prices[bzId];
        const ov = pr.overrides[id] || {};
        const status = pr.manual[id] ? 'Manual' : it.bitsItem ? (Pricing.resolve(id, 'revenue', ctx).missing ? 'Needs Bits value' : 'From Bits')
          : row ? 'Bazaar' : it.npc ? 'NPC price' : 'Missing';
        return `<tr class="${status === 'Missing' ? 'row-warn' : ''}">
          <td>${A.esc(A.itemName(id))}</td>
          <td><input class="mini id" data-set="settings.pricing.idMap.${id}" value="${A.esc(pr.idMap[id] || '')}" placeholder="${A.esc(id)}"></td>
          <td class="r">${row && row.instantBuy ? A.coins(row.instantBuy) : '-'}</td>
          <td class="r">${row && row.buyOrder ? A.coins(row.buyOrder) : '-'}</td>
          <td class="r">${row && row.sellOrder ? A.coins(row.sellOrder) : '-'}</td>
          <td class="r">${row && row.instantSell ? A.coins(row.instantSell) : '-'}</td>
          <td><input class="mini" type="number" min="0" step="any" data-set="settings.pricing.manual.${id}" data-type="numOrDel" value="${pr.manual[id] || ''}"></td>
          <td>${methodSel(id, 'revenue', Pricing.REVENUE_METHODS, ov.revenue)}</td>
          <td>${methodSel(id, 'cost', Pricing.COST_METHODS, ov.cost)}</td>
          <td class="muted">${status}</td></tr>`;
      }).join('');
      const q = search.trim().toUpperCase();
      const hits = q.length >= 2 ? Object.keys(ctx.prices).filter((k) => k.includes(q)).slice(0, 30) : [];
      const updated = P.fetchedAt ? `${A.timeAgo(P.fetchedAt)} (${new Date(P.fetchedAt).toLocaleTimeString()})` : 'never';
      return `
      <div class="toolbar">
        <div><h2>Prices</h2>
          <p class="muted">Source: Hypixel Bazaar API. Last updated ${updated}. ${P.products || Object.keys(ctx.prices).length} products loaded.</p></div>
        <button class="btn" data-action="refresh-now">Refresh</button>
      </div>
      ${P.error ? `<div class="notice">${A.esc(P.error)}${P.fetchedAt ? ' The last known prices are shown.' : ''}</div>` : ''}
      <section class="panel">
        <h3>Global methods</h3>
        <div class="form-grid">
          <label>Selling items<select data-set="settings.pricing.revenueMethod">${A.options(Pricing.REVENUE_METHODS, pr.revenueMethod)}</select></label>
          <label>Buying fuel and ingredients<select data-set="settings.pricing.costMethod">${A.options(Pricing.COST_METHODS, pr.costMethod)}</select></label>
          <label>Bazaar sell tax<select data-set="settings.pricing.tax" data-type="num">${[[0.0125, '1.25% (default)'], [0.01125, '1.125% (Bazaar Flipper I)'], [0.01, '1% (Bazaar Flipper II)'], [0, '0% (ignore tax)']].map(([v, l]) => `<option value="${v}" ${Math.abs(pr.tax - v) < 1e-9 ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
        </div>
        <p class="muted small">Prices are per unit before tax. Tax reduces revenue only. A manual price overrides everything, then an item override, then the global method. If an item shows Missing, its Bazaar id is probably different: search for it below and type the right id into the Bazaar id column, or enter a price by hand.</p>
      </section>
      <section class="panel"><h3>Items in this setup</h3>
        ${rows ? `<div class="table-wrap"><table class="table">
          <thead><tr><th>Item</th><th>Bazaar id</th><th class="r">Instant buy</th><th class="r">Buy order</th><th class="r">Sell order</th><th class="r">Instant sell</th><th>Manual price</th><th>Selling override</th><th>Buying override</th><th>Status</th></tr></thead>
          <tbody>${rows}</tbody></table></div>` : '<p class="empty">Add minions to see their items here.</p>'}
      </section>
      <section class="panel">
        <h3>Find a Bazaar id</h3>
        <div class="form-grid one"><label>Search, at least 2 characters<input data-custom="price-search" value="${A.esc(search)}"></label></div>
        ${hits.length ? `<div class="chips">${hits.map((h) => `<code class="chip">${A.esc(h)}</code>`).join('')}</div>` : q.length >= 2 ? '<p class="muted">No matching ids in the loaded data.</p>' : ''}
      </section>`;
    },
  };
  Object.assign(root.App.actions, {
    'refresh-now': () => root.App.refreshPrices(true),
    'price-search'(d, el) { search = el.value; root.App.renderView(); },
  });
})(window);
