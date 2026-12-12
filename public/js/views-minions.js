/* Minions tab: one configuration card per minion, with its own breakdown. */
(function (root) {
  'use strict';
  const V = (root.Views = root.Views || {});
  const { Mech, Engine } = root;
  let addType = 'cobblestone';

  function typeOptions(A, sel) {
    const groups = {};
    Object.keys(Mech.CATALOG).forEach((id) => { const c = Mech.CATALOG[id]; (groups[c.cat] = groups[c.cat] || []).push([id, c.name]); });
    const custom = A.state.customTypes;
    const html = ['farming', 'mining', 'combat', 'foraging', 'fishing'].map((cat) =>
      `<optgroup label="${Mech.CATEGORIES[cat]}">${groups[cat].sort((a, b) => a[1].localeCompare(b[1])).map(([id, n]) => `<option value="${id}" ${id === sel ? 'selected' : ''}>${n} Minion</option>`).join('')}</optgroup>`).join('');
    return html + (custom.length ? `<optgroup label="Custom">${custom.map((c) => `<option value="${c.id}" ${c.id === sel ? 'selected' : ''}>${A.esc(c.name)}</option>`).join('')}</optgroup>` : '');
  }
  function fuelOptions(A, type, sel) {
    const list = Engine.allowedFuels(type);
    const grp = (title, items) => items.length ? `<optgroup label="${title}">${items.map((f) => `<option value="${f.key}" ${f.key === sel ? 'selected' : ''}>${A.esc(f.name)}</option>`).join('')}</optgroup>` : '';
    const inferno = ['rare', 'epic', 'legendary'].map((r) => grp(`${Mech.GABAGOOL_TIERS[r].label} Inferno fuel (${Mech.GABAGOOL_TIERS[r].mult}x speed)`, list.filter((f) => f.rarity === r))).join('');
    return grp('Speed fuels', list.filter((f) => f.kind === 'none' || f.kind === 'speed')) + grp('Catalysts (more items, same speed)', list.filter((f) => f.kind === 'multiplier')) + inferno;
  }
  function upOptions(type, sel) {
    return Engine.allowedUpgrades(type).map((k) => `<option value="${k}" ${k === sel ? 'selected' : ''}>${Mech.UPGRADES[k].name}</option>`).join('');
  }
  const tierOptions = (type, sel) => type.times.map((t, i) => `<option value="${i + 1}" ${i + 1 === +sel ? 'selected' : ''}>Tier ${Mech.ROMAN[i + 1]} (${t}s)</option>`).join('');

  function dropTable(A, r) {
    return `<div class="table-wrap"><table class="table">
      <thead><tr><th>Item</th><th class="r">Chance per harvest</th><th class="r">Per hour</th><th class="r">Per day</th><th class="r">Sell price</th><th class="r">Buy price</th><th class="r">Revenue per day</th></tr></thead>
      <tbody>${r.rows.map((x) => `<tr class="${x.missing ? 'row-warn' : ''}">
        <td>${A.esc(x.name)}${x.tags.length ? `<span class="muted"> ${A.esc(x.tags.join(', '))}</span>` : ''}</td>
        <td class="r" title="${x.chance != null ? A.sci(x.chance) : ''}">${x.chance == null ? '<span class="muted">fixed</span>' : x.chance >= 0.01 ? A.pct(x.chance, x.chance >= 0.995 ? 0 : 1) : A.oneIn(x.chance)}</td>
        <td class="r">${A.sci(x.perHour)}</td><td class="r">${A.sci(x.perDay)}</td>
        <td class="r">${x.missing ? `<input class="mini" type="number" min="0" step="any" placeholder="enter price" data-set="settings.pricing.manual.${x.id}" data-type="numOrDel" title="${A.esc(x.note || '')}">` : A.coins(x.sellPrice)}</td>
        <td class="r">${x.buyPrice ? A.coins(x.buyPrice) : '<span class="muted">-</span>'}</td>
        <td class="r ${A.signCls(x.revPerDay)}">${A.coins(x.revPerDay)}</td></tr>`).join('')}
      ${r.fuel.credit ? `<tr><td>Hypergolic Ionized Ceramics <span class="muted">from expired fuel</span></td><td></td><td class="r">${A.sci(r.fuel.consumedPerDay / 24)}</td><td class="r">${A.sci(r.fuel.consumedPerDay)}</td><td colspan="2"></td><td class="r pos">${A.coins(r.fuel.credit)}</td></tr>` : ''}
      </tbody>
      <tfoot>
        <tr><td colspan="6">Gross revenue per day, one minion</td><td class="r">${A.coins(r.grossPerDay)}</td></tr>
        <tr><td colspan="6">Fuel cost per day (${A.esc(r.fuel.how)})</td><td class="r neg">${A.coins(-r.fuelCostPerDay)}</td></tr>
        <tr class="strong"><td colspan="6">Net profit per day, one minion</td><td class="r ${A.signCls(r.netPerDay)}">${A.coins(r.netPerDay)}</td></tr>
      </tfoot></table></div>`;
  }

  function speedTable(A, sp) {
    return `<table class="table compact"><tbody>
      <tr><td>Base time between actions</td><td class="r">${sp.base} s</td></tr>
      ${sp.mods.map((m) => `<tr><td>${A.esc(m.label)}</td><td class="r">+${(m.value * 100).toFixed(1)}%</td></tr>`).join('')}
      <tr class="sub"><td>Additive total${sp.capped ? ` (capped at ${(sp.cap * 100).toFixed(0)}%)` : ''}</td><td class="r">+${(sp.additive * 100).toFixed(1)}%</td></tr>
      ${sp.fuelMult ? `<tr><td>Inferno fuel multiplier</td><td class="r">x${sp.fuelFactor}</td></tr>` : ''}
      <tr class="strong"><td>Time between actions</td><td class="r">${A.num(sp.finalTime, 3)} s</td></tr>
      <tr><td>Actions per minute / hour / day</td><td class="r">${A.num(sp.actionsPerMin, 2)} / ${A.num(sp.actionsPerHour, 1)} / ${A.num(sp.actionsPerDay, 0)}</td></tr>
      <tr><td>Harvests per day (every second action)</td><td class="r">${A.num(sp.harvestsPerDay, 0)}</td></tr>
      </tbody></table><p class="formula">${A.esc(sp.formula)}</p>`;
  }

  function fuelNote(A, r) {
    const f = r.fuel;
    if (!f.fuel || f.fuel.kind === 'none') return '<p class="muted">No fuel.</p>';
    if (f.infinite) return `<p class="muted">${A.esc(f.fuel.name)} is reusable, so it has no running cost.${f.upfront ? ` One-off price ${A.coins(f.upfront)}.` : ''}</p>${f.fuel.note ? `<p class="muted small">${A.esc(f.fuel.note)}</p>` : ''}`;
    return `<p class="muted">Cost per item ${A.coins(f.unitCost)}${f.fuel.kind === 'inferno' ? `, ${A.esc(f.how)}` : ''}. Lasts ${f.fuel.hours} hours, so ${A.num(f.consumedPerDay, 2)} per day, ${A.coins(f.costPerDay)} per day.
      ${f.craftIsCheaper != null ? `${f.craftIsCheaper ? 'Crafting' : 'Buying'} is cheaper by ${A.coins(f.savings)}.` : ''}</p>`;
  }

  function card(A, m, r, idx, total) {
    const type = r.type;
    const id = `data-mid="${m.id}"`;
    const title = type ? `${type.name} Minion` : 'Minion';
    const issues = r.issues.length ? `<div class="notice error">${r.issues.map(A.esc).join('<br>')}</div>` : '';
    const miss = r.missing && r.missing.length ? `<div class="notice">Missing prices: ${r.missing.map((i) => A.esc(A.itemName(i))).join(', ')}</div>` : '';
    if (!type) return `<article class="card minion invalid"><p>${issues}</p><button class="btn small danger" data-action="del" data-id="${m.id}">Remove</button></article>`;
    const fuel = Mech.getFuel(m.fuel);
    const summary = r.error ? '' : `<div class="card-sum">
        <div><span>Time per action</span><b>${A.num(r.speed.finalTime, 2)} s</b></div>
        <div><span>Gross per day</span><b>${A.coins(r.grossPerDay)}</b></div>
        <div><span>Fuel per day</span><b class="neg">${A.coins(-r.fuelCostPerDay)}</b></div>
        <div><span>Net per day</span><b class="${A.signCls(r.netPerDay)}">${A.coins(r.netPerDay)}</b></div>
        <div class="total"><span>${r.qty} minion${r.qty === 1 ? '' : 's'}</span><b class="${A.signCls(r.totals.netPerDay)}">${A.coins(r.totals.netPerDay)} per day</b></div></div>`;
    return `<article class="card minion${r.error ? ' invalid' : ''}">
      <header class="m-head">
        <input class="m-name" ${id} data-field="name" value="${A.esc(m.name)}" placeholder="${A.esc(title)}" aria-label="Name">
        <div class="qty">
          <button class="icon" data-action="qty" data-id="${m.id}" data-d="-1" title="Remove one">-</button>
          <input type="number" min="0" step="1" ${id} data-field="quantity" data-type="int" value="${m.quantity}" aria-label="Number of minions">
          <button class="icon" data-action="qty" data-id="${m.id}" data-d="1" title="Add one">+</button>
        </div>
        <div class="m-actions">
          <button class="btn small" data-action="mup" data-id="${m.id}" ${idx === 0 ? 'disabled' : ''}>Up</button>
          <button class="btn small" data-action="mdown" data-id="${m.id}" ${idx === total - 1 ? 'disabled' : ''}>Down</button>
          <button class="btn small" data-action="dup" data-id="${m.id}">Duplicate</button>
          <button class="btn small danger" data-action="del" data-id="${m.id}">Remove</button>
        </div>
      </header>
      ${issues}${miss}
      ${type.note ? `<p class="muted small">${A.esc(type.note)}</p>` : ''}
      <div class="form-grid">
        <label>Minion<select ${id} data-field="type">${typeOptions(A, m.type)}</select></label>
        <label>Tier<select ${id} data-field="tier" data-type="int">${tierOptions(type, m.tier)}</select></label>
        <label>Fuel<select ${id} data-field="fuel">${fuelOptions(A, type, m.fuel)}</select></label>
        <label>Fuel source<select ${id} data-field="fuelAcquire" ${fuel && fuel.kind === 'inferno' ? '' : 'disabled'}>
          <option value="auto" ${m.fuelAcquire === 'auto' ? 'selected' : ''}>Cheapest</option>
          <option value="craft" ${m.fuelAcquire === 'craft' ? 'selected' : ''}>Craft from Bazaar ingredients</option>
          <option value="buy" ${m.fuelAcquire === 'buy' ? 'selected' : ''}>Buy finished fuel</option></select></label>
        <label>Upgrade slot 1<select ${id} data-field="up0">${upOptions(type, m.upgrades[0])}</select></label>
        <label>Upgrade slot 2<select ${id} data-field="up1">${upOptions(type, m.upgrades[1])}</select></label>
        <label class="check"><input type="checkbox" ${id} data-field="mithrilInfusion" data-type="bool" ${m.mithrilInfusion ? 'checked' : ''}> Mithril Infusion (+10%)</label>
        <label class="check"><input type="checkbox" ${id} data-field="freeWill" data-type="bool" ${m.freeWill ? 'checked' : ''}> Free Will (+10%)</label>
        ${type.inferno ? `<label class="check"><input type="checkbox" ${id} data-field="eyedrops" data-type="bool" ${m.eyedrops ? 'checked' : ''}> Capsaicin Eyedrops (+30% rare drops)</label>` : ''}
        <label>Extra speed (%)<input type="number" step="any" ${id} data-field="extraSpeedPct" data-type="num" value="${m.extraSpeedPct}"></label>
        <label class="wide">Notes<input ${id} data-field="notes" value="${A.esc(m.notes)}" placeholder="Optional"></label>
      </div>
      ${summary}
      ${r.error ? '' : `<details data-mid="${m.id}" ${m.open ? 'open' : ''}>
        <summary>Calculation and drops</summary>
        <div class="grid two inner">
          <div><h4>Action speed</h4>${speedTable(A, r.speed)}</div>
          <div><h4>Fuel</h4>${fuelNote(A, r)}</div>
        </div>
        <h4>Items per minion</h4>${dropTable(A, r)}
      </details>`}
    </article>`;
  }

  V.minions = {
    render(A) {
      const su = A.setup();
      const isl = A.evalIsland();
      return `
      <div class="toolbar">
        <div>
          <h2>${A.esc(su.name)}</h2>
          <p class="muted">${isl.totals.minions} minions, net ${A.coins(isl.totals.netPerDay)} per day</p>
        </div>
        <div class="btn-row">
          <select id="add-type" aria-label="Minion type to add">${typeOptions(A, addType)}</select>
          <button class="btn primary" data-action="add">Add minion</button>
        </div>
      </div>
      <p class="muted small">A minion has one fuel slot and two upgrade slots. Catalysts and Plasma Bucket are fuels, so they replace each other. Use Extra speed for bonuses that are not listed. Minions missing from the list can be added under Settings as custom types.</p>
      ${su.minions.length ? su.minions.map((m, i) => card(A, m, isl.results[i], i, su.minions.length)).join('') : '<div class="panel empty">No minions yet. Pick a type above and add one.</div>'}`;
    },
    after(A, host) {
      host.querySelectorAll('details[data-mid]').forEach((d) => d.addEventListener('toggle', () => {
        const m = A.minion(d.dataset.mid);
        if (m) { m.open = d.open; root.Store.save(A.state); }
      }));
      const sel = host.querySelector('#add-type');
      if (sel) sel.addEventListener('change', () => { addType = sel.value; });
    },
  };

  const App = () => root.App;
  const list = () => App().setup().minions;
  Object.assign(root.App.actions, {
    add() {
      const sel = document.getElementById('add-type');
      if (sel && sel.value) addType = sel.value;
      list().push(Engine.defaultMinion({ type: addType }, App().state.customTypes));
      App().update();
    },
    qty(d) { const m = App().minion(d.id); m.quantity = Math.max(0, (m.quantity | 0) + Number(d.d)); App().update(); },
    dup(d) {
      const l = list(), i = l.findIndex((m) => m.id === d.id);
      const c = JSON.parse(JSON.stringify(l[i]));
      c.id = 'm' + root.Store.uid();
      c.name = l[i].name ? l[i].name + ' copy' : '';
      l.splice(i + 1, 0, c);
      App().update();
    },
    del(d) {
      const l = list(), i = l.findIndex((m) => m.id === d.id);
      if (!confirm('Remove "' + (l[i].name || 'this minion') + '"?')) return;
      l.splice(i, 1);
      App().update();
    },
    mup(d) { const l = list(), i = l.findIndex((m) => m.id === d.id); if (i > 0) { [l[i - 1], l[i]] = [l[i], l[i - 1]]; App().update(); } },
    mdown(d) { const l = list(), i = l.findIndex((m) => m.id === d.id); if (i < l.length - 1) { [l[i + 1], l[i]] = [l[i], l[i + 1]]; App().update(); } },
  });
})(window);
