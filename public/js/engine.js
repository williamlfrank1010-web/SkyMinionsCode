/*
 * SkyMinions calculation engine. No DOM and no network access.
 *
 *   additive = Rising Celsius (Inferno only) + upgrades + permanent upgrades + island buffs + fuel speed
 *   additive = min(additive, cap)
 *   time     = base / ((1 + additive) * (1 + infernoFuelMultiplier))
 *   harvests = actions * harvestsPerAction
 *   items    = harvests * itemsPerHarvest        (fixed amounts; only Inferno rare drops are chance-based)
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./mechanics.js'), require('./pricing.js'));
  else root.Engine = factory(root.Mech, root.Pricing);
})(typeof self !== 'undefined' ? self : this, function (Mech, Pricing) {
  'use strict';

  const C = Mech.CONSTANTS;
  const itemName = Mech.itemName;
  const uid = () => 'm' + Math.random().toString(36).slice(2, 9);

  /* ------------------------------------------------------------ Defaults */
  function defaultMinion(over, custom) {
    const m = Object.assign({
      id: uid(), type: 'cobblestone', name: '', tier: 0, fuel: 'none', upgrades: ['none', 'none'],
      mithrilInfusion: false, freeWill: false, extraSpeedPct: 0, eyedrops: false,
      quantity: 1, fuelAcquire: 'auto', notes: '',
    }, over || {});
    const t = Mech.minionType(m.type, custom);
    if (t && !(m.tier >= 1 && m.tier <= t.times.length)) m.tier = t.times.length;
    return m;
  }

  function defaultIsland() {
    return { countOverride: null, beaconTier: 0, scorchedCrystal: false, postcard: false, extraSpeedPct: 0,
      farmCrystal: 'none', woodcuttingCrystal: false, mithrilCrystal: false, winterCrystal: false, uniqueFarming: null };
  }

  function defaultContext() {
    return {
      pricing: Pricing.DEFAULT_PRICING(), prices: {}, island: defaultIsland(), rareMult: 1,
      harvestsPerAction: C.harvestsPerAction, speedCap: C.additiveSpeedCap,
      online: false, catalystOnExtras: false, customTypes: [],
    };
  }

  /* ------------------------------------------------------------ Rules */
  function upgradeAllowed(key, type) {
    const u = Mech.UPGRADES[key];
    if (!u) return false;
    if (u.only && !u.only.includes(type.id)) return false;
    if (u.cats && !u.cats.includes(type.cat)) return false;
    if (u.mobOnly && !type.mob) return false;
    if (u.notInferno && type.inferno) return false;
    return true;
  }
  function fuelAllowed(f, type) {
    if (!f) return false;
    if (f.kind === 'inferno') return !!type.inferno;
    if (f.only && !f.only.includes(type.id)) return false;
    return true;
  }
  const allowedUpgrades = (type) => Object.keys(Mech.UPGRADES).filter((k) => upgradeAllowed(k, type));
  const allowedFuels = (type) => Mech.FUEL_LIST.filter((f) => fuelAllowed(f, type));

  /** Brings a minion back into a valid state after its type changed. */
  function fixMinion(m, custom) {
    const t = Mech.minionType(m.type, custom);
    if (!t) return m;
    if (!(m.tier >= 1 && m.tier <= t.times.length)) m.tier = t.times.length;
    if (!fuelAllowed(Mech.getFuel(m.fuel), t)) m.fuel = 'none';
    m.upgrades = (m.upgrades || ['none', 'none']).slice(0, 2).map((u) => (upgradeAllowed(u, t) ? u : 'none'));
    while (m.upgrades.length < 2) m.upgrades.push('none');
    if (!t.inferno) m.eyedrops = false;
    return m;
  }

  function validateMinion(m, ctx) {
    const out = [];
    const t = Mech.minionType(m.type, ctx && ctx.customTypes);
    if (!t) return ['Unknown minion type: ' + m.type];
    if (!(m.tier >= 1 && m.tier <= t.times.length)) out.push(`${t.name} Minion goes up to tier ${Mech.ROMAN[t.times.length]}.`);
    const f = Mech.getFuel(m.fuel);
    if (!f) out.push('Unknown fuel: ' + m.fuel);
    else if (!fuelAllowed(f, t)) out.push(`${f.name} cannot be used on a ${t.name} Minion.`);
    const ups = (m.upgrades || []).filter((u) => u && u !== 'none');
    if ((m.upgrades || []).length > 2) out.push('A minion has only 2 upgrade slots.');
    const seen = {};
    ups.forEach((u) => {
      const d = Mech.UPGRADES[u];
      if (!d) { out.push('Unknown upgrade: ' + u); return; }
      if (!upgradeAllowed(u, t)) out.push(`${d.name} cannot be used on a ${t.name} Minion.`);
      seen[u] = (seen[u] || 0) + 1;
      if (seen[u] > (d.max || 1)) out.push(`Only ${d.max || 1} ${d.name} can be used on one minion.`);
    });
    if (ups.filter((u) => Mech.COMPACTORS.includes(u)).length > 1) out.push('Two compacting upgrades cannot be combined.');
    if (+m.quantity < 0) out.push('Quantity cannot be negative.');
    return out;
  }

  /* --------------------------------------------------------- Rising Celsius */
  function risingCelsius(count) {
    const eff = Math.min(Math.max(0, count | 0), C.risingCelsiusMax);
    return { count: count | 0, effective: eff, bonus: eff * C.risingCelsiusPerMinion, capped: count > C.risingCelsiusMax };
  }
  function infernoCount(minions, ctx) {
    const o = ctx.island.countOverride;
    if (o != null && o !== '' && +o >= 0) return Math.floor(+o);
    return minions.filter((m) => m.type === 'inferno').reduce((s, m) => s + Math.max(0, m.quantity | 0), 0);
  }
  function uniqueFarming(minions, ctx) {
    const u = ctx.island.uniqueFarming;
    if (u != null && u !== '' && +u >= 0) return Math.floor(+u);
    const set = new Set();
    minions.forEach((m) => { const t = Mech.minionType(m.type, ctx.customTypes); if (t && t.cat === 'farming' && !t.custom && m.quantity > 0) set.add(m.type); });
    return set.size;
  }

  /* ------------------------------------------------------------ Action speed */
  function speedBreakdown(m, ctx, env, type) {
    env = env || { count: 0, unique: 0 };
    const fuel = Mech.getFuel(m.fuel) || Mech.getFuel('none');
    const base = type.times[m.tier - 1];
    const issues = [];
    if (!base) issues.push('No base time for tier ' + m.tier);
    const mods = [];
    if (type.inferno) {
      const rc = risingCelsius(env.count);
      mods.push({ label: `Rising Celsius (${rc.effective} of ${C.risingCelsiusMax} Inferno minions)`, value: rc.bonus });
    }
    (m.upgrades || []).forEach((u, i) => {
      const d = Mech.UPGRADES[u];
      if (d && d.speed) mods.push({ label: `${d.name} (slot ${i + 1})`, value: d.speed });
    });
    if (m.mithrilInfusion) mods.push({ label: 'Mithril Infusion', value: Mech.PERMANENT.mithrilInfusion.speed });
    if (m.freeWill) mods.push({ label: 'Free Will', value: Mech.PERMANENT.freeWill.speed });
    const I = ctx.island, B = Mech.ISLAND;
    if (I.beaconTier > 0) mods.push({ label: `Beacon ${Mech.ROMAN[I.beaconTier]}`, value: I.beaconTier * B.beaconPerTier });
    if (I.scorchedCrystal && I.beaconTier > 0) mods.push({ label: 'Scorched Power Crystal', value: B.scorchedCrystal });
    if (I.postcard) mods.push({ label: 'Postcard', value: B.postcard });
    if (type.cat === 'farming' && I.farmCrystal === 'farm') mods.push({ label: 'Farm Crystal', value: B.farmCrystal });
    if (type.cat === 'farming' && I.farmCrystal === 'cornucopia') {
      mods.push({ label: `Cornucopia Crystal (+10% and ${env.unique} unique farming minions)`, value: B.cornucopiaBase + env.unique * B.cornucopiaPerUnique });
    }
    if (type.cat === 'foraging' && I.woodcuttingCrystal) mods.push({ label: 'Woodcutting Crystal', value: B.woodcuttingCrystal });
    if (type.cat === 'mining' && I.mithrilCrystal) mods.push({ label: 'Mithril Crystal', value: B.mithrilCrystal });
    if ((type.id === 'snow' || type.id === 'ice') && I.winterCrystal) mods.push({ label: 'Winter Crystal', value: B.winterCrystal });
    if (+I.extraSpeedPct) mods.push({ label: 'Other island speed', value: I.extraSpeedPct / 100 });
    if (+m.extraSpeedPct) mods.push({ label: 'Other minion speed', value: m.extraSpeedPct / 100 });
    if (fuel.kind === 'speed') {
      let v = type.cat === 'combat' && fuel.combatSpeed ? fuel.combatSpeed : fuel.speed;
      let label = fuel.name + ' (fuel)';
      if (fuel.dayOnly) {
        const up = ctx.online ? C.inventoryDayFraction : 0;
        v *= up;
        label += ctx.online ? ' (daytime only, averaged)' : ' (needs a player on the island: 0%)';
      }
      mods.push({ label, value: v });
    }
    const rawAdditive = mods.reduce((s, x) => s + x.value, 0);
    const additive = Math.min(rawAdditive, ctx.speedCap);
    const fuelMult = fuel.kind === 'inferno' ? fuel.mult : 0;
    const finalTime = base ? base / ((1 + additive) * (1 + fuelMult)) : NaN;
    const actionsPerDay = 86400 / finalTime;
    return {
      base, mods, rawAdditive, additive, capped: rawAdditive > ctx.speedCap, cap: ctx.speedCap,
      fuelMult, fuelFactor: 1 + fuelMult, totalFactor: (1 + additive) * (1 + fuelMult),
      finalTime, actionsPerMin: 60 / finalTime, actionsPerHour: 3600 / finalTime, actionsPerDay, issues,
      harvestsPerDay: actionsPerDay * ctx.harvestsPerAction,
      formula: `${base}s / ((1 + ${additive.toFixed(3)}) x (1 + ${fuelMult})) = ${finalTime.toFixed(2)}s`,
    };
  }

  /* ------------------------------------------------------------------- Drops */
  /**
   * Builds the item list for one minion. expPerHarvest is the expected items per harvest;
   * fixedPerDay covers items made on a timer (Soulflow, Berberis, Jacob's Ticket).
   * Only the Inferno rare drops carry a chance; everything else is a fixed amount.
   */
  function dropTable(m, ctx, sp, type) {
    const fuel = Mech.getFuel(m.fuel) || Mech.getFuel('none');
    const ups = (m.upgrades || []).filter((u) => u && u !== 'none').map((u) => Object.assign({ key: u }, Mech.UPGRADES[u])).filter((u) => u.name);
    const has = (k) => ups.some((u) => u.key === k);
    let rows = [];
    const add = (id, per, kind, tag, chance) => rows.push({ id, expPerHarvest: per, fixedPerDay: 0, kind, tags: tag ? [tag] : [], chance: chance == null ? null : chance });

    // 1. Base drops
    if (type.inferno && fuel.kind === 'inferno') {
      const d = Mech.DISTILLATES[fuel.distillate];
      add(d.out, C.specialtyChance * d.avg, 'base', `${d.range[0]}-${d.range[1]} on ${C.specialtyChance * 100}% of harvests`, C.specialtyChance);
      add('CRUDE_GABAGOOL', 1 - C.specialtyChance, 'base', 'other harvests', 1 - C.specialtyChance);
    } else {
      type.drops.forEach(([id, per]) => add(id, per, 'base'));
    }
    // 2. Replacements
    ups.forEach((u) => {
      if (u.replace) rows.forEach((r) => { if (u.replace[r.id]) { r.id = u.replace[r.id]; r.tags.push(u.name); } });
      if (u.key === 'enchanted_shears') rows.forEach((r) => { if (r.id === 'WOOL') { r.expPerHarvest = 2; r.tags.push('Shears, 1-3 per sheep'); } });
    });
    if (ups.some((u) => u.smelt)) rows.forEach((r) => { if (Mech.SMELT[r.id]) { r.id = Mech.SMELT[r.id]; r.tags.push('smelted'); } });
    if (has('enchanted_egg')) add('EGG', ctx.online ? 2 : 1, 'base', ctx.online ? 'island loaded' : 'island unloaded');
    // 3. Output reduction from Soulflow engines
    const engine = ups.find((u) => u.soulflow);
    if (engine) rows.forEach((r) => { r.expPerHarvest *= 0.5; r.tags.push('-50% (Soulflow)'); });
    // 4. Rare drops (Inferno, Legendary fuel)
    if (type.inferno && fuel.hasRare) {
      const mult = ctx.rareMult * (m.eyedrops ? Mech.EYEDROPS : 1);
      Mech.RARE_DROPS.forEach((rd) => {
        const p = Math.min(1, rd.chance * mult);
        const twice = rd.apexMinion && m.tier >= C.apexMinionMinTier;
        add(rd.id, twice ? 2 * p : p, 'rare', twice ? 'Apex Minion x2' : 'rare', p);
      });
    }
    const harvested = type.inferno ? 1 : rows.filter((r) => r.kind === 'base').reduce((s, r) => s + r.expPerHarvest, 0);
    // 5. Spreading and Corrupt Soil
    ups.forEach((u) => {
      if (u.spread) u.spread.forEach(([id, chance]) => add(id, chance * harvested, 'extra', u.name, null));
    });
    if (has('corrupt_soil') && type.mob && !type.inferno) {
      const n = ctx.online ? (type.corrupt || 1) : 1;
      add('SULPHUR_ORE', n, 'extra', 'Corrupt Soil');
      add('CORRUPTED_FRAGMENT', n, 'extra', 'Corrupt Soil');
    }
    // 6. Catalysts multiply what the minion produces
    if (fuel.kind === 'multiplier') {
      rows.forEach((r) => { if (r.kind === 'base' || ctx.catalystOnExtras) { r.expPerHarvest *= fuel.itemMult; r.tags.push(`x${fuel.itemMult} ${fuel.name}`); } });
    }
    // 7. Timed items
    const harvestInterval = 2 * sp.finalTime;
    if (engine) {
      const cd = ctx.online ? engine.soulflow.online : engine.soulflow.offline;
      const qty = engine.key === 'soulflow' && type.id === 'voidling' ? 1 + 0.03 * m.tier : 1;
      rows.push({ id: 'RAW_SOULFLOW', expPerHarvest: 0, fixedPerDay: qty * 86400 / (cd + harvestInterval / 2), kind: 'timed', tags: [engine.name], chance: null });
    }
    ups.forEach((u) => {
      if (u.timed) rows.push({ id: u.timed[0], expPerHarvest: 0, fixedPerDay: 86400 / (u.timed[1] + harvestInterval / 2), kind: 'timed', tags: [u.name], chance: null });
    });
    // 8. Compacting
    if (ups.some((u) => u.compact)) {
      rows.forEach((r) => {
        const t = Mech.compactTarget(r.id);
        if (t && r.kind !== 'rare') {
          r.expPerHarvest /= t[1]; r.fixedPerDay /= t[1]; r.id = t[0]; r.tags.push(`compacted, ${t[1]} to 1`);
        }
      });
    }
    // 9. Merge rows with the same item
    const merged = {};
    rows.forEach((r) => {
      const k = r.id;
      if (!merged[k]) merged[k] = { id: k, name: itemName(k), expPerHarvest: 0, fixedPerDay: 0, chance: null, tags: [], kind: r.kind };
      const o = merged[k];
      o.expPerHarvest += r.expPerHarvest; o.fixedPerDay += r.fixedPerDay;
      if (r.chance != null) o.chance = o.chance == null ? r.chance : 1 - (1 - o.chance) * (1 - r.chance);
      r.tags.forEach((t) => { if (o.tags.indexOf(t) < 0) o.tags.push(t); });
    });
    return Object.values(merged).map((r) => {
      const perDay = r.expPerHarvest * sp.harvestsPerDay + r.fixedPerDay;
      const sell = Pricing.resolve(r.id, 'revenue', ctx);
      const ref = ctx.prices[(ctx.pricing.idMap && ctx.pricing.idMap[r.id]) || r.id];
      return Object.assign(r, {
        perDay, perHour: perDay / 24, sellPrice: sell.price, sellSource: sell.source, missing: sell.missing, note: sell.note,
        buyPrice: ref ? ref.instantBuy : null, revPerDay: perDay * sell.price, revPerHour: perDay * sell.price / 24,
      });
    }).filter((r) => r.perDay > 0).sort((a, b) => b.revPerDay - a.revPerDay || b.perDay - a.perDay);
  }

  /* -------------------------------------------------------------------- Fuel */
  const emptyFuel = (fuel, how) => ({ fuel, unitCost: 0, consumedPerDay: 0, costPerDay: 0, costPerHour: 0, how, missing: [], infinite: false, craft: null, buy: null, credit: 0, creditMissing: false, consumed: [], upfront: null });

  function fuelEconomics(fuel, ctx, acquire) {
    if (!fuel || fuel.kind === 'none') return emptyFuel(fuel, 'none');
    if (fuel.kind !== 'inferno') {
      const p = Pricing.resolve(fuel.item, 'cost', ctx);
      if (fuel.infinite) {
        return Object.assign(emptyFuel(fuel, 'reusable'), { infinite: true, upfront: p.missing ? null : p.price, missing: [] });
      }
      const perDay = 24 / fuel.hours;
      return Object.assign(emptyFuel(fuel, 'buy'), {
        unitCost: p.price, consumedPerDay: perDay, costPerDay: p.price * perDay, costPerHour: p.price * perDay / 24,
        missing: p.missing ? [fuel.item] : [], consumed: [{ id: fuel.item, perDay }],
      });
    }
    const r = fuel.recipe;
    const g = Pricing.craftCost(r.gabagool, ctx);
    const blk = Pricing.resolve('INFERNO_FUEL_BLOCK', 'cost', ctx);
    const dist = Pricing.resolve(r.distillate, 'cost', ctx);
    const missing = [].concat(g.missing, blk.missing ? ['INFERNO_FUEL_BLOCK'] : [], dist.missing ? [r.distillate] : []);
    const lines = [
      { id: r.gabagool, qty: 1, unit: g.cost, total: g.cost, how: g.how, parts: g.parts, missing: g.missing.length > 0 },
      { id: 'INFERNO_FUEL_BLOCK', qty: r.blocks, unit: blk.price, total: blk.price * r.blocks, how: blk.source, missing: blk.missing },
      { id: r.distillate, qty: r.distillateQty, unit: dist.price, total: dist.price * r.distillateQty, how: dist.source, missing: dist.missing },
    ];
    const craftTotal = lines.reduce((s, l) => s + l.total, 0);
    const craft = { total: craftTotal, lines, missing };
    const direct = ctx.pricing.manual && +ctx.pricing.manual[fuel.key] > 0 ? +ctx.pricing.manual[fuel.key] : null;
    const buy = direct != null ? { total: direct } : null;
    const craftOk = missing.length === 0;
    let how;
    if (acquire === 'buy') how = buy ? 'buy' : 'craft';
    else if (acquire === 'craft') how = 'craft';
    else if (buy && (!craftOk || buy.total < craftTotal)) how = 'buy';
    else how = 'craft';
    const unit = how === 'buy' ? buy.total : craftTotal;
    let miss = how === 'buy' ? [] : missing;
    if (acquire === 'buy' && !buy) miss = miss.concat(['direct price for ' + fuel.name]);
    const perDay = 24 / fuel.hours;
    let credit = 0, creditMissing = false;
    if (fuel.hasRare) {
      const p = Pricing.resolve('HYPERGOLIC_IONIZED_CERAMICS', 'revenue', ctx);
      credit = p.price * perDay; creditMissing = p.missing;
    }
    let consumed;
    if (how === 'buy') consumed = [{ id: fuel.key, perDay, name: fuel.name }];
    else {
      const acc = {};
      Pricing.leaves(r.gabagool, 1, ctx, acc);
      acc.INFERNO_FUEL_BLOCK = (acc.INFERNO_FUEL_BLOCK || 0) + r.blocks;
      acc[r.distillate] = (acc[r.distillate] || 0) + r.distillateQty;
      consumed = Object.keys(acc).map((id) => ({ id, perDay: acc[id] * perDay }));
    }
    return Object.assign(emptyFuel(fuel, how), {
      unitCost: unit, consumedPerDay: perDay, costPerDay: unit * perDay, costPerHour: unit * perDay / 24, missing: miss,
      craft, buy, craftIsCheaper: buy && craftOk ? craftTotal < buy.total : null, credit, creditMissing,
      savings: buy && craftOk ? Math.abs(buy.total - craftTotal) : null, consumed,
    });
  }

  /* ----------------------------------------------------------------- Minion */
  const zeroTotals = () => ({ actionsPerHour: 0, grossPerDay: 0, fuelCostPerDay: 0, netPerDay: 0, grossPerHour: 0, fuelCostPerHour: 0, netPerHour: 0, fuelPerDay: 0 });

  function evaluateMinion(m, ctx, env) {
    const type = Mech.minionType(m.type, ctx.customTypes);
    const q = Math.max(0, m.quantity | 0);
    const issues = validateMinion(m, ctx);
    if (!type || !(m.tier >= 1 && m.tier <= type.times.length)) {
      return { minion: m, type, speed: null, rows: [], issues, error: true, grossPerDay: 0, fuelCostPerDay: 0, netPerDay: 0, qty: q, totals: zeroTotals(), missing: [], fuel: emptyFuel(null, 'none') };
    }
    const sp = speedBreakdown(m, ctx, env, type);
    const fuel = Mech.getFuel(m.fuel) || Mech.getFuel('none');
    const rows = dropTable(m, ctx, sp, type);
    const fe = fuelEconomics(fuel, ctx, m.fuelAcquire || 'auto');
    const dropGross = rows.reduce((s, r) => s + r.revPerDay, 0);
    const gross = dropGross + fe.credit;
    const net = gross - fe.costPerDay;
    const missing = [].concat(rows.filter((r) => r.missing).map((r) => r.id), fe.missing, fe.creditMissing ? ['HYPERGOLIC_IONIZED_CERAMICS'] : []);
    const eff = {
      minion: m, type, speed: sp, rows, fuel: fe, issues: issues.concat(sp.issues), missing, qty: q,
      dropGrossPerDay: dropGross, grossPerDay: gross, fuelCostPerDay: fe.costPerDay, netPerDay: net,
      grossPerHour: gross / 24, fuelCostPerHour: fe.costPerDay / 24, netPerHour: net / 24,
      roi: fe.costPerDay > 0 ? net / fe.costPerDay : null, error: false,
    };
    eff.totals = {
      actionsPerHour: sp.actionsPerHour * q, grossPerDay: gross * q, fuelCostPerDay: fe.costPerDay * q, netPerDay: net * q,
      grossPerHour: gross * q / 24, fuelCostPerHour: fe.costPerDay * q / 24, netPerHour: net * q / 24, fuelPerDay: fe.consumedPerDay * q,
    };
    return eff;
  }

  /* ----------------------------------------------------------------- Island */
  function labelFor(r, i) {
    if (r.minion.name) return r.minion.name;
    return r.type ? `${r.type.name} ${Mech.ROMAN[r.minion.tier] || ''}`.trim() : 'Minion ' + (i + 1);
  }

  function evaluateIsland(minions, ctx) {
    const env = { count: infernoCount(minions, ctx), unique: uniqueFarming(minions, ctx) };
    const rc = risingCelsius(env.count);
    const results = minions.map((m) => evaluateMinion(m, ctx, env));
    results.forEach((r, i) => { r.label = labelFor(r, i); });
    const T = results.reduce((a, r) => { for (const k of Object.keys(a)) a[k] += r.totals ? r.totals[k] || 0 : 0; return a; }, zeroTotals());
    const active = results.filter((r) => r.qty > 0 && !r.error);
    const byProfit = active.slice().sort((a, b) => b.totals.netPerDay - a.totals.netPerDay);

    const items = {}, consumed = {};
    const addItem = (id, perDay, rev, label) => {
      const it = items[id] || (items[id] = { id, name: itemName(id), perDay: 0, revPerDay: 0, from: {} });
      it.perDay += perDay; it.revPerDay += rev; it.from[label] = (it.from[label] || 0) + perDay;
    };
    for (const r of active) {
      r.rows.forEach((row) => addItem(row.id, row.perDay * r.qty, row.revPerDay * r.qty, r.label));
      if (r.fuel.credit) addItem('HYPERGOLIC_IONIZED_CERAMICS', r.fuel.consumedPerDay * r.qty, r.fuel.credit * r.qty, r.label);
      r.fuel.consumed.forEach((c) => {
        const k = consumed[c.id] || (consumed[c.id] = { id: c.id, name: c.name || itemName(c.id), perDay: 0, costPerDay: 0, from: {} });
        const unit = c.name ? r.fuel.unitCost : Pricing.resolve(c.id, 'cost', ctx).price;
        k.perDay += c.perDay * r.qty; k.costPerDay += c.perDay * r.qty * unit; k.from[r.label] = (k.from[r.label] || 0) + c.perDay * r.qty;
      });
    }
    const fuels = {};
    for (const r of active) {
      const f = r.fuel.fuel;
      if (!f || f.kind === 'none') continue;
      const e = fuels[f.key] || (fuels[f.key] = { key: f.key, name: f.name, costPerDay: 0, perDay: 0, infinite: r.fuel.infinite, upfront: r.fuel.upfront });
      e.costPerDay += r.totals.fuelCostPerDay; e.perDay += r.totals.fuelPerDay;
    }
    const itemList = Object.values(items).sort((a, b) => b.revPerDay - a.revPerDay);
    const fuelList = Object.values(fuels).sort((a, b) => b.costPerDay - a.costPerDay);
    // Items that only one minion in the whole profile may use
    const warnings = [];
    Object.keys(Mech.UPGRADES).filter((k) => Mech.UPGRADES[k].oncePerProfile).forEach((k) => {
      const n = active.filter((r) => r.minion.upgrades.includes(k)).reduce((s, r) => s + r.qty, 0);
      if (n > 1) warnings.push(`${Mech.UPGRADES[k].name} is limited to one minion per profile, but ${n} are using it.`);
    });
    const net = T.netPerDay;
    return {
      count: env.count, unique: env.unique, rising: rc, results, warnings,
      totals: Object.assign(T, { minions: minions.reduce((s, m) => s + Math.max(0, m.quantity | 0), 0), inferno: env.count, netPerWeek: net * 7, netPerMonth: net * 30 }),
      best: byProfit[0] || null, worst: byProfit.length > 1 ? byProfit[byProfit.length - 1] : (byProfit[0] || null),
      topItem: itemList[0] || null, items: itemList, consumed: Object.values(consumed).sort((a, b) => b.costPerDay - a.costPerDay),
      fuels: fuelList, priciestFuel: fuelList.filter((f) => f.costPerDay > 0)[0] || null,
      missing: Array.from(new Set(active.flatMap((r) => r.missing))),
    };
  }

  /** Every item id a setup touches, for the Prices tab. */
  function usedItems(isl) {
    const ids = new Set();
    isl.results.forEach((r) => {
      if (r.error) return;
      r.rows.forEach((x) => ids.add(x.id));
      r.fuel.consumed.forEach((c) => { if (!c.name) ids.add(c.id); });
      if (r.fuel.fuel && r.fuel.fuel.item) ids.add(r.fuel.fuel.item);
      if (r.fuel.credit || (r.fuel.fuel && r.fuel.fuel.hasRare)) ids.add('HYPERGOLIC_IONIZED_CERAMICS');
    });
    return Array.from(ids);
  }

  return {
    defaultMinion, defaultIsland, defaultContext, upgradeAllowed, fuelAllowed, allowedUpgrades, allowedFuels, fixMinion, validateMinion,
    risingCelsius, infernoCount, uniqueFarming, speedBreakdown, dropTable, fuelEconomics, evaluateMinion, evaluateIsland, usedItems, itemName,
  };
});
