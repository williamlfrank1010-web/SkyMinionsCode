/* Fuel tab: running cost of every fuel, plus craft-versus-buy for Inferno fuel. */
(function (root) {
  'use strict';
  const V = (root.Views = root.Views || {});
  const { Mech, Pricing, Engine } = root;

  function treeRows(id, qty, depth, ctx, out) {
    const n = Pricing.craftCost(id, ctx);
    out.push({ id, qty, depth, unit: n.cost, total: n.cost * qty, how: n.how, missing: n.missing.length > 0, buyCost: n.buyCost, craftCost: n.craftCost, hasRecipe: !!Mech.RECIPES[id] });
    if (n.how === 'craft') n.parts.forEach((p) => treeRows(p.id, p.qty, depth + 1, ctx, out));
  }

  function recipeTable(A, fe, ctx) {
    const r = fe.fuel.recipe, rows = [];
    treeRows(r.gabagool, 1, 0, ctx, rows);
    treeRows('INFERNO_FUEL_BLOCK', r.blocks, 0, ctx, rows);
    treeRows(r.distillate, r.distillateQty, 0, ctx, rows);
    return `<table class="table compact">
      <thead><tr><th>Ingredient</th><th class="r">Qty</th><th class="r">Unit cost</th><th class="r">Subtotal</th><th>Source</th></tr></thead>
      <tbody>${rows.map((x) => `<tr class="${x.missing ? 'row-warn' : ''}">
        <td style="padding-left:${8 + x.depth * 18}px">${x.depth ? '&rsaquo; ' : ''}${A.esc(A.itemName(x.id))}</td>
        <td class="r">${A.num(x.qty, 2)}</td>
        <td class="r">${x.missing ? '<span class="neg">missing</span>' : A.coins(x.unit)}</td>
        <td class="r">${x.missing ? '-' : A.coins(x.total)}</td>
        <td>${x.how}${x.hasRecipe && x.buyCost != null && x.craftCost != null ? `<span class="muted"> buy ${A.coins(x.buyCost)}, craft ${A.coins(x.craftCost)}</span>` : ''}</td></tr>`).join('')}
      </tbody>
      <tfoot><tr class="strong"><td colspan="3">Craft one fuel</td><td class="r">${fe.craft.missing.length ? '<span class="neg">incomplete</span>' : A.coins(fe.craft.total)}</td><td></td></tr></tfoot></table>`;
  }

  V.fuel = {
    render(A) {
      const ctx = A.ctx(), pr = ctx.pricing;
      const general = Mech.FUEL_LIST.filter((f) => f.kind === 'speed' || f.kind === 'multiplier').map((f) => {
        const fe = Engine.fuelEconomics(f, ctx, 'auto');
        const effect = f.kind === 'multiplier' ? `x${f.itemMult} items` : `+${((f.combatSpeed ? f.speed : f.speed) * 100).toFixed(0)}% speed${f.combatSpeed ? ` (+${f.combatSpeed * 100}% combat)` : ''}`;
        return `<tr class="${fe.missing.length ? 'row-warn' : ''}">
          <td><b>${A.esc(f.name)}</b>${f.only ? `<div class="muted small">${f.only.map((o) => Mech.CATALOG[o].name).join(', ')} only</div>` : ''}</td>
          <td>${effect}</td><td class="r">${f.hours == null ? 'Infinite' : f.hours < 1 ? f.hours * 60 + ' min' : f.hours + ' h'}</td>
          <td class="r">${fe.missing.length ? '<span class="neg">no price</span>' : A.coins(f.infinite ? fe.upfront : fe.unitCost)}</td>
          <td class="r">${f.infinite ? '0' : A.num(fe.consumedPerDay, 2)}</td>
          <td class="r"><b>${f.infinite ? '0' : A.coins(fe.costPerDay)}</b></td>
          <td class="muted small">${A.esc(f.note || '')}</td></tr>`;
      }).join('');

      const inferno = Mech.infernoFuels().map((f) => ({ f, fe: Engine.fuelEconomics(f, ctx, 'auto') })).map(({ f, fe }) => {
        const craftTxt = fe.craft.missing.length ? '<span class="neg">incomplete</span>' : A.coins(fe.craft.total);
        const cheaper = fe.buy && !fe.craft.missing.length ? (fe.craftIsCheaper ? 'Craft' : 'Buy') : fe.buy ? 'Buy' : fe.craft.missing.length ? '-' : 'Craft';
        return `<tr>
          <td><b>${A.esc(f.name)}</b><div class="muted small">${Mech.GABAGOOL_TIERS[f.rarity].mult}x speed${f.hasRare ? ', rare drops' : ''}</div></td>
          <td class="r">${craftTxt}</td>
          <td class="r"><input class="mini" type="number" min="0" step="any" placeholder="price" data-set="settings.pricing.manual.${f.key}" data-type="numOrDel" value="${pr.manual[f.key] || ''}" title="Price of the finished fuel. Leave empty if unknown."></td>
          <td>${cheaper}</td><td class="r">${A.coins(fe.unitCost)}</td><td class="r"><b>${A.coins(fe.costPerDay)}</b></td></tr>
        <tr class="detail"><td colspan="6"><details><summary>Recipe and ingredient costs</summary>${recipeTable(A, fe, ctx)}
          ${f.hasRare ? `<p class="muted small">Leaves one Hypergolic Ionized Ceramics when it expires, counted as ${A.coins(fe.credit)} per day of revenue.</p>` : ''}</details></td></tr>`;
      }).join('');

      return `
      <div class="toolbar"><div><h2>Fuel</h2>
        <p class="muted">Cost per minion per day at the current Bazaar prices. Each minion takes one fuel.</p></div></div>
      <section class="panel"><h3>Speed fuels and catalysts</h3>
        <div class="table-wrap"><table class="table">
          <thead><tr><th>Fuel</th><th>Effect</th><th class="r">Lasts</th><th class="r">Price</th><th class="r">Used per day</th><th class="r">Cost per day</th><th>Notes</th></tr></thead>
          <tbody>${general}</tbody></table></div>
        <p class="muted small">Infinite fuels show their one-off price and cost nothing per day. Catalysts and Tasty Cheese multiply the items produced and do not change speed. Speed fuels add to other speed bonuses.</p>
      </section>
      <div class="grid two">
        <section class="panel"><h3>Purchase methods</h3>
          <div class="form-grid one">
            <label>Buying ingredients and fuel<select data-set="settings.pricing.costMethod">${A.options(Pricing.COST_METHODS, pr.costMethod)}</select></label>
            <label>Selling items<select data-set="settings.pricing.revenueMethod">${A.options(Pricing.REVENUE_METHODS, pr.revenueMethod)}</select></label>
            <label>Coins per Bit (Inferno Fuel Block costs 75 Bits)<input type="number" min="0" step="any" data-set="settings.pricing.coinsPerBit" data-type="numOrDel" value="${pr.coinsPerBit || ''}"></label>
          </div></section>
        <section class="panel"><h3>Bazaar price types</h3>
          <dl class="kv small">
            <dt>Instant buy</dt><dd>Pay the lowest sell offer now.</dd>
            <dt>Buy order</dt><dd>Bid just above the top bid and wait. Cheaper, but not guaranteed.</dd>
            <dt>Instant sell</dt><dd>Receive the highest buy order now.</dd>
            <dt>Sell order</dt><dd>List just under the lowest offer and wait. Higher return, slower.</dd>
          </dl></section>
      </div>
      <section class="panel"><h3>Inferno Minion fuel <span>24 hours each</span></h3>
        <div class="table-wrap"><table class="table fuels">
          <thead><tr><th>Fuel</th><th class="r">Craft cost</th><th class="r">Buy price</th><th>Cheaper</th><th class="r">Cost used</th><th class="r">Per day</th></tr></thead>
          <tbody>${inferno}</tbody></table></div>
        <p class="muted small">Recipe: one Gabagool (Fuel, Heavy or Hypergolic), 2 Inferno Fuel Blocks and 6 distillates. Finished fuel is not on the Bazaar, so enter its price to compare it with crafting.</p>
      </section>`;
    },
  };
})(window);
