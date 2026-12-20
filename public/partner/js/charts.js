/* SOFRA İşletme Paneli - bağımlılıksız grafik yardımcıları (SVG + CSS) */
(function () {
  'use strict';
  const { icon, esc } = window.Sofra;

  /** Dikey çubuk grafik (HTML/CSS). data: [{label, value, display, color}] */
  function vbars(data, opts) {
    opts = opts || {};
    const max = Math.max(1, ...data.map(d => Number(d.value) || 0));
    const h = opts.height || 190;
    const bars = data.map((d, i) => {
      const v = Number(d.value) || 0;
      const p = Math.max(v > 0 ? 3 : 1.5, Math.round(v / max * 100));
      const disp = d.display != null ? d.display : String(v);
      return '<div class="vbar-g" style="--i:' + i + '">' +
        '<div class="vbar-track">' +
          '<div class="vbar-col" style="height:' + p + '%">' +
            (v > 0 ? '<span class="vbar-val">' + esc(disp) + '</span>' : '') +
            '<div class="vbar' + (v > 0 ? '' : ' zero') + '" style="' + (d.color ? 'background:' + d.color + ';' : '') + '"></div>' +
          '</div>' +
        '</div>' +
        '<span class="vbar-lab" title="' + esc(d.title || d.label) + '">' + esc(d.label) + '</span>' +
      '</div>';
    }).join('');
    return '<div class="vbars" style="height:' + h + 'px">' + bars + '</div>';
  }

  /** Yatay çubuk grafik. data: [{label, value, display, color}] */
  function hbars(data, opts) {
    opts = opts || {};
    const max = Math.max(1, ...data.map(d => Number(d.value) || 0));
    if (!data.length) return '<div class="chart-empty">' + (opts.empty || 'Henüz veri yok') + '</div>';
    return '<div class="hbars">' + data.map((d, i) => {
      const v = Number(d.value) || 0;
      const p = Math.max(v > 0 ? 4 : 0, Math.round(v / max * 100));
      return '<div class="hbar-row" style="--i:' + i + '">' +
        '<span class="hbar-lab" title="' + esc(d.title || d.label) + '">' + esc(d.label) + '</span>' +
        '<div class="hbar-track"><div class="hbar" style="width:' + p + '%;' + (d.color ? 'background:' + d.color + ';' : '') + '"></div></div>' +
        '<span class="hbar-val">' + esc(d.display != null ? d.display : v) + '</span>' +
      '</div>';
    }).join('') + '</div>';
  }

  /** Halka grafik (SVG). segments: [{label, value, color}], opts: {centerTop, centerSub} */
  function donut(segments, opts) {
    opts = opts || {};
    const size = opts.size || 168, thick = opts.thickness || 22;
    const r = (size - thick) / 2, c = 2 * Math.PI * r, cx = size / 2, cy = size / 2;
    const total = segments.reduce((s, x) => s + (Number(x.value) || 0), 0);
    let off = 0, rings = '';
    if (total <= 0) {
      rings = '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="none" stroke="var(--line)" stroke-width="' + thick + '"/>';
    } else {
      segments.forEach((seg) => {
        const v = Number(seg.value) || 0;
        if (v <= 0) return;
        const len = v / total * c;
        rings += '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="none" stroke="' + seg.color + '" stroke-width="' + thick + '" ' +
          'stroke-dasharray="' + Math.max(0.5, len - 2).toFixed(2) + ' ' + (c - Math.max(0.5, len - 2)).toFixed(2) + '" ' +
          'stroke-dashoffset="' + (-off).toFixed(2) + '" transform="rotate(-90 ' + cx + ' ' + cy + ')" stroke-linecap="round" class="donut-seg"/>';
        off += len;
      });
    }
    const center = '<div class="donut-center"><b>' + esc(opts.centerTop != null ? opts.centerTop : total) + '</b>' + (opts.centerSub ? '<span>' + esc(opts.centerSub) + '</span>' : '') + '</div>';
    const legend = segments.map(s => '<div class="dl-item"><i style="background:' + s.color + '"></i><span class="dl-lab">' + esc(s.label) + '</span><b>' + esc(s.display != null ? s.display : s.value) + '</b></div>').join('');
    return '<div class="donut-wrap"><div class="donut-box" style="width:' + size + 'px;height:' + size + 'px">' +
      '<svg viewBox="0 0 ' + size + ' ' + size + '" width="' + size + '" height="' + size + '">' + rings + '</svg>' + center + '</div>' +
      '<div class="donut-legend">' + legend + '</div></div>';
  }

  /** Yıldız satırı (kısmi dolgu destekli) */
  function stars(rating, size) {
    size = size || 15; rating = Number(rating) || 0;
    let h = '<span class="stars" aria-label="' + rating.toFixed(1) + ' / 5">';
    for (let i = 1; i <= 5; i++) {
      const fill = Math.max(0, Math.min(1, rating - (i - 1)));
      h += '<span class="star" style="width:' + size + 'px;height:' + size + 'px">' + icon('star', size) +
        (fill > 0 ? '<span class="star-on" style="width:' + Math.round(fill * 100) + '%">' + icon('star', size) + '</span>' : '') + '</span>';
    }
    return h + '</span>';
  }

  window.P = window.P || {};
  window.P.charts = { vbars, hbars, donut, stars };
})();
