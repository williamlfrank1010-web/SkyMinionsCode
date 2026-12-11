/* Settings tab: island, model, custom minion types, Hypixel connection, setups and data. */
(function (root) {
  'use strict';
  const V = (root.Views = root.Views || {});
  const { Mech, Store, Api } = root;
  const App = () => root.App;
  let status = null;       // result of the last Hypixel lookup
  let customMsg = null;    // result of the last custom-type save
  let draft = null;        // custom type being edited

  function countFromList(A) {
    return root.Engine.infernoCount(A.setup().minions, Object.assign(A.ctx(), { island: Object.assign({}, A.setup().island, { countOverride: null }) }));
  }

  function customBlock(A) {
    const d = draft || { id: '', name: '', cat: 'farming', times: '', drops: '', mob: false };
    const list = A.state.customTypes.map((t) => `<tr><td>${A.esc(t.name)}</td><td>${Mech.CATEGORIES[t.cat] || ''}</td><td>${t.times.length} tiers, ${t.times[0]}s to ${t.times[t.times.length - 1]}s</td>
      <td>${t.drops.map((x) => A.esc(Mech.itemName(x[0])) + ' ' + x[1]).join(', ')}</td>
      <td class="r"><button class="btn small" data-action="ct-edit" data-id="${t.id}">Edit</button> <button class="btn small danger" data-action="ct-del" data-id="${t.id}">Delete</button></td></tr>`).join('');
    return `
      <section class="panel">
        <h3>Custom minion types</h3>
        <p class="muted small">For minions that are not built in, such as the Vampire Minion. Enter the seconds between actions for each tier, and what one two-action cycle produces. Item ids are Bazaar product ids, for example <code>ENDER_PEARL</code>.</p>
        ${list ? `<div class="table-wrap"><table class="table compact"><tbody>${list}</tbody></table></div>` : ''}
        ${customMsg ? `<div class="notice ${customMsg.kind}">${A.esc(customMsg.msg)}</div>` : ''}
        <div class="form-grid">
          <label>Name<input id="ct-name" value="${A.esc(d.name)}" placeholder="Vampire"></label>
          <label>Category<select id="ct-cat">${Object.keys(Mech.CATEGORIES).map((k) => `<option value="${k}" ${d.cat === k ? 'selected' : ''}>${Mech.CATEGORIES[k]}</option>`).join('')}</select></label>
          <label class="check"><input type="checkbox" id="ct-mob" ${d.mob ? 'checked' : ''}> Spawns mobs (can use Corrupt Soil)</label>
          <label class="wide">Seconds between actions, tier I first, separated by commas<input id="ct-times" value="${A.esc(d.times)}" placeholder="190, 190, 175, 175, 160, 160, 145, 145, 130, 130, 95"></label>
          <label class="wide">Items per cycle, one per line as ID, amount<textarea id="ct-drops" rows="3" placeholder="ENDER_PEARL, 1">${A.esc(d.drops)}</textarea></label>
        </div>
        <div class="btn-row top"><button class="btn primary" data-action="ct-save">${d.id ? 'Save changes' : 'Add custom minion'}</button>${d.id ? '<button class="btn" data-action="ct-cancel">Cancel</button>' : ''}</div>
      </section>`;
  }

  function hypixelBlock(A) {
    const configured = (A.server || {}).hypixelKeyConfigured;
    const hx = A.state.settings.hypixel;
    const profs = (hx.profiles || []).map((p) => `<tr><td>${A.esc(p.name)}${p.selected ? ' <span class="muted">(selected)</span>' : ''}</td>
        <td>Highest Inferno tier crafted: ${p.infernoMaxTierCrafted ? Mech.ROMAN[p.infernoMaxTierCrafted] : 'none'}</td><td>${p.uniqueMinionsCrafted} minion types crafted</td></tr>`).join('');
    return `
      <section class="panel">
        <h3>Hypixel connection</h3>
        <p class="muted">${configured ? 'The API key is set on the server and is never shown in the browser.' : 'No API key is set on the server. Bazaar prices still work. Add the key where the server reads it (see the README).'}</p>
        <div class="form-grid">
         <label>Minecraft UUID
  <input id="hx-uuid" value="${A.esc(hx.uuid || '')}" placeholder="069a79f444e94726a5befca90e38aaf5">
</label>
<p class="muted small">Enter your Minecraft UUID (32 hexadecimal characters). Hyphens are optional.</p>
          <div class="btn-row end"><button class="btn primary" data-action="hx-lookup" ${configured ? '' : 'disabled'}>Find SkyBlock profiles</button></div>
        </div>
        ${status ? `<div class="notice ${status.kind}">${A.esc(status.msg)}</div>` : ''}
        ${profs ? `<div class="table-wrap"><table class="table compact"><tbody>${profs}</tbody></table></div>` : ''}
        <p class="muted small">The API shows your profiles and the minion tiers you have crafted. It cannot show minions placed on your island.</p>
      </section>`;
  }

  V.settings = {
    render(A) {
      const st = A.state, su = A.setup(), I = su.island, S = st.settings;
      const isl = A.evalIsland();
      const setups = st.setups.map((s) => `<tr class="${s.id === st.active ? 'active-row' : ''}">
        <td>${A.esc(s.name)}${s.id === st.active ? ' <span class="muted">(open)</span>' : ''}</td>
        <td>${s.minions.reduce((n, m) => n + m.quantity, 0)} minions</td>
        <td class="r"><button class="btn small" data-action="setup-use" data-id="${s.id}">Open</button>
          <button class="btn small" data-action="setup-rename" data-id="${s.id}">Rename</button>
          <button class="btn small" data-action="setup-dup" data-id="${s.id}">Duplicate</button>
          <button class="btn small danger" data-action="setup-del" data-id="${s.id}" ${st.setups.length < 2 ? 'disabled' : ''}>Delete</button></td></tr>`).join('');
      const chk = (path, val, label) => `<label class="check"><input type="checkbox" data-set="${path}" data-type="bool" ${val ? 'checked' : ''}> ${label}</label>`;

      return `
      <div class="toolbar"><div><h2>Settings</h2><p class="muted">Changes save automatically in this browser.</p></div></div>
      <div class="grid two">
        <section class="panel">
          <h3>Island <span>${A.esc(su.name)}</span></h3>
          <div class="form-grid one">
            <label>Beacon<select data-set="setup.island.beaconTier" data-type="int">${[0, 1, 2, 3, 4, 5].map((n) => `<option value="${n}" ${I.beaconTier === n ? 'selected' : ''}>${n ? 'Beacon ' + Mech.ROMAN[n] + ' (+' + n * 2 + '%)' : 'None'}</option>`).join('')}</select></label>
            ${chk('setup.island.scorchedCrystal', I.scorchedCrystal, 'Scorched Power Crystal in the Beacon (+1%)')}
            ${chk('setup.island.postcard', I.postcard, 'Postcard (+5%)')}
            <label>Farming crystal<select data-set="setup.island.farmCrystal"><option value="none" ${I.farmCrystal === 'none' ? 'selected' : ''}>None</option><option value="farm" ${I.farmCrystal === 'farm' ? 'selected' : ''}>Farm Crystal (+10%)</option><option value="cornucopia" ${I.farmCrystal === 'cornucopia' ? 'selected' : ''}>Cornucopia Crystal (+10% and +1% per unique farming minion)</option></select></label>
            <label>Unique farming minions placed, for Cornucopia (empty = count from your list: ${isl.unique})<input type="number" min="0" step="1" data-set="setup.island.uniqueFarming" data-type="numOrNull" value="${I.uniqueFarming == null ? '' : I.uniqueFarming}"></label>
            ${chk('setup.island.woodcuttingCrystal', I.woodcuttingCrystal, 'Woodcutting Crystal (+10%, foraging; value unconfirmed)')}
            ${chk('setup.island.mithrilCrystal', I.mithrilCrystal, 'Mithril Crystal (+10%, mining; value unconfirmed)')}
            ${chk('setup.island.winterCrystal', I.winterCrystal, 'Winter Crystal (+5%, Snow and Ice minions)')}
            <label>Other island speed (%)<input type="number" step="any" data-set="setup.island.extraSpeedPct" data-type="num" value="${I.extraSpeedPct}"></label>
            <label>Inferno minions on the island, manual count (empty = count from your list: ${countFromList(A)})<input type="number" min="0" step="1" data-set="setup.island.countOverride" data-type="numOrNull" value="${I.countOverride == null ? '' : I.countOverride}"></label>
            <label>Inferno rare drop multiplier (for example 2 when a mayor doubles them)<input type="number" min="0" step="any" data-set="setup.rareMult" data-type="num" value="${su.rareMult}"></label>
          </div>
          <p class="muted small">Rising Celsius, which only affects Inferno minions, is +${(isl.rising.bonus * 100).toFixed(0)}% now: 18% per Inferno minion, up to 10 minions.</p>
        </section>
        <section class="panel">
          <h3>Model</h3>
          <div class="form-grid one">
            <label>Harvests per action<input type="number" min="0.01" max="1" step="any" data-set="settings.hpa" data-type="num" value="${S.hpa}"></label>
            <p class="muted small">0.5 means two actions make one cycle and only one produces items. Use 1 if every action produces items.</p>
            <label>Speed cap (2.22 is 222%)<input type="number" min="0.1" step="any" data-set="settings.speedCap" data-type="num" value="${S.speedCap}"></label>
            ${chk('settings.online', S.online, 'A player is usually on the island')}
            <p class="muted small">Affects the Solar Panel (works only with a player present), Soulflow engine cooldowns, Enchanted Egg and Corrupt Soil.</p>
            ${chk('settings.catalystOnExtras', S.catalystOnExtras, 'Catalysts also multiply upgrade drops (Diamond Spreading, Corrupt Soil)')}
            <div class="btn-row"><button class="btn" data-action="reset-model">Restore defaults</button></div>
          </div>
        </section>
      </div>
      ${customBlock(A)}
      <div class="grid two">
        ${hypixelBlock(A)}
        <section class="panel"><h3>Setups</h3>
          <div class="table-wrap"><table class="table compact"><tbody>${setups}</tbody></table></div>
          <div class="btn-row top"><button class="btn" data-action="setup-new">New setup</button></div>
        </section>
      </div>
      <section class="panel">
        <h3>Data</h3>
        <div class="btn-row">
          <button class="btn" data-action="export-all">Export all</button>
          <button class="btn" data-action="export-active">Export this setup</button>
          <label class="btn file">Import file<input type="file" accept="application/json,.json" data-custom="import-file" hidden></label>
          <button class="btn danger" data-action="reset-all">Reset everything</button>
        </div>
        <p class="muted small">Exports contain setups, custom minions and settings. They never contain the Hypixel key.</p>
      </section>`;
    },
  };

  function download(name, text) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  const find = (id) => App().state.setups.find((s) => s.id === id);

  /** Parses the custom-type form. Returns { type } or { error }. */
  function parseCustom(name, cat, mob, timesTxt, dropsTxt, id) {
    if (!name.trim()) return { error: 'Enter a name.' };
    const times = timesTxt.split(/[,\s]+/).filter(Boolean).map(Number);
    if (!times.length || times.some((n) => !isFinite(n) || n <= 0)) return { error: 'Action times must be positive numbers separated by commas.' };
    if (times.length > 12) return { error: 'A minion has at most 12 tiers.' };
    const drops = [];
    for (const line of dropsTxt.split('\n').map((l) => l.trim()).filter(Boolean)) {
      const m = line.match(/^([A-Za-z0-9_:]+)\s*[,=\s]\s*([0-9]*\.?[0-9]+)$/);
      if (!m || !(+m[2] > 0)) return { error: `Could not read "${line}". Use ID, amount, for example ENDER_PEARL, 1.` };
      drops.push([m[1].toUpperCase(), +m[2]]);
    }
    if (!drops.length) return { error: 'Add at least one item.' };
    return { type: { id: id || 'c_' + Store.uid(), name: name.trim().slice(0, 40), cat, times, drops, mob } };
  }

  Object.assign(root.App.actions, {
    'ct-save'() {
      const A = App(), v = (i) => document.getElementById(i);
      const r = parseCustom(v('ct-name').value, v('ct-cat').value, v('ct-mob').checked, v('ct-times').value, v('ct-drops').value, draft && draft.id);
      if (r.error) { customMsg = { kind: 'err', msg: r.error }; draft = { id: draft ? draft.id : '', name: v('ct-name').value, cat: v('ct-cat').value, mob: v('ct-mob').checked, times: v('ct-times').value, drops: v('ct-drops').value }; return A.renderView(); }
      const i = A.state.customTypes.findIndex((t) => t.id === r.type.id);
      if (i >= 0) A.state.customTypes[i] = r.type; else A.state.customTypes.push(r.type);
      A.state.setups.forEach((s) => s.minions.forEach((m) => { if (m.type === r.type.id) root.Engine.fixMinion(m, A.state.customTypes); }));
      draft = null; customMsg = { kind: 'ok', msg: `Saved ${r.type.name}. Add it from the Minions tab.` };
      A.update();
    },
    'ct-edit'(d) {
      const t = App().state.customTypes.find((x) => x.id === d.id);
      draft = { id: t.id, name: t.name, cat: t.cat, mob: t.mob, times: t.times.join(', '), drops: t.drops.map((x) => x[0] + ', ' + x[1]).join('\n') };
      customMsg = null; App().renderView();
    },
    'ct-cancel'() { draft = null; customMsg = null; App().renderView(); },
    'ct-del'(d) {
      const A = App(), t = A.state.customTypes.find((x) => x.id === d.id);
      const used = A.state.setups.reduce((n, s) => n + s.minions.filter((m) => m.type === d.id).length, 0);
      if (!confirm(`Delete "${t.name}"?${used ? ` ${used} minion(s) using it will be removed.` : ''}`)) return;
      A.state.customTypes = A.state.customTypes.filter((x) => x.id !== d.id);
      A.state.setups.forEach((s) => { s.minions = s.minions.filter((m) => m.type !== d.id); });
      A.update();
    },
    'reset-model'() {
      const s = App().state.settings;
      s.hpa = Mech.CONSTANTS.harvestsPerAction; s.speedCap = Mech.CONSTANTS.additiveSpeedCap; s.online = false; s.catalystOnExtras = false;
      App().update();
    },
    'setup-use'(d) { App().state.active = d.id; App().update(); },
    'setup-new'() {
      const n = prompt('Name for the new setup', 'New setup');
      if (!n || !n.trim()) return;
      const s = Store.newSetup(n.trim().slice(0, 60), []);
      App().state.setups.push(s); App().state.active = s.id; App().update();
    },
    'setup-rename'(d) { const s = find(d.id), n = prompt('Rename setup', s.name); if (n && n.trim()) { s.name = n.trim().slice(0, 60); App().update(); } },
    'setup-dup'(d) {
      const s = find(d.id), c = JSON.parse(JSON.stringify(s));
      c.id = 's' + Store.uid(); c.name = s.name + ' copy'; c.minions.forEach((m) => (m.id = 'm' + Store.uid()));
      App().state.setups.push(c); App().state.active = c.id; App().update();
    },
    'setup-del'(d) {
      const A = App(), s = find(d.id);
      if (A.state.setups.length < 2 || !confirm('Delete setup "' + s.name + '"?')) return;
      A.state.setups = A.state.setups.filter((x) => x.id !== d.id);
      if (A.state.active === d.id) A.state.active = A.state.setups[0].id;
      A.update();
    },
    'export-all'() { download('skyminions-setups.json', Store.exportJSON(App().state, false)); },
    'export-active'() { download('skyminions-' + App().setup().name.replace(/[^\w-]+/g, '_') + '.json', Store.exportJSON(App().state, true)); },
    'import-file'(d, el) {
      const f = el.files[0];
      if (!f) return;
      const rd = new FileReader();
      rd.onload = () => {
        try {
          const { state, problems } = Store.sanitizeState(JSON.parse(rd.result));
          const warn = problems.length ? '\n\nWarnings:\n' + problems.slice(0, 8).join('\n') : '';
          if (!confirm(`Import ${state.setups.length} setup(s)? This replaces your current data.` + warn)) return;
          App().state = state; App().update(); App().toast('Import complete', 'ok');
        } catch (e) { App().toast('Import failed: ' + e.message, 'err'); }
      };
      rd.onerror = () => App().toast('Could not read the file', 'err');
      rd.readAsText(f); el.value = '';
    },
    'reset-all'() {
      if (!confirm('Delete all setups, custom minions and settings in this browser?')) return;
      App().state = Store.defaultState(); App().update();
    },
  async 'hx-lookup'() {
  const A = App(), hx = A.state.settings.hypixel;
  const uuidInput = document.getElementById('hx-uuid').value.trim();
  const uuid = uuidInput.replace(/-/g, '');

  if (!/^[0-9a-fA-F]{32}$/.test(uuid)) {
    status = {
      kind: 'err',
      msg: 'Enter a valid Minecraft UUID (32 hexadecimal characters).'
    };
    return A.renderView();
  }

  status = { kind: 'info', msg: 'Looking up UUID...' };
  A.renderView();

  try {
    const r = await Api.loadProfiles(uuid);
    hx.uuid = uuid;
    hx.name = uuid;
    hx.profiles = r.profiles;

    status = {
      kind: 'ok',
      msg: `Found ${r.profiles.length} SkyBlock profile(s).`
    };

    Store.save(A.state);
  } catch (e) {
    hx.profiles = [];
    status = { kind: 'err', msg: e.message };
  }

  A.renderView();
},
  });
})(window);
