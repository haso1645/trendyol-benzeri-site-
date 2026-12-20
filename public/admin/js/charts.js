/* SOFRA Yönetim - bağımlılıksız SVG grafik yardımcıları */
(function () {
  'use strict';
  const S = window.Sofra;
  const Adm = window.Adm = window.Adm || {};
  const esc = S.esc;
  let uid = 0;

  function niceMax(v) {
    if (v <= 5) return 5;
    const p = Math.pow(10, Math.floor(Math.log10(v)));
    const f = v / p;
    const nf = f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10;
    return nf * p;
  }
  function smoothPath(pts) {
    if (pts.length < 2) return pts.length ? 'M' + pts[0][0] + ',' + pts[0][1] : '';
    let d = 'M' + pts[0][0].toFixed(1) + ',' + pts[0][1].toFixed(1);
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
      const c1x = p1[0] + (p2[0] - p0[0]) / 6, c1y = p1[1] + (p2[1] - p0[1]) / 6;
      const c2x = p2[0] - (p3[0] - p1[0]) / 6, c2y = p2[1] - (p3[1] - p1[1]) / 6;
      d += ' C' + c1x.toFixed(1) + ',' + c1y.toFixed(1) + ' ' + c2x.toFixed(1) + ',' + c2y.toFixed(1) + ' ' + p2[0].toFixed(1) + ',' + p2[1].toFixed(1);
    }
    return d;
  }
  function fmtAxis(v) {
    if (v >= 1000) return (Math.round(v / 100) / 10) + 'b';
    return (Math.round(v * 10) / 10).toString().replace('.', ',');
  }

  /** Çizgi + alan grafiği. cfg: {labels:[], series:[{name,color,values:[]}], height, money} */
  Adm.charts.lineArea = function (cfg) {
    const W = 640, H = cfg.height || 230, padL = 38, padR = 14, padT = 16, padB = 28;
    const labels = cfg.labels || []; const series = cfg.series || [];
    const n = labels.length || 1;
    const max = Math.max(1, ...series.map((s) => Math.max.apply(null, s.values.concat([0]))));
    const top = niceMax(max);
    const iw = W - padL - padR, ih = H - padT - padB;
    const x = (i) => padL + (n <= 1 ? iw / 2 : (i * iw) / (n - 1));
    const y = (v) => padT + (1 - v / top) * ih;
    let svg = '<svg class="chart-svg" viewBox="0 0 ' + W + ' ' + H + '" role="img">';
    svg += '<defs>';
    series.forEach((s, si) => {
      const id = 'ga' + (++uid);
      svg += '<linearGradient id="' + id + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + s.color + '" stop-opacity=".28"/><stop offset="1" stop-color="' + s.color + '" stop-opacity="0"/></linearGradient>';
      s._gid = id;
    });
    svg += '</defs>';
    // ızgara
    for (let g = 0; g <= 4; g++) {
      const val = (top * g) / 4; const gy = y(val);
      svg += '<line x1="' + padL + '" y1="' + gy + '" x2="' + (W - padR) + '" y2="' + gy + '" stroke="currentColor" stroke-opacity=".09" stroke-dasharray="3 4"/>';
      svg += '<text x="' + (padL - 8) + '" y="' + (gy + 3.5) + '" text-anchor="end" font-size="10.5" fill="currentColor" opacity=".5">' + fmtAxis(val) + '</text>';
    }
    // alan + çizgi
    series.forEach((s, si) => {
      const pts = s.values.map((v, i) => [x(i), y(v)]);
      if (!pts.length) return;
      if (cfg.area !== false && si === 0) {
        const area = smoothPath(pts) + ' L' + pts[pts.length - 1][0].toFixed(1) + ',' + y(0) + ' L' + pts[0][0].toFixed(1) + ',' + y(0) + ' Z';
        svg += '<path d="' + area + '" fill="url(#' + s._gid + ')"/>';
      }
      svg += '<path d="' + smoothPath(pts) + '" fill="none" stroke="' + s.color + '" stroke-width="' + (si === 0 ? 2.8 : 2) + '" stroke-linecap="round" stroke-linejoin="round"' + (si > 0 ? ' stroke-dasharray="5 4"' : '') + '/>';
      pts.forEach((p, i) => {
        const v = s.values[i]; if (!v) return;
        svg += '<circle cx="' + p[0].toFixed(1) + '" cy="' + p[1].toFixed(1) + '" r="' + (si === 0 ? 3.2 : 2.4) + '" fill="var(--card)" stroke="' + s.color + '" stroke-width="2"><title>' + esc(labels[i] + ': ' + (cfg.money ? S.money(v) : v)) + '</title></circle>';
      });
    });
    // x etiketleri
    const step = n > 14 ? 2 : 1;
    labels.forEach((l, i) => {
      if (i % step !== 0 && i !== n - 1) return;
      svg += '<text x="' + x(i).toFixed(1) + '" y="' + (H - 8) + '" text-anchor="middle" font-size="10.5" fill="currentColor" opacity=".55">' + esc(l) + '</text>';
    });
    svg += '</svg>';
    return svg;
  };

  /** Dikey çubuklar. items: [{label, value, color?, title?}] */
  Adm.charts.barsV = function (items, opts) {
    opts = opts || {};
    const W = 640, H = opts.height || 200, padL = 40, padR = 8, padT = 18, padB = 28;
    const n = items.length || 1;
    const max = Math.max(1, ...items.map((i) => i.value));
    const top = niceMax(max);
    const iw = W - padL - padR, ih = H - padT - padB;
    const slot = iw / n; const bw = Math.max(4, Math.min(34, slot * 0.58));
    const y = (v) => padT + (1 - v / top) * ih;
    let svg = '<svg class="chart-svg" viewBox="0 0 ' + W + ' ' + H + '" role="img">';
    for (let g = 0; g <= 3; g++) {
      const val = (top * g) / 3; const gy = y(val);
      svg += '<line x1="' + padL + '" y1="' + gy + '" x2="' + (W - padR) + '" y2="' + gy + '" stroke="currentColor" stroke-opacity=".09" stroke-dasharray="3 4"/>';
      svg += '<text x="' + (padL - 8) + '" y="' + (gy + 3.5) + '" text-anchor="end" font-size="10.5" fill="currentColor" opacity=".5">' + fmtAxis(val) + '</text>';
    }
    const labelStep = n > 18 ? Math.ceil(n / 10) : 1;
    items.forEach((it, i) => {
      const cx = padL + slot * i + slot / 2;
      const bh = it.value > 0 ? Math.max(3, ih * (it.value / top)) : 0;
      const by = padT + ih - bh;
      const col = it.color || 'url(#gb' + uid + ')';
      svg += '<rect x="' + (cx - bw / 2).toFixed(1) + '" y="' + by.toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + bh.toFixed(1) + '" rx="' + Math.min(5, bw / 2).toFixed(1) + '" fill="' + col + '" opacity="' + (opts.dim && opts.dim(i) ? .35 : 1) + '"><title>' + esc((it.title || it.label) + ': ' + (opts.money ? S.money(it.value) : it.value)) + '</title></rect>';
      if (opts.showValues && n <= 14 && it.value > 0) svg += '<text x="' + cx.toFixed(1) + '" y="' + (by - 5).toFixed(1) + '" text-anchor="middle" font-size="10.5" font-weight="700" fill="currentColor" opacity=".75">' + (opts.money ? fmtAxis(it.value) : it.value) + '</text>';
      if (i % labelStep === 0) svg += '<text x="' + cx.toFixed(1) + '" y="' + (H - 8) + '" text-anchor="middle" font-size="10.5" fill="currentColor" opacity=".55">' + esc(it.label) + '</text>';
    });
    svg = svg.replace('<defs>', '');
    svg = svg.replace('>', '><defs><linearGradient id="gb' + uid + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F97316"/><stop offset="1" stop-color="#E8590C"/></linearGradient></defs>');
    svg += '</svg>';
    return svg;
  };

  /** Yatay çubuk listesi (HTML). items: [{label, value, sub, color}] */
  Adm.charts.hbars = function (items, opts) {
    opts = opts || {};
    if (!items.length) return '<div class="empty">' + S.icon('barChart', 28) + '<span>Veri yok</span></div>';
    const max = Math.max(1, ...items.map((i) => i.value));
    return '<div class="hbar-list">' + items.map((it) => {
      const pct = Math.max(2, Math.round((it.value / max) * 100));
      return '<div class="hbar"><span class="lbl" title="' + esc(it.label) + '">' + esc(it.label) + '</span>' +
        '<span class="track"><span class="fill" style="width:' + pct + '%;' + (it.color ? 'background:' + it.color : '') + '"></span></span>' +
        '<span class="val">' + esc(opts.money ? S.money(it.value) : (it.sub || it.value)) + '</span></div>';
    }).join('') + '</div>';
  };

  /** Halka grafik. items: [{label, value, color}] */
  Adm.charts.donut = function (items, opts) {
    opts = opts || {};
    const total = items.reduce((s, i) => s + i.value, 0);
    const R = 52, C = 2 * Math.PI * R;
    let off = 0;
    let segs = '';
    if (total <= 0) {
      segs = '<circle cx="70" cy="70" r="' + R + '" fill="none" stroke="var(--line-2)" stroke-width="18"/>';
    } else {
      items.forEach((it) => {
        if (it.value <= 0) return;
        const frac = it.value / total; const len = frac * C;
        segs += '<circle cx="70" cy="70" r="' + R + '" fill="none" stroke="' + it.color + '" stroke-width="18" stroke-dasharray="' + Math.max(0, len - 2).toFixed(2) + ' ' + (C - Math.max(0, len - 2)).toFixed(2) + '" stroke-dashoffset="' + (-off).toFixed(2) + '" stroke-linecap="round" transform="rotate(-90 70 70)"><title>' + esc(it.label + ': ' + it.value + ' (' + Math.round(frac * 100) + '%)') + '</title></circle>';
        off += len;
      });
    }
    const center = opts.center != null ? opts.center : total;
    const centerSub = opts.centerSub || 'toplam';
    const svg = '<svg viewBox="0 0 140 140" style="width:150px;height:150px;flex:none" role="img">' + segs +
      '<text x="70" y="68" text-anchor="middle" class="donut-center">' + esc(String(center)) + '</text>' +
      '<text x="70" y="82" text-anchor="middle" class="donut-center-sub">' + esc(centerSub) + '</text></svg>';
    const legend = '<div class="col gap-8 grow" style="min-width:150px">' + (items.length ? items.map((it) => {
      const pct = total ? Math.round((it.value / total) * 100) : 0;
      return '<div class="row" style="gap:8px;font-size:13px"><span class="legend-dot" style="background:' + it.color + '"></span><span class="grow semibold">' + esc(it.label) + '</span><span class="muted mono">' + it.value + '</span><span class="bold mono" style="width:38px;text-align:right">' + pct + '%</span></div>';
    }).join('') : '<span class="muted small">Veri yok</span>') + '</div>';
    return '<div class="donut-wrap">' + svg + legend + '</div>';
  };

  /** Yığılmış oran çubuğu. parts: [{label, value, color}] */
  Adm.charts.stackBar = function (parts) {
    const total = parts.reduce((s, p) => s + p.value, 0) || 1;
    return '<div class="stack-bar">' + parts.filter((p) => p.value > 0).map((p) => '<span style="width:' + ((p.value / total) * 100).toFixed(1) + '%;background:' + p.color + '" title="' + esc(p.label + ': ' + p.value) + '"></span>').join('') + '</div>' +
      '<div class="chart-legend mt-8">' + parts.map((p) => '<span><i class="legend-dot" style="background:' + p.color + '"></i>' + esc(p.label) + ' <b style="color:var(--ink)">' + Math.round((p.value / total) * 100) + '%</b></span>').join('') + '</div>';
  };
})();
