/* Dashboard */
(function (root) {
  'use strict';
  const V = (root.Views = root.Views || {});
  const { Charts, Pricing } = root;

  V.dashboard = {
    render(A) {
      const isl = A.evalIsland();
      const T = isl.totals;
      const setup = A.setup();
      const P = A.state.settings.pricing;
      const notes = [];
      if (!A.prices.fetchedAt) notes.push('No Bazaar prices loaded. Check that the server is running, or enter prices under Prices.');
      else if (A.prices.stale) notes.push(`Bazaar data is stale (${A.esc(A.prices.error || 'API unreachable')}). Last update ${A.timeAgo(A.prices.fetchedAt)}.`);
      if (isl.missing.length) notes.push(`Missing prices, counted as zero: ${isl.missing.map((i) => A.esc(A.itemName(i))).join(', ')}. <a href="#prices">Enter prices</a>`);
      isl.warnings.forEach((w) => notes.push(A.esc(w)));
      isl.results.forEach((r) => r.issues.forEach((x) => notes.push(`${A.esc(r.label)}: ${A.esc(x)}`)));

      const active = isl.results.filter((r) => !r.error && r.qty > 0);
      const name = (r) => r.label + (r.qty > 1 ? ` x${r.qty}` : '');
      const revByMinion = active.map((r) => ({ label: name(r), value: r.totals.grossPerDay }));
      const profitByMinion = active.map((r) => ({ label: name(r), value: r.totals.netPerDay }));
      const fuelBars = isl.fuels.filter((f) => f.costPerDay > 0).map((f) => ({ label: f.name, value: f.costPerDay }));
      const projection = [
        { label: 'Hour', value: T.netPerHour }, { label: 'Day', value: T.netPerDay },
        { label: 'Week', value: T.netPerWeek }, { label: 'Month', value: T.netPerMonth },
      ];
      const setupCompare = A.state.setups.map((s) => ({ label: s.name, value: A.evalIsland(s).totals.netPerDay }));
      const who = (r) => (r ? `${A.esc(r.label)}, ${A.coins(r.totals.netPerDay)} per day` : '-');
      const taxTxt = (P.tax * 100).toFixed(3).replace(/\.?0+$/, '');
      const stat = (t, v, cls, sub) => `<div class="stat"><span class="stat-t">${t}</span><span class="stat-v ${cls || ''}" title="${A.full(v)}">${A.coins(v)}</span>${sub ? `<span class="stat-s">${sub}</span>` : ''}</div>`;
      const inferno = isl.count > 0;

      return `
      <div class="headline">
        <div class="headline-main">
          <span class="headline-k">Total net profit per day</span>
          <span class="headline-v ${A.signCls(T.netPerDay)}" title="${A.full(T.netPerDay)}">${A.coins(T.netPerDay)}</span>
          <span class="headline-s">${A.esc(setup.name)}. Selling: ${A.esc(Pricing.REVENUE_METHODS[P.revenueMethod])}. Buying: ${A.esc(Pricing.COST_METHODS[P.costMethod])}. Bazaar tax ${taxTxt}%.</span>
        </div>
        <dl class="periods">
          <div><dt>Per hour</dt><dd class="${A.signCls(T.netPerHour)}">${A.coins(T.netPerHour)}</dd></div>
          <div><dt>Per week</dt><dd class="${A.signCls(T.netPerWeek)}">${A.coins(T.netPerWeek)}</dd></div>
          <div><dt>Per month (30 days)</dt><dd class="${A.signCls(T.netPerMonth)}">${A.coins(T.netPerMonth)}</dd></div>
        </dl>
      </div>
      ${notes.length ? `<div class="notice">${notes.map((n) => `<p>${n}</p>`).join('')}</div>` : ''}
      <div class="stats">
        <div class="stat"><span class="stat-t">Minions</span><span class="stat-v">${T.minions}</span><span class="stat-s">${active.length} configured types</span></div>
        ${inferno ? `<div class="stat"><span class="stat-t">Inferno minions</span><span class="stat-v">${T.inferno}</span><span class="stat-s">Rising Celsius +${(isl.rising.bonus * 100).toFixed(0)}%${setup.island.countOverride != null ? ', manual count' : ''}</span></div>` : ''}
        <div class="stat"><span class="stat-t">Actions per hour</span><span class="stat-v">${A.num(T.actionsPerHour, 0)}</span><span class="stat-s">all minions</span></div>
        ${stat('Gross revenue per day', T.grossPerDay)}
        ${stat('Fuel cost per day', -T.fuelCostPerDay, 'neg', `${A.num(T.fuelPerDay, 1)} fuel items per day`)}
        ${stat('Net profit per hour', T.netPerHour, A.signCls(T.netPerHour))}
      </div>
      <div class="grid two">
        <section class="panel">
          <h3>Highlights</h3>
          <dl class="kv">
            <dt>Most profitable minion</dt><dd>${who(isl.best)}</dd>
            <dt>Least profitable minion</dt><dd>${who(isl.worst)}</dd>
            <dt>Most valuable material</dt><dd>${isl.topItem ? `${A.esc(isl.topItem.name)}, ${A.coins(isl.topItem.revPerDay)} per day` : '-'}</dd>
            <dt>Most expensive fuel</dt><dd>${isl.priciestFuel ? `${A.esc(isl.priciestFuel.name)}, ${A.coins(isl.priciestFuel.costPerDay)} per day` : '-'}</dd>
          </dl>
          <p class="muted small top">See the <a href="#materials">Materials</a> tab for everything produced and used per day.</p>
        </section>
        <section class="panel"><h3>Net profit over time</h3>${Charts.columns(projection, A.coins)}</section>
      </div>
      <div class="grid two">
        <section class="panel"><h3>Revenue by minion <span>per day</span></h3>${Charts.bars(revByMinion, A.coins)}</section>
        <section class="panel"><h3>Revenue by item <span>per day</span></h3>${Charts.donut(isl.items.map((i) => ({ label: i.name, value: i.revPerDay })), A.coins, 'gross per day')}</section>
      </div>
      <div class="grid two">
        <section class="panel"><h3>Fuel cost <span>per day</span></h3>${fuelBars.length ? Charts.bars(fuelBars, A.coins) : '<p class="empty">No consumable fuel in use.</p>'}</section>
        <section class="panel"><h3>Net profit by minion <span>per day</span></h3>${Charts.bars(profitByMinion, A.coins)}</section>
      </div>
      <section class="panel"><h3>Setups compared <span>net profit per day at current prices</span></h3>${Charts.bars(setupCompare, A.coins)}</section>`;
    },
  };
})(window);
