/* =====================================================================
   SOFRA İşletme — işletme sahibi mobil uygulaması (PWA)
   Sipariş yönetimi · Menü + fotoğraf yükleme · Nakit teslimi + dijital imza
   Bağımlılık yok; /shared/ui.js (window.Sofra) ve /business/business-i18n.js kullanılır.
   ===================================================================== */
(function () {
  'use strict';

  const Sofra = window.Sofra;
  const { icon, logo, money, esc, fmtTime, fmtDate, fmtDateTime, ymd, toast, sound, connectStream, pickImage, SignaturePad, setBusy, debounce } = Sofra;
  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));

  const LS = { lang: 'sofra_business_lang', auth: 'sofra_business_auth' };
  const TAB_META = [
    { id: 'orders', ic: 'receipt', key: 'tabOrders' },
    { id: 'menu', ic: 'list', key: 'tabMenu' },
    { id: 'pay', ic: 'wallet', key: 'tabPay' },
    { id: 'profile', ic: 'store', key: 'tabProfile' }
  ];
  const DEMO_MERCHANTS = [
    { id: 'm5', name: 'Fırın Zlaten Klas', owner: 'Ivanka Dimitrova', emoji: '🥖', badge: true },
    { id: 'm1', name: 'Dulovo Kebap & Pide', owner: 'Kadir Öztürk', emoji: '🥙', badge: false },
    { id: 'm3', name: 'Bella Pizza', owner: 'Marco Bellini', emoji: '🍕', badge: false }
  ];
  const EMOJIS = ['🍽️', '🥙', '🍕', '🍔', '🍟', '🍢', '🍗', '🥩', '🫓', '🌯', '🍲', '🍜', '🥣', '🥗', '🍚', '🥖', '🍞', '🥐', '🥨', '🥯', '🍰', '🍮', '🍩', '🍪', '🥮', '🍯', '🍫', '☕', '🥤', '🧃', '🥛', '🍅', '🥬', '🍎', '🍓', '🥔', '🧅', '💊', '🩹'];
  const ACCEPT_PREP = [10, 20, 30, 45];
  const REJECT_REASONS = ['reasonOut', 'reasonBusy', 'reasonFar', 'reasonNoAnswer', 'reasonOther'];
  const COUPON_DURS = [3, 24, 72, 168];
  const STATUS_KEY = { new: 'stNew', accepted: 'stAccepted', preparing: 'stPreparing', ready: 'stReady', onway: 'stOnway', delivered: 'stDelivered', cancelled: 'stCancelled', rejected: 'stRejected' };
  const SOURCE_KEY = { app: 'srcApp', phone: 'srcPhone', whatsapp: 'srcWhatsapp', viber: 'srcViber', facebook: 'srcFacebook' };

  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* yok say */ } }
  function lsDel(k) { try { localStorage.removeItem(k); } catch (e) { /* yok say */ } }

  const S = {
    lang: lsGet(LS.lang) || 'tr', auth: null, state: null, tab: 'orders', orderFilter: 'new',
    menuQuery: '', menuCat: 'all', flash: {}, stream: null, pollTimer: null, tickTimer: null,
    sheetOpen: false, signPad: null, draft: null, pages: [], tmp: {}, refreshing: false, sheetSeq: 0, bootTime: Date.now()
  };
  try { S.auth = JSON.parse(lsGet(LS.auth) || 'null'); } catch (e) { S.auth = null; }
  if (['tr', 'en', 'bg'].indexOf(S.lang) < 0) S.lang = 'tr';

  /* ------------------------------------------------------------------ */
  /* Yardımcılar                                                          */
  /* ------------------------------------------------------------------ */
  function t(key, vars) {
    const d = window.BIZ_I18N || {};
    let s = (d[S.lang] && d[S.lang][key]) || (d.tr && d.tr[key]) || key;
    if (vars) for (const k in vars) s = s.replace(new RegExp('\\{' + k + '\\}', 'g'), vars[k]);
    return s;
  }
  function loc(o) { return o ? (o[S.lang] || o.tr || o.en || '') : ''; }
  function haptic(p) { try { if (navigator.vibrate) navigator.vibrate(p); } catch (e) { /* yok say */ } }
  function shakeEl(el) { if (!el) return; el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake'); setTimeout(() => el.classList.remove('shake'), 500); }
  function r2(n) { return Math.round((Number(n) || 0) * 100) / 100; }
  function errMsg(e) {
    const c = e && e.code;
    if (c === 'network' || c === 'offline') return t('errConn');
    if (c === 'wrong_password' || c === 'not_found') return t('errInvalidCredentials');
    if (c === 'suspended') return t('errSuspended');
    if (c === 'invalid_transition' || c === 'invalid_status') return t('errInvalidTransition');
    if (c === 'code_exists') return t('errCodeExists');
    if (c === 'signature_required') return t('errSignature');
    if (c === 'signer_required') return t('errSigner');
    return t('errGeneric');
  }
  function grad(str) { let h = 0; for (let i = 0; i < String(str).length; i++) h = (h * 31 + String(str).charCodeAt(i)) % 360; return 'linear-gradient(135deg,hsl(' + h + ' 82% 62%),hsl(' + ((h + 28) % 360) + ' 76% 46%))'; }
  function merchant() { return S.state ? S.state.merchant : null; }
  function orderById(id) { return ((S.state && S.state.orders) || []).find((o) => o.id === id) || null; }
  function handoverById(id) { return ((S.state && S.state.handovers) || []).find((h) => h.id === id) || null; }
  function villageName(id) { const v = ((S.state && S.state.villages) || []).find((x) => x.id === id); return v && v.name ? (v.name[S.lang] || v.name.tr || '') : ''; }
  function totalQty(o) { return (o.items || []).reduce((s, i) => s + (i.qty || 0), 0); }
  function computeOpen(m) {
    if (!m) return false;
    if (m.status !== 'active') return false;
    if (m.openOverride === false) return false;
    if (m.openOverride === true) return true;
    const now = new Date(); const pad = (n) => String(n).padStart(2, '0'); const cur = pad(now.getHours()) + ':' + pad(now.getMinutes());
    const h = m.hours || { open: '00:00', close: '23:59' };
    return h.close < h.open ? (cur >= h.open || cur <= h.close) : (cur >= h.open && cur <= h.close);
  }
  function mergeMerchant(rec) {
    const cur = merchant(); if (!cur || !rec) return;
    Object.assign(cur, rec);
    if (typeof rec.isOpen !== 'boolean') cur.isOpen = computeOpen(cur);
  }
  function findOrderIndex(id) { return S.state.orders.findIndex((o) => o.id === id); }
  function upsertOrder(o, isNew) {
    if (!o || !S.state) return;
    const i = findOrderIndex(o.id);
    if (i >= 0) S.state.orders[i] = o; else if (isNew) S.state.orders.unshift(o); else S.state.orders.push(o);
  }
  function upsertItem(it) {
    if (!it || !S.state) return;
    const i = S.state.items.findIndex((x) => x.id === it.id);
    if (i >= 0) S.state.items[i] = it; else S.state.items.push(it);
  }
  function upsertHandover(h) {
    if (!h || !S.state) return;
    S.state.handovers = S.state.handovers || [];
    const i = S.state.handovers.findIndex((x) => x.id === h.id);
    if (i >= 0) S.state.handovers[i] = h; else S.state.handovers.unshift(h);
  }

  /* ------------------------------------------------------------------ */
  /* API                                                                  */
  /* ------------------------------------------------------------------ */
  async function api(path, body, method) {
    const opts = { method: method || (body !== undefined ? 'POST' : 'GET'), headers: {} };
    if (S.auth && S.auth.token) opts.headers['Authorization'] = 'Bearer ' + S.auth.token;
    if (body !== undefined) { opts.headers['Content-Type'] = 'application/json'; opts.body = JSON.stringify(body); }
    let res;
    try { res = await fetch(path, opts); } catch (e) { const err = new Error('network'); err.code = 'network'; throw err; }
    let data = null;
    try { data = await res.json(); } catch (e) { data = null; }
    if (!res.ok) {
      const err = new Error((data && data.error) || ('http_' + res.status));
      err.status = res.status; err.code = (data && data.error) || 'http'; err.data = data;
      if (res.status === 401 && path !== '/api/partner/login' && S.state) onUnauthorized();
      throw err;
    }
    return data;
  }

  /* ------------------------------------------------------------------ */
  /* Splash / ses / tema                                                  */
  /* ------------------------------------------------------------------ */
  let splashHidden = false;
  function hideSplash() {
    if (splashHidden) return; splashHidden = true;
    const wait = Math.max(0, 950 - (Date.now() - S.bootTime));
    setTimeout(() => { const sp = $('#splash'); if (sp) sp.classList.add('hide'); }, wait);
  }
  function applyStaticTexts() {
    document.documentElement.lang = S.lang;
    const st = $('#splashTag'); if (st) st.textContent = t('splashTag');
    const sl = $('#splashLogo'); if (sl && !sl.innerHTML) sl.innerHTML = logo(78);
  }
  function setLang(l) {
    if (['tr', 'en', 'bg'].indexOf(l) < 0) return;
    S.lang = l; lsSet(LS.lang, l); applyStaticTexts();
    if (!S.state) { renderLogin(); return; }
    renderTabbar(); applyTab(); updateBadges();
  }
  function tickClock() {
    const el = $('#fakeClock'); if (!el) return;
    const d = new Date(); el.textContent = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  }

  /* ------------------------------------------------------------------ */
  /* Banner + bildirimler                                                 */
  /* ------------------------------------------------------------------ */
  function notify(kind, title, body, targetTab) {
    const layer = $('#bannerLayer'); if (!layer) return;
    const b = document.createElement('div');
    b.className = 'banner' + (kind === 'warn' ? ' warn' : '');
    b.innerHTML = '<div class="banner-ico">' + icon(kind === 'warn' ? 'alert' : 'bell', 20) + '</div>' +
      '<div class="banner-txt"><div class="b-title">' + esc(title) + '</div><div class="b-sub">' + esc(body || '') + '</div></div>' +
      (targetTab ? '<span class="banner-go">' + icon('chevronRight', 18) + '</span>' : '');
    layer.appendChild(b);
    requestAnimationFrame(() => b.classList.add('show'));
    let gone = false;
    const dismiss = () => { if (gone) return; gone = true; b.classList.remove('show'); setTimeout(() => b.remove(), 420); };
    b.addEventListener('click', () => { dismiss(); if (targetTab) switchTab(targetTab); });
    setTimeout(dismiss, 5200);
  }
  function playChime() { sound.pop(); setTimeout(() => sound.pop(), 240); }
  function playOrderAlert() {
    sound.unlock(); sound.order(); haptic([20, 60, 20]);
  }

  /* ------------------------------------------------------------------ */
  /* Login ekranı                                                         */
  /* ------------------------------------------------------------------ */
  function langSeg(id) {
    return '<div class="seg seg-dark" id="' + id + '">' + ['tr', 'en', 'bg'].map((l) => '<button type="button" data-llang="' + l + '" class="' + (S.lang === l ? 'active' : '') + '">' + l.toUpperCase() + '</button>').join('') + '</div>';
  }
  function renderLogin() {
    const view = $('#loginView'); if (!view) return;
    const brandTail = S.lang === 'tr' ? 'İşletme' : S.lang === 'bg' ? 'Бизнес' : 'Business';
    const demo = DEMO_MERCHANTS.map((d) => {
      const st = S.state && S.state.merchant && S.state.merchant.id === d.id ? null : null;
      return '<button type="button" class="demo-chip" data-demo="' + d.id + '">' +
        '<span class="dc-tile" style="background:' + grad(d.id + d.name) + '">' + d.emoji + '</span>' +
        '<span class="dc-txt"><span class="dc-name">' + esc(d.name) + (d.badge ? ' <span class="dc-badge">' + icon('edit', 11) + esc(t('demoBadge')) + '</span>' : '') + '</span>' +
        '<span class="dc-meta">' + esc(d.owner) + '</span></span>' +
        '<span class="dc-go">' + icon('chevronRight', 18) + '</span></button>';
    }).join('');
    view.innerHTML =
      '<div class="login-top">' +
        '<div class="login-brand">' + logo(38) + '<div class="brand-txt">SOFRA <span>' + esc(brandTail) + '</span></div></div>' +
        langSeg('loginLang') +
      '</div>' +
      '<div class="login-hero"><h1>' + esc(t('loginTitle')) + '</h1><p>' + esc(t('loginSub')) + '</p></div>' +
      '<form class="card login-card" id="loginForm" novalidate>' +
        '<div class="login-error" id="loginError">' + icon('alert', 16) + '<span id="loginErrorTxt"></span></div>' +
        '<div class="field"><label for="loginPhone">' + esc(t('phoneLabel')) + '</label>' +
          '<div class="input-wrap">' + icon('phone', 19) + '<input id="loginPhone" type="tel" inputmode="tel" autocomplete="tel" placeholder="' + esc(t('phonePh')) + '" value=""></div></div>' +
        '<div class="field"><label for="loginPass">' + esc(t('passwordLabel')) + '</label>' +
          '<div class="input-wrap">' + icon('lock', 19) + '<input id="loginPass" type="password" autocomplete="current-password" placeholder="' + esc(t('passwordPh')) + '">' +
          '<button type="button" class="eye-btn" id="loginEye" aria-label="' + esc(t('showPass')) + '">' + icon('eye', 19) + '</button></div></div>' +
        '<button class="btn btn-green btn-lg btn-block" id="loginBtn" type="submit">' + icon('logout', 19) + '<span>' + esc(t('loginBtn')) + '</span></button>' +
      '</form>' +
      '<div class="demo-title">' + esc(t('demoTitle')) + '</div>' +
      '<div class="demo-list">' + demo + '</div>' +
      '<div class="login-foot">' + esc(t('loginFoot')) + '<br><b>' + esc(t('demoPassHint', { pass: 'sofra123' })) + '</b></div>';
    const form = $('#loginForm', view);
    form.addEventListener('submit', (e) => {
      e.preventDefault(); sound.unlock();
      const phone = ($('#loginPhone', view).value || '').trim();
      const password = ($('#loginPass', view).value || '').trim();
      if (!phone || !password) { showLoginError(t('errInvalidCredentials')); shakeEl(form); return; }
      doLogin({ phone, password }, $('#loginBtn', view));
    });
    $('#loginEye', view).addEventListener('click', () => {
      const inp = $('#loginPass', view); const show = inp.type === 'password'; inp.type = show ? 'text' : 'password';
      $('#loginEye', view).innerHTML = icon(show ? 'eye' : 'eye', 19);
      $('#loginEye', view).setAttribute('aria-label', t(show ? 'hidePass' : 'showPass'));
    });
    $('#loginLang', view).addEventListener('click', (e) => { const b = e.target.closest('[data-llang]'); if (b) { const p = $('#loginPhone', view).value; const q = $('#loginPass', view).value; S.lang = b.dataset.llang; lsSet(LS.lang, S.lang); applyStaticTexts(); renderLogin(); if ($('#loginPhone', view)) $('#loginPhone', view).value = p; if ($('#loginPass', view)) $('#loginPass', view).value = q; } });
    $$('[data-demo]', view).forEach((b) => b.addEventListener('click', () => { sound.unlock(); doLogin({ merchantId: b.dataset.demo, password: 'sofra123' }, b); }));
  }
  function showLoginError(msg) { const e = $('#loginError'), x = $('#loginErrorTxt'); if (e && x) { x.textContent = msg; e.classList.add('show'); } }
  function hideLoginError() { const e = $('#loginError'); if (e) e.classList.remove('show'); }

  async function doLogin(payload, btn) {
    hideLoginError();
    const html = btn ? btn.innerHTML : '';
    if (btn) { btn.disabled = true; btn.innerHTML = '<span class="spinner"></span> ' + esc(t('loggingIn')); }
    try {
      const res = await api('/api/partner/login', payload);
      S.auth = { token: res.token, merchantId: res.merchant.id }; lsSet(LS.auth, JSON.stringify(S.auth));
      S.state = res.state; S.orderFilter = 'new'; S.menuQuery = ''; S.menuCat = 'all';
      enterApp(true);
      sound.success(); haptic(15);
      toast(t('hello', { name: firstName(res.merchant.owner || res.merchant.name) }) + ' 👋', 'success');
    } catch (e) {
      if (btn) { btn.disabled = false; btn.innerHTML = html; }
      const msg = (e.code === 'wrong_password' || e.code === 'not_found') ? t('errInvalidCredentials') : e.code === 'suspended' ? t('errSuspended') : e.code === 'network' ? t('errConn') : t('errGeneric');
      if ($('#loginForm')) { showLoginError(msg); shakeEl($('#loginForm')); } else toast(msg, 'error');
      sound.alert();
    }
  }
  function firstName(n) { return String(n || '').trim().split(/\s+/)[0] || ''; }
  function showLogin() {
    disconnectLive();
    const shell = $('#appShell'); if (shell) shell.classList.remove('ready');
    const view = $('#loginView'); if (view) { view.classList.add('show'); renderLogin(); }
    const sl = $('#splash'); if (sl) sl.classList.add('hide');
    setSheetRootEmpty();
  }
  function onUnauthorized() { if (S.auth) { S.auth = null; lsDel(LS.auth); } showLogin(); }

  function clearAuth() { S.auth = null; lsDel(LS.auth); }

  function enterApp(fresh) {
    const view = $('#loginView'); if (view) view.classList.remove('show');
    const shell = $('#appShell'); if (shell) shell.classList.add('ready');
    if (fresh) { S.tab = 'orders'; }
    renderTabbar(); applyTab(); updateBadges();
    connectLive(); startTimers();
    hideSplash();
  }

  async function refreshState(silent) {
    if (!S.auth || S.refreshing) return;
    S.refreshing = true;
    try {
      const data = await api('/api/partner/state');
      S.state = data;
      updateBadges();
      if (!S.sheetOpen) rerenderCurrent(true);
    } catch (e) {
      if (e.code === 'network' && !silent) toast(t('errOffline'), 'warn');
    } finally { S.refreshing = false; }
  }
  function rerenderCurrent(soft) {
    if (!S.state) return;
    if (S.tab === 'orders' && !S.sheetOpen) renderOrders();
    else if (S.tab === 'menu') { if (document.activeElement && document.activeElement.id === 'menuSearch') { renderMenuList(); renderMenuHead(); } else if (!S.sheetOpen) renderMenu(); }
    else if (S.tab === 'pay' && !S.sheetOpen) renderPay();
    else if (S.tab === 'profile' && !editingIn('panelProfile')) renderProfile();
  }
  function editingIn(panelId) {
    const a = document.activeElement;
    if (!a || !a.closest) return false;
    if (!a.closest('#' + panelId)) return false;
    return a.tagName === 'INPUT' || a.tagName === 'TEXTAREA';
  }

  /* ------------------------------------------------------------------ */
  /* Sekme çubuğu ve kabuk                                                */
  /* ------------------------------------------------------------------ */
  function renderTabbar() {
    const tb = $('#tabbar'); if (!tb) return;
    tb.innerHTML = '<div class="tab-indicator" id="tabInd"></div>' + TAB_META.map((x) =>
      '<button class="tab-btn' + (S.tab === x.id ? ' active' : '') + '" data-tab="' + x.id + '" type="button">' +
        icon(x.ic, 23) + '<span>' + esc(t(x.key)) + '</span><span class="tab-badge hidden" data-badge="' + x.id + '"></span></button>').join('');
    moveIndicator(); updateBadges();
  }
  function moveIndicator() {
    const ind = $('#tabInd'); if (!ind) return;
    const idx = TAB_META.findIndex((x) => x.id === S.tab);
    ind.style.transform = 'translateX(' + (Math.max(0, idx) * 100) + '%)';
  }
  function updateBadges() {
    if (!S.state) return;
    const nNew = S.state.orders.filter((o) => o.status === 'new').length;
    const nOff = (S.state.handovers || []).filter((h) => h.status === 'offered').length;
    const set = (id, n, pulse) => {
      const b = $('.tab-badge[data-badge="' + id + '"]'); if (!b) return;
      b.textContent = n > 0 ? String(n) : ''; b.classList.toggle('hidden', n <= 0); b.classList.toggle('pulse', !!pulse && n > 0);
    };
    set('orders', nNew, true); set('pay', nOff, false);
  }
  function updateFab() {
    const fab = $('#fab'); if (!fab) return;
    fab.innerHTML = icon('plus', 20) + '<span>' + esc(t('addProduct')) + '</span>';
    fab.classList.toggle('show', S.tab === 'menu' && S.pages.length === 0 && !!S.state);
  }
  function applyTab() {
    $$('.tab-panel').forEach((p) => p.classList.toggle('active', p.dataset.panel === S.tab));
    $$('#tabbar .tab-btn').forEach((b) => b.classList.toggle('active', b.dataset.tab === S.tab));
    moveIndicator(); updateFab(); renderTab(S.tab);
  }
  function renderTab(tab) {
    if (!S.state) return;
    if (tab === 'orders') renderOrders();
    else if (tab === 'menu') renderMenu();
    else if (tab === 'pay') renderPay();
    else if (tab === 'profile') renderProfile();
  }
  function switchTab(tab) {
    if (!S.state) return;
    if (S.tab === tab) { const p = $('.tab-panel[data-panel="' + tab + '"]'); if (p) p.scrollTo({ top: 0, behavior: 'smooth' }); closeAllPages(); return; }
    S.tab = tab; applyTab(); sound.tap(); haptic(8);
  }

  /* ------------------------------------------------------------------ */
  /* Bottom sheet altyapısı                                               */
  /* ------------------------------------------------------------------ */
  const GRAB = '<div class="sheet-grab"></div>';
  function openSheet(html) {
    const layer = $('#sheetLayer'); if (!layer) return null;
    const myId = String(++S.sheetSeq); layer.dataset.id = myId;
    layer.innerHTML = '<div class="sheet-backdrop"></div><div class="sheet" role="dialog" aria-modal="true">' + html + '</div>';
    S.sheetOpen = true; S.signPad = null;
    const sheet = layer.querySelector('.sheet');
    layer.querySelector('.sheet-backdrop').addEventListener('click', closeSheet);
    sheet.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', closeSheet));
    requestAnimationFrame(() => requestAnimationFrame(() => { if (layer.dataset.id === myId) layer.classList.add('open'); }));
    return sheet;
  }
  function closeSheet() {
    const layer = $('#sheetLayer'); if (!layer) return;
    layer.classList.remove('open'); S.sheetOpen = false; S.signPad = null;
    const id = layer.dataset.id;
    setTimeout(() => { if (layer.dataset.id === id && !layer.classList.contains('open')) layer.innerHTML = ''; }, 420);
  }
  function setSheetRootEmpty() { const layer = $('#sheetLayer'); if (layer) { layer.classList.remove('open'); layer.innerHTML = ''; } S.sheetOpen = false; }

  /* ------------------------------------------------------------------ */
  /* Tam ekran sayfa yığını (ürün düzenleme)                              */
  /* ------------------------------------------------------------------ */
  function openPage(el) {
    const layer = $('#stackLayer'); if (!layer) return;
    layer.appendChild(el); layer.classList.add('has-page'); S.pages.push(el); updateFab();
  }
  function closePage(el) {
    if (!el) return;
    const layer = $('#stackLayer');
    el.classList.remove('enter'); el.classList.add('exit');
    S.pages = S.pages.filter((p) => p !== el);
    setTimeout(() => { el.remove(); if (layer && !S.pages.length) layer.classList.remove('has-page'); }, 310);
    updateFab();
  }
  function closeAllPages() { S.pages.slice().forEach((p) => closePage(p)); }

  /* ------------------------------------------------------------------ */
  /* Siparişler sekmesi                                                   */
  /* ------------------------------------------------------------------ */
  function elapsedInfo(createdAt, status) {
    const mins = Math.max(0, Math.floor((Date.now() - new Date(createdAt).getTime()) / 60000));
    if (status === 'new') {
      if (mins >= 5) return { text: t('waitingLong', { n: mins }), cls: 'late' };
      return { text: mins < 1 ? t('justNow') : t('minAgo', { n: mins }), cls: mins >= 3 ? 'warn' : '' };
    }
    if (['accepted', 'preparing', 'ready', 'onway'].indexOf(status) >= 0) return { text: mins < 1 ? t('justNow') : t('minAgo', { n: mins }), cls: '' };
    return null;
  }
  function elapsedSpan(o) {
    const info = elapsedInfo(o.createdAt, o.status);
    const text = info ? info.text : fmtTime(o.createdAt);
    const cls = info ? info.cls : '';
    return '<span class="oc-time ' + cls + '" data-elapsed="' + esc(o.createdAt) + '" data-status="' + esc(o.status) + '" data-txt="' + esc(text + '|' + cls) + '">' + icon('clock', 12) + esc(text) + '</span>';
  }
  function tickElapsed() {
    $$('[data-elapsed]').forEach((el) => {
      const info = elapsedInfo(el.dataset.elapsed, el.dataset.status);
      const text = info ? info.text : fmtTime(el.dataset.elapsed);
      const cls = info ? info.cls : '';
      const key = text + '|' + cls;
      if (el.dataset.txt === key) return;
      el.dataset.txt = key; el.className = 'oc-time ' + cls;
      el.innerHTML = icon('clock', 12) + esc(text);
    });
  }
  function ordersForFilter(f) {
    const all = S.state.orders || [];
    const byOld = (a, b) => a.createdAt.localeCompare(b.createdAt);
    if (f === 'new') return all.filter((o) => o.status === 'new').sort(byOld);
    if (f === 'prep') return all.filter((o) => o.status === 'accepted' || o.status === 'preparing').sort(byOld);
    if (f === 'ready') return all.filter((o) => o.status === 'ready').sort(byOld);
    return all.slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 60);
  }
  function orderCardHtml(o, i) {
    const st = o.status;
    const village = villageName(o.villageId);
    let payChip = '';
    if (o.paymentMethod === 'cash') {
      payChip = '<span class="pay-badge cash">' + icon('banknote', 14) + esc(t('payCash')) + ' • ' + money(o.total) + '</span>';
      if (o.changeFor) payChip += '<span class="pay-badge change">' + icon('banknote', 14) + esc(t('payChange', { amount: o.changeFor + ' €' })) + '</span>';
    } else if (o.paymentMethod === 'pos') payChip = '<span class="pay-badge cash">' + icon('creditCard', 14) + esc(t('payPos')) + '</span>';
    else payChip = '<span class="pay-badge card">' + icon('creditCard', 14) + esc(t('payCard')) + '</span>';
    let deliv = t('delivCenter');
    if (o.deliveryMode === 'pickup') deliv = t('delivPickup');
    else if (o.deliveryMode === 'point') deliv = t('delivPoint');
    else if (o.departTime) deliv = t('delivRun', { time: o.departTime });

    let actions = '';
    if (st === 'new') {
      actions = '<div class="oc-actions">' +
        '<button class="btn btn-danger narrow" data-act="reject" data-id="' + o.id + '" type="button">' + icon('x', 17) + ' ' + esc(t('reject')) + '</button>' +
        '<button class="btn btn-green" data-act="accept" data-id="' + o.id + '" type="button">' + icon('check', 19) + ' ' + esc(t('accept')) + '</button></div>';
    } else if (st === 'accepted') {
      actions = '<div class="oc-actions"><button class="btn btn-green btn-block" data-act="preparing" data-id="' + o.id + '" type="button">' + icon('flame', 18) + ' ' + esc(t('startPrep')) + '</button></div>';
    } else if (st === 'preparing') {
      actions = '<div class="oc-actions"><button class="btn btn-green btn-block" data-act="ready" data-id="' + o.id + '" type="button">' + icon('checkCircle', 19) + ' ' + esc(t('markReady')) + '</button></div>';
    } else if (st === 'ready') {
      actions = '<div class="oc-info blue"><span class="pulse-dot"></span>' + esc(t('waitingCourier')) + (o.courierId ? ' • ' + esc(t('courierAssigned')) : '') + '</div>';
    } else if (st === 'onway') {
      actions = '<div class="oc-info blue">' + icon('bike', 18) + ' ' + esc(t('onwayInfo')) + (o.courierId ? ' • ' + esc(t('courierAssigned')) : '') + '</div>';
    } else if (st === 'delivered') {
      actions = '<div class="oc-info gray">' + icon('checkCircle', 18) + ' ' + esc(t('deliveredInfo')) + (o.rating ? ' • ★ ' + o.rating : '') + '</div>';
    } else {
      actions = '<div class="oc-info red">' + icon('alert', 17) + ' ' + esc(t(STATUS_KEY[st] || 'stCancelled')) + (o.cancelReason ? ' — ' + esc(o.cancelReason) : '') + '</div>';
    }

    const items = (o.items || []).map((it) =>
      '<div class="oi"><span class="oi-qty">' + it.qty + '×</span><div class="oi-body"><span class="oi-name">' + esc(it.name) + '</span>' +
      (it.options && it.options.length ? '<span class="oi-opts">' + esc(it.options.map((x) => x.name).join(', ')) + '</span>' : '') +
      (it.note ? '<span class="oi-note">✎ ' + esc(it.note) + '</span>' : '') +
      '</div><span class="oi-price">' + money(it.price) + '</span></div>').join('');

    const flashCls = S.flash[o.id] ? ' flash' : '';
    return '<article class="order-card enter' + (st === 'new' ? ' is-new' : '') + flashCls + '" style="--i:' + i + '" data-oid="' + o.id + '">' +
      '<span class="order-strip s-' + st + '"></span>' +
      '<div class="oc-head"><div class="oc-head-main"><div class="oc-no"><span>' + esc(o.no) + '</span>' + elapsedSpan(o) +
        '<span class="chip chip-dark">' + esc(t(SOURCE_KEY[o.source] || 'srcApp')) + '</span></div></div>' +
        '<div class="oc-total">' + money(o.total) + '</div></div>' +
      '<div class="oc-customer">' + icon('user', 15) + '<span class="cust-name">' + esc(o.userName || '') + '</span>' +
        (village ? '<span class="cust-village">' + icon('mapPin', 12) + esc(village) + '</span>' : '') + '</div>' +
      (o.address && o.address.text ? '<div class="oc-addr">' + esc(o.address.text) + '</div>' : '') +
      '<div class="oc-items">' + items +
        '<div class="oc-items-foot"><span>' + esc(t('itemsTotal', { n: totalQty(o) })) + '</span><span>' + esc(t('hSales')) + ': <b>' + money(o.subtotal) + '</b></span></div></div>' +
      (o.address && o.address.note ? '<div class="note-box">' + icon('mapPin', 15) + '<span><b>' + esc(t('noteAddress')) + ':</b> ' + esc(o.address.note) + '</span></div>' : '') +
      (o.note ? '<div class="note-box warn">' + icon('message', 15) + '<span><b>' + esc(t('noteCustomer')) + ':</b> ' + esc(o.note) + '</span></div>' : '') +
      '<div class="oc-chips">' + payChip + '<span class="deliv-chip">' + icon('truck', 14) + esc(deliv) + '</span></div>' +
      actions + '</article>';
  }

  function renderOrders() {
    const p = $('#panelOrders'); if (!p || !S.state) return;
    const m = merchant(); const all = S.state.orders || [];
    const today = ymd();
    const todays = all.filter((o) => ymd(new Date(o.createdAt)) === today && o.status !== 'cancelled' && o.status !== 'rejected');
    const todayRev = todays.reduce((s, o) => s + o.total, 0);
    const cNew = all.filter((o) => o.status === 'new').length;
    const cPrep = all.filter((o) => o.status === 'accepted' || o.status === 'preparing').length;
    const cReady = all.filter((o) => o.status === 'ready').length;
    const isOpen = !!m.isOpen;
    const logoHtml = m.logo ? '<img src="' + esc(m.logo) + '" alt="">' : '<span>' + esc(m.emoji || '🍽️') + '</span>';

    const chips = [
      { id: 'new', label: t('fNew'), n: cNew, hot: cNew > 0 },
      { id: 'prep', label: t('fPrep'), n: cPrep },
      { id: 'ready', label: t('fReady'), n: cReady },
      { id: 'all', label: t('fAll'), n: all.length }
    ].map((c) => '<button class="fchip' + (S.orderFilter === c.id ? ' active' : '') + (c.hot ? ' hot' : '') + '" data-ofilter="' + c.id + '" type="button">' +
      (c.id === 'new' && c.n > 0 ? '<span class="fc-pulse"></span>' : '') + esc(c.label) + '<span class="fc-count">' + c.n + '</span></button>').join('');

    const list = ordersForFilter(S.orderFilter);
    let listHtml;
    if (!list.length) {
      const empt = {
        new: { ic: 'bell', cls: 'orange', title: t('emptyNewTitle'), sub: t('emptyNewSub') },
        prep: { ic: 'flame', cls: '', title: t('emptyPrepTitle'), sub: t('emptyPrepSub') },
        ready: { ic: 'checkCircle', cls: '', title: t('emptyReadyTitle'), sub: t('emptyReadySub') },
        all: { ic: 'receipt', cls: '', title: t('emptyAllTitle'), sub: t('emptyAllSub') }
      }[S.orderFilter];
      listHtml = '<div class="empty"><div class="empty-ico ' + empt.cls + '">' + icon(empt.ic, 38) + '</div><div class="empty-title">' + esc(empt.title) + '</div><div class="empty-sub">' + esc(empt.sub) + '</div>' +
        (S.orderFilter !== 'all' && all.length ? '<button class="btn btn-soft btn-sm" style="margin-top:14px" data-ofilter="all" type="button">' + esc(t('fAll')) + ' (' + all.length + ')</button>' : '') + '</div>';
    } else {
      listHtml = list.map((o, i) => orderCardHtml(o, i)).join('');
    }

    p.innerHTML =
      '<header class="home-hero">' +
        '<div class="hero-top">' +
          '<div class="m-logo">' + logoHtml + '</div>' +
          '<div class="hero-txt"><div class="greet-name">' + esc(m.name) + '</div><div class="greet-sub">' + esc(t('hello', { name: firstName(m.owner || m.name) })) + ' • ' + esc(t('ownerRole')) + '</div></div>' +
          '<button class="open-pill' + (isOpen ? ' on' : '') + '" id="openPill" type="button" aria-label="' + esc(t('openToggleAria')) + '"><span class="op-dot"></span>' + esc(isOpen ? t('openNow') : t('closedNow')) + '</button>' +
        '</div>' +
        '<div class="hero-stats">' +
          '<div class="hstat"><div class="hstat-val">' + todays.length + '</div><div class="hstat-lbl">' + esc(t('statTodayOrders')) + '</div></div>' +
          '<div class="hstat"><div class="hstat-val">' + money(todayRev) + '</div><div class="hstat-lbl">' + esc(t('statTodayRevenue')) + '</div></div>' +
          '<div class="hstat"><div class="hstat-val' + (cNew > 0 ? ' warn' : '') + '">' + cNew + '</div><div class="hstat-lbl">' + esc(t('statPending')) + '</div></div>' +
        '</div>' +
      '</header>' +
      '<div class="filter-row">' + chips + '</div>' +
      '<div id="ordersList">' + listHtml + '</div>';
  }

  async function toggleOpen() {
    const pill = $('#openPill'); const m = merchant(); if (!m || !pill || pill.classList.contains('busy')) return;
    const next = !m.isOpen;
    pill.classList.add('busy');
    try {
      const res = await api('/api/partner/merchant', { openOverride: next });
      mergeMerchant(res.merchant);
      toast(t(next ? 'toastOpen' : 'toastClosed'), next ? 'success' : 'info');
      sound.pop(); haptic(10);
      if (S.tab === 'orders' && !S.sheetOpen) renderOrders(); else renderProfile();
    } catch (e) { toast(errMsg(e), 'error'); pill.classList.remove('busy'); }
  }

  function openAcceptSheet(id) {
    const o = orderById(id); if (!o) return;
    S.tmp = { prep: 20 };
    const sheet = openSheet(
      GRAB +
      '<div class="sheet-head"><div class="sheet-head-txt"><div class="sheet-title">' + esc(t('acceptTitle')) + '</div><div class="sheet-sub">' + esc(t('acceptSub', { no: o.no })) + '</div></div><button class="sheet-close" data-close="1" type="button">' + icon('x', 18) + '</button></div>' +
      '<div class="sheet-box"><div class="oc-customer" style="margin:0">' + icon('user', 16) + '<span class="cust-name">' + esc(o.userName || '') + '</span><span class="chip">' + esc(t('itemsCount', { n: totalQty(o) })) + '</span><span class="oc-total" style="margin-left:auto">' + money(o.total) + '</span></div></div>' +
      '<div class="pick-label">' + esc(t('fPrepTime')) + '</div>' +
      '<div class="pick-row" id="prepRow">' + ACCEPT_PREP.map((n) => '<button class="pick-chip' + (n === 20 ? ' active' : '') + '" data-prep="' + n + '" type="button">' + icon('clock', 15) + esc(t('prepTime', { n: n })) + '</button>').join('') + '</div>' +
      '<button class="btn btn-green btn-lg btn-block" id="acceptGo" type="button">' + icon('checkCircle', 19) + ' ' + esc(t('acceptConfirm')) + '</button>');
    if (!sheet) return;
    $('#prepRow', sheet).addEventListener('click', (e) => {
      const b = e.target.closest('[data-prep]'); if (!b) return;
      S.tmp.prep = Number(b.dataset.prep);
      $$('.pick-chip', $('#prepRow', sheet)).forEach((c) => c.classList.toggle('active', c === b)); sound.tap();
    });
    $('#acceptGo', sheet).addEventListener('click', async () => {
      const btn = $('#acceptGo', sheet);
      setBusy(btn, true, t('saving'));
      try {
        const res = await api('/api/partner/orders/' + o.id + '/status', { status: 'accepted', prepTime: S.tmp.prep });
        upsertOrder(res.order); closeSheet();
        toast(t('toastAccepted') + ' • ' + t('prepTime', { n: S.tmp.prep }), 'success'); sound.success(); haptic(20);
        updateBadges(); if (S.tab === 'orders') renderOrders();
      } catch (e) { toast(errMsg(e), 'error'); setBusy(btn, false); if (e.code === 'invalid_transition') refreshState(); }
    });
  }

  function openRejectSheet(id) {
    const o = orderById(id); if (!o) return;
    S.tmp = { reason: REJECT_REASONS[0] };
    const sheet = openSheet(
      GRAB +
      '<div class="sheet-head"><div class="sheet-head-txt"><div class="sheet-title">' + esc(t('rejectTitle')) + '</div><div class="sheet-sub">' + esc(t('rejectSub', { no: o.no })) + '</div></div><button class="sheet-close" data-close="1" type="button">' + icon('x', 18) + '</button></div>' +
      '<div class="reason-list" id="reasonList">' + REJECT_REASONS.map((k, i) => '<button class="reason-item' + (i === 0 ? ' active' : '') + '" data-reason="' + k + '" type="button"><span class="ri-radio"></span><span>' + esc(t(k)) + '</span></button>').join('') + '</div>' +
      '<button class="btn btn-danger-solid btn-lg btn-block" id="rejectGo" type="button">' + icon('x', 19) + ' ' + esc(t('rejectConfirm')) + '</button>');
    if (!sheet) return;
    $('#reasonList', sheet).addEventListener('click', (e) => {
      const b = e.target.closest('[data-reason]'); if (!b) return;
      S.tmp.reason = b.dataset.reason;
      $$('.reason-item', sheet).forEach((r) => r.classList.toggle('active', r === b)); sound.tap();
    });
    $('#rejectGo', sheet).addEventListener('click', async () => {
      const btn = $('#rejectGo', sheet);
      setBusy(btn, true, t('saving'));
      try {
        const res = await api('/api/partner/orders/' + o.id + '/status', { status: 'rejected', reason: t(S.tmp.reason) });
        upsertOrder(res.order); closeSheet();
        toast(t('toastRejected'), 'info'); sound.alert(); haptic(15);
        updateBadges(); if (S.tab === 'orders') renderOrders();
      } catch (e) { toast(errMsg(e), 'error'); setBusy(btn, false); if (e.code === 'invalid_transition') refreshState(); }
    });
  }

  async function changeStatus(id, status, toastKey, btn) {
    if (btn) setBusy(btn, true, t('saving'));
    try {
      const res = await api('/api/partner/orders/' + id + '/status', { status: status });
      upsertOrder(res.order);
      toast(t(toastKey), 'success'); sound.success(); haptic(18);
      updateBadges(); if (S.tab === 'orders') renderOrders();
    } catch (e) {
      toast(errMsg(e), 'error'); if (btn) setBusy(btn, false);
      if (e.code === 'invalid_transition') refreshState();
    }
  }

  /* ------------------------------------------------------------------ */
  /* Menü sekmesi                                                         */
  /* ------------------------------------------------------------------ */
  function tomorrow10() { const d = new Date(); d.setDate(d.getDate() + 1); d.setHours(10, 0, 0, 0); return d.toISOString(); }
  function catChips(cats, items) {
    const chip = (id, label, n) => '<button class="fchip' + (S.menuCat === id ? ' active' : '') + '" data-cat="' + esc(id) + '" type="button">' + esc(label) + '<span class="fc-count">' + n + '</span></button>';
    let h = chip('all', t('catAll'), items.length);
    cats.forEach((c) => { h += chip(c, c, items.filter((i) => i.cat === c).length); });
    const out = items.filter((i) => !i.available).length;
    if (out) h += chip('__out', t('soldOut'), out);
    return h;
  }
  function renderMenu() {
    const p = $('#panelMenu'); if (!p || !S.state) return;
    const scroll = p.scrollTop;
    const items = S.state.items || [];
    const cats = []; items.forEach((it) => { if (cats.indexOf(it.cat) < 0) cats.push(it.cat); });
    const soldOut = items.filter((it) => !it.available).length;
    p.innerHTML =
      '<div class="tab-head" id="menuHead"><div style="flex:1"><div class="tab-title">' + esc(t('menuTitle')) + '</div><div class="tab-sub">' + esc(t('menuSub', { total: items.length, soldOut: soldOut })) + '</div></div>' +
        '<span class="chip chip-green" style="height:28px">' + icon('store', 13) + ' ' + esc(merchant().name) + '</span></div>' +
      '<div class="search-wrap">' + icon('search', 19) +
        '<input id="menuSearch" type="search" autocomplete="off" placeholder="' + esc(t('searchPh')) + '" value="' + esc(S.menuQuery) + '">' +
        '<button class="clear-btn' + (S.menuQuery ? '' : ' hidden') + '" id="menuClear" type="button" aria-label="' + esc(t('close')) + '">' + icon('x', 15) + '</button></div>' +
      '<div class="filter-row" id="menuCats">' + catChips(cats, items) + '</div>' +
      '<div id="menuList"></div>';
    const inp = $('#menuSearch', p);
    inp.addEventListener('input', debounce(() => {
      S.menuQuery = inp.value || '';
      const cl = $('#menuClear', p); if (cl) cl.classList.toggle('hidden', !S.menuQuery);
      renderMenuList();
    }, 120));
    $('#menuClear', p).addEventListener('click', () => { S.menuQuery = ''; inp.value = ''; const cl = $('#menuClear', p); if (cl) cl.classList.add('hidden'); renderMenuList(); inp.focus(); });
    $('#menuCats', p).addEventListener('click', (e) => {
      const b = e.target.closest('[data-cat]'); if (!b) return;
      S.menuCat = b.dataset.cat;
      $$('#menuCats .fchip', p).forEach((c) => c.classList.toggle('active', c === b));
      renderMenuList(); sound.tap(); haptic(6);
    });
    renderMenuList();
    p.scrollTop = scroll;
  }
  function renderMenuHead() {
    const sub = $('#menuHead .tab-sub'); if (!sub || !S.state) return;
    const items = S.state.items || [];
    sub.textContent = t('menuSub', { total: items.length, soldOut: items.filter((i) => !i.available).length });
  }
  function renderMenuList() {
    const wrap = $('#menuList'); if (!wrap || !S.state) return;
    const q = S.menuQuery.trim().toLowerCase();
    const list = (S.state.items || []).filter((it) => {
      if (S.menuCat === '__out') { if (it.available) return false; }
      else if (S.menuCat !== 'all' && it.cat !== S.menuCat) return false;
      if (q && ((it.name || '') + ' ' + (it.desc || '') + ' ' + (it.cat || '')).toLowerCase().indexOf(q) < 0) return false;
      return true;
    });
    renderMenuHead();
    if (!list.length) {
      wrap.innerHTML = '<div class="empty"><div class="empty-ico">' + icon('search', 36) + '</div><div class="empty-title">' + esc(t('emptyMenuTitle')) + '</div><div class="empty-sub">' + esc(t('emptyMenuSub')) + '</div></div>';
      return;
    }
    wrap.innerHTML = list.map((it, i) => {
      const thumb = it.image ? '<img src="' + esc(it.image) + '" alt="">' : esc(it.emoji || '🍽️');
      const bg = it.image ? 'background:#EFE8DF' : 'background:' + grad(it.name);
      return '<div class="prod-card enter' + (it.available ? '' : ' is-out') + '" style="--i:' + i + '" data-item="' + it.id + '">' +
        '<div class="prod-thumb" style="' + bg + '">' + thumb + '</div>' +
        '<div class="prod-main">' +
          '<div class="prod-name"><span>' + esc(it.name) + '</span>' + (it.popular ? '<span class="chip chip-brand">' + icon('flame', 12) + ' ' + esc(t('popular')) + '</span>' : '') + (!it.available ? '<span class="chip chip-red">' + esc(t('soldOut')) + '</span>' : '') + '</div>' +
          (it.desc ? '<div class="prod-desc">' + esc(it.desc) + '</div>' : '') +
          '<div class="prod-price">' + money(it.price) + '</div>' +
          (!it.available && it.soldOutUntil ? '<div style="margin-top:6px"><span class="chip chip-amber">' + icon('clock', 12) + ' ' + esc(t('soldOutUntil')) + '</span></div>' : '') +
          '<div class="prod-actions">' +
            '<button class="mini-btn" data-mact="edit" data-id="' + it.id + '" type="button">' + icon('edit', 15) + ' ' + esc(t('edit')) + '</button>' +
            '<button class="mini-btn danger" data-mact="del" data-id="' + it.id + '" type="button">' + icon('trash', 15) + ' ' + esc(t('del')) + '</button>' +
          '</div>' +
        '</div>' +
        '<div class="prod-side"><button class="toggle' + (it.available ? ' on' : '') + '" data-mact="toggle" data-id="' + it.id + '" type="button" aria-label="' + esc(it.available ? t('available') : t('unavailable')) + '"></button></div>' +
      '</div>';
    }).join('');
  }
  function onMenuClick(e) {
    const b = e.target.closest('[data-mact]'); if (!b || !S.state) return;
    const it = (S.state.items || []).find((x) => x.id === b.dataset.id); if (!it) return;
    const act = b.dataset.mact;
    if (act === 'edit') { sound.tap(); openProductPage(it.id); }
    else if (act === 'del') openDeleteSheet(it.id);
    else if (act === 'toggle') {
      if (it.available) openSoldOutSheet(it.id);
      else setItemFields(it.id, { available: true, soldOutUntil: null }, 'toastAvailable', b);
    }
  }
  async function setItemFields(id, patch, toastKey, btn) {
    if (btn) btn.classList.add('busy');
    try {
      const res = await api('/api/partner/items/' + id, patch);
      upsertItem(res.item);
      toast(t(toastKey), patch.available === false ? 'warn' : 'success'); sound.pop(); haptic(10);
      renderMenu();
    } catch (e) { toast(errMsg(e), 'error'); if (btn) btn.classList.remove('busy'); }
  }
  function openSoldOutSheet(id) {
    const it = (S.state.items || []).find((x) => x.id === id); if (!it) return;
    S.tmp = { so: 'today' };
    const sheet = openSheet(
      GRAB +
      '<div class="sheet-head"><div class="sheet-head-txt"><div class="sheet-title">' + esc(t('soldOutSheetTitle')) + '</div><div class="sheet-sub">' + esc(t('soldOutSheetSub', { name: it.name })) + '</div></div><button class="sheet-close" data-close="1" type="button">' + icon('x', 18) + '</button></div>' +
      '<div class="reason-list" id="soList">' +
        '<button class="reason-item active" data-so="today" type="button"><span class="ri-radio"></span><span><b>' + esc(t('soldOutToday')) + '</b><br><span class="sr-sub">' + esc(t('soldOutTodaySub')) + '</span></span></button>' +
        '<button class="reason-item" data-so="tomorrow" type="button"><span class="ri-radio"></span><span><b>' + esc(t('soldOutTomorrow')) + '</b><br><span class="sr-sub">' + esc(t('soldOutTomorrowSub')) + '</span></span></button>' +
      '</div>' +
      '<button class="btn btn-orange btn-lg btn-block" id="soGo" type="button">' + icon('x', 18) + ' ' + esc(t('soldOut')) + '</button>');
    if (!sheet) return;
    $('#soList', sheet).addEventListener('click', (e) => {
      const b = e.target.closest('[data-so]'); if (!b) return;
      S.tmp.so = b.dataset.so;
      $$('.reason-item', sheet).forEach((r) => { r.classList.toggle('active', r === b); r.style.setProperty('--rc', S.tmp.so === 'tomorrow' && r === b ? '#B36A08' : ''); });
      $$('.reason-item', sheet).forEach((r) => { r.style.borderColor = ''; r.style.background = ''; r.style.color = ''; });
      b.style.borderColor = 'var(--amber)'; b.style.background = 'var(--amber-soft)'; b.style.color = '#8A5208';
      sound.tap();
    });
    $('#soGo', sheet).addEventListener('click', async () => {
      const btn = $('#soGo', sheet); setBusy(btn, true, t('saving'));
      const patch = S.tmp.so === 'tomorrow' ? { available: false, soldOutUntil: tomorrow10() } : { available: false, soldOutUntil: null };
      try {
        const res = await api('/api/partner/items/' + id, patch);
        upsertItem(res.item); closeSheet();
        toast(t('toastSoldOut'), 'warn'); sound.pop(); haptic(10);
        renderMenu();
      } catch (e) { toast(errMsg(e), 'error'); setBusy(btn, false); }
    });
  }
  function openDeleteSheet(id) {
    const it = (S.state.items || []).find((x) => x.id === id); if (!it) return;
    const sheet = openSheet(
      GRAB +
      '<div class="sheet-head"><div class="sheet-head-txt"><div class="sheet-title">' + esc(t('delTitle')) + '</div><div class="sheet-sub">' + esc(t('delSub', { name: it.name })) + '</div></div><button class="sheet-close" data-close="1" type="button">' + icon('x', 18) + '</button></div>' +
      '<div class="sheet-box"><div class="prod-card" style="margin:0;box-shadow:none;border:0;background:transparent;padding:0">' +
        '<div class="prod-thumb" style="width:52px;height:52px;font-size:25px;' + (it.image ? 'background:#EFE8DF' : 'background:' + grad(it.name)) + '">' + (it.image ? '<img src="' + esc(it.image) + '" alt="">' : esc(it.emoji || '🍽️')) + '</div>' +
        '<div class="prod-main"><div class="prod-name">' + esc(it.name) + '</div><div class="prod-price">' + money(it.price) + ' • ' + esc(it.cat || '') + '</div></div></div></div>' +
      '<div class="oc-actions">' +
        '<button class="btn btn-ghost" data-close="1" type="button">' + esc(t('cancel')) + '</button>' +
        '<button class="btn btn-danger-solid" id="delGo" type="button">' + icon('trash', 18) + ' ' + esc(t('delConfirm')) + '</button>' +
      '</div>');
    if (!sheet) return;
    $('#delGo', sheet).addEventListener('click', async () => {
      const btn = $('#delGo', sheet); setBusy(btn, true, t('saving'));
      try {
        await api('/api/partner/items/' + id, undefined, 'DELETE');
        S.state.items = S.state.items.filter((x) => x.id !== id);
        closeSheet(); toast(t('toastDeleted'), 'success'); sound.pop(); haptic(10);
        renderMenu();
      } catch (e) { toast(errMsg(e), 'error'); setBusy(btn, false); }
    });
  }

  /* -------------------------- Ürün formu (sayfa) --------------------- */
  function openProductPage(itemId) {
    if (!S.state) return;
    const cur = itemId ? (S.state.items || []).find((x) => x.id === itemId) : null;
    if (itemId && !cur) return;
    closeAllPages();
    const d = cur ? JSON.parse(JSON.stringify(cur)) : { id: null, name: '', cat: '', desc: '', price: '', emoji: '🍽️', image: null, available: true, popular: false, options: [] };
    d.price = d.price === 0 || d.price ? String(d.price) : '';
    d.options = (d.options || []).map((g) => ({ name: g.name || '', required: !!g.required, multi: !!g.multi, choices: (g.choices || []).map((c) => ({ name: c.name || '', price: c.price || '' })) }));
    if (d.image === undefined) d.image = null;
    S.draft = d;
    const isNew = !d.id;
    const cats = []; (S.state.items || []).forEach((it) => { if (it.cat && cats.indexOf(it.cat) < 0) cats.push(it.cat); });
    const page = document.createElement('div');
    page.className = 'page enter'; page.id = 'productPage';
    page.innerHTML =
      '<div class="page-head"><button class="page-back" id="pBack" type="button" aria-label="' + esc(t('back')) + '">' + icon('chevronLeft', 20) + '</button><div class="page-title">' + esc(t(isNew ? 'newProduct' : 'editProduct')) + '</div></div>' +
      '<div class="page-body">' +
        '<div class="form-card">' +
          '<div class="form-card-title">' + icon('camera', 15) + ' ' + esc(t('photo')) + '</div>' +
          '<div class="photo-box' + (d.image ? ' has-img' : '') + '" id="pPhoto"></div>' +
          '<div class="photo-actions">' +
            '<button class="btn btn-soft btn-sm" id="pAddImg" type="button"></button>' +
            '<button class="btn btn-ghost btn-sm' + (d.image ? '' : ' hidden') + '" id="pRmImg" type="button">' + icon('trash', 16) + ' ' + esc(t('photoRemove')) + '</button>' +
          '</div>' +
          '<div class="photo-hint">' + icon('info', 14) + ' ' + esc(t('photoHint')) + '</div>' +
        '</div>' +
        '<div class="form-card">' +
          '<div class="field"><label for="pName">' + esc(t('fldName')) + '</label><input class="inp" id="pName" maxlength="80" placeholder="' + esc(t('fldNamePh')) + '" value="' + esc(d.name) + '"></div>' +
          '<div class="field"><label for="pDesc">' + esc(t('fldDesc')) + '</label><textarea class="inp" id="pDesc" maxlength="200" placeholder="' + esc(t('fldDescPh')) + '">' + esc(d.desc || '') + '</textarea></div>' +
          '<div class="form-row">' +
            '<div class="field"><label for="pPrice">' + esc(t('fldPrice')) + '</label><div class="price-inp"><span>€</span><input id="pPrice" type="number" step="0.01" min="0" inputmode="decimal" placeholder="0,00" value="' + esc(d.price) + '"></div></div>' +
            '<div class="field"><label for="pCat">' + esc(t('fldCat')) + '</label><input class="inp" id="pCat" list="pCatList" maxlength="40" placeholder="' + esc(t('fldCatPh')) + '" value="' + esc(d.cat || '') + '"><datalist id="pCatList">' + cats.map((c) => '<option value="' + esc(c) + '"></option>').join('') + '</datalist></div>' +
          '</div>' +
          '<div class="field"><label>' + esc(t('fldEmoji')) + '</label><div class="emoji-grid" id="emojiGrid">' +
            EMOJIS.map((e) => '<button class="emoji-opt' + (d.emoji === e ? ' active' : '') + '" data-emoji="' + e + '" type="button">' + e + '</button>').join('') +
          '</div></div>' +
          '<div class="switch-row"><div class="sr-txt"><div class="sr-title">' + esc(t('fldPopular')) + '</div><div class="sr-sub">' + esc(t('fldPopularSub')) + '</div></div><button class="toggle' + (d.popular ? ' on' : '') + '" id="pPopular" type="button" aria-label="' + esc(t('fldPopular')) + '"></button></div>' +
          '<div class="switch-row"><div class="sr-txt"><div class="sr-title">' + esc(t('fldAvail')) + '</div><div class="sr-sub">' + esc(t('fldAvailSub')) + '</div></div><button class="toggle' + (d.available ? ' on' : '') + '" id="pAvail" type="button" aria-label="' + esc(t('fldAvail')) + '"></button></div>' +
        '</div>' +
        '<div class="form-card">' +
          '<div class="form-card-title">' + icon('sliders', 15) + ' ' + esc(t('optTitle')) + '</div>' +
          '<div class="sr-sub" style="margin:-6px 2px 12px">' + esc(t('optSub')) + '</div>' +
          '<div id="optGroups"></div>' +
          '<button class="add-group-btn" id="addGroup" type="button">' + esc(t('optAddGroup')) + '</button>' +
        '</div>' +
      '</div>' +
      '<div class="page-foot"><button class="btn btn-green btn-lg btn-block" id="pSave" type="button">' + icon('check', 19) + ' ' + esc(t('saveProduct')) + '</button></div>';

    const paintPhoto = () => {
      const box = $('#pPhoto', page); if (!box) return;
      box.classList.toggle('has-img', !!d.image);
      box.innerHTML = d.image ? '<img src="' + esc(d.image) + '" alt="">' : '<span class="photo-emoji">' + esc(d.emoji || '🍽️') + '</span>';
      $('#pAddImg', page).innerHTML = icon('camera', 16) + ' ' + esc(t(d.image ? 'photoChange' : 'photoAdd'));
      $('#pRmImg', page).classList.toggle('hidden', !d.image);
    };
    const renderOptGroups = () => {
      const wrap = $('#optGroups', page); if (!wrap) return;
      if (!d.options.length) { wrap.innerHTML = '<div class="sr-sub" style="margin:0 2px 12px">' + esc(t('optEmpty')) + '</div>'; return; }
      wrap.innerHTML = d.options.map((g, gi) =>
        '<div class="opt-group" data-gi="' + gi + '">' +
          '<div class="og-head"><input class="og-name" data-og="name" data-gi="' + gi + '" maxlength="40" placeholder="' + esc(t('optGroupName')) + '" value="' + esc(g.name) + '">' +
            '<button class="og-del" data-og="delGroup" data-gi="' + gi + '" type="button" aria-label="' + esc(t('optRemoveGroup')) + '">' + icon('trash', 16) + '</button></div>' +
          '<div class="og-flags">' +
            '<button class="flag-btn' + (g.required ? ' active' : '') + '" data-og="required" data-gi="' + gi + '" type="button">' + icon('check', 13) + ' ' + esc(t('optRequired')) + '</button>' +
            '<button class="flag-btn' + (g.multi ? ' active' : '') + '" data-og="multi" data-gi="' + gi + '" type="button">' + icon('layers', 13) + ' ' + esc(t('optMulti')) + '</button>' +
          '</div>' +
          g.choices.map((c, ci) =>
            '<div class="og-choice"><input class="oc-name" data-og="cname" data-gi="' + gi + '" data-ci="' + ci + '" maxlength="40" placeholder="' + esc(t('optChoiceName')) + '" value="' + esc(c.name) + '">' +
              '<input class="oc-price" data-og="cprice" data-gi="' + gi + '" data-ci="' + ci + '" type="number" step="0.01" inputmode="decimal" placeholder="' + esc(t('optChoicePrice')) + '" value="' + esc(c.price) + '">' +
              '<button class="og-remove" data-og="delChoice" data-gi="' + gi + '" data-ci="' + ci + '" type="button">' + icon('x', 16) + '</button></div>').join('') +
          '<button class="og-add" data-og="addChoice" data-gi="' + gi + '" type="button">' + esc(t('optAddChoice')) + '</button>' +
        '</div>').join('');
    };

    openPage(page);
    paintPhoto(); renderOptGroups();

    $('#pBack', page).addEventListener('click', () => { sound.tap(); closePage(page); });
    $('#pPhoto', page).addEventListener('click', () => $('#pAddImg', page).click());
    $('#pAddImg', page).addEventListener('click', async () => {
      const url = await pickImage({ max: 900, quality: 0.82 });
      if (!url || S.draft !== d) return;
      d.image = url; paintPhoto(); sound.pop(); haptic(10);
    });
    $('#pRmImg', page).addEventListener('click', () => { if (S.draft !== d) return; d.image = null; paintPhoto(); sound.tap(); });
    $('#emojiGrid', page).addEventListener('click', (e) => {
      const b = e.target.closest('[data-emoji]'); if (!b) return;
      d.emoji = b.dataset.emoji;
      $$('.emoji-opt', page).forEach((x) => x.classList.toggle('active', x === b));
      if (!d.image) paintPhoto();
      sound.tap();
    });
    $('#pPopular', page).addEventListener('click', (e) => { d.popular = !d.popular; e.currentTarget.classList.toggle('on', d.popular); sound.tap(); haptic(6); });
    $('#pAvail', page).addEventListener('click', (e) => { d.available = !d.available; e.currentTarget.classList.toggle('on', d.available); sound.tap(); haptic(6); });
    $('#addGroup', page).addEventListener('click', () => {
      d.options.push({ name: '', required: true, multi: false, choices: [{ name: '', price: '' }] });
      renderOptGroups(); sound.pop();
      const gs = $$('.opt-group', page); const last = gs[gs.length - 1]; if (last) { const inp = $('.og-name', last); if (inp) inp.focus(); last.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
    });
    const og = $('#optGroups', page);
    og.addEventListener('input', (e) => {
      const el = e.target; const k = el.dataset.og; const gi = Number(el.dataset.gi); const ci = Number(el.dataset.ci);
      const g = d.options[gi]; if (!g) return;
      if (k === 'name') g.name = el.value;
      else if (k === 'cname' && g.choices[ci]) g.choices[ci].name = el.value;
      else if (k === 'cprice' && g.choices[ci]) g.choices[ci].price = el.value;
    });
    og.addEventListener('click', (e) => {
      const b = e.target.closest('[data-og]'); if (!b) return;
      const k = b.dataset.og; const gi = Number(b.dataset.gi); const ci = Number(b.dataset.ci);
      const g = d.options[gi]; if (!g) return;
      if (k === 'required') { g.required = !g.required; renderOptGroups(); sound.tap(); }
      else if (k === 'multi') { g.multi = !g.multi; renderOptGroups(); sound.tap(); }
      else if (k === 'delGroup') { d.options.splice(gi, 1); renderOptGroups(); sound.tap(); }
      else if (k === 'delChoice') { g.choices.splice(ci, 1); if (!g.choices.length) g.choices.push({ name: '', price: '' }); renderOptGroups(); sound.tap(); }
      else if (k === 'addChoice') { g.choices.push({ name: '', price: '' }); renderOptGroups(); sound.pop(); const gEl = $$('.opt-group', page)[gi]; if (gEl) { const cs = $$('.oc-name', gEl); const lastC = cs[cs.length - 1]; if (lastC) lastC.focus(); } }
    });
    $('#pSave', page).addEventListener('click', async () => {
      if (S.draft !== d) return;
      const btn = $('#pSave', page);
      const name = String($('#pName', page).value || '').trim();
      const priceRaw = String($('#pPrice', page).value || '').replace(',', '.');
      const price = Number(priceRaw);
      if (!name) { toast(t('errNameRequired'), 'error'); shakeEl($('#pName', page)); sound.alert(); return; }
      if (priceRaw === '' || isNaN(price) || price < 0) { toast(t('errPriceInvalid'), 'error'); shakeEl($('#pPrice', page)); sound.alert(); return; }
      const payload = {
        name: name, cat: String($('#pCat', page).value || '').trim() || 'Diğer', desc: String($('#pDesc', page).value || '').trim(),
        price: r2(price), emoji: d.emoji || '🍽️', image: d.image || null, popular: !!d.popular, available: !!d.available,
        options: d.options.map((g) => ({
          name: String(g.name || '').trim() || t('optChoiceName'),
          required: !!g.required, multi: !!g.multi,
          choices: (g.choices || []).filter((c) => String(c.name || '').trim()).map((c) => ({ name: String(c.name).trim(), price: r2(Number(String(c.price || '').replace(',', '.')) || 0) }))
        })).filter((g) => g.choices.length)
      };
      setBusy(btn, true, t('saving'));
      try {
        const res = d.id ? await api('/api/partner/items/' + d.id, payload) : await api('/api/partner/items', payload);
        upsertItem(res.item);
        S.draft = null; closePage(page);
        toast(t('toastSaved'), 'success'); sound.success(); haptic(15);
        if (S.tab === 'menu') renderMenu();
      } catch (e) { toast(errMsg(e), 'error'); setBusy(btn, false); }
    });
  }

  /* ------------------------------------------------------------------ */
  /* Teslimat sekmesi (nakit teslimi + dijital imza + kampanyalar)        */
  /* ------------------------------------------------------------------ */
  function orderRowHtml(o) {
    return '<div class="ho-order-row"><b>' + esc(o.no) + '</b><span class="hro-date">' + fmtDate(o.createdAt) + ' ' + fmtTime(o.createdAt) + '</span><span class="hro-total">' + money(o.total) + '</span></div>';
  }
  function couponValueHtml(c) {
    if (c.type === 'percent') return '%' + c.value;
    if (c.type === 'fixed') return money(c.value);
    return icon('truck', 22);
  }
  function handoverCardHtml(h, i) {
    const isCard = h.method === 'card';
    const statusMeta = { offered: { ic: 'clock', key: isCard ? 'hsOfferedCard' : 'hsOffered' }, confirmed: { ic: 'shieldCheck', key: 'hsConfirmed' }, disputed: { ic: 'alert', key: 'hsDisputed' } }[h.status] || { ic: 'clock', key: 'hsOffered' };
    let extra = '';
    if (h.status === 'offered') {
      extra =
        '<div class="ho-banner offered">' + icon('info', 16) + '<span>' + esc(t(isCard ? 'offeredBannerCard' : 'offeredBanner')) + '</span></div>' +
        '<div class="ho-actions">' +
          '<button class="btn btn-green btn-lg" data-payact="sign" data-id="' + h.id + '" type="button">' + icon('edit', 19) + ' ' + esc(t('signBtn')) + '</button>' +
          '<button class="ho-dispute-link" data-payact="dispute" data-id="' + h.id + '" type="button">' + icon('alert', 14) + ' ' + esc(t('disputeBtn')) + '</button>' +
        '</div>';
    } else if (h.status === 'confirmed') {
      extra =
        '<div class="ho-banner confirmed">' + icon('checkCircle', 16) + '<span>' + esc(t('confirmedBy', { name: h.signerName || '' })) + ' • ' + esc(t('confirmedAt', { date: fmtDateTime(h.confirmedAt) })) + '</span></div>' +
        (h.signature ? '<div class="sign-doc"><span class="sign-doc-lbl">' + esc(t('signatureLabel')) + '</span><img src="' + esc(h.signature) + '" alt="signature"><div class="sign-doc-by">' + icon('shieldCheck', 14) + ' ' + esc(h.signerName || '') + ' • ' + esc(fmtDateTime(h.confirmedAt)) + '</div></div>' : '') +
        (h.note ? '<div class="ho-banner" style="background:var(--card-2);color:var(--ink-2);border:1px solid var(--line-2)">' + icon('message', 16) + '<span><b>' + esc(t('hNote')) + ':</b> ' + esc(h.note) + '</span></div>' : '');
    } else {
      extra = '<div class="ho-banner disputed">' + icon('alert', 16) + '<span>' + esc(t('disputedInfo')) + (h.disputeNote ? '<br><b>' + esc(t('disputedNote', { note: h.disputeNote })) + '</b>' : '') + '</span></div>';
    }
    const methodChip = '<span style="display:inline-flex;align-items:center;gap:4px;font-size:10.5px;font-weight:800;padding:3px 8px;border-radius:999px;margin-left:6px;vertical-align:middle;' + (isCard ? 'background:var(--blue-soft,#EAF2FE);color:#2F6FE8' : 'background:var(--amber-soft,#FFF5E0);color:#9A6300') + '">' + icon(isCard ? 'creditCard' : 'banknote', 11) + ' ' + esc(t(isCard ? 'hMethodCard' : 'hMethodCash')) + '</span>';
    const rowsHtml = h.custom
      ? '<div class="ho-net"><span class="lbl">' + esc(t(isCard ? 'hCustomNetCard' : 'hCustomNet')) + '</span><span class="val">' + money(h.amount) + '</span></div>'
      : (isCard
        ? '<div class="ho-row"><span class="lbl">' + esc(t('hCardSales')) + '</span><span class="val">' + money(h.sales) + '</span></div>' +
          '<div class="ho-row neg"><span class="lbl">' + esc(t('hCommission', { rate: h.commissionRate })) + '</span><span class="val">− ' + money(h.commission) + '</span></div>' +
          '<div class="ho-net"><span class="lbl">' + esc(t('hNetCard')) + '</span><span class="val">' + money(h.amount) + '</span></div>'
        : '<div class="ho-row"><span class="lbl">' + esc(t('hCashCollected')) + '</span><span class="val">' + money(h.cashCollected) + '</span></div>' +
          '<div class="ho-row"><span class="lbl">' + esc(t('hSales')) + '</span><span class="val">' + money(h.sales) + '</span></div>' +
          '<div class="ho-row neg"><span class="lbl">' + esc(t('hCommission', { rate: h.commissionRate })) + '</span><span class="val">− ' + money(h.commission) + '</span></div>' +
          '<div class="ho-net"><span class="lbl">' + esc(t('hNet')) + '</span><span class="val">' + money(h.amount) + '</span></div>');
    return '<article class="ho-card enter is-' + esc(h.status) + '" style="--i:' + i + '">' +
      '<div class="ho-head"><div><div class="ho-no">' + esc(h.no) + methodChip + '</div><div class="ho-date">' + fmtDateTime(h.createdAt) + ' • ' + esc(t('hOrders', { n: h.ordersCount || (h.orderIds || []).length })) + '</div></div>' +
        '<span class="ho-status ' + esc(h.status) + '">' + icon(statusMeta.ic, 13) + ' ' + esc(t(statusMeta.key)) + '</span></div>' +
      '<div class="ho-rows">' + rowsHtml + '</div>' +
      '<button class="ho-orders-toggle" data-payact="toggleOrders" data-id="' + h.id + '" type="button">' + icon('receipt', 15) + ' ' + esc(t('hSeeOrders')) + ' ' + icon('chevronDown', 15) + '</button>' +
      '<div class="ho-order-list" data-orders-of="' + h.id + '">' + handoverOrderRows(h) + '</div>' +
      extra + '</article>';
  }
  function handoverOrderRows(h) { return (h.orderIds || []).map(orderById).filter(Boolean).map(orderRowHtml).join('') || '<div class="ho-order-row"><span class="muted">—</span></div>'; }

  function renderPay() {
    const p = $('#panelPay'); if (!p || !S.state) return;
    const scroll = p.scrollTop;
    const m = merchant();
    const hs = (S.state.handovers || []).slice().sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
    const offered = hs.filter((h) => h.status === 'offered');
    const confirmed = hs.filter((h) => h.status === 'confirmed');
    const offeredSum = r2(offered.reduce((s, h) => s + h.amount, 0));
    const confirmedSum = r2(confirmed.reduce((s, h) => s + h.amount, 0));
    const coupons = (S.state.coupons || []).slice().sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
    const now = Date.now();

    const listHtml = hs.length ? hs.map((h, i) => handoverCardHtml(h, i)).join('') :
      '<div class="empty"><div class="empty-ico">' + icon('wallet', 36) + '</div><div class="empty-title">' + esc(t('emptyPayTitle')) + '</div><div class="empty-sub">' + esc(t('emptyPaySub')) + '</div></div>';

    const campHtml = coupons.length ? coupons.map((c) => {
      const expired = c.expiresAt && new Date(c.expiresAt).getTime() < now;
      const limit = c.usageLimit || 0;
      const pct = limit ? Math.min(100, Math.round((c.used || 0) / limit * 100)) : 0;
      return '<div class="camp-card">' +
        '<div class="camp-top"><div class="cc-tag">' + icon(c.type === 'freeDelivery' ? 'truck' : c.type === 'percent' ? 'percent' : 'banknote', 20) + '</div>' +
          '<div class="cc-main"><div class="cc-title">' + esc(loc(c.title) || c.code) + '</div><span class="cc-code">' + icon('tag', 12) + ' ' + esc(c.code) + '</span></div>' +
          '<div class="cc-val">' + couponValueHtml(c) + '</div></div>' +
        '<div class="cc-bar"><i style="width:' + pct + '%"></i></div>' +
        '<div class="cc-meta"><span>' + esc(t('campUsed', { used: c.used || 0, limit: limit })) + '</span><span>' + esc(expired ? t('campEnded') : t('campExpires', { date: fmtDate(c.expiresAt) + ' ' + fmtTime(c.expiresAt) })) + '</span></div>' +
      '</div>';
    }).join('') : '<div class="card" style="padding:20px;text-align:center"><div class="sr-sub" style="margin:0 0 10px">' + esc(t('campEmpty')) + '</div><button class="btn btn-soft btn-sm" data-payact="newCoupon" type="button">' + esc(t('campCreate')) + '</button></div>';

    p.innerHTML =
      '<div class="tab-head"><div style="flex:1"><div class="tab-title">' + esc(t('payTitle')) + '</div><div class="tab-sub">' + esc(t('paySub')) + '</div></div></div>' +
      '<div class="sum-cards">' +
        '<div class="sum-card amber"><div class="sc-ico">' + icon('clock', 18) + '</div><div class="sc-val">' + money(offeredSum) + '</div><div class="sc-lbl">' + esc(t('pendingPay')) + '</div><div class="sc-sub">' + esc(t('payCount', { n: offered.length })) + '</div></div>' +
        '<div class="sum-card green"><div class="sc-ico">' + icon('shieldCheck', 18) + '</div><div class="sc-val">' + money(confirmedSum) + '</div><div class="sc-lbl">' + esc(t('receivedPay')) + '</div><div class="sc-sub">' + esc(t('payCount', { n: confirmed.length })) + '</div></div>' +
      '</div>' +
      (function () {
        const acct = Number(m.accountBalance || 0); const txs = (S.state.accountTx || []).slice(0, 3);
        return '<div class="card" style="padding:14px 16px;margin-bottom:12px;border-radius:20px">' +
          '<div style="display:flex;align-items:center;gap:12px"><div style="width:42px;height:42px;border-radius:14px;display:grid;place-items:center;flex:none;background:var(--blue-soft,#EAF2FE);color:#2F6FE8">' + icon('creditCard', 20) + '</div>' +
          '<div style="flex:1;min-width:0"><div class="sc-lbl">' + esc(t('acctTitle')) + '</div><div style="font-size:22px;font-weight:900;letter-spacing:-.3px;line-height:1.15">' + money(acct) + '</div><div class="sc-sub">' + esc(t('acctSub')) + '</div></div></div>' +
          (txs.length ? '<div style="margin-top:10px;border-top:1px dashed var(--line);padding-top:8px">' + txs.map((tx) => '<div style="display:flex;justify-content:space-between;gap:8px;font-size:12px;padding:3px 0"><span class="muted" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(fmtDate(tx.at) + ' · ' + (tx.note || tx.handoverNo || '')) + '</span><b style="color:var(--green);white-space:nowrap">+' + money(tx.amount) + '</b></div>').join('') + '</div>' : '') +
        '</div>';
      })() +
      '<div class="note-strip">' + icon('info', 16) + '<span>' + esc(t('commissionNote', { rate: m.commissionRate })) + '</span></div>' +
      '<div id="hoList">' + listHtml + '</div>' +
      '<div class="section-head"><div><div class="section-title">' + esc(t('campTitle')) + '</div><div class="section-sub">' + esc(t('campSub')) + '</div></div><div class="spacer"></div>' +
        '<button class="mini-btn soft" data-payact="newCoupon" type="button">' + esc(t('campCreate')) + '</button></div>' +
      '<div id="campList">' + campHtml + '</div>' +
      '<div class="sr-sub" style="margin:6px 4px 0">' + icon('info', 12) + ' ' + esc(t('campNote')) + '</div>';
    p.scrollTop = scroll;
  }

  function onPayClick(e) {
    if (!S.state) return;
    const b = e.target.closest('[data-payact]'); if (!b) return;
    const a = b.dataset.payact, id = b.dataset.id;
    if (a === 'sign') { sound.tap(); openSignSheet(id); }
    else if (a === 'dispute') { sound.tap(); openDisputeSheet(id); }
    else if (a === 'newCoupon') { sound.tap(); openCouponSheet(); }
    else if (a === 'toggleOrders') {
      const list = $('.ho-order-list[data-orders-of="' + id + '"]', e.currentTarget);
      const open = !b.classList.contains('open');
      b.classList.toggle('open', open); if (list) list.classList.toggle('open', open);
      b.innerHTML = icon('receipt', 15) + ' ' + esc(t(open ? 'hHideOrders' : 'hSeeOrders')) + ' ' + icon('chevronDown', 15);
      sound.tap(); haptic(6);
    }
  }

  function openSignSheet(id) {
    const h = handoverById(id); if (!h || h.status !== 'offered') return;
    const orders = (h.orderIds || []).map(orderById).filter(Boolean);
    const sheet = openSheet(
      GRAB +
      '<div class="sheet-head"><div class="sheet-head-txt"><div class="sheet-title">' + esc(t(h.method === 'card' ? 'signTitleCard' : 'signTitle')) + '</div></div><button class="sheet-close" data-close="1" type="button">' + icon('x', 18) + '</button></div>' +
      '<div class="sign-hero"><div class="sign-hero-lbl">' + esc(t(h.method === 'card' ? 'signAmountLblCard' : 'signAmountLbl')) + '</div><div class="sign-hero-amount">' + money(h.amount) + '</div>' +
        '<div class="sign-hero-sub">' + icon('receipt', 14) + ' ' + esc(t('signSub', { no: h.no, n: h.ordersCount || orders.length })) + '</div></div>' +
      '<details class="sign-orders-box"><summary>' + icon('chevronDown', 15) + ' ' + esc(t('hSeeOrders')) + ' (' + orders.length + ')</summary>' + orders.map(orderRowHtml).join('') + '</details>' +
      '<div class="sign-info">' + icon('info', 16) + '<span>' + esc(t('signInfo')) + '</span></div>' +
      '<div class="field"><label for="signName">' + esc(t('signerLabel')) + '</label><input class="inp" id="signName" maxlength="80" autocomplete="off" placeholder="' + esc(t('signerPh')) + '" value="' + esc(merchant().owner || '') + '"></div>' +
      '<div class="field"><label>' + esc(t('signPadLabel')) + '</label>' +
        '<div class="sign-pad-wrap" id="padWrap"><canvas id="signCanvas"></canvas><div class="sign-pad-ph" id="padPh">' + icon('edit', 26) + '<span>' + esc(t('signPadPh')) + '</span></div></div>' +
        '<div class="sign-pad-foot"><span class="sign-pad-hint">' + icon('lock', 12) + ' ' + esc(h.no) + ' • ' + money(h.amount) + '</span>' +
          '<button type="button" class="sign-clear" id="signClear">' + icon('refresh', 14) + ' ' + esc(t('signClear')) + '</button></div>' +
      '</div>' +
      '<div class="field"><label for="signNote">' + esc(t('noteLabel')) + '</label><input class="inp" id="signNote" maxlength="300" autocomplete="off" placeholder="' + esc(t('notePh')) + '"></div>' +
      '<div class="sign-actions"><button class="btn btn-green btn-lg btn-block" id="signGo" type="button" disabled>' + icon('shieldCheck', 19) + ' ' + esc(t('signSubmit')) + '</button></div>' +
      '<div class="sign-success" id="signSuccess"><div class="ss-ring"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="m4.5 12.5 5 5 10-11"/></svg></div>' +
        '<div class="ss-title">' + esc(t('signSuccess')) + '</div><div class="ss-sub">' + esc(t('signSuccessSub')) + '</div></div>');
    if (!sheet) return;
    const nameInp = $('#signName', sheet), noteInp = $('#signNote', sheet), goBtn = $('#signGo', sheet);
    const ph = $('#padPh', sheet), wrap = $('#padWrap', sheet);
    const refresh = () => {
      const pad = S.signPad; const has = !!pad && !pad.isEmpty();
      wrap.classList.toggle('drawn', has); ph.classList.toggle('hide', has);
      goBtn.disabled = !(has && nameInp.value.trim().length > 0);
    };
    nameInp.addEventListener('input', refresh);
    $('#signClear', sheet).addEventListener('click', () => { if (S.signPad) { S.signPad.clear(); refresh(); } sound.tap(); });
    setTimeout(() => {
      const canvas = $('#signCanvas', sheet);
      if (!canvas || !document.body.contains(canvas)) return;
      const pad = SignaturePad(canvas); pad.resize(); if (S.sheetOpen) S.signPad = pad;
      const onUp = () => setTimeout(refresh, 15);
      canvas.addEventListener('pointerup', onUp); canvas.addEventListener('pointercancel', onUp); canvas.addEventListener('pointerleave', onUp);
      refresh();
    }, 160);
    goBtn.addEventListener('click', async () => {
      const pad = S.signPad;
      const signerName = nameInp.value.trim();
      if (!pad || pad.isEmpty()) { toast(t('errSignature'), 'error'); shakeEl(wrap); sound.alert(); return; }
      if (!signerName) { toast(t('errSigner'), 'error'); shakeEl(nameInp); sound.alert(); return; }
      setBusy(goBtn, true, t('signing'));
      try {
        const res = await api('/api/partner/handovers/' + h.id + '/confirm', { signature: pad.toDataURL(), signerName: signerName, note: noteInp.value.trim() });
        upsertHandover(res.handover);
        sound.success(); haptic([15, 40, 20]);
        const succ = $('#signSuccess', sheet); if (succ) succ.classList.add('show');
        updateBadges(); if (S.tab === 'pay') renderPay();
        setTimeout(() => { closeSheet(); toast(t('toastSigned'), 'success'); }, 1600);
      } catch (e) { toast(errMsg(e), 'error'); setBusy(goBtn, false); }
    });
  }

  function openDisputeSheet(id) {
    const h = handoverById(id); if (!h || h.status !== 'offered') return;
    const sheet = openSheet(
      GRAB +
      '<div class="sheet-head"><div class="sheet-head-txt"><div class="sheet-title">' + esc(t('disputeTitle')) + '</div><div class="sheet-sub">' + esc(t('disputeSub', { no: h.no })) + '</div></div><button class="sheet-close" data-close="1" type="button">' + icon('x', 18) + '</button></div>' +
      '<div class="field"><label for="disputeNote">' + esc(t('noteLabel')) + '</label><textarea class="inp" id="disputeNote" maxlength="300" placeholder="' + esc(t('disputePh')) + '"></textarea></div>' +
      '<div class="oc-actions"><button class="btn btn-ghost" data-close="1" type="button">' + esc(t('cancel')) + '</button>' +
        '<button class="btn btn-danger-solid" id="disputeGo" type="button">' + icon('alert', 18) + ' ' + esc(t('disputeSubmit')) + '</button></div>');
    if (!sheet) return;
    $('#disputeGo', sheet).addEventListener('click', async () => {
      const btn = $('#disputeGo', sheet);
      setBusy(btn, true, t('saving'));
      try {
        const res = await api('/api/partner/handovers/' + h.id + '/dispute', { note: $('#disputeNote', sheet).value.trim() });
        upsertHandover(res.handover); closeSheet();
        toast(t('toastDisputed'), 'warn'); sound.alert(); updateBadges();
        if (S.tab === 'pay') renderPay();
      } catch (e) { toast(errMsg(e), 'error'); setBusy(btn, false); }
    });
  }

  function durLabel(hrs) { return hrs === 3 ? 'cpDur3h' : hrs === 24 ? 'cpDur24h' : hrs === 72 ? 'cpDur3d' : 'cpDur7d'; }
  function openCouponSheet() {
    S.tmp = { cpType: 'percent', cpDur: 24 };
    const sheet = openSheet(
      GRAB +
      '<div class="sheet-head"><div class="sheet-head-txt"><div class="sheet-title">' + esc(t('cpTitle')) + '</div><div class="sheet-sub">' + esc(t('cpPreview')) + '</div></div><button class="sheet-close" data-close="1" type="button">' + icon('x', 18) + '</button></div>' +
      '<div class="field"><label for="cpName">' + esc(t('cpName')) + '</label><input class="inp" id="cpName" maxlength="70" autocomplete="off" placeholder="' + esc(t('cpNamePh')) + '"></div>' +
      '<div class="pick-label">' + esc(t('cpType')) + '</div>' +
      '<div class="pick-row" id="cpTypes">' +
        '<button class="pick-chip active" data-ctype="percent" type="button">' + icon('percent', 15) + ' ' + esc(t('cpTypePercent')) + '</button>' +
        '<button class="pick-chip" data-ctype="fixed" type="button">' + icon('banknote', 15) + ' ' + esc(t('cpTypeFixed')) + '</button>' +
        '<button class="pick-chip" data-ctype="freeDelivery" type="button">' + icon('truck', 15) + ' ' + esc(t('cpTypeFree')) + '</button>' +
      '</div>' +
      '<div class="form-row">' +
        '<div class="field" id="cpValField"><label for="cpValue">' + esc(t('cpValue')) + '</label><input class="inp" id="cpValue" type="number" min="0" step="0.5" inputmode="decimal" placeholder="10"></div>' +
        '<div class="field" id="cpMaxField"><label for="cpMax">' + esc(t('cpMax')) + '</label><input class="inp" id="cpMax" type="number" min="0" step="0.5" inputmode="decimal" placeholder="' + esc(t('cpMaxHint')) + '"></div>' +
      '</div>' +
      '<div class="field"><label for="cpMin">' + esc(t('cpMin')) + '</label><input class="inp" id="cpMin" type="number" min="0" step="1" inputmode="decimal" placeholder="' + esc(t('cpMinHint')) + '" value="10"></div>' +
      '<div class="pick-label">' + esc(t('cpDur')) + '</div>' +
      '<div class="pick-row" id="cpDurs">' + COUPON_DURS.map((h) => '<button class="pick-chip' + (h === 24 ? ' active' : '') + '" data-cdur="' + h + '" type="button">' + icon('clock', 15) + ' ' + esc(t(durLabel(h))) + '</button>').join('') + '</div>' +
      '<div class="form-row">' +
        '<div class="field"><label for="cpLimit">' + esc(t('cpLimit')) + '</label><input class="inp" id="cpLimit" type="number" min="1" step="1" inputmode="numeric" value="100"></div>' +
        '<div class="field"><label for="cpPerUser">' + esc(t('cpPerUser')) + '</label><input class="inp" id="cpPerUser" type="number" min="1" step="1" inputmode="numeric" value="1"></div>' +
      '</div>' +
      '<div class="note-strip" style="margin-bottom:12px">' + icon('info', 16) + '<span>' + esc(t('campNote')) + '</span></div>' +
      '<button class="btn btn-green btn-lg btn-block" id="cpGo" type="button">' + icon('tag', 19) + ' ' + esc(t('cpSubmit')) + '</button>');
    if (!sheet) return;
    const syncForm = () => {
      $('#cpValField', sheet).classList.toggle('hidden', S.tmp.cpType === 'freeDelivery');
      $('#cpMaxField', sheet).classList.toggle('hidden', S.tmp.cpType !== 'percent');
    };
    $('#cpTypes', sheet).addEventListener('click', (e) => {
      const b = e.target.closest('[data-ctype]'); if (!b) return;
      S.tmp.cpType = b.dataset.ctype;
      $$('.pick-chip', $('#cpTypes', sheet)).forEach((c) => c.classList.toggle('active', c === b));
      syncForm(); sound.tap();
    });
    $('#cpDurs', sheet).addEventListener('click', (e) => {
      const b = e.target.closest('[data-cdur]'); if (!b) return;
      S.tmp.cpDur = Number(b.dataset.cdur);
      $$('.pick-chip', $('#cpDurs', sheet)).forEach((c) => c.classList.toggle('active', c === b));
      sound.tap();
    });
    $('#cpGo', sheet).addEventListener('click', async () => {
      const btn = $('#cpGo', sheet);
      const type = S.tmp.cpType;
      const value = Number(String($('#cpValue', sheet).value || '').replace(',', '.'));
      if (type !== 'freeDelivery' && !(value > 0)) { toast(t('cpRequireValue'), 'error'); shakeEl($('#cpValue', sheet)); sound.alert(); return; }
      const payload = {
        type: type, value: type === 'freeDelivery' ? 0 : value,
        maxDiscount: type === 'percent' ? (Number($('#cpMax', sheet).value) || null) : null,
        minOrder: Number($('#cpMin', sheet).value) || 0, expiresInHours: S.tmp.cpDur,
        usageLimit: Number($('#cpLimit', sheet).value) || 100, perUser: Number($('#cpPerUser', sheet).value) || 1
      };
      const title = $('#cpName', sheet).value.trim(); if (title) payload.title = title;
      setBusy(btn, true, t('saving'));
      try {
        const res = await api('/api/partner/coupons', payload);
        S.state.coupons = S.state.coupons || []; S.state.coupons.push(res.coupon);
        closeSheet(); toast(t('toastCoupon', { code: res.coupon.code }), 'success'); sound.success(); haptic(15);
        if (S.tab === 'pay') renderPay();
      } catch (e) { toast(errMsg(e), 'error'); setBusy(btn, false); }
    });
  }

  /* ------------------------------------------------------------------ */
  /* Profil sekmesi                                                       */
  /* ------------------------------------------------------------------ */
  function renderProfile() {
    const p = $('#panelProfile'); if (!p || !S.state) return;
    const scroll = p.scrollTop;
    const m = merchant(); const orders = S.state.orders || [];
    const total = orders.length;
    const cancelled = orders.filter((o) => o.status === 'cancelled' || o.status === 'rejected').length;
    const cancelRate = total ? Math.round(cancelled / total * 100) : 0;
    const isOpen = !!m.isOpen;
    const logoHtml = m.logo ? '<img src="' + esc(m.logo) + '" alt="">' : '<span>' + esc(m.emoji || '🍽️') + '</span>';
    const coverHtml = m.cover ? '<img src="' + esc(m.cover) + '" alt="">' : '';
    const hours = m.hours || { open: '09:00', close: '22:00' };
    const auto = m.openOverride === null || m.openOverride === undefined;

    p.innerHTML =
      '<div class="prof-cover">' + coverHtml +
        (m.cover ? '<button class="pc-remove" data-pact="coverRemove" type="button" aria-label="' + esc(t('removeCover')) + '">' + icon('x', 18) + '</button>' : '') +
        '<button class="pc-overlay" data-pact="cover" type="button">' + icon('camera', 15) + ' ' + esc(t('changeCover')) + '</button>' +
      '</div>' +
      '<div class="prof-card">' +
        '<div class="prof-avatar"><div class="pa-tile">' + logoHtml + '</div>' +
          '<button class="pa-cam" data-pact="logo" type="button" aria-label="' + esc(t('changeLogo')) + '">' + icon('camera', 17) + '</button></div>' +
        '<div class="prof-id"><div class="prof-name">' + esc(m.name) + '</div>' +
          '<div class="prof-owner">' + icon('user', 13) + ' ' + esc(m.owner || '') + ' • ' + esc(m.cuisine || '') +
            ' <span class="rating-star">' + icon('star', 13) + ' ' + Number(m.rating || 0).toFixed(1) + ' (' + (m.ratingCount || 0) + ')</span></div></div>' +
      '</div>' +

      '<div class="card-block">' +
        '<div class="block-title">' + icon('store', 16) + ' ' + esc(t('statusCard')) + '</div>' +
        '<div class="status-box' + (isOpen ? ' on' : '') + '">' +
          '<div class="sb-ico">' + icon(isOpen ? 'store' : 'moon', 22) + '</div>' +
          '<div class="sb-txt"><div class="sb-title">' + esc(isOpen ? t('statusOpen') : t('statusClosed')) + '</div>' +
            '<div class="sb-sub">' + esc(auto ? t('autoHint') + ' (' + hours.open + '–' + hours.close + ')' : t('manualHint')) + '</div></div>' +
          '<button class="toggle' + (isOpen ? ' on' : '') + '" data-pact="openToggle" type="button" aria-label="' + esc(t('openToggleAria')) + '"></button>' +
        '</div>' +
        '<div class="status-actions">' +
          '<button class="btn btn-sm ' + (auto ? 'btn-soft' : 'btn-outline') + '" data-pact="openAuto" type="button"' + (auto ? ' disabled' : '') + '>' + icon('clock', 15) + ' ' + esc(t('autoBtn')) + '</button>' +
        '</div>' +
      '</div>' +

      '<div class="pstats">' +
        '<div class="pstat"><div class="ps-ico">' + icon('star', 17) + '</div><div class="ps-val">' + Number(m.rating || 0).toFixed(1) + '</div><div class="ps-lbl">' + esc(t('statRating')) + '</div></div>' +
        '<div class="pstat"><div class="ps-ico">' + icon('receipt', 17) + '</div><div class="ps-val">' + total + '</div><div class="ps-lbl">' + esc(t('statOrders')) + '</div></div>' +
        '<div class="pstat"><div class="ps-ico">' + icon('alert', 17) + '</div><div class="ps-val">%' + cancelRate + '</div><div class="ps-lbl">' + esc(t('statCancel')) + '</div></div>' +
      '</div>' +

      '<div class="card-block">' +
        '<div class="block-title">' + icon('edit', 16) + ' ' + esc(t('infoCard')) + '</div>' +
        '<div class="field"><label for="prName">' + esc(t('fName')) + '</label><input class="inp" id="prName" maxlength="60" value="' + esc(m.name) + '"></div>' +
        '<div class="field"><label for="prCuisine">' + esc(t('fCuisine')) + '</label><input class="inp" id="prCuisine" maxlength="40" value="' + esc(m.cuisine || '') + '"></div>' +
        '<div class="field"><label for="prDesc">' + esc(t('fDesc')) + '</label><textarea class="inp" id="prDesc" maxlength="240">' + esc(m.description || '') + '</textarea></div>' +
        '<div class="field"><label for="prPhone">' + esc(t('fPhone')) + '</label><input class="inp" id="prPhone" type="tel" maxlength="30" value="' + esc(m.phone || '') + '"></div>' +
        '<div class="field"><label for="prAddress">' + esc(t('fAddress')) + '</label><input class="inp" id="prAddress" maxlength="120" value="' + esc(m.address || '') + '"></div>' +
        '<div class="form-row">' +
          '<div class="field"><label for="prMin">' + esc(t('fMin')) + '</label><input class="inp" id="prMin" type="number" min="0" step="0.5" inputmode="decimal" value="' + esc(m.minOrder || 0) + '"></div>' +
          '<div class="field"><label for="prPrep">' + esc(t('fPrepTime')) + '</label><input class="inp" id="prPrep" type="number" min="0" step="5" inputmode="numeric" value="' + esc(m.prepTime || 0) + '"></div>' +
        '</div>' +
        '<div class="form-row">' +
          '<div class="field"><label for="prOpen">' + esc(t('fOpen')) + '</label><input class="inp" id="prOpen" type="time" value="' + esc(hours.open) + '"></div>' +
          '<div class="field"><label for="prClose">' + esc(t('fClose')) + '</label><input class="inp" id="prClose" type="time" value="' + esc(hours.close) + '"></div>' +
        '</div>' +
        '<button class="btn btn-green btn-block" data-pact="saveInfo" type="button">' + icon('check', 18) + ' ' + esc(t('saveInfo')) + '</button>' +
      '</div>' +

      '<div class="card-block"><div class="lang-row"><div class="block-title" style="margin:0">' + icon('globe', 16) + ' ' + esc(t('langTitle')) + '</div>' +
        '<div class="seg" id="profLang">' + ['tr', 'en', 'bg'].map((l) => '<button type="button" data-plang="' + l + '" class="' + (S.lang === l ? 'active' : '') + '">' + l.toUpperCase() + '</button>').join('') + '</div></div></div>' +

      '<button class="logout-btn" data-pact="logout" type="button">' + icon('logout', 18) + ' ' + esc(t('logout')) + '</button>' +
      '<div class="prof-foot">' + esc(t('footer')) + '</div>';
    p.scrollTop = scroll;
  }

  async function uploadProfileImage(kind, btn) {
    const url = await pickImage(kind === 'logo' ? { max: 400, quality: 0.85 } : { max: 1200, quality: 0.8 });
    if (!url) return;
    if (btn) btn.classList.add('busy');
    try {
      const payload = kind === 'logo' ? { logo: url } : { cover: url };
      const res = await api('/api/partner/merchant', payload);
      mergeMerchant(res.merchant);
      toast(t(kind === 'logo' ? 'logoSaved' : 'coverSaved'), 'success'); sound.success(); haptic(10);
      renderProfile();
    } catch (e) { toast(errMsg(e), 'error'); if (btn) btn.classList.remove('busy'); }
  }
  async function saveProfileInfo(btn) {
    const m = merchant();
    const name = String($('#prName').value || '').trim() || m.name;
    const hours = { open: $('#prOpen').value || (m.hours && m.hours.open) || '09:00', close: $('#prClose').value || (m.hours && m.hours.close) || '22:00' };
    const payload = {
      name: name, cuisine: String($('#prCuisine').value || '').trim(), description: String($('#prDesc').value || '').trim(),
      phone: String($('#prPhone').value || '').trim(), address: String($('#prAddress').value || '').trim(),
      minOrder: Math.max(0, Number($('#prMin').value) || 0), prepTime: Math.max(0, Number($('#prPrep').value) || 0), hours: hours
    };
    setBusy(btn, true, t('saving'));
    try {
      const res = await api('/api/partner/merchant', payload);
      mergeMerchant(res.merchant);
      toast(t('toastInfoSaved'), 'success'); sound.success(); haptic(12);
      renderProfile();
    } catch (e) { toast(errMsg(e), 'error'); setBusy(btn, false); }
  }
  async function setOpenOverride(val, toastKey, btn) {
    if (btn) btn.classList.add('busy');
    try {
      const res = await api('/api/partner/merchant', { openOverride: val });
      mergeMerchant(res.merchant);
      toast(t(toastKey), val === false ? 'info' : 'success'); sound.pop(); haptic(10);
      renderProfile();
    } catch (e) { toast(errMsg(e), 'error'); if (btn) btn.classList.remove('busy'); }
  }
  function openLogoutSheet() {
    const sheet = openSheet(
      GRAB +
      '<div class="sheet-head"><div class="sheet-head-txt"><div class="sheet-title">' + esc(t('logoutTitle')) + '</div><div class="sheet-sub">' + esc(t('logoutSub')) + '</div></div><button class="sheet-close" data-close="1" type="button">' + icon('x', 18) + '</button></div>' +
      '<div class="oc-actions"><button class="btn btn-ghost" data-close="1" type="button">' + esc(t('cancel')) + '</button>' +
        '<button class="btn btn-danger-solid" id="logoutGo" type="button">' + icon('logout', 18) + ' ' + esc(t('logoutConfirm')) + '</button></div>');
    if (!sheet) return;
    $('#logoutGo', sheet).addEventListener('click', async (ev) => {
      const btn = ev.currentTarget; setBusy(btn, true, '');
      try { await api('/api/partner/logout', {}); } catch (e) { /* yok say */ }
      doLocalLogout();
    });
  }
  function doLocalLogout() {
    closeSheet(); clearAuth(); disconnectLive();
    S.state = null; S.pages.slice().forEach((p) => p.remove()); S.pages = [];
    const layer = $('#stackLayer'); if (layer) layer.classList.remove('has-page');
    showLogin();
    toast(t('logout'), 'info');
  }
  function onProfileClick(e) {
    if (!S.state) return;
    const lb = e.target.closest('[data-plang]'); if (lb) { setLang(lb.dataset.plang); sound.tap(); return; }
    const b = e.target.closest('[data-pact]'); if (!b) return;
    const act = b.dataset.pact; const m = merchant();
    if (act === 'cover' || act === 'logo') uploadProfileImage(act, b);
    else if (act === 'coverRemove') {
      b.classList.add('busy');
      api('/api/partner/merchant', { cover: null }).then((res) => { mergeMerchant(res.merchant); toast(t('imgRemoved'), 'info'); renderProfile(); }).catch((e) => { toast(errMsg(e), 'error'); b.classList.remove('busy'); });
    }
    else if (act === 'openToggle') setOpenOverride(!m.isOpen, m.isOpen ? 'toastClosed' : 'toastOpen', b);
    else if (act === 'openAuto') { if (m.openOverride === null || m.openOverride === undefined) return; setOpenOverride(null, 'toastAuto', b); }
    else if (act === 'saveInfo') saveProfileInfo(b);
    else if (act === 'logout') openLogoutSheet();
  }

  /* ------------------------------------------------------------------ */
  /* Canlı akış (SSE)                                                     */
  /* ------------------------------------------------------------------ */
  function disconnectLive() { if (S.stream) { try { S.stream.close(); } catch (e) { /* yok say */ } S.stream = null; } }
  function connectLive() {
    disconnectLive();
    if (!S.state || !S.auth) return;
    S.stream = connectStream({ client: 'business', id: S.auth.merchantId }, onEvent);
  }
  function onEvent(ev) {
    if (!S.state || !ev) return;
    const mid = merchant().id;
    switch (ev.type) {
      case 'order:new': {
        if (!ev.order || ev.order.merchantId !== mid) return;
        const known = findOrderIndex(ev.order.id) >= 0;
        upsertOrder(ev.order, true);
        if (!known) {
          S.flash[ev.order.id] = true;
          setTimeout(() => { delete S.flash[ev.order.id]; }, 5000);
          playOrderAlert();
          notify('info', t('newOrderBanner', { no: ev.order.no }), t('newOrderBannerSub', { name: ev.order.userName || '', total: money(ev.order.total) }), 'orders');
        }
        updateBadges();
        if (S.tab === 'orders' && !S.sheetOpen) renderOrders();
        break;
      }
      case 'order:update': {
        if (!ev.order || ev.order.merchantId !== mid) return;
        upsertOrder(ev.order, false); updateBadges();
        if (S.tab === 'orders' && !S.sheetOpen) renderOrders();
        break;
      }
      case 'item:update': {
        if (!ev.item || ev.item.merchantId !== mid) return;
        upsertItem(ev.item);
        if (S.tab === 'menu' && !S.pages.length) {
          if (document.activeElement && document.activeElement.id === 'menuSearch') { renderMenuList(); }
          else if (!S.sheetOpen) renderMenu();
        }
        break;
      }
      case 'item:delete': {
        if (ev.merchantId !== mid) return;
        S.state.items = (S.state.items || []).filter((i) => i.id !== ev.id);
        if (S.tab === 'menu' && !S.pages.length && !S.sheetOpen) renderMenu();
        break;
      }
      case 'merchant:update': {
        if (!ev.merchant || ev.merchant.id !== mid) return;
        mergeMerchant(ev.merchant);
        if (S.tab === 'orders' && !S.sheetOpen) renderOrders();
        else if (S.tab === 'profile' && !editingIn('panelProfile')) renderProfile();
        break;
      }
      case 'handover:new': {
        const h = ev.handover; if (!h || h.merchantId !== mid) return;
        const known = handoverById(h.id);
        upsertHandover(h); updateBadges();
        if (!known && h.status === 'offered') {
          sound.unlock(); sound.order(); haptic([15, 40, 20]);
          notify('warn', t('newHandoverBanner', { no: h.no }), t('newHandoverSub', { amount: money(h.amount) }), 'pay');
        }
        if (S.tab === 'pay' && !S.sheetOpen) renderPay();
        break;
      }
      case 'handover:update': {
        const h = ev.handover; if (!h || h.merchantId !== mid) return;
        upsertHandover(h); updateBadges();
        if (S.tab === 'pay' && !S.sheetOpen) renderPay();
        break;
      }
      case 'account:tx': {
        const tx = ev.tx; if (!tx || tx.merchantId !== mid) return;
        S.state.accountTx = [tx].concat(S.state.accountTx || []);
        if (S.tab === 'pay' && !S.sheetOpen) renderPay();
        break;
      }
      case 'coupon:update': {
        if (!ev.code || (S.state.coupons || []).some((c) => c.code === ev.code)) refreshState(true);
        break;
      }
      case 'notify': {
        const n = ev.notification; if (!n) return;
        if (n.audience === 'merchant' || n.audience === 'all') {
          notify('info', loc(n.title), loc(n.body), n.type === 'order' ? 'orders' : undefined);
          sound.unlock(); sound.alert();
        }
        break;
      }
      case 'reset': refreshState(true); break;
      default: break;
    }
  }

  /* ------------------------------------------------------------------ */
  /* Zamanlayıcılar + başlatma                                            */
  /* ------------------------------------------------------------------ */
  function startTimers() {
    if (!S.tickTimer) S.tickTimer = setInterval(() => { tickClock(); tickElapsed(); }, 1000);
    if (!S.pollTimer) S.pollTimer = setInterval(() => { if (document.visibilityState !== 'hidden' && S.auth) refreshState(true); }, 25000);
    if (!S.chimeTimer) S.chimeTimer = setInterval(() => {
      if (document.visibilityState === 'hidden' || !S.state || S.sheetOpen) return;
      const n = (S.state.orders || []).filter((o) => o.status === 'new').length;
      if (n > 0) playChime();
    }, 12000);
  }
  function registerSW() {
    try { if ('serviceWorker' in navigator && /^https?:/.test(location.protocol)) navigator.serviceWorker.register('/business/sw.js', { scope: '/business/' }).catch(() => {}); } catch (e) { /* yok say */ }
  }
  function bindGlobal() {
    $('#tabbar').addEventListener('click', (e) => { const b = e.target.closest('[data-tab]'); if (b) switchTab(b.dataset.tab); });
    $('#fab').addEventListener('click', () => { sound.tap(); haptic(8); openProductPage(null); });
    $('#panelOrders').addEventListener('click', (e) => {
      if (e.target.closest('#openPill')) { toggleOpen(); return; }
      const f = e.target.closest('[data-ofilter]');
      if (f) {
        S.orderFilter = f.dataset.ofilter; sound.tap(); haptic(6);
        renderOrders(); const p = $('#panelOrders'); if (p) p.scrollTop = 0;
        return;
      }
      const b = e.target.closest('[data-act]'); if (!b || !S.state) return;
      const id = b.dataset.id, act = b.dataset.act;
      if (act === 'accept') openAcceptSheet(id);
      else if (act === 'reject') openRejectSheet(id);
      else if (act === 'preparing') changeStatus(id, 'preparing', 'toastPreparing', b);
      else if (act === 'ready') changeStatus(id, 'ready', 'toastReady', b);
    });
    $('#panelMenu').addEventListener('click', onMenuClick);
    $('#panelPay').addEventListener('click', onPayClick);
    $('#panelProfile').addEventListener('click', onProfileClick);
    window.addEventListener('online', () => { if (S.auth && S.state) refreshState(true); });
    window.addEventListener('offline', () => { if (S.auth && S.state) toast(t('errOffline'), 'warn'); });
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && S.auth && S.state) { refreshState(true); tickClock(); } });
  }

  async function boot() {
    applyStaticTexts(); tickClock(); bindGlobal(); renderTabbar(); registerSW();
    if (S.auth && S.auth.token) {
      try {
        const data = await api('/api/partner/state');
        S.state = data; enterApp(false); return;
      } catch (e) {
        if (e.status === 401 || e.code === 'unauthorized') clearAuth();
      }
    }
    showLogin();
  }

  init();
  function init() {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
  }
})();
