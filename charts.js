/* Small dependency-free chart helpers (HTML and SVG). */
(function (root) {
  'use strict';
  const PALETTE = ['#c9a45c', '#7d9cb8', '#8fae8b', '#b98585', '#9b8fb8', '#a8a58a', '#6f8590', '#8d939e'];
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function bars(items, fmt) {
    if (!items.length) return '<p class="empty">Nothing to show.</p>';
    const max = Math.max(...items.map((i) => Math.abs(i.value)), 1e-9);
    return '<div class="bars">' + items.map((i, n) => {
      const w = Math.max(1, Math.abs(i.value) / max * 100);
      const neg = i.value < 0;
      return `<div class="bar-row"><span class="bar-label" title="${esc(i.label)}">${esc(i.label)}</span>
        <span class="bar-track"><span class="bar-fill${neg ? ' neg' : ''}" style="width:${w}%;${neg ? '' : 'background:' + PALETTE[n % PALETTE.length]}"></span></span>
        <span class="bar-val${neg ? ' neg' : ''}">${fmt(i.value)}</span></div>`;
    }).join('') + '</div>';
  }

  function donut(items, fmt, centerLabel) {
    const data = items.filter((i) => i.value > 0).sort((a, b) => b.value - a.value);
    const total = data.reduce((s, i) => s + i.value, 0);
    if (!total) return '<p class="empty">Nothing to show.</p>';
    let shown = data.slice(0, 7);
    const rest = data.slice(7).reduce((s, i) => s + i.value, 0);
    if (rest > 0) shown = shown.concat([{ label: 'Other', value: rest }]);
    let off = 25;
    const segs = shown.map((i, n) => {
      const len = i.value / total * 100;
      const s = `<circle r="15.915" cx="21" cy="21" fill="none" stroke="${PALETTE[n % PALETTE.length]}" stroke-width="5" stroke-dasharray="${len} ${100 - len}" stroke-dashoffset="${off}"></circle>`;
      off -= len;
      return s;
    }).join('');
    const legend = shown.map((i, n) => `<li><span class="dot" style="background:${PALETTE[n % PALETTE.length]}"></span><span class="lg-name">${esc(i.label)}</span><span class="lg-val">${(i.value / total * 100).toFixed(1)}%</span></li>`).join('');
    return `<div class="donut"><svg viewBox="0 0 42 42" class="donut-svg" role="img" aria-label="${esc(centerLabel || 'Breakdown')}">${segs}
      <text x="21" y="20.5" text-anchor="middle" class="donut-t1">${esc(fmt(total))}</text><text x="21" y="25" text-anchor="middle" class="donut-t2">${esc(centerLabel || '')}</text></svg>
      <ul class="legend">${legend}</ul></div>`;
  }

  function columns(items, fmt) {
    if (!items.length) return '<p class="empty">Nothing to show.</p>';
    const max = Math.max(...items.map((i) => Math.abs(i.value)), 1e-9);
    return '<div class="cols">' + items.map((i, n) => {
      const h = Math.max(2, Math.abs(i.value) / max * 100);
      return `<div class="col"><span class="col-val${i.value < 0 ? ' neg' : ''}">${fmt(i.value)}</span>
        <span class="col-track"><span class="col-bar" style="height:${h}%;background:${i.value < 0 ? 'var(--red)' : PALETTE[n % PALETTE.length]}"></span></span>
        <span class="col-label">${esc(i.label)}</span></div>`;
    }).join('') + '</div>';
  }

  root.Charts = { bars, donut, columns, PALETTE };
})(window);
