/* =====================================================================
   SOFRA Kurye - mobil uygulama mantigi (bagimlilik yok, klasik script)
   Giris, kabuk, Gorevler sekmesi, bottom sheet'ler (teslim al / teslim et / nakit)
   ===================================================================== */
(function () {
  'use strict';

  const { icon, logo, money, esc, toast, sound, fmtTime, pad2, clamp } = window.Sofra;
  const connectSSE = window.Sofra.connectStream;
  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
  const I18N = window.COURIER_I18N;

  /* ------------------------------------------------------------------ */
  /* Durum ve yardimcilar                                                */
  /* ------------------------------------------------------------------ */
  let lang = localStorage.getItem('sofra_courier_lang') || 'tr';
  if (!I18N[lang]) lang = 'tr';

  const S = {
    courierId: localStorage.getItem('sofra_courier_id') || '',
    data: null, tab: 'tasks', stream: null, connOk: false, pollTimer: null, clockTimer: null,
    nav: { active: false, timer: null, arrived: false, targetKey: '', startDist: 1 },
    animated: new Set(), flashId: null, sheetOpen: false, loginBusy: false, lastPhone: '', holdTimer: null
  };

  function t(key, vars) {
    let s = (I18N[lang] && I18N[lang][key]) || I18N.tr[key] || key;
    if (vars) for (const k in vars) s = s.split('{' + k + '}').join(vars[k]);
    return s;
  }
  function haptic(p) { try { if (navigator.vibrate) navigator.vibrate(p); } catch (e) { /* yok say */ } }
  function shakeEl(el) { if (!el) return; el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake'); setTimeout(() => el.classList.remove('shake'), 500); }
  function r3(n) { return Math.round(n * 1000) / 1000; }
  function todayStr() { return window.Sofra.ymd(new Date()); }
  function me() { return S.data ? S.data.courier : null; }
  function derive() { if (!S.data) return; S.data.myRuns = (S.data.runs || []).filter((r) => r.courierId === S.courierId && r.date === todayStr()).sort((a, b) => a.departTime.localeCompare(b.departTime)); }
  function village(id) { return ((S.data && S.data.villages) || []).find((v) => v.id === id) || null; }
  function zone(id) { return ((S.data && S.data.zones) || []).find((z) => z.id === id) || null; }
  function merchant(id) { return ((S.data && S.data.merchants) || []).find((m) => m.id === id) || null; }
  function vName(v) { return v && v.name ? (v.name[lang] || v.name.tr || '') : ''; }
  function zName(z) { return z && z.name ? (z.name[lang] || z.name.tr || '') : ''; }
  function orderById(id) { return ((S.data && S.data.orders) || []).find((o) => o.id === id) || null; }
  function firstName(n) { return String(n || '').trim().split(/\s+/)[0] || ''; }
  function initials(n) { return String(n || '?').trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toLocaleUpperCase('tr'); }
  function hueBg(h) { return 'linear-gradient(135deg, hsl(' + h + ' 78% 54%), hsl(' + ((h + 30) % 360) + ' 72% 42%))'; }
  function hashHue(str) { let h = 0; for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) % 360; return h; }
  function mGradient(m) { const h = hashHue(m ? m.name : 'x'); return 'linear-gradient(135deg, hsl(' + h + ' 85% 58%), hsl(' + ((h + 28) % 360) + ' 78% 44%))'; }
  function shade(hex, pct) {
    try {
      let h = String(hex || '#E8590C').replace('#', ''); if (h.length === 3) h = h.split('').map((c) => c + c).join('');
      const n = parseInt(h, 16); const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.max(0, Math.min(255, Math.round(v + (pct / 100) * 255))));
      return 'rgb(' + ch.join(',') + ')';
    } catch (e) { return hex; }
  }
  function dateLine() {
    const loc = lang === 'en' ? 'en-GB' : lang === 'bg' ? 'bg-BG' : 'tr-TR';
    try { return new Date().toLocaleDateString(loc, { weekday: 'long', day: 'numeric', month: 'long' }); } catch (e) { return ''; }
  }

  async function api(path, body) {
    const opt = body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {};
    const res = await fetch(path, opt);
    let data = {}; try { data = await res.json(); } catch (e) { data = {}; }
    if (!res.ok) { const err = new Error(data.error || ('http_' + res.status)); err.code = data.error || ('http_' + res.status); err.status = res.status; throw err; }
    return data;
  }

  const STATUS_META = {
    accepted: { color: '#3B82F6', chip: 'chip-blue', order: 3 },
    preparing: { color: '#F5A524', chip: 'chip-amber', order: 2 },
    ready: { color: '#2B6B4F', chip: 'chip-green', order: 1 },
    onway: { color: '#E8590C', chip: 'chip-brand', order: 0 }
  };
  function activeOrders() {
    return ((S.data && S.data.orders) || []).filter((o) => STATUS_META[o.status])
      .sort((a, b) => (STATUS_META[a.status].order - STATUS_META[b.status].order) || String(a.createdAt).localeCompare(String(b.createdAt)));
  }
  function orderRelevant(o) {
    if (!STATUS_META[o.status]) return false;
    const myRunIds = (S.data.myRuns || []).map((r) => r.id);
    return o.courierId === S.courierId || (o.runId && myRunIds.indexOf(o.runId) >= 0) || (!o.courierId && o.status === 'ready');
  }

  /* ------------------------------------------------------------------ */
  /* Giris ekrani                                                        */
  /* ------------------------------------------------------------------ */
  const DEMO = [
    { id: 'c1', name: 'Emre Yılmaz', vehicle: 'Motosiklet', status: 'online', hue: 22 },
    { id: 'c2', name: 'Dimitar Petrov', vehicle: 'Otomobil', status: 'online', hue: 200 },
    { id: 'c3', name: 'Ayşe Kaya', vehicle: 'Motosiklet', status: 'busy', hue: 330 }
  ];

  function renderLogin() {
    const v = $('#loginView');
    v.innerHTML =
      '<div class="login-top">' +
        '<div class="login-brand">' + logo(38) + '<div class="brand-txt">SOFRA <span>Kurye</span></div></div>' +
        '<div class="lang-seg">' + ['tr', 'en', 'bg'].map((l) => '<button type="button" class="' + (lang === l ? 'active' : '') + '" data-action="lang" data-lang="' + l + '">' + l.toUpperCase() + '</button>').join('') + '</div>' +
      '</div>' +
      '<div class="login-hero"><h1>' + esc(t('loginTitle')) + '</h1><p>' + esc(t('loginSub')) + '</p></div>' +
      '<form class="card login-card" id="loginForm" novalidate>' +
        '<div class="login-error" id="loginError">' + icon('alert', 17) + '<span id="loginErrorTxt"></span></div>' +
        '<div class="field"><label for="loginPhone">' + esc(t('phone')) + '</label><div class="input-wrap">' + icon('phone', 19) + '<input id="loginPhone" name="phone" type="tel" inputmode="tel" autocomplete="tel" placeholder="+359 88 777 01 01" value="' + esc(S.lastPhone) + '"></div></div>' +
        '<div class="field"><label for="loginPass">' + esc(t('password')) + '</label><div class="input-wrap">' + icon('lock', 19) + '<input id="loginPass" name="password" type="password" autocomplete="current-password" placeholder="••••••••" value="sofra123"></div></div>' +
        '<button class="btn btn-primary btn-lg btn-block" type="submit" id="loginBtn">' + icon('arrowRight', 20) + '<span>' + esc(t('login')) + '</span></button>' +
      '</form>' +
      '<div class="demo-title">' + esc(t('demoCouriers')) + '</div>' +
      '<div class="demo-list">' + DEMO.map((d) =>
        '<button type="button" class="demo-chip" data-action="login-demo" data-id="' + d.id + '">' +
          '<span class="avatar avatar-44" style="background:' + hueBg(d.hue) + '">' + esc(initials(d.name)) + '</span>' +
          '<span><span class="dc-name" style="display:block">' + esc(d.name) + '</span><span class="dc-meta">' + esc(d.vehicle) + ' • ' + esc(t(d.status === 'online' ? 'online' : 'busy')) + '</span></span>' +
          '<span class="dc-go">' + icon('chevronRight', 18) + '</span>' +
        '</button>').join('') + '</div>' +
      '<p class="login-foot">' + esc(t('demoPass')) + '</p>';
  }

  function showLoginError(msg) { const e = $('#loginError'), x = $('#loginErrorTxt'); if (e && x) { x.textContent = msg; e.classList.add('show'); } }
  function hideLoginError() { const e = $('#loginError'); if (e) e.classList.remove('show'); }

  async function doLogin(payload, btn) {
    if (S.loginBusy) return;
    S.loginBusy = true;
    const orig = btn ? btn.innerHTML : '';
    if (btn) { btn.disabled = true; btn.innerHTML = '<span class="spinner"></span><span>' + esc(t('loggingIn')) + '</span>'; }
    hideLoginError();
    try {
      const res = await api('/api/courier/login', payload);
      S.loginBusy = false;
      onLoginOk(res.courier.id, res.data);
    } catch (e) {
      S.loginBusy = false;
      if (btn) { btn.disabled = false; btn.innerHTML = orig; }
      shakeEl($('#loginForm'));
      showLoginError((e.code === 'wrong_password' || e.code === 'not_found') ? t('errLogin') : t('errConn'));
      sound.alert();
    }
  }

  function showLogin() {
    S.data = null; S.courierId = ''; S.connOk = false;
    if (S.stream) { try { S.stream.close(); } catch (e) { /* yok say */ } S.stream = null; }
    stopNavSilent(); clearInterval(S.pollTimer); S.pollTimer = null;
    S.nav.targetKey = ''; S.sheetOpen = false; $('#sheetLayer').classList.remove('open'); $('#sheetLayer').innerHTML = ''; $('#bannerLayer').innerHTML = '';
    $('#appShell').classList.remove('ready');
    renderLogin();
    $('#loginView').classList.add('show');
  }

  function onLoginOk(cid, data) {
    S.courierId = cid; localStorage.setItem('sofra_courier_id', cid);
    S.data = data; S.animated = new Set(); S.flashId = null; S.nav.targetKey = ''; S.nav.arrived = false;
    derive();
    $('#loginView').classList.remove('show');
    $('#appShell').classList.add('ready');
    S.tab = 'tasks';
    renderAll();
    connectLive(); startPoll();
    sound.success(); haptic(15);
    let urlTab = ''; try { urlTab = new URLSearchParams(location.search).get('tab') || ''; } catch (e) { /* yok say */ }
    if (['tasks', 'map', 'earn', 'profile'].indexOf(urlTab) >= 0) setTab(urlTab);
    toast(t('welcome', { name: firstName(me().name) }), 'success');
  }

  function logout() {
    api('/api/courier/logout', {}).catch(() => {});
    localStorage.removeItem('sofra_courier_id');
    try { history.replaceState(null, '', '/courier/'); } catch (e) { /* yok say */ }
    showLogin();
  }

  async function boot() {
    S.clockTimer = setInterval(tickClock, 15000); tickClock();
    const q = DEMO.find((d) => d.id === S.courierId);
    if (!S.courierId) { showLogin(); return; }
    try {
      const data = await api('/api/courier/bootstrap?courierId=' + encodeURIComponent(S.courierId));
      onLoginOk(S.courierId, data);
    } catch (e) {
      localStorage.removeItem('sofra_courier_id'); S.courierId = '';
      showLogin();
    }
  }

  function tickClock() {
    const d = new Date(); const el = $('#fakeClock'); if (el) el.textContent = pad2(d.getHours()) + ':' + pad2(d.getMinutes());
    // Tur geri sayimlarini tazele
    if (S.data && S.tab === 'tasks') $$('[data-countdown]').forEach((el2) => { const r = (S.data.runs || []).find((x) => x.id === el2.dataset.countdown); if (r) el2.textContent = countdownText(r); });
  }

  /* ------------------------------------------------------------------ */
  /* Kabuk: sekmeler                                                     */
  /* ------------------------------------------------------------------ */
  const TABS = [
    { id: 'tasks', icon: 'list', key: 'tasksTab' },
    { id: 'map', icon: 'navigation', key: 'mapTab' },
    { id: 'earn', icon: 'wallet', key: 'earnTab' },
    { id: 'profile', icon: 'user', key: 'profileTab' }
  ];

  function renderTabbar() {
    const badge = activeOrders().length;
    $('#tabbar').innerHTML = '<span class="tab-indicator" id="tabIndicator"></span>' + TABS.map((tb) =>
      '<button type="button" class="tab-btn ' + (S.tab === tb.id ? 'active' : '') + '" data-action="tab" data-tab="' + tb.id + '">' +
        icon(tb.icon, 23) + '<span>' + esc(t(tb.key)) + '</span>' +
        (tb.id === 'tasks' && badge ? '<em class="tab-badge">' + badge + '</em>' : '') +
      '</button>').join('');
    moveIndicator();
  }
  function moveIndicator() {
    const idx = TABS.findIndex((x) => x.id === S.tab); const ind = $('#tabIndicator');
    if (ind) ind.style.transform = 'translateX(' + (idx * 100) + '%)';
  }
  function setTab(tab) {
    if (!TABS.some((x) => x.id === tab)) tab = 'tasks';
    const changed = S.tab !== tab;
    S.tab = tab;
    $$('.tab-panel').forEach((p) => p.classList.toggle('active', p.dataset.panel === tab));
    $$('.tab-btn').forEach((b) => b.classList.toggle('active', b.dataset.tab === tab));
    moveIndicator();
    if (changed) { sound.tap(); haptic(4); if (tab === 'tasks') renderTasks(); else if (tab === 'map') renderMap(); else if (tab === 'earn') renderEarn(); else if (tab === 'profile') renderProfile(); }
    try { history.replaceState(null, '', '/courier/?tab=' + tab); } catch (e) { /* yok say */ }
  }
  function renderAll() {
    if (!S.data) return;
    derive(); renderTabbar();
    renderTasks(); renderMap(); renderEarn(); renderProfile();
    $$('.tab-panel').forEach((p) => p.classList.toggle('active', p.dataset.panel === S.tab));
  }

  /* ------------------------------------------------------------------ */
  /* Gorevler sekmesi                                                    */
  /* ------------------------------------------------------------------ */
  function runDepartTs(run) {
    const p = run.date.split('-').map(Number); const hm = run.departTime.split(':').map(Number);
    return new Date(p[0], p[1] - 1, p[2], hm[0], hm[1]).getTime();
  }
  function countdownText(run) {
    const diff = runDepartTs(run) - Date.now();
    if (diff <= 0) return t('runNow');
    const total = Math.ceil(diff / 60000); const h = Math.floor(total / 60), m = total % 60;
    const txt = h > 0 ? (lang === 'en' ? h + 'h ' + m + 'm' : lang === 'bg' ? h + 'ч ' + m + 'м' : h + 's ' + m + 'dk') : (lang === 'en' ? m + ' min' : lang === 'bg' ? m + ' мин' : m + ' dk');
    return t('runCountdown', { t: txt });
  }
  function runChip(status) {
    const map = { planned: ['chip-blue', 'runPlanned'], active: ['chip-green', 'runActive'], delayed: ['chip-amber', 'runDelayed'], done: ['chip-gray', 'runDone'], cancelled: ['chip-red', 'runCancelled'] };
    const m = map[status] || map.planned;
    return '<span class="chip ' + m[0] + '">' + esc(t(m[1])) + '</span>';
  }
  function shiftCard(c) {
    if (!c.shift) {
      return '<div class="shift-card card"><div class="shift-ico">' + icon('clock', 22) + '</div><div class="shift-txt"><div class="shift-title">' + esc(t('shiftOff')) + '</div><div class="shift-sub">' + esc(t('shiftOffSub')) + '</div></div><button type="button" class="btn btn-primary btn-sm" data-action="start-shift">' + esc(t('startShift')) + '</button></div>';
    }
    return '<div class="shift-card card on"><div class="shift-ico">' + icon('bike', 24) + '</div><div class="shift-txt"><div class="shift-title"><span class="pulse-dot"></span>' + esc(t('shiftOn')) + '</div><div class="shift-sub">' + esc(t('shiftOnSub')) + '</div></div><button type="button" class="link-btn" data-action="end-shift">' + esc(t('endShift')) + '</button></div>';
  }
  function runCard(run) {
    const z = zone(run.zoneId); const color = (z && z.color) || '#E8590C';
    const count = (run.orderIds || []).length;
    return '<div class="run-card card">' +
      '<span class="run-color" style="background:' + color + '"></span>' +
      '<div class="run-ico" style="background:linear-gradient(135deg,' + color + ',' + shade(color, -28) + ')">' + icon('route', 22) + '</div>' +
      '<div class="run-main"><div class="run-zone">' + esc(zName(z)) + ' ' + runChip(run.status) + '</div>' +
        '<div class="run-meta"><b>' + esc(t('runMeta', { time: run.departTime })) + '</b>' + (count ? ' • ' + esc(t('runOrders', { n: count })) : '') + '</div>' +
        '<div class="run-countdown" data-countdown="' + run.id + '">' + esc(countdownText(run)) + '</div></div>' +
      (run.status === 'planned' ? '<div class="run-side"><button type="button" class="run-start-btn" data-action="start-run" data-id="' + run.id + '">' + icon('play', 14) + esc(t('runStart')) + '</button></div>' : '') +
      '</div>';
  }
  function payBadge(o, short) {
    if (o.paymentMethod === 'cash') return '<span class="pay-badge cash">' + icon('banknote', 14) + esc(short ? money(o.total) + ' ' + t('cash') : t('payCash', { amount: money(o.total) })) + '</span>';
    return '<span class="pay-badge card">' + icon('creditCard', 14) + esc(o.paymentMethod === 'pos' ? t('payPos') : t('payCard')) + '</span>';
  }
  function orderCard(o, i) {
    const meta = STATUS_META[o.status] || STATUS_META.accepted;
    const m = merchant(o.merchantId) || { name: o.merchantName || '', emoji: o.merchantEmoji || '🍽️', address: '' };
    const v = village(o.villageId);
    const anim = !S.animated.has(o.id); if (anim) S.animated.add(o.id);
    const items = o.items || [];
    const totalQty = items.reduce((s, it) => s + it.qty, 0);
    const names = items.slice(0, 2).map((it) => it.name + (it.qty > 1 ? ' ×' + it.qty : '')).join(', ');
    let btn;
    if (o.status === 'onway') btn = '<button type="button" class="btn btn-primary oc-btn" data-action="deliver" data-id="' + o.id + '">' + icon('checkCircle', 20) + esc(t('deliver')) + '</button>';
    else if (o.status === 'ready') btn = '<button type="button" class="btn btn-green oc-btn ready-pulse" data-action="pickup" data-id="' + o.id + '">' + icon('package', 19) + esc(t('pickup')) + '</button>';
    else btn = '<button type="button" class="btn btn-ghost oc-btn" disabled>' + esc(t('pickupPreparing')) + '</button>';
    return '<article class="order-card' + (anim ? ' enter' : '') + (S.flashId === o.id ? ' flash' : '') + '" style="--i:' + i + '" data-order="' + o.id + '">' +
      '<span class="order-strip" style="background:' + meta.color + '"></span>' +
      '<div class="oc-head">' +
        '<div class="merchant-tile" style="background:' + mGradient(m) + '">' + esc(m.emoji || '🍽️') + '</div>' +
        '<div class="oc-title"><div class="oc-no">' + esc(o.no) + '<span class="chip ' + meta.chip + '">' + esc(t('status_' + o.status)) + '</span></div><div class="oc-merchant">' + esc(m.name) + '</div></div>' +
        '<div class="oc-total">' + money(o.total) + '</div>' +
      '</div>' +
      '<div class="oc-route">' +
        '<div class="route-row"><span class="dot dot-pickup"></span><span><b>' + esc(m.name) + '</b>' + (m.address ? ' • ' + esc(m.address) : '') + '</span></div>' +
        '<div class="route-row"><span class="dot dot-drop"></span><span><b>' + esc(vName(v)) + '</b> • ' + esc(o.address ? o.address.text : '') + '</span></div>' +
      '</div>' +
      '<div class="oc-items">' + esc(t('runOrders', { n: totalQty })) + ': <b>' + esc(names) + '</b>' + (items.length > 2 ? ' ' + esc(t('itemsMore', { n: items.length - 2 })) : '') + '</div>' +
      '<div class="oc-chips">' + payBadge(o) +
        (o.status === 'onway' ? '<span class="code-chip">' + icon('key', 14) + esc(t('codeLabel')) + ': ' + esc(o.deliveryCode) + '</span>' : '') +
        (o.deliveryPref ? '<span class="chip chip-gray">' + icon('message', 12) + esc(t('pref_' + o.deliveryPref)) + '</span>' : '') +
      '</div>' +
      (o.note ? '<div class="note-box">' + icon('message', 15) + '<span><b>' + esc(t('note')) + ':</b> ' + esc(o.note) + '</span></div>' : '') +
      (o.address && o.address.note ? '<div class="note-box warn">' + icon('mapPin', 15) + '<span><b>' + esc(t('addressNote')) + ':</b> ' + esc(o.address.note) + '</span></div>' : '') +
      '<div class="oc-actions">' +
        (o.userPhone ? '<a class="btn-call" href="tel:' + esc(o.userPhone) + '" aria-label="' + esc(t('call')) + '">' + icon('phone', 22) + '</a>' : '') +
        btn +
      '</div>' +
      '</article>';
  }
  function emptyState(icoName, title, sub, green) {
    return '<div class="empty"><div class="empty-ico' + (green ? ' green' : '') + '">' + icon(icoName, 38) + '</div><div class="empty-title">' + esc(title) + '</div><div class="empty-sub">' + esc(sub) + '</div></div>';
  }
  function animateCounts(root) {
    $$('[data-count]', root).forEach((el) => {
      const target = Number(el.dataset.count) || 0; const isMoney = el.dataset.money === '1';
      const t0 = performance.now(), dur = 520;
      function frame(now) {
        const p = Math.min(1, (now - t0) / dur); const e = 1 - Math.pow(1 - p, 3); const v = target * e;
        el.textContent = isMoney ? money(v) : String(Math.round(v));
        if (p < 1) requestAnimationFrame(frame); else el.textContent = isMoney ? money(target) : String(target);
      }
      requestAnimationFrame(frame);
    });
  }
  function renderTasks() {
    const c = me(); if (!c) return;
    const runs = S.data.myRuns || []; const orders = activeOrders();
    const online = c.status !== 'offline'; const recentCount = (S.data.recent || []).length;
    const html =
      '<div class="top-row">' +
        '<div class="avatar avatar-44" style="background:' + hueBg(c.hue == null ? 22 : c.hue) + '">' + esc(initials(c.name)) + '</div>' +
        '<div class="greet"><div class="greet-name">' + esc(t('greeting', { name: firstName(c.name) })) + '</div><div class="greet-sub">' + esc(dateLine()) + '</div></div>' +
        '<button type="button" class="online-pill' + (online ? ' on' : '') + '" data-action="toggle-online" aria-pressed="' + online + '"><span class="op-dot"></span>' + esc(online ? t('online') : t('offline')) + '<span class="toggle' + (online ? ' on' : '') + '"></span></button>' +
      '</div>' +
      (!online ? '<div class="offline-hint">' + icon('info', 18) + esc(t('onlineHint')) + '</div>' : '') +
      shiftCard(c) +
      '<div class="stats-row">' +
        '<div class="stat"><div class="stat-ico">' + icon('package', 17) + '</div><div class="stat-val" data-count="' + recentCount + '">' + recentCount + '</div><div class="stat-lbl">' + esc(t('statDeliveries')) + '</div></div>' +
        '<div class="stat"><div class="stat-ico">' + icon('wallet', 17) + '</div><div class="stat-val" data-count="' + (c.earningsToday || 0) + '" data-money="1">' + money(c.earningsToday || 0) + '</div><div class="stat-lbl">' + esc(t('statEarn')) + '</div></div>' +
        '<div class="stat"><div class="stat-ico">' + icon('banknote', 17) + '</div><div class="stat-val" data-count="' + (c.cashBalance || 0) + '" data-money="1">' + money(c.cashBalance || 0) + '</div><div class="stat-lbl">' + esc(t('statCash')) + '</div></div>' +
      '</div>' +
      (runs.length ? '<div class="section-head"><span class="section-title">' + esc(t('myRuns')) + '</span><span class="section-sub">' + esc(dateLine()) + '</span></div>' + runs.map(runCard).join('') : '') +
      '<div class="section-head"><span class="section-title">' + esc(t('activeOrders')) + '</span>' + (orders.length ? '<span class="count-badge">' + orders.length + '</span>' : '') + '<span class="spacer"></span>' + (orders.length ? '<button type="button" class="see-map" data-action="tab" data-tab="map">' + icon('navigation', 15) + esc(t('mapTab')) + '</button>' : '') + '</div>' +
      (orders.length ? orders.map(orderCard).join('') : emptyState('package', t('noOrders'), t('noOrdersSub'), true));
    $('#panelTasks').innerHTML = html;
    S.flashId = null;
    animateCounts($('#panelTasks'));
  }

  /* ------------------------------------------------------------------ */
  /* Bottom sheet altyapisi                                              */
  /* ------------------------------------------------------------------ */
  function openSheet(html) {
    const layer = $('#sheetLayer');
    layer.innerHTML = '<div class="sheet-backdrop" data-action="close-sheet"></div><div class="sheet" role="dialog" aria-modal="true"><div class="sheet-grab"></div>' + html + '</div>';
    void layer.offsetWidth;
    layer.classList.add('open'); S.sheetOpen = true;
  }
  function closeSheet() {
    const layer = $('#sheetLayer'); layer.classList.remove('open'); S.sheetOpen = false;
    setTimeout(() => { if (!layer.classList.contains('open')) layer.innerHTML = ''; }, 400);
  }
  function setBusy(btn, busy, busyText) {
    if (!btn) return;
    if (busy) { btn.dataset.orig = btn.innerHTML; btn.disabled = true; btn.innerHTML = '<span class="spinner"></span><span>' + esc(busyText || '') + '</span>'; }
    else { btn.disabled = false; if (btn.dataset.orig) btn.innerHTML = btn.dataset.orig; }
  }
  function itemsList(o) {
    return (o.items || []).map((it) =>
      '<div class="item-row"><span class="item-qty">' + it.qty + '×</span><span class="item-name">' + esc(it.name) +
        ((it.options || []).length ? '<span class="item-opts">' + esc(it.options.map((x) => x.name).join(', ')) + '</span>' : '') +
        (it.note ? '<span class="item-opts">📝 ' + esc(it.note) + '</span>' : '') +
      '</span><span class="item-price">' + money(it.price) + '</span></div>').join('');
  }

  /* ------------------------------------------------------------------ */
  /* Teslim al sheet                                                     */
  /* ------------------------------------------------------------------ */
  function openPickupSheet(id) {
    const o = orderById(id); if (!o) return;
    const m = merchant(o.merchantId) || { name: o.merchantName || '', emoji: o.merchantEmoji || '🍽️', address: '' };
    sound.tap();
    openSheet(
      '<div class="sheet-head"><div class="sheet-head-txt"><div class="sheet-title">' + esc(t('pickupTitle')) + '</div><div class="sheet-sub">' + esc(t('pickupSub')) + '</div></div><button type="button" class="sheet-close" data-action="close-sheet" aria-label="Kapat">' + icon('x', 18) + '</button></div>' +
      '<div class="sheet-box"><div class="sb-merchant"><div class="merchant-tile" style="background:' + mGradient(m) + '">' + esc(m.emoji || '🍽️') + '</div><div><div class="sb-merchant-name">' + esc(m.name) + '</div><div class="sb-merchant-addr">' + esc(m.address || '') + '</div></div></div></div>' +
      '<div class="sheet-box"><div class="items-list">' + itemsList(o) + '</div></div>' +
      (o.note ? '<div class="note-box">' + icon('message', 15) + '<span><b>' + esc(t('note')) + ':</b> ' + esc(o.note) + '</span></div>' : '') +
      '<div class="sheet-total"><span>' + esc(t('orderTotal')) + '</span><b>' + money(o.total) + '</b></div>' +
      '<div class="sheet-actions"><button type="button" class="btn btn-green btn-lg btn-block" data-action="confirm-pickup" data-id="' + o.id + '">' + icon('check', 20) + '<span>' + esc(t('pickedUp')) + '</span></button></div>'
    );
  }
  function pickupErr(code) { return code === 'not_ready' ? t('errNotReady') : code === 'not_assigned' ? t('errNotAssigned') : code === 'not_found' ? t('errGeneric') : t('errConn'); }
  async function confirmPickup(id, btn) {
    setBusy(btn, true, '…');
    try {
      const res = await api('/api/courier/orders/' + id + '/pickup', { courierId: S.courierId });
      const i = S.data.orders.findIndex((x) => x.id === id);
      if (i >= 0) S.data.orders[i] = res.order; else S.data.orders.push(res.order);
      closeSheet(); sound.pop(); setTimeout(() => sound.success(), 160); haptic(16);
      S.flashId = id; S.nav.arrived = false;
      derive(); syncNavTarget(); renderAll();
      toast(t('pickedUpOk'), 'success');
    } catch (e) {
      setBusy(btn, false); sound.alert(); shakeEl(btn);
      toast(pickupErr(e.code), 'error');
      if (e.code === 'not_ready' || e.code === 'not_assigned' || e.code === 'not_found') { closeSheet(); refresh(); }
    }
  }

  /* ------------------------------------------------------------------ */
  /* Teslim et sheet                                                     */
  /* ------------------------------------------------------------------ */
  function codeBoxesHtml() {
    return '<div class="code-inputs" id="codeInputs">' + [0, 1, 2, 3].map((i) => '<input class="code-box" type="text" inputmode="numeric" pattern="[0-9]*" maxlength="1" autocomplete="one-time-code" aria-label="' + esc(t('codeLabel')) + ' ' + (i + 1) + '">').join('') + '</div>';
  }
  function openDeliverSheet(id) {
    const o = orderById(id); if (!o) return;
    const v = village(o.villageId);
    sound.tap();
    openSheet(
      '<div class="sheet-head"><div class="sheet-head-txt"><div class="sheet-title">' + esc(t('deliverTitle')) + ' · ' + esc(o.no) + '</div><div class="sheet-sub">' + esc(t('deliverSub')) + '</div></div><button type="button" class="sheet-close" data-action="close-sheet" aria-label="Kapat">' + icon('x', 18) + '</button></div>' +
      '<div class="sheet-box"><div class="route-row"><span class="dot dot-drop"></span><span><b>' + esc(vName(v)) + '</b>' + (o.address && o.address.text ? ' • ' + esc(o.address.text) : '') + '</span></div>' +
        (o.address && o.address.note ? '<div class="route-row" style="margin-top:7px"><span class="dot" style="background:var(--amber)"></span><span>' + esc(o.address.note) + '</span></div>' : '') +
      '</div>' +
      '<div class="code-hint">' + icon('key', 14) + (o.paymentMethod === 'cash' ? esc(t('collectCash', { amount: money(o.total) })) : esc(t('payCard'))) + '</div>' +
      codeBoxesHtml() +
      '<div class="sheet-actions">' +
        '<button type="button" class="btn btn-primary btn-lg btn-block" data-action="submit-deliver" data-id="' + o.id + '">' + icon('checkCircle', 20) + '<span>' + esc(t('deliverBtn')) + '</span></button>' +
        '<button type="button" class="sheet-link" data-action="override-ask" data-id="' + o.id + '">' + icon('shield', 15) + esc(t('overrideLink')) + '</button>' +
        '<button type="button" class="sheet-link danger" data-action="unreachable-toggle" data-id="' + o.id + '">' + icon('phone', 15) + esc(t('unreachableLink')) + '</button>' +
        '<div class="inline-note" id="unreachNote"><textarea id="unreachText" placeholder="' + esc(t('unreachableNote')) + '"></textarea><div style="margin-top:8px"><button type="button" class="btn btn-danger-solid btn-block" data-action="send-unreachable" data-id="' + o.id + '">' + icon('send', 17) + '<span>' + esc(t('report')) + '</span></button></div></div>' +
      '</div>'
    );
    setTimeout(() => { const f = $('#codeInputs .code-box'); if (f) f.focus(); }, 430);
  }
  function deliverFormError(msg) { const w = $('#codeInputs'); if (!w) return; w.classList.add('error'); shakeEl(w); sound.alert(); haptic(30); toast(msg, 'error'); }
  async function submitDeliver(id, btn) {
    const inputs = $$('#codeInputs .code-box'); const code = inputs.map((i) => i.value).join('');
    if (code.length < 4) { deliverFormError(t('codeRequired')); return; }
    setBusy(btn, true, '…');
    try {
      const res = await api('/api/courier/orders/' + id + '/deliver', { courierId: S.courierId, code: code });
      showDeliverSuccess(res.order, res.courier);
    } catch (e) {
      setBusy(btn, false);
      if (e.code === 'wrong_code') {
        deliverFormError(t('wrongCode'));
        setTimeout(() => { inputs.forEach((i) => { i.value = ''; i.classList.remove('filled'); }); const w = $('#codeInputs'); if (w) w.classList.remove('error'); if (inputs[0]) inputs[0].focus(); }, 480);
      } else { toast(t('errGeneric'), 'error'); refresh(); }
    }
  }
  function askOverride(id) {
    openSheet(
      '<div class="sheet-head"><div class="sheet-head-txt"><div class="sheet-title">' + esc(t('overrideLink')) + '</div></div><button type="button" class="sheet-close" data-action="close-sheet" aria-label="Kapat">' + icon('x', 18) + '</button></div>' +
      '<p class="confirm-txt">' + esc(t('overrideConfirm')) + '</p>' +
      '<div class="sheet-row"><button type="button" class="btn btn-ghost btn-lg" data-action="deliver-back" data-id="' + id + '">' + esc(t('cancel')) + '</button><button type="button" class="btn btn-primary btn-lg" data-action="override-confirm" data-id="' + id + '">' + esc(t('confirm')) + '</button></div>'
    );
  }
  async function doOverride(id, btn) {
    setBusy(btn, true, '…');
    try {
      const res = await api('/api/courier/orders/' + id + '/deliver', { courierId: S.courierId, override: true });
      showDeliverSuccess(res.order, res.courier);
    } catch (e) { setBusy(btn, false); toast(t('errGeneric'), 'error'); refresh(); }
  }
  function toggleUnreachable() {
    const n = $('#unreachNote'); if (!n) return;
    n.classList.toggle('show'); if (n.classList.contains('show')) { const ta = $('#unreachText'); if (ta) ta.focus(); }
  }
  async function sendUnreachable(id, btn) {
    const ta = $('#unreachText'); const note = ta ? ta.value.trim() : '';
    setBusy(btn, true, '…');
    try {
      await api('/api/courier/orders/' + id + '/unreachable', { courierId: S.courierId, note: note });
      closeSheet(); sound.pop(); haptic(12); toast(t('unreachableOk'), 'success'); refresh();
    } catch (e) { setBusy(btn, false); toast(t('errConn'), 'error'); }
  }
  function showDeliverSuccess(order, courier) {
    // Yerel veriyi guncelle
    S.data.orders = (S.data.orders || []).filter((x) => x.id !== order.id);
    if (courier) S.data.courier = Object.assign({}, S.data.courier, courier);
    S.data.recent = S.data.recent || [];
    if (!S.data.recent.some((x) => x.id === order.id)) S.data.recent.push(order);
    derive(); syncNavTarget();
    if (S.nav.active && !navTarget()) stopNavSilent();
    const v = village(order.villageId);
    const cashPart = order.paymentMethod === 'cash' ? '<span class="success-badge cash">' + icon('banknote', 15) + '+' + money(order.total) + ' ' + esc(t('cash')) + '</span>' : '<span class="success-badge">' + icon('creditCard', 15) + esc(t('payCard')) + '</span>';
    const sheetEl = $('#sheetLayer .sheet');
    if (sheetEl) {
      sheetEl.innerHTML = '<div class="sheet-grab"></div><div class="success-view">' +
        '<div class="check-wrap"><svg class="check-svg" viewBox="0 0 52 52"><circle cx="26" cy="26" r="24"/><path d="M15 27l7.5 7.5L37.5 19"/></svg></div>' +
        '<div class="success-title">' + esc(t('deliverOk')) + '</div>' +
        '<div class="success-sub">' + esc(t('deliverOkSub', { name: vName(v) })) + '</div>' +
        '<div class="success-badges"><span class="success-badge">' + icon('wallet', 15) + '+' + money(2.2) + ' ' + esc(t('earned')) + '</span>' + cashPart + '</div>' +
      '</div>';
    }
    sound.cash(); setTimeout(() => sound.success(), 220); haptic([20, 40, 30]);
    coinBurst(14, order.paymentMethod === 'cash' ? '+' + money(order.total) : '');
    S.flashId = null;
    setTimeout(() => { if (S.sheetOpen) closeSheet(); renderAll(); }, 2100);
  }

  /* ------------------------------------------------------------------ */
  /* Nakit teslim sheet                                                  */
  /* ------------------------------------------------------------------ */
  function openSettleSheet() {
    const c = me(); const amount = c.cashBalance || 0;
    if (amount <= 0) { toast(t('noCash'), 'info'); return; }
    sound.tap();
    openSheet(
      '<div class="sheet-head"><div class="sheet-head-txt"><div class="sheet-title">' + esc(t('settleTitle')) + '</div><div class="sheet-sub">' + esc(t('settleSub')) + '</div></div><button type="button" class="sheet-close" data-action="close-sheet" aria-label="Kapat">' + icon('x', 18) + '</button></div>' +
      '<div class="sheet-box" style="text-align:center;padding:22px 14px"><div class="cash-eyebrow" style="color:var(--muted)">' + esc(t('cashTitle')) + '</div><div class="cash-amount" style="color:var(--ink);font-size:40px">' + money(amount) + '</div></div>' +
      '<div class="sheet-actions"><button type="button" class="btn btn-green btn-lg btn-block" data-action="confirm-settle">' + icon('checkCircle', 20) + '<span>' + esc(t('settleConfirm')) + '</span></button><button type="button" class="btn btn-ghost btn-block" data-action="close-sheet">' + esc(t('cancel')) + '</button></div>'
    );
  }
  async function confirmSettle(btn) {
    setBusy(btn, true, '…');
    try {
      const res = await api('/api/courier/cash/settle', { courierId: S.courierId });
      S.data.courier = Object.assign({}, S.data.courier, res.courier); derive();
      const sheetEl = $('#sheetLayer .sheet');
      if (sheetEl) {
        sheetEl.innerHTML = '<div class="sheet-grab"></div><div class="success-view">' +
          '<div class="check-wrap"><svg class="check-svg" viewBox="0 0 52 52"><circle cx="26" cy="26" r="24"/><path d="M15 27l7.5 7.5L37.5 19"/></svg></div>' +
          '<div class="success-title">' + esc(t('settleConfirm')) + '</div>' +
          '<div class="success-sub">' + esc(t('settledOk')) + '</div>' +
          '<div class="success-badges"><span class="success-badge cash">' + icon('banknote', 15) + money(res.entry ? res.entry.amount : 0) + ' ' + esc(t('cash')) + '</span></div>' +
        '</div>';
      }
      sound.cash(); setTimeout(() => sound.success(), 200); haptic([20, 40, 30]);
      coinBurst(16, '');
      setTimeout(() => { if (S.sheetOpen) closeSheet(); renderAll(); }, 1900);
    } catch (e) { setBusy(btn, false); toast(t('errConn'), 'error'); }
  }

  /* ------------------------------------------------------------------ */
  /* Para / altin efekti                                                 */
  /* ------------------------------------------------------------------ */
  function coinBurst(n, floatText) {
    const fx = $('#fxLayer'); if (!fx) return;
    const w = fx.clientWidth, h = fx.clientHeight; const cx = w / 2, cy = h * 0.62;
    for (let i = 0; i < (n || 12); i++) {
      const c = document.createElement('span'); c.className = 'coin'; c.textContent = '€';
      c.style.left = (cx - 13 + (Math.random() * 60 - 30)) + 'px'; c.style.top = (cy + (Math.random() * 30 - 15)) + 'px';
      c.style.setProperty('--dx', (Math.random() * 240 - 120).toFixed(0) + 'px');
      c.style.setProperty('--dy', (-90 - Math.random() * 170).toFixed(0) + 'px');
      c.style.animationDelay = (Math.random() * 0.18).toFixed(2) + 's';
      fx.appendChild(c); setTimeout(() => c.remove(), 1600);
    }
    if (floatText) {
      const f = document.createElement('span'); f.className = 'plus-float'; f.textContent = floatText;
      f.style.left = (cx - 42) + 'px'; f.style.top = (cy - 70) + 'px'; fx.appendChild(f); setTimeout(() => f.remove(), 1500);
    }
  }

  /* ------------------------------------------------------------------ */
  /* Harita sekmesi + navigasyon simulasyonu                             */
  /* ------------------------------------------------------------------ */
  function distBetween(x1, y1, x2, y2) { return Math.hypot(x2 - x1, y2 - y1); }
  function fmtKm(dist) { return (dist * 0.35).toFixed(1).replace('.', ','); }

  function navTarget() {
    if (!S.data) return null;
    const orders = activeOrders();
    const onway = orders.find((o) => o.status === 'onway');
    if (onway) {
      const v = village(onway.villageId);
      return { type: 'drop', order: onway, x: onway.address && onway.address.x != null ? onway.address.x : (v ? v.x : 50), y: onway.address && onway.address.y != null ? onway.address.y : (v ? v.y : 50), village: v, title: vName(v) || (onway.address ? onway.address.text : ''), text: onway.address ? onway.address.text : '', note: onway.address ? onway.address.note : '' };
    }
    const ready = orders.find((o) => o.status === 'ready');
    if (ready) {
      const mer = merchant(ready.merchantId);
      if (mer) return { type: 'pickup', order: ready, x: mer.x, y: mer.y, village: village('v0'), title: mer.name, text: mer.address || '', note: '' };
    }
    return null;
  }
  function syncNavTarget() {
    if (!S.data) return;
    const c = me(); if (!c) return;
    const tg = navTarget();
    const key = tg ? tg.type + ':' + (tg.order ? tg.order.id : '') : '';
    if (key !== S.nav.targetKey) {
      S.nav.targetKey = key; S.nav.arrived = false;
      if (tg) S.nav.startDist = Math.max(0.5, distBetween(c.x, c.y, tg.x, tg.y));
    }
  }
  function pctNow(tg) {
    const c = me(); const dist = distBetween(c.x, c.y, tg.x, tg.y); const sd = S.nav.startDist || Math.max(0.5, dist);
    return { dist: dist, pct: clamp(Math.round((1 - dist / sd) * 100), 0, 100) };
  }
  function convexHull(points) {
    const pts = points.slice().sort((a, b) => a.x - b.x || a.y - b.y);
    if (pts.length < 3) return pts;
    const cross = (o, a, b) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
    const lower = []; for (const p of pts) { while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop(); lower.push(p); }
    const upper = []; for (let i = pts.length - 1; i >= 0; i--) { const p = pts[i]; while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) upper.pop(); upper.push(p); }
    lower.pop(); upper.pop(); return lower.concat(upper);
  }
  function smoothClosedPath(pts) {
    const n = pts.length; if (n < 3) return '';
    const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
    const m0 = mid(pts[n - 1], pts[0]);
    let d = 'M ' + m0.x.toFixed(1) + ' ' + m0.y.toFixed(1);
    for (let i = 0; i < n; i++) { const p = pts[i]; const m = mid(p, pts[(i + 1) % n]); d += ' Q ' + p.x.toFixed(1) + ' ' + p.y.toFixed(1) + ' ' + m.x.toFixed(1) + ' ' + m.y.toFixed(1); }
    return d + ' Z';
  }
  function roadPath(v) {
    const x0 = 50, y0 = 50, x1 = v.x, y1 = v.y; const mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
    const dx = x1 - x0, dy = y1 - y0; const len = Math.hypot(dx, dy) || 1;
    const bend = (((v.x * 7 + v.y * 13) % 9) - 4) * 0.35;
    const cx = mx + (-dy / len) * bend, cy = my + (dx / len) * bend;
    return 'M ' + x0 + ' ' + y0 + ' Q ' + cx.toFixed(1) + ' ' + cy.toFixed(1) + ' ' + x1 + ' ' + y1;
  }

  function stepsFor(tg) {
    const vn = tg.type === 'drop' ? (vName(tg.village) || tg.title) : 'Dulovo';
    const note = tg.type === 'drop' ? (tg.note || tg.text || vn) : (tg.text || '');
    return [t('step1'), t('step2', { village: vn }), t('step3', { village: vn }), t('step4', { note: note })];
  }
  function stepsListHtml(tg, pct) {
    if (!tg) return '';
    const steps = stepsFor(tg); const allDone = S.nav.arrived;
    const doneCount = allDone ? 4 : Math.min(3, Math.floor(pct / 30));
    return steps.map((s, i) => {
      const done = allDone || i < doneCount; const now = !done && i === doneCount;
      return '<div class="step ' + (done ? 'done' : now ? 'now' : '') + '"><span class="step-num">' + (done ? icon('check', 11) : (i + 1)) + '</span><span>' + esc(s) + '</span></div>';
    }).join('');
  }
  function stopCardHtml(tg) {
    if (!tg) {
      return '<div class="stop-card"><div class="stop-top"><div class="stop-ico" style="background:var(--line-2);color:var(--muted)">' + icon('navigation', 22) + '</div><div><div class="stop-kicker">' + esc(t('nextStop')) + '</div><div class="stop-title">' + esc(t('noStop')) + '</div></div></div><p class="stop-text" style="margin-bottom:0">' + esc(t('noStopSub')) + '</p></div>';
    }
    const p = pctNow(tg); const arrived = S.nav.arrived;
    return '<div class="stop-card" id="stopCard">' +
      '<div class="stop-top">' +
        '<div class="stop-ico ' + (tg.type === 'drop' ? 'drop' : 'pickup') + '">' + icon(tg.type === 'drop' ? 'mapPin' : 'store', 22) + '</div>' +
        '<div style="min-width:0"><div class="stop-kicker">' + esc(t('nextStop')) + ' • ' + esc(t(tg.type === 'drop' ? 'nextStopDrop' : 'nextStopPickup')) + '</div><div class="stop-title">' + esc(tg.title) + '</div></div>' +
        '<div class="stop-dist"><b id="stopDist">' + (p.dist <= 0.15 ? '0,0' : fmtKm(p.dist)) + ' km</b><span id="stopEta">' + (arrived ? '' : esc(t('etaMin', { n: Math.max(1, Math.round(p.dist * 1.7)) }))) + '</span></div>' +
      '</div>' +
      '<p class="stop-text">' + esc(tg.text || '') + '</p>' +
      (tg.note ? '<div class="stop-note">' + icon('info', 15) + '<span>' + esc(tg.note) + '</span></div>' : '') +
      '<div class="oc-chips" style="margin:10px 0 0">' + (tg.order ? payBadge(tg.order) + '<span class="chip">' + esc(tg.order.no) + '</span>' : '') + '</div>' +
      (arrived ? '<div style="margin-top:12px"><span class="arrived-pill">' + icon('checkCircle', 16) + esc(t('arrived')) + '</span></div>' : '') +
      '<div class="progress" id="navProgressBox" style="' + (S.nav.active && !arrived ? '' : 'display:none') + '"><div class="progress-head"><span>' + esc(t('navProgress')) + '</span><span id="navPct">' + p.pct + '%</span></div><div class="progress-track"><div class="progress-bar" id="navBar" style="width:' + p.pct + '%"></div></div></div>' +
      '<div class="stop-actions">' +
        (S.nav.active && !arrived
          ? '<button type="button" class="btn btn-ghost" data-action="stop-nav">' + icon('pause', 18) + esc(t('stopNav')) + '</button>'
          : '<button type="button" class="btn btn-primary" data-action="start-nav" ' + (arrived ? 'disabled' : '') + '>' + icon('navigation', 18) + esc(t('startNav')) + '</button>') +
        '<button type="button" class="btn btn-outline" data-action="tab" data-tab="tasks" style="flex:0 0 auto">' + icon('list', 18) + esc(t('tasksTab')) + '</button>' +
      '</div>' +
    '</div>';
  }
  function stepsCardHtml(tg) {
    if (!tg) return '';
    return '<div class="steps-card"><div class="section-title" style="font-size:14.5px;display:flex;align-items:center;gap:6px">' + icon('route', 16) + esc(t('steps')) + '</div><div class="steps-list" id="stepsList">' + stepsListHtml(tg, S.nav.arrived ? 100 : pctNow(tg).pct) + '</div></div>';
  }
  function routeCardHtml() {
    const orders = activeOrders(); let rows = ''; let n = 0;
    orders.forEach((o) => {
      const m = merchant(o.merchantId) || { name: o.merchantName || '', emoji: '🍽️' }; const v = village(o.villageId);
      const picked = o.status === 'onway';
      n += 1; rows += '<div class="route-item" style="' + (picked ? 'opacity:.62' : '') + '"><span class="route-num">' + n + '</span><span class="route-type pickup">' + icon('store', 16) + '</span><div class="r-main"><div class="r-title">' + esc(m.name) + '</div><div class="r-sub">' + esc(t('nextStopPickup')) + ' • ' + esc(o.no) + (picked ? ' ✓' : '') + '</div></div></div>';
      n += 1; rows += '<div class="route-item"><span class="route-num" style="background:var(--brand)">' + n + '</span><span class="route-type drop">' + icon('mapPin', 16) + '</span><div class="r-main"><div class="r-title">' + esc(vName(v)) + '</div><div class="r-sub">' + esc(o.address ? o.address.text : '') + '</div></div></div>';
    });
    return '<div class="steps-card"><div class="section-title" style="font-size:14.5px;display:flex;align-items:center;gap:6px">' + icon('list', 16) + esc(t('routeOrder')) + '</div>' + (rows ? '<div class="route-list">' + rows + '</div>' : '<div class="chart-empty" style="margin-top:8px">' + esc(t('routeEmpty')) + '</div>') + '</div>';
  }

  /* ---------- Gerçek harita (SofraMap — OpenStreetMap karoları) ---------- */
  function courierMapSync(c, tg, active) {
    const map = S.courierMap; if (!map || !window.SofraMap) return;
    const cll = window.SofraMap.gridToLatLng(c.x, c.y);
    map.moveMarker('me', cll.lat, cll.lng);
    if (tg) {
      const tll = window.SofraMap.gridToLatLng(tg.x, tg.y);
      map.setRoutes([{ id: 'nav', points: [cll, tll], color: '#E8590C', width: 4, dashed: active ? false : '2 8' }]);
    } else map.setRoutes([]);
  }
  function mountCourierMap(c, villages, orders, tg, col) {
    const box = $('#courierRealMap'); if (!box || !window.SofraMap) return;
    const st = S.mapViewState;
    const map = window.SofraMap.create(box, { center: st ? { lat: st.lat, lng: st.lng } : { lat: 43.8225, lng: 27.142 }, zoom: st ? st.zoom : 10, tiles: 'osm', interactive: true });
    S.courierMap = map;
    const save = () => { const v = map.getView(); S.mapViewState = { lat: v.lat, lng: v.lng, zoom: v.zoom }; };
    map.on('move', save); map.on('zoom', save);
    const llOf = (x, y) => window.SofraMap.gridToLatLng(x, y);
    villages.forEach((v) => { const ll = llOf(v.x, v.y); const z = zone(v.zoneId); map.addMarker({ id: 'v-' + v.id, lat: ll.lat, lng: ll.lng, type: 'dot', color: (z && z.color) || '#8A7F73', label: vName(v), z: 1 }); });
    orders.forEach((o) => {
      const meta = STATUS_META[o.status] || { color: '#E8590C' };
      const x = o.address && o.address.x != null ? o.address.x : 50, y = o.address && o.address.y != null ? o.address.y : 50; const ll = llOf(x, y);
      map.addMarker({ id: 'o-' + o.id, lat: ll.lat, lng: ll.lng, type: 'order', color: meta.color, emoji: (merchant(o.merchantId) || {}).emoji || '🍽️', pulse: o.status === 'ready', label: o.no, z: 4 });
    });
    const cll = llOf(c.x, c.y);
    map.addMarker({ id: 'me', lat: cll.lat, lng: cll.lng, type: 'courier', color: col, label: String(c.name).split(' ')[0], z: 9 });
    if (tg) {
      const tll = llOf(tg.x, tg.y);
      map.addMarker({ id: 'target', lat: tll.lat, lng: tll.lng, type: 'pin', color: '#E8590C', emoji: tg.type === 'drop' ? '🏠' : '🏪', label: tg.title, z: 8 });
      map.setRoutes([{ id: 'nav', points: [cll, tll], color: '#E8590C', width: 4, dashed: S.nav.active ? false : '2 8' }]);
    }
    if (!st) { const pts = villages.map((v) => llOf(v.x, v.y)); pts.push(cll); map.fitBounds(pts, 34); save(); }
  }

  function renderMap() {
    const el = $('#panelMap'); if (!el || !S.data) return;
    const c = me(); if (!c) return;
    if (S.courierMap) { try { S.mapViewState = S.courierMap.getView(); S.courierMap.destroy(); } catch (e) { /* yok say */ } S.courierMap = null; }
    syncNavTarget();
    const villages = (S.data.villages || []).filter((v) => v.active && v.zoneId);
    const zones = (S.data.zones || []).filter((z) => z.active);
    const orders = activeOrders(); const tg = navTarget();
    const hue = c.hue == null ? 22 : c.hue; const col = 'hsl(' + hue + ' 80% 46%)';
    const ang = tg ? (Math.atan2(tg.y - c.y, tg.x - c.x) * 180 / Math.PI + 90) : 0;
    let s = '<svg class="map-svg" viewBox="0 0 100 100" preserveAspectRatio="xMidYMid meet" aria-label="' + esc(t('mapTab')) + '">';
    s += '<defs><linearGradient id="terrain" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#F7F1E6"/><stop offset=".55" stop-color="#EEF3E6"/><stop offset="1" stop-color="#E2EEE6"/></linearGradient></defs>';
    s += '<rect width="100" height="100" fill="url(#terrain)"/>';
    s += '<circle cx="18" cy="80" r="22" fill="#D9EBDD" opacity=".5"/><circle cx="84" cy="14" r="20" fill="#E6EFD8" opacity=".55"/><circle cx="80" cy="86" r="15" fill="#E8F0DF" opacity=".55"/>';
    zones.forEach((z) => {
      const vs = villages.filter((v) => v.zoneId === z.id); if (!vs.length) return;
      const cx = vs.reduce((a, v) => a + v.x, 0) / vs.length, cy = vs.reduce((a, v) => a + v.y, 0) / vs.length;
      if (vs.length === 1) {
        s += '<circle cx="' + cx + '" cy="' + cy + '" r="9.5" fill="' + z.color + '" opacity=".1"/><circle cx="' + cx + '" cy="' + cy + '" r="9.5" fill="none" stroke="' + z.color + '" stroke-opacity=".38" stroke-width=".4" stroke-dasharray="1.6 1.4"/>';
      } else {
        const hull = convexHull(vs.map((v) => ({ x: v.x, y: v.y })));
        const exp = hull.map((p) => { const dx = p.x - cx, dy = p.y - cy; const len = Math.hypot(dx, dy) || 1; const m = 8.5; return { x: cx + dx + (dx / len) * m, y: cy + dy + (dy / len) * m }; });
        const d = smoothClosedPath(exp);
        s += '<path d="' + d + '" fill="' + z.color + '" opacity=".09"/><path d="' + d + '" fill="none" stroke="' + z.color + '" stroke-opacity=".34" stroke-width=".4" stroke-dasharray="1.6 1.4"/>';
      }
    });
    villages.forEach((v) => { if (v.id !== 'v0') s += '<path d="' + roadPath(v) + '" fill="none" stroke="#C7B599" stroke-width=".55" stroke-dasharray="1.5 1.1" stroke-linecap="round" opacity=".9"/>'; });
    (S.data.merchants || []).forEach((m) => { if (m.x == null) return; s += '<circle cx="' + m.x + '" cy="' + m.y + '" r=".6" fill="#fff" stroke="#A89E92" stroke-width=".28"/>'; });
    villages.forEach((v) => {
      const isC = v.id === 'v0'; const z = zone(v.zoneId);
      s += '<circle cx="' + v.x + '" cy="' + v.y + '" r="' + (isC ? 1.9 : 1.2) + '" fill="#fff" stroke="' + (isC ? '#5B5148' : ((z && z.color) || '#8A7F73')) + '" stroke-width=".7"/>';
      if (isC) s += '<circle cx="' + v.x + '" cy="' + v.y + '" r=".7" fill="#5B5148"/>';
      s += '<text x="' + v.x + '" y="' + (v.y + (isC ? 5.6 : 4.4)) + '" font-size="' + (isC ? 3.1 : 2.35) + '" font-weight="700" fill="#5B5148" text-anchor="middle" paint-order="stroke" stroke="#F4F0E6" stroke-width=".7" stroke-linejoin="round">' + esc(vName(v)) + '</text>';
    });
    orders.forEach((o) => {
      const meta = STATUS_META[o.status];
      const x = o.address && o.address.x != null ? o.address.x : 50, y = o.address && o.address.y != null ? o.address.y : 50;
      s += '<g><circle class="pin-pulse" cx="' + x + '" cy="' + y + '" r="2.4" fill="' + meta.color + '" opacity=".45"/><circle cx="' + x + '" cy="' + y + '" r="2.1" fill="' + meta.color + '" stroke="#fff" stroke-width=".6"/><circle cx="' + x + '" cy="' + y + '" r=".75" fill="#fff"/></g>';
    });
    if (S.nav.active && tg) s += '<line id="navRoute" x1="' + c.x + '" y1="' + c.y + '" x2="' + tg.x + '" y2="' + tg.y + '" stroke="#E8590C" stroke-width=".85" stroke-linecap="round" class="route-line" opacity=".9"/>';
    s += '<g id="courierMarker" transform="translate(' + c.x + ' ' + c.y + ')"><circle class="marker-halo" r="4.6" fill="' + col + '" opacity=".45"/><circle r="3.3" fill="#fff" stroke="' + col + '" stroke-width=".9"/><g id="markerArrow" transform="rotate(' + ang.toFixed(1) + ')"><circle r="2.3" fill="' + col + '"/><path d="M0 -1.9 L0.95 -0.1 L-0.95 -0.1 Z" fill="#fff"/></g></g>';
    s += '</svg>';
    const legend = '<div class="map-zoom-badge">' + icon('mapPin', 13) + esc(t('dulovoRegion')) + '</div>' +
      '<div class="map-legend"><span class="legend-chip"><span class="legend-dot" style="background:' + col + '"></span>' + esc(t('legendCourier')) + '</span><span class="legend-chip"><span class="legend-dot" style="background:#7C5CFC"></span>' + esc(t('legendPickup')) + '</span><span class="legend-chip"><span class="legend-dot" style="background:#E8590C"></span>' + esc(t('legendDrop')) + '</span></div>';
    const realOk = !!window.SofraMap;
    el.innerHTML = '<div class="map-wrap"><div class="map-svg-box' + (realOk ? ' map-real-box' : '') + '">' + (realOk ? '<div class="real-map" id="courierRealMap" role="img" aria-label="' + esc(t('mapTab')) + '"></div>' : s) + legend + '</div></div><div class="map-body" id="mapBody">' + stopCardHtml(tg) + stepsCardHtml(tg) + routeCardHtml() + '</div>';
    if (realOk) { mountCourierMap(c, villages, orders, tg, col); syncMapDynamic(); }
    else syncMapDynamic();
  }

  function syncMapDynamic() {
    if (!S.data) return;
    const c = me(); if (!c) return;
    const tg = navTarget();
    if (S.courierMap) courierMapSync(c, tg, S.nav.active);
    const marker = $('#courierMarker');
    if (marker) {
      marker.style.transform = 'translate(' + c.x + 'px,' + c.y + 'px)';
      const arrow = $('#markerArrow');
      if (tg && arrow) { const ang = Math.atan2(tg.y - c.y, tg.x - c.x) * 180 / Math.PI + 90; arrow.setAttribute('transform', 'rotate(' + ang.toFixed(1) + ')'); }
    }
    const route = $('#navRoute');
    if (route && tg) { route.setAttribute('x1', c.x); route.setAttribute('y1', c.y); route.setAttribute('x2', tg.x); route.setAttribute('y2', tg.y); }
    if (!tg) return;
    const p = pctNow(tg); const arrived = S.nav.arrived || p.dist <= 2;
    const sd = $('#stopDist'); if (sd) sd.textContent = (p.dist <= 0.15 ? '0,0' : fmtKm(p.dist)) + ' km';
    const se = $('#stopEta'); if (se) se.textContent = arrived ? '' : t('etaMin', { n: Math.max(1, Math.round(p.dist * 1.7)) });
    const box = $('#navProgressBox'); if (box) box.style.display = (S.nav.active && !arrived) ? '' : 'none';
    const np = $('#navPct'); if (np) np.textContent = p.pct + '%';
    const nb = $('#navBar'); if (nb) nb.style.width = p.pct + '%';
    const sl = $('#stepsList'); if (sl) sl.innerHTML = stepsListHtml(tg, p.pct);
  }

  function postLocation() {
    const c = me(); if (!c) return;
    api('/api/courier/location', { courierId: S.courierId, x: c.x, y: c.y }).catch(() => {});
  }
  function startNav() {
    const tg = navTarget(); if (!tg) { toast(t('noStop'), 'info'); return; }
    if (!S.nav.active) {
      S.nav.active = true; S.nav.arrived = false;
      const c = me(); S.nav.startDist = Math.max(0.5, distBetween(c.x, c.y, tg.x, tg.y));
      S.nav.timer = setInterval(navTick, 1200);
    }
    sound.tap(); haptic(10); toast(t('navStarted'), 'info', 1500);
    renderMap();
  }
  function stopNavSilent() {
    S.nav.active = false;
    if (S.nav.timer) { clearInterval(S.nav.timer); S.nav.timer = null; }
  }
  function stopNav() { stopNavSilent(); sound.tap(); renderMap(); }
  function navTick() {
    if (!S.nav.active) return;
    const c = me(); if (!c) { stopNavSilent(); return; }
    syncNavTarget();
    const tg = navTarget();
    if (!tg) { stopNavSilent(); if (S.tab === 'map') renderMap(); return; }
    const dx = tg.x - c.x, dy = tg.y - c.y; const dist = Math.hypot(dx, dy);
    if (dist <= 2) {
      c.x = tg.x; c.y = tg.y; S.nav.arrived = true; stopNavSilent(); postLocation();
      if (S.tab === 'map') renderMap();
      sound.success(); haptic(20); toast(t('arrived'), 'success');
      return;
    }
    const step = Math.min(4, dist);
    c.x = r3(c.x + (dx / dist) * step); c.y = r3(c.y + (dy / dist) * step);
    postLocation(); syncMapDynamic();
  }

  /* ------------------------------------------------------------------ */
  /* Kazanc sekmesi                                                      */
  /* ------------------------------------------------------------------ */
  function hourlySvg(recent) {
    const counts = {};
    recent.forEach((o) => { if (!o.deliveredAt) return; const h = new Date(o.deliveredAt).getHours(); counts[h] = (counts[h] || 0) + 1; });
    const hs = Object.keys(counts).map(Number).sort((a, b) => a - b);
    if (!hs.length) return '<div class="chart-empty">' + esc(t('chartEmpty')) + '</div>';
    const minH = hs[0], maxH = hs[hs.length - 1]; const hours = []; for (let h = minH; h <= maxH; h++) hours.push(h);
    const max = Math.max.apply(null, hours.map((h) => counts[h] || 0).concat([1]));
    const W = 300, H = 96, padB = 18, padT = 16, n = hours.length, slot = (W - 12) / n, bw = Math.min(26, slot * 0.58);
    let s = '<svg class="bar-chart" viewBox="0 0 ' + W + ' ' + H + '"><defs><linearGradient id="barGrad" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F97316"/><stop offset="1" stop-color="#E8590C"/></linearGradient></defs>';
    hours.forEach((h, i) => {
      const v = counts[h] || 0; const bh = Math.max(4, (v / max) * (H - padB - padT)); const x = 6 + i * slot + (slot - bw) / 2; const y = H - padB - bh;
      s += '<rect x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + bh.toFixed(1) + '" rx="' + Math.min(7, bw / 2).toFixed(1) + '" fill="url(#barGrad)"/>';
      s += '<text x="' + (x + bw / 2).toFixed(1) + '" y="' + (H - 4) + '" font-size="9.5" font-weight="700" fill="#8A7F73" text-anchor="middle">' + pad2(h) + ':00</text>';
      s += '<text x="' + (x + bw / 2).toFixed(1) + '" y="' + (y - 3).toFixed(1) + '" font-size="10" font-weight="800" fill="#1F1B16" text-anchor="middle">' + v + '</text>';
    });
    return s + '</svg>';
  }
  function renderEarn() {
    const c = me(); if (!c) return;
    const recent = (S.data.recent || []).slice().sort((a, b) => String(b.deliveredAt || '').localeCompare(String(a.deliveredAt || '')));
    const n = recent.length; const base = 2.2 * n; const earn = c.earningsToday || 0; const tips = Math.max(0, earn - base); const cash = c.cashBalance || 0;
    const list = recent.map((o, i) => {
      const m = merchant(o.merchantId) || { name: o.merchantName || '', emoji: o.merchantEmoji || '🍽️' }; const v = village(o.villageId);
      return '<div class="recent-item" style="--i:' + i + '"><div class="merchant-tile" style="background:' + mGradient(m) + '">' + esc(m.emoji) + '</div><div class="recent-main"><div class="recent-title">' + esc(m.name) + '</div><div class="recent-sub">' + esc(o.no) + ' • ' + esc(vName(v)) + ' • ' + esc(fmtTime(o.deliveredAt)) + '</div></div><div class="recent-side"><div class="recent-amt">' + money(o.total) + '</div>' + payBadge(o) + '</div></div>';
    }).join('');
    $('#panelEarn').innerHTML =
      '<div class="panel-head"><h2>' + esc(t('earnTab')) + '</h2><p>' + esc(t('earnSub')) + '</p></div>' +
      '<div class="cash-card">' +
        '<div class="cash-eyebrow">' + icon('banknote', 15) + esc(t('cashTitle')) + '</div>' +
        '<div class="cash-amount" data-count="' + cash + '" data-money="1">' + money(cash) + '</div>' +
        '<div class="cash-sub">' + esc(t('cashSub')) + '</div>' +
        '<button type="button" class="btn btn-lg btn-block" data-action="settle-ask" ' + (cash <= 0 ? 'disabled' : '') + '>' + icon('banknote', 20) + '<span>' + esc(t('settleBtn')) + '</span></button>' +
      '</div>' +
      '<div class="card earn-card">' +
        '<div class="earn-top"><div class="earn-ico">' + icon('wallet', 22) + '</div><div><div class="earn-label">' + esc(t('earnTitle')) + '</div><div class="earn-big" data-count="' + earn + '" data-money="1">' + money(earn) + '</div></div></div>' +
        '<div class="earn-rows">' +
          '<div class="earn-row"><span>' + esc(t('deliveryFee', { n: n })) + '</span><b>' + money(base) + '</b></div>' +
          '<div class="earn-row"><span>' + esc(t('tips')) + '</span><b>' + money(tips) + '</b></div>' +
          '<div class="earn-row" style="margin-top:4px"><span>' + esc(t('hourly')) + '</span><b>' + n + '</b></div>' +
          hourlySvg(recent) +
        '</div>' +
      '</div>' +
      '<div class="section-head" style="margin-top:4px"><span class="section-title">' + esc(t('recentDeliveries')) + '</span>' + (n ? '<span class="count-badge">' + n + '</span>' : '') + '</div>' +
      (n ? list : emptyState('bike', t('noDeliveries'), t('noDeliveriesSub'), true));
    animateCounts($('#panelEarn'));
  }

  /* ------------------------------------------------------------------ */
  /* Profil sekmesi                                                      */
  /* ------------------------------------------------------------------ */
  function renderProfile() {
    const c = me(); if (!c) return;
    const zs = (c.zoneIds || []).map((id) => zone(id)).filter(Boolean);
    const zoneChips = zs.length ? zs.map((z) => '<span class="chip" style="background:' + z.color + '1F;color:' + shade(z.color, -22) + '">' + esc(zName(z)) + '</span>').join('') : '<span class="p-row-sub">' + esc(t('zoneNone')) + '</span>';
    $('#panelProfile').innerHTML =
      '<div class="panel-head"><h2>' + esc(t('profileTitle')) + '</h2><p>' + esc(t('profileSub')) + '</p></div>' +
      '<div class="profile-card">' +
        '<div class="pc-top"><div class="avatar avatar-84 profile-avatar" style="background:' + hueBg(c.hue == null ? 22 : c.hue) + '">' + esc(initials(c.name)) + '</div>' +
          '<div><div class="pc-name">' + esc(c.name) + '</div><div class="pc-phone">' + esc(c.phone || '') + '</div>' +
          '<div class="pc-tags"><span class="pc-tag">' + icon('bike', 13) + esc(c.vehicle || '') + '</span><span class="pc-tag">' + icon('fileText', 13) + esc(c.contract || '') + '</span></div></div></div>' +
        '<div class="pc-stats">' +
          '<div class="pc-stat"><b>★ ' + (c.rating != null ? Number(c.rating).toFixed(1).replace('.', ',') : '–') + '</b><span>' + esc(t('rating')) + '</span></div>' +
          '<div class="pc-stat"><b>' + (c.deliveries || 0) + '</b><span>' + esc(t('totalDeliveries')) + '</span></div>' +
          '<div class="pc-stat"><b>%' + (c.onTimeRate || 0) + '</b><span>' + esc(t('onTime')) + '</span></div>' +
        '</div>' +
      '</div>' +
      '<div class="card p-row"><div class="p-row-ico" style="background:var(--violet-soft);color:#5B3FE0">' + icon('layers', 20) + '</div><div class="p-row-main"><div class="p-row-title">' + esc(t('zones')) + '</div><div class="zone-chips">' + zoneChips + '</div></div></div>' +
      '<div class="card p-row"><div class="p-row-ico ' + (c.docsOk ? 'docs-ok' : 'docs-bad') + '">' + icon(c.docsOk ? 'shieldCheck' : 'alert', 20) + '</div><div class="p-row-main"><div class="p-row-title">' + esc(t('docs')) + '</div><div class="p-row-sub" ' + (c.docsOk ? '' : 'style="color:#A5620A"') + '>' + esc(c.docsOk ? t('docsOk') : t('docsMissing')) + '</div></div></div>' +
      '<div class="card p-row" style="flex-direction:column;align-items:stretch"><div style="display:flex;align-items:center;gap:12px"><div class="p-row-ico" style="background:var(--blue-soft);color:#1F62D0">' + icon('globe', 20) + '</div><div class="p-row-main"><div class="p-row-title">' + esc(t('language')) + '</div><div class="p-row-sub">Türkçe · English · Български</div></div></div>' +
        '<div class="seg">' + [['tr', 'Türkçe'], ['en', 'English'], ['bg', 'Български']].map((l) => '<button type="button" class="' + (lang === l[0] ? 'active' : '') + '" data-action="lang" data-lang="' + l[0] + '">' + l[1] + '</button>').join('') + '</div></div>' +
      '<div class="danger-card"><div class="danger-head"><div class="danger-ico">' + icon('alert', 20) + '</div><div><div class="danger-title">' + esc(t('emergency')) + '</div><div class="danger-sub">' + esc(t('emergencySub')) + '</div></div></div>' +
        '<button type="button" class="hold-btn" data-hold="emergency"><span class="hold-fill"></span><span class="hold-label">' + icon('alert', 18) + '<span>' + esc(t('holdToAlert')) + '</span></span></button>' +
        '<div class="p-row-sub" style="margin-top:8px;text-align:center">' + esc(t('holdHint')) + '</div></div>' +
      '<button type="button" class="btn btn-danger btn-block btn-lg" data-action="logout">' + icon('logout', 19) + '<span>' + esc(t('logout')) + '</span></button>';
  }

  /* ------------------------------------------------------------------ */
  /* Durum degistiren eylemler                                           */
  /* ------------------------------------------------------------------ */
  async function toggleOnline() {
    const c = me(); const online = c.status !== 'offline'; const next = online ? 'offline' : 'online';
    try {
      const body = { courierId: S.courierId, status: next };
      if (!online && !c.shift) body.shift = true;
      const res = await api('/api/courier/status', body);
      S.data.courier = Object.assign({}, S.data.courier, res.courier); derive(); renderAll();
      sound.tap(); haptic(8);
      toast(online ? t('goingOffline') : t('goingOnline'), online ? 'info' : 'success');
    } catch (e) { toast(t('errConn'), 'error'); }
  }
  async function setShift(on) {
    try {
      const c = me(); const status = on ? (c.status === 'offline' ? 'online' : c.status) : 'offline';
      const res = await api('/api/courier/status', { courierId: S.courierId, shift: on, status: status });
      S.data.courier = Object.assign({}, S.data.courier, res.courier); derive(); renderAll();
      sound.pop(); haptic(8); toast(on ? t('shiftStarted') : t('shiftEnded'), 'success');
    } catch (e) { toast(t('errConn'), 'error'); }
  }
  async function startRun(id, btn) {
    if (btn) setBusy(btn, true, '');
    try {
      const res = await api('/api/courier/runs/' + id + '/start', { courierId: S.courierId });
      const i = S.data.runs.findIndex((r) => r.id === id); if (i >= 0) S.data.runs[i] = res.run; else S.data.runs.push(res.run);
      derive(); renderAll(); sound.success(); haptic(12); toast(t('runStarted'), 'success');
    } catch (e) { if (btn) setBusy(btn, false); toast(t('errConn'), 'error'); refresh(); }
  }
  function setLang(l) {
    if (!I18N[l] || l === lang) return;
    lang = l; localStorage.setItem('sofra_courier_lang', l); document.documentElement.lang = l; sound.tap(); haptic(4);
    if (!S.data) { renderLogin(); return; }
    if (S.sheetOpen) closeSheet();
    renderAll();
  }

  /* ------------------------------------------------------------------ */
  /* Canli akis (SSE) + yedek yenileme                                   */
  /* ------------------------------------------------------------------ */
  function onEvent(ev) {
    if (!S.data) return;
    if (ev.type === 'order:new' || ev.type === 'order:update') handleOrderEvent(ev);
    else if (ev.type === 'run:update') handleRunEvent(ev);
    else if (ev.type === 'courier:update') handleCourierEvent(ev);
    else if (ev.type === 'notify') handleNotify(ev.notification);
    else if (ev.type === 'reset') refresh();
  }
  function handleOrderEvent(ev) {
    const o = ev.order; if (!o) return; const prev = ev.prev;
    const c = me();
    const wasIn = (S.data.orders || []).some((x) => x.id === o.id);
    const rel = orderRelevant(o);
    if (rel) {
      const i = S.data.orders.findIndex((x) => x.id === o.id);
      if (i >= 0) S.data.orders[i] = o; else S.data.orders.push(o);
      if (o.status === 'ready' && prev !== 'ready' && (!wasIn || prev !== 'ready')) {
        S.flashId = o.id;
        notify('order', t('notifNewTask', { no: o.no }), t('notifNewTaskSub', { village: vName(village(o.villageId)) }));
        sound.order(); haptic([30, 60, 30]);
        toast(t('notifNewTask', { no: o.no }), 'success');
      }
    } else {
      S.data.orders = (S.data.orders || []).filter((x) => x.id !== o.id);
    }
    if (o.status === 'delivered' && o.courierId === c.id) {
      S.data.recent = S.data.recent || [];
      if (!S.data.recent.some((x) => x.id === o.id)) S.data.recent.push(o);
    }
    derive(); syncNavTarget();
    if (S.nav.active && !navTarget()) stopNavSilent();
    if (!S.sheetOpen) renderAll();
  }
  function handleRunEvent(ev) {
    const run = ev.run; if (!run) return;
    const i = S.data.runs.findIndex((r) => r.id === run.id);
    const prevCourier = i >= 0 ? S.data.runs[i].courierId : null;
    if (i >= 0) S.data.runs[i] = run; else S.data.runs.push(run);
    const wasMine = prevCourier === S.courierId;
    const nowMine = run.courierId === S.courierId;
    if (nowMine && !wasMine && run.date === todayStr() && ['planned', 'active', 'delayed'].indexOf(run.status) >= 0) {
      const z = zone(run.zoneId);
      notify('route', t('notifRunAssigned', { zone: zName(z), time: run.departTime }), t('notifRunAssignedSub', { n: (run.orderIds || []).length }));
      sound.alert(); haptic([40, 80, 40]);
    }
    derive(); syncNavTarget();
    if (!S.sheetOpen) renderAll();
  }
  function handleCourierEvent(ev) {
    const cu = ev.courier; if (!cu || cu.id !== S.courierId || !S.data) return;
    if (cu.partial) {
      if (S.nav.active) return; // konumu biz yonetiyoruz
      S.data.courier.x = cu.x; S.data.courier.y = cu.y; if (cu.status) S.data.courier.status = cu.status;
      if (!S.sheetOpen) renderAll();
      return;
    }
    S.data.courier = Object.assign({}, S.data.courier, cu);
    derive(); if (!S.sheetOpen) renderAll();
  }
  function handleNotify(n) {
    if (!n) return;
    if (!(n.audience === 'courier' || n.audience === 'all')) return;
    const title = n.title ? (n.title[lang] || n.title.tr) : '';
    const body = n.body ? (n.body[lang] || n.body.tr) : '';
    notify('bell', title, body); sound.pop(); haptic(20);
    S.data.notifications = [n].concat(S.data.notifications || []).slice(0, 20);
  }
  function notify(kind, title, body) {
    const layer = $('#bannerLayer'); if (!layer) return;
    const ic = kind === 'route' ? 'route' : kind === 'order' ? 'package' : kind === 'bell' ? 'megaphone' : 'info';
    const el = document.createElement('div'); el.className = 'banner';
    el.innerHTML = '<div class="banner-ico">' + icon(ic, 19) + '</div><div style="min-width:0"><div class="banner-title">' + esc(title) + '</div>' + (body ? '<div class="banner-body">' + esc(body) + '</div>' : '') + '</div>';
    el.addEventListener('click', () => { el.classList.remove('show'); setTimeout(() => el.remove(), 350); });
    layer.appendChild(el);
    while (layer.children.length > 2) layer.firstElementChild.remove();
    requestAnimationFrame(() => el.classList.add('show'));
    setTimeout(() => { el.classList.remove('show'); setTimeout(() => el.remove(), 420); }, 5200);
  }
  function connectLive() {
    if (S.stream) { try { S.stream.close(); } catch (e) { /* yok say */ } }
    S.stream = connectSSE({ client: 'courier', id: S.courierId }, onEvent);
  }
  function startPoll() {
    clearInterval(S.pollTimer);
    S.pollTimer = setInterval(() => { if (document.visibilityState === 'visible' && S.data && !S.sheetOpen && !S.nav.active) refresh(); }, 25000);
  }
  async function refresh() {
    if (!S.courierId || !S.data) return;
    try {
      const data = await api('/api/courier/bootstrap?courierId=' + encodeURIComponent(S.courierId));
      if (!S.data) return;
      S.data = data; derive(); syncNavTarget(); renderAll();
    } catch (e) {
      if (e.status === 404 || e.status === 401) { localStorage.removeItem('sofra_courier_id'); showLogin(); }
    }
  }

  /* ------------------------------------------------------------------ */
  /* Olay yonetimi                                                       */
  /* ------------------------------------------------------------------ */
  async function emergency() {
    sound.alert(); haptic([80, 60, 80]);
    try { await api('/api/courier/emergency', { courierId: S.courierId, text: t('emergencySent') }); toast(t('emergencySent'), 'success'); }
    catch (e) { toast(t('errConn'), 'error'); }
    setTimeout(() => { if (S.tab === 'profile' && !S.sheetOpen) renderProfile(); }, 2600);
  }

  document.addEventListener('click', (e) => {
    const el = e.target.closest ? e.target.closest('[data-action]') : null; if (!el) return;
    const act = el.dataset.action; const id = el.dataset.id;
    switch (act) {
      case 'tab': setTab(el.dataset.tab); break;
      case 'lang': setLang(el.dataset.lang); break;
      case 'login-demo': S.lastPhone = ''; doLogin({ courierId: id, password: 'sofra123' }, el); break;
      case 'toggle-online': toggleOnline(); break;
      case 'start-shift': setShift(true); break;
      case 'end-shift': setShift(false); break;
      case 'start-run': startRun(id, el); break;
      case 'pickup': openPickupSheet(id); break;
      case 'deliver': openDeliverSheet(id); break;
      case 'close-sheet': closeSheet(); break;
      case 'confirm-pickup': confirmPickup(id, el); break;
      case 'submit-deliver': submitDeliver(id, el); break;
      case 'override-ask': askOverride(id); break;
      case 'deliver-back': openDeliverSheet(id); break;
      case 'override-confirm': doOverride(id, el); break;
      case 'unreachable-toggle': toggleUnreachable(); break;
      case 'send-unreachable': sendUnreachable(id, el); break;
      case 'settle-ask': openSettleSheet(); break;
      case 'confirm-settle': confirmSettle(el); break;
      case 'start-nav': startNav(); break;
      case 'stop-nav': stopNav(); break;
      case 'logout': logout(); break;
      default: break;
    }
  });

  document.addEventListener('submit', (e) => {
    if (e.target && e.target.id === 'loginForm') {
      e.preventDefault();
      const phone = ($('#loginPhone') || {}).value || ''; const pass = ($('#loginPass') || {}).value || '';
      S.lastPhone = phone;
      doLogin({ phone: phone, password: pass }, $('#loginBtn'));
    }
  });

  document.addEventListener('input', (e) => {
    const box = e.target.closest ? e.target.closest('.code-box') : null; if (!box) return;
    const wrap = $('#codeInputs'); const boxes = $$('#codeInputs .code-box');
    const raw = String(box.value || '').replace(/\D/g, '');
    if (wrap) wrap.classList.remove('error');
    if (raw.length > 1) {
      const start = boxes.indexOf(box);
      for (let i = 0; i < raw.length && start + i < boxes.length; i++) { boxes[start + i].value = raw[i]; }
      boxes.forEach((b) => b.classList.toggle('filled', !!b.value));
      const last = boxes[Math.min(boxes.length - 1, start + raw.length)]; if (last) last.focus();
      return;
    }
    box.value = raw; box.classList.toggle('filled', !!raw);
    if (raw) { const next = box.nextElementSibling; if (next && next.classList.contains('code-box')) next.focus(); }
  });

  document.addEventListener('keydown', (e) => {
    const box = e.target.closest ? e.target.closest('.code-box') : null; if (!box) return;
    if (e.key === 'Backspace' && !box.value) {
      const prev = box.previousElementSibling;
      if (prev && prev.classList.contains('code-box')) { prev.focus(); prev.value = ''; prev.classList.remove('filled'); e.preventDefault(); }
    } else if (e.key === 'Enter') {
      e.preventDefault(); const btn = $('[data-action="submit-deliver"]'); if (btn) btn.click();
    }
  });

  // Acil durum: basili tut (1,5 sn)
  function cancelHold() {
    if (!S.holdTimer) return;
    clearTimeout(S.holdTimer); S.holdTimer = null;
    $$('.hold-btn.holding').forEach((b) => b.classList.remove('holding'));
  }
  document.addEventListener('pointerdown', (e) => {
    const btn = e.target.closest ? e.target.closest('[data-hold="emergency"]') : null; if (!btn || btn.classList.contains('done')) return;
    e.preventDefault();
    try { btn.setPointerCapture(e.pointerId); } catch (err) { /* yok say */ }
    btn.classList.add('holding');
    S.holdTimer = setTimeout(() => {
      S.holdTimer = null; btn.classList.remove('holding'); btn.classList.add('done');
      const lbl = btn.querySelector('.hold-label'); if (lbl) lbl.innerHTML = icon('check', 18) + '<span>' + esc(t('emergencySentShort')) + '</span>';
      emergency();
    }, 1500);
  });
  ['pointerup', 'pointercancel'].forEach((evName) => document.addEventListener(evName, (e) => { if (S.holdTimer) cancelHold(); }));

  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && S.data) refresh(); });

  /* ------------------------------------------------------------------ */
  /* Baslangic                                                           */
  /* ------------------------------------------------------------------ */
  function init() {
    document.documentElement.lang = lang;
    const sl = $('#splashLogo'); if (sl) sl.innerHTML = logo(72);
    document.addEventListener('pointerdown', () => sound.unlock(), { once: true });
    boot();
    setTimeout(() => {
      const sp = $('#splash'); if (!sp) return;
      sp.classList.add('hide');
      setTimeout(() => { if (sp.parentNode) sp.parentNode.removeChild(sp); }, 750);
    }, 1150);
    if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
      window.addEventListener('load', () => { navigator.serviceWorker.register('/courier/sw.js', { scope: '/courier/' }).catch(() => {}); });
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
