/* SOFRA - tum uygulamalarin ortak kullandigi arayuz yardimcilari (ikonlar, logo, para, toast, ses) */
(function (global) {
  'use strict';

  const ICONS = {
    home: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/><path d="M9.5 21v-6h5v6"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
    cart: '<path d="M3 4h2l2.4 11.2a1.5 1.5 0 0 0 1.5 1.2h8.6a1.5 1.5 0 0 0 1.5-1.1L21 8H6"/><circle cx="9.5" cy="20" r="1.3"/><circle cx="17.5" cy="20" r="1.3"/>',
    receipt: '<path d="M5 3h14v18l-2.3-1.5L14.4 21 12 19.5 9.6 21 7.3 19.5 5 21z"/><path d="M9 8h6M9 12h6M9 16h4"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-6.5 8-6.5s8 2.5 8 6.5"/>',
    chevronLeft: '<path d="m15 5-7 7 7 7"/>',
    chevronRight: '<path d="m9 5 7 7-7 7"/>',
    chevronDown: '<path d="m5 9 7 7 7-7"/>',
    chevronUp: '<path d="m5 15 7-7 7 7"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    minus: '<path d="M5 12h14"/>',
    x: '<path d="M6 6l12 12M18 6 6 18"/>',
    star: '<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z" fill="currentColor" stroke="none"/>',
    starLine: '<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>',
    heart: '<path d="M12 20.5s-7.5-4.6-9.3-9.2A5.2 5.2 0 0 1 12 6.6a5.2 5.2 0 0 1 9.3 4.7c-1.8 4.6-9.3 9.2-9.3 9.2z"/>',
    heartFilled: '<path d="M12 20.5s-7.5-4.6-9.3-9.2A5.2 5.2 0 0 1 12 6.6a5.2 5.2 0 0 1 9.3 4.7c-1.8 4.6-9.3 9.2-9.3 9.2z" fill="currentColor"/>',
    mapPin: '<path d="M12 21s7-6.1 7-11.5A7 7 0 0 0 5 9.5C5 14.9 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.6"/>',
    phone: '<path d="M5 3h4l1.8 4.6-2.4 1.6a12 12 0 0 0 6.4 6.4l1.6-2.4L21 15v4a2 2 0 0 1-2 2A16 16 0 0 1 3 5a2 2 0 0 1 2-2z"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.2 2"/>',
    bike: '<circle cx="6" cy="17" r="3.2"/><circle cx="18" cy="17" r="3.2"/><path d="M6 17 9.5 9h4l2 8M9.5 9 8 6h2.5M13.5 9l4 8M14 6h3l1.5 3"/>',
    check: '<path d="m4.5 12.5 5 5 10-11"/>',
    checkCircle: '<circle cx="12" cy="12" r="9"/><path d="m8 12.3 2.8 2.8L16.2 9"/>',
    bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l1.8 2.5H4.2z"/><path d="M10 21a2 2 0 0 0 4 0"/>',
    tag: '<path d="M3 12V4h8l9.5 9.5-8 8z"/><circle cx="7.5" cy="8" r="1.4"/>',
    gift: '<rect x="3.5" y="8" width="17" height="4" rx="1"/><path d="M5 12v8.5h14V12M12 8v12.5M12 8c-1.5-3.8-6.5-3.8-6 0M12 8c1.5-3.8 6.5-3.8 6 0"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M12 2.5v3M12 18.5v3M4.2 6.7l2.5 1.6M17.3 15.7l2.5 1.6M4.2 17.3l2.5-1.6M17.3 8.3l2.5-1.6M2.5 12h3M18.5 12h3"/>',
    moon: '<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.5M12 19v2.5M4.2 4.2l1.8 1.8M18 18l1.8 1.8M2.5 12H5M19 12h2.5M4.2 19.8 6 18M18 6l1.8-1.8"/>',
    globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>',
    message: '<path d="M4 5h16v11H9l-5 4z"/>',
    shield: '<path d="M12 3 4.5 6v5.5c0 4.6 3.2 7.8 7.5 9.5 4.3-1.7 7.5-4.9 7.5-9.5V6z"/>',
    truck: '<path d="M2.5 6h11v10h-11zM13.5 9.5H18l3 3.5v3h-3"/><circle cx="7" cy="18" r="2"/><circle cx="17" cy="18" r="2"/>',
    store: '<path d="M4 9.5 5.5 4h13L20 9.5M4 9.5a2.7 2.7 0 0 0 5.3 0 2.7 2.7 0 0 0 5.4 0 2.7 2.7 0 0 0 5.3 0M5.5 11.5V20h13v-8.5M9.5 20v-5h5v5"/>',
    grid: '<rect x="3.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.5"/>',
    activity: '<path d="M3 12h4l2.5-7 4.5 14 2.5-7h4.5"/>',
    list: '<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>',
    headphones: '<path d="M4 14v-2a8 8 0 0 1 16 0v2"/><rect x="3" y="13" width="4" height="6" rx="1.5"/><rect x="17" y="13" width="4" height="6" rx="1.5"/>',
    users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.7 3-6 6.5-6s6.5 2.3 6.5 6"/><path d="M16 4.8a3.5 3.5 0 0 1 0 6.4M18 14.3c2 .7 3.5 2.6 3.5 5.7"/>',
    layers: '<path d="m12 3 9 5-9 5-9-5z"/><path d="m3 13 9 5 9-5"/>',
    megaphone: '<path d="M3 10v4l4 .5V9.5zM7 14.5 18 19V5L7 9.5M18 9a3 3 0 0 0 0 6"/>',
    wallet: '<rect x="3" y="6" width="18" height="13" rx="2.5"/><path d="M3 10h18M16 14.5h2"/>',
    barChart: '<path d="M5 20v-8M11 20V5M17 20v-5M2.5 20h19"/>',
    fileText: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4M9 12h6M9 16h6"/>',
    lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
    logout: '<path d="M10 4H5v16h5M15 8l4 4-4 4M19 12H9"/>',
    trash: '<path d="M4 7h16M9 7V4h6v3M6.5 7l1 13h9l1-13M10 11v5M14 11v5"/>',
    edit: '<path d="M4 20h4l11-11-4-4L4 16zM13.5 6.5l4 4"/>',
    eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
    alert: '<path d="M12 3 2.5 20h19z"/><path d="M12 10v4.5M12 17.2h.01"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5M12 7.6h.01"/>',
    filter: '<path d="M3 5h18l-7 8v6l-4 2v-8z"/>',
    arrowRight: '<path d="M4 12h16M14 6l6 6-6 6"/>',
    arrowLeft: '<path d="M20 12H4M10 6l-6 6 6 6"/>',
    sparkles: '<path d="m12 3 1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8zM19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>',
    creditCard: '<rect x="2.5" y="5" width="19" height="14" rx="2.5"/><path d="M2.5 10h19M6 15h4"/>',
    banknote: '<rect x="2.5" y="6" width="19" height="12" rx="2"/><circle cx="12" cy="12" r="2.8"/><path d="M6 12h.01M18 12h.01"/>',
    send: '<path d="M21 3 3 10.5l7 2.5 2.5 7z"/><path d="m10 13 5-5"/>',
    refresh: '<path d="M20 11a8 8 0 0 0-14.5-4M4 4v4h4M4 13a8 8 0 0 0 14.5 4M20 20v-4h-4"/>',
    download: '<path d="M12 4v11M7.5 11 12 15.5 16.5 11M5 20h14"/>',
    flame: '<path d="M12 21c4 0 6.5-2.7 6.5-6.2 0-4.5-4-6.3-4.5-11.3-3 1.5-7.5 5-7.5 10.3C6.5 17.6 8.5 21 12 21z"/>',
    package: '<path d="m12 3 8.5 4.5v9L12 21l-8.5-4.5v-9z"/><path d="M3.5 7.5 12 12l8.5-4.5M12 12v9"/>',
    navigation: '<path d="M12 3 4 21l8-4.5 8 4.5z"/>',
    sliders: '<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>',
    zap: '<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>',
    coffee: '<path d="M4 9h13v6a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5zM17 10h1.5a2.5 2.5 0 0 1 0 5H17M8 3c0 1.5-1 1.5-1 3M12 3c0 1.5-1 1.5-1 3"/>',
    percent: '<path d="M19 5 5 19"/><circle cx="7.5" cy="7.5" r="2.5"/><circle cx="16.5" cy="16.5" r="2.5"/>',
    map: '<path d="m3 6 6-2 6 2 6-2v14l-6 2-6-2-6 2zM9 4v14M15 6v14"/>',
    route: '<circle cx="6" cy="19" r="2.5"/><circle cx="18" cy="5" r="2.5"/><path d="M8.5 19H15a3.5 3.5 0 0 0 0-7H9a3.5 3.5 0 0 1 0-7h6.5"/>',
    printer: '<path d="M7 8V3h10v5M7 18H4V8h16v10h-3"/><rect x="7" y="14" width="10" height="7"/>',
    key: '<circle cx="8" cy="15" r="4"/><path d="m11 12 9-9M16 7l3 3M13 10l2 2"/>',
    shieldCheck: '<path d="M12 3 4.5 6v5.5c0 4.6 3.2 7.8 7.5 9.5 4.3-1.7 7.5-4.9 7.5-9.5V6z"/><path d="m8.5 12 2.5 2.5 4.5-5"/>',
    userPlus: '<circle cx="10" cy="8" r="4"/><path d="M2.5 21c0-3.8 3.4-6.5 7.5-6.5 1.6 0 3.1.4 4.3 1.1M19 14v6M16 17h6"/>',
    pause: '<path d="M8 5v14M16 5v14"/>',
    play: '<path d="M7 4.5v15l12-7.5z"/>',
    snow: '<path d="M12 2v20M3.3 7l17.4 10M20.7 7 3.3 17M9 4l3 3 3-3M9 20l3-3 3 3"/>'
  };

  function icon(name, size, cls) {
    size = size || 22;
    return '<svg class="ic ' + (cls || '') + '" width="' + size + '" height="' + size + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (ICONS[name] || ICONS.info) + '</svg>';
  }

  let logoUid = 0;
  function logo(size, opts) {
    size = size || 40; opts = opts || {};
    const id = 'lg' + (++logoUid);
    const bg = opts.mono ? 'none' : 'url(#' + id + ')';
    return '<svg class="sofra-logo" width="' + size + '" height="' + size + '" viewBox="0 0 64 64" aria-label="SOFRA">' +
      '<defs><linearGradient id="' + id + '" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#F97316"/><stop offset="1" stop-color="#D9480F"/></linearGradient></defs>' +
      (opts.mono ? '' : '<rect x="1" y="1" width="62" height="62" rx="18" fill="' + bg + '"/>') +
      '<circle cx="32" cy="16.5" r="3.2" fill="#FFF8F0"/>' +
      '<path d="M15 39a17 17 0 0 1 34 0z" fill="#FFF8F0"/>' +
      '<path d="M26 30c1.5-3 3-4.5 6-4.5" stroke="#F8C9A8" stroke-width="2" fill="none" stroke-linecap="round"/>' +
      '<rect x="11" y="41.5" width="42" height="4.5" rx="2.25" fill="#FFF8F0"/>' +
      '<rect x="18" y="48.5" width="28" height="2.6" rx="1.3" fill="#FFF8F0" opacity=".75"/>' +
      '</svg>';
  }

  function money(n) {
    const v = Math.round((Number(n) || 0) * 100) / 100;
    return v.toFixed(2).replace('.', ',') + ' €';
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function el(html) { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; }
  function pad2(n) { return String(n).padStart(2, '0'); }
  function fmtTime(iso) { if (!iso) return ''; const d = new Date(iso); return pad2(d.getHours()) + ':' + pad2(d.getMinutes()); }
  function fmtDate(iso, withYear) { if (!iso) return ''; const d = new Date(iso); return pad2(d.getDate()) + '.' + pad2(d.getMonth() + 1) + (withYear ? '.' + d.getFullYear() : ''); }
  function fmtDateTime(iso) { if (!iso) return ''; const d = new Date(iso); return pad2(d.getDate()) + '.' + pad2(d.getMonth() + 1) + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes()); }
  function ymd(d) { d = d ? new Date(d) : new Date(); return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
  function timeAgo(iso, lang) {
    const diff = Math.max(0, Date.now() - new Date(iso).getTime());
    const m = Math.floor(diff / 60000), h = Math.floor(m / 60), d = Math.floor(h / 24);
    const L = lang === 'en' ? { now: 'just now', min: 'min ago', hr: 'h ago', day: 'd ago' } : lang === 'bg' ? { now: 'сега', min: 'мин', hr: 'ч', day: 'д' } : { now: 'az önce', min: 'dk önce', hr: 'sa önce', day: 'gün önce' };
    if (m < 1) return L.now;
    if (m < 60) return m + ' ' + L.min;
    if (h < 24) return h + ' ' + L.hr;
    return d + ' ' + L.day;
  }
  function uid(p) { return (p || 'x') + Math.random().toString(36).slice(2, 9); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

  /* --- Toast --- */
  let toastWrap = null;
  function toast(msg, type, ms) {
    if (!toastWrap) { toastWrap = document.createElement('div'); toastWrap.className = 'sofra-toasts'; document.body.appendChild(toastWrap); }
    const t = document.createElement('div');
    t.className = 'sofra-toast ' + (type || 'info');
    const ic = type === 'success' ? 'checkCircle' : type === 'error' ? 'alert' : type === 'warn' ? 'alert' : 'info';
    t.innerHTML = icon(ic, 18) + '<span>' + esc(msg) + '</span>';
    toastWrap.appendChild(t);
    requestAnimationFrame(() => t.classList.add('show'));
    setTimeout(() => { t.classList.remove('show'); setTimeout(() => t.remove(), 350); }, ms || 2800);
  }

  /* --- Ses (WebAudio ile sentezlenir, harici dosya yok) --- */
  let actx = null;
  function audioCtx() {
    if (!actx) { try { actx = new (global.AudioContext || global.webkitAudioContext)(); } catch (e) { actx = null; } }
    if (actx && actx.state === 'suspended') { actx.resume().catch(() => {}); }
    return actx;
  }
  function tone(freq, start, dur, type, gain) {
    const ctx = audioCtx(); if (!ctx) return;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type || 'sine'; o.frequency.value = freq;
    const t0 = ctx.currentTime + start;
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(gain || 0.18, t0 + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(ctx.destination);
    o.start(t0); o.stop(t0 + dur + 0.02);
  }
  const sound = {
    unlock() { audioCtx(); },
    tap() { tone(660, 0, 0.07, 'sine', 0.06); },
    success() { tone(660, 0, 0.14, 'sine', 0.16); tone(880, 0.11, 0.2, 'sine', 0.16); },
    pop() { tone(520, 0, 0.06, 'triangle', 0.12); tone(780, 0.05, 0.09, 'triangle', 0.1); },
    order() { tone(784, 0, 0.18, 'sine', 0.22); tone(1046, 0.16, 0.22, 'sine', 0.22); tone(1318, 0.34, 0.36, 'sine', 0.2); },
    alert() { tone(880, 0, 0.16, 'square', 0.09); tone(660, 0.2, 0.2, 'square', 0.09); },
    cash() { tone(1320, 0, 0.08, 'triangle', 0.14); tone(1760, 0.07, 0.16, 'triangle', 0.12); }
  };

  /* --- Kucuk yardimci: debounce --- */
  function debounce(fn, ms) { let t; return function () { const a = arguments, c = this; clearTimeout(t); t = setTimeout(() => fn.apply(c, a), ms || 200); }; }

  /* --- SSE baglantisi (otomatik yeniden baglanma) --- */
  function connectStream(params, onEvent) {
    let es = null, closed = false, retry = 0;
    function open() {
      if (closed) return;
      const q = Object.keys(params || {}).map(k => encodeURIComponent(k) + '=' + encodeURIComponent(params[k])).join('&');
      es = new EventSource('/api/stream?' + q);
      es.onmessage = (e) => { try { const d = JSON.parse(e.data); if (d.type !== 'hello') onEvent(d); } catch (err) { /* yok say */ } };
      es.onerror = () => { try { es.close(); } catch (e) {} es = null; retry++; if (!closed) setTimeout(open, Math.min(8000, 1000 * retry)); };
      es.onopen = () => { retry = 0; };
    }
    open();
    return { close() { closed = true; try { es && es.close(); } catch (e) {} } };
  }

  /* --- Gorsel secici + sikistirici (urun / logo / kapak fotografi) --- */
  function compressImage(file, max, quality) {
    max = max || 900; quality = quality || 0.82;
    return new Promise((resolve, reject) => {
      if (!file || !/^image\//.test(file.type)) return reject(new Error('not_image'));
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('read_error'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('decode_error'));
        img.onload = () => {
          let w = img.width, h = img.height;
          const scale = Math.min(1, max / Math.max(w, h));
          w = Math.max(1, Math.round(w * scale)); h = Math.max(1, Math.round(h * scale));
          const c = document.createElement('canvas'); c.width = w; c.height = h;
          const cx = c.getContext('2d');
          cx.fillStyle = '#FFFFFF'; cx.fillRect(0, 0, w, h);
          cx.drawImage(img, 0, 0, w, h);
          try { resolve(c.toDataURL('image/jpeg', quality)); } catch (e) { reject(e); }
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }
  function pickImage(opts) {
    opts = opts || {};
    return new Promise((resolve) => {
      const inp = document.createElement('input');
      inp.type = 'file'; inp.accept = 'image/*'; inp.style.display = 'none';
      document.body.appendChild(inp);
      inp.onchange = () => {
        const f = inp.files && inp.files[0];
        inp.remove();
        if (!f) return resolve(null);
        compressImage(f, opts.max || 900, opts.quality || 0.82).then(resolve).catch(() => { toast('Bu görsel açılamadı. Lütfen JPG veya PNG seçin.', 'error'); resolve(null); });
      };
      inp.click();
    });
  }

  /* --- Dijital imza pedi (canvas) --- */
  function SignaturePad(canvas) {
    const ctx = canvas.getContext('2d');
    let drawing = false, dirty = false, last = null;
    function resize() {
      const r = canvas.getBoundingClientRect();
      const dpr = Math.max(1, Math.min(2, global.devicePixelRatio || 1));
      canvas.width = Math.max(1, Math.round(r.width * dpr));
      canvas.height = Math.max(1, Math.round(r.height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.lineWidth = 3; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = '#1F1B16';
    }
    function pos(e) { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
    function down(e) {
      e.preventDefault(); if (canvas.setPointerCapture && e.pointerId != null) { try { canvas.setPointerCapture(e.pointerId); } catch (er) {} }
      drawing = true; last = pos(e); dirty = true;
      ctx.beginPath(); ctx.fillStyle = '#1F1B16'; ctx.arc(last.x, last.y, 1.4, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.moveTo(last.x, last.y);
      canvas.classList.add('drawing');
    }
    function move(e) {
      if (!drawing) return; e.preventDefault();
      const p = pos(e); const mid = { x: (last.x + p.x) / 2, y: (last.y + p.y) / 2 };
      ctx.quadraticCurveTo(last.x, last.y, mid.x, mid.y); ctx.stroke();
      last = p;
    }
    function up() { drawing = false; canvas.classList.remove('drawing'); }
    canvas.addEventListener('pointerdown', down);
    canvas.addEventListener('pointermove', move);
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);
    canvas.addEventListener('pointerleave', up);
    return {
      resize,
      clear() { ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, canvas.width, canvas.height); ctx.restore(); dirty = false; },
      isEmpty() { return !dirty; },
      toDataURL() { return canvas.toDataURL('image/png'); }
    };
  }

  /* --- Yukleme sonrasi mola: yukleniyor durumu --- */
  function setBusy(btn, busy, busyText) {
    if (!btn) return;
    if (busy) { btn.dataset.html = btn.innerHTML; btn.disabled = true; btn.innerHTML = '<span class="spinner"></span> ' + (busyText || ''); }
    else { if (btn.dataset.html) btn.innerHTML = btn.dataset.html; btn.disabled = false; }
  }

  global.Sofra = { icon, logo, money, esc, el, pad2, fmtTime, fmtDate, fmtDateTime, ymd, timeAgo, uid, clamp, sleep, toast, sound, debounce, connectStream, compressImage, pickImage, SignaturePad, setBusy, ICONS };
})(window);
