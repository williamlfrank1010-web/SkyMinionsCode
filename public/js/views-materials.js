/* Materials tab: everything the current setup produces and consumes in a day. */
(function (root) {
  'use strict';
  const V = (root.Views = root.Views || {});
  let view = 'day';
  const FACTOR = { hour: 1 / 24, day: 1, week: 7, month: 30 };
  const LABEL = { hour: 'hour', day: 'day', week: 'week', month: '30 days' };

  V.materials = {
    render(A) {
      const isl = A.evalIsland();
      const f = FACTOR[view];
      const sources = (o) => Object.keys(o.from).sort((a, b) => o.from[b] - o.from[a]).map((k) => `${A.esc(k)} (${A.sci(o.from[k] * f)})`).join(', ');
      const total = isl.items.reduce((s, i) => s + i.revPerDay, 0);
      const cost = isl.consumed.reduce((s, i) => s + i.costPerDay, 0);
      const gen = isl.items.map((i) => `<tr class="${A.prices.fetchedAt && i.revPerDay === 0 ? 'row-warn' : ''}">
          <td>${A.esc(i.name)}</td><td class="r">${A.sci(i.perDay * f)}</td><td class="r">${A.coins(i.revPerDay * f)}</td>
          <td class="r muted">${total ? (i.revPerDay / total * 100).toFixed(1) + '%' : '-'}</td><td class="muted small">${sources(i)}</td></tr>`).join('');
      const used = isl.consumed.map((i) => `<tr><td>${A.esc(i.name)}</td><td class="r">${A.sci(i.perDay * f)}</td><td class="r neg">${A.coins(-i.costPerDay * f)}</td><td class="muted small">${sources(i)}</td></tr>`).join('');
      return `
      <div class="toolbar"><div><h2>Materials</h2>
        <p class="muted">Everything ${A.esc(A.setup().name)} produces and uses, for all minions together. Compacting upgrades turn items into their enchanted form here.</p></div>
        <label>Show per<select data-custom="mat-view">${Object.keys(LABEL).map((k) => `<option value="${k}" ${k === view ? 'selected' : ''}>${LABEL[k]}</option>`).join('')}</select></label>
      </div>
      <section class="panel"><h3>Produced <span>per ${LABEL[view]}, sorted by value</span></h3>
        ${isl.items.length ? `<div class="table-wrap"><table class="table">
          <thead><tr><th>Material</th><th class="r">Amount</th><th class="r">Value</th><th class="r">Share</th><th>From</th></tr></thead>
          <tbody>${gen}</tbody>
          <tfoot><tr class="strong"><td colspan="2">Total value</td><td class="r">${A.coins(total * f)}</td><td colspan="2"></td></tr></tfoot></table></div>` : '<p class="empty">No minions configured.</p>'}
      </section>
      <section class="panel"><h3>Used as fuel <span>per ${LABEL[view]}</span></h3>
        ${isl.consumed.length ? `<div class="table-wrap"><table class="table">
          <thead><tr><th>Material</th><th class="r">Amount</th><th class="r">Cost</th><th>Used by</th></tr></thead>
          <tbody>${used}</tbody>
          <tfoot><tr class="strong"><td colspan="2">Total cost</td><td class="r neg">${A.coins(-cost * f)}</td><td></td></tr></tfoot></table></div>` : '<p class="empty">No consumable fuel in use. Reusable fuels such as Plasma Bucket are not counted.</p>'}
      </section>`;
    },
  };
  Object.assign(root.App.actions, { 'mat-view'(d, el) { view = el.value; root.App.renderView(); } });
})(window);
