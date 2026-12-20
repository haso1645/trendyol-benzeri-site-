/* SOFRA Musteri Uygulamasi - cekirdek: durum, API, sepet, fiyat, gezinme, sheet, SSE, baslatma */
(function () {
  'use strict';
  const Sf = window.Sofra;
  const ic = Sf.icon, esc = Sf.esc, money = Sf.money, toast = Sf.toast, sound = Sf.sound, sleep = Sf.sleep, fmtTime = Sf.fmtTime, timeAgo = Sf.timeAgo;
  const t = window.t, I18n = window.SofraI18n;
  const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
  const lang = () => I18n.getLang();
  const L3 = (obj) => (obj && (obj[lang()] || obj.tr)) || '';

  /* ================= Depolama ================= */
  const LS = {
    get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : v; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* yok say */ } },
    del(k) { try { localStorage.removeItem(k); } catch (e) { /* yok say */ } },
    getJSON(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    setJSON(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* yok say */ } }
  };

  /* ================= Durum ================= */
  const S = {
    data: null, userId: LS.get('sofra_uid', '') || null, offline: false,
    cart: { merchantId: null, items: [] },
    addrId: LS.get('sofra_addr', '') || null,
    coupon: LS.get('sofra_coupon', '') || null, couponMsg: null,
    deliveryMode: 'home',
    cat: 'all', sort: 'recommended', onlyOpen: false,
    sheet: null, checkout: null, review: null, issue: null,
    login: { step: 1, phone: '', name: '', code: ['', '', '', ''], demo: '' },
    addrForm: null, editProfile: null, waitVillage: null,
    recent: LS.getJSON('sofra_recent', []),
    celebrated: {}, timers: {}, _confirmCb: null,
    statusFilter: 'all', booted: false
  };
  try {
    if (LS.get('sofra_theme', '') === 'dark') document.documentElement.setAttribute('data-theme', 'dark');
    if (LS.get('sofra_large', '') === '1') document.body.classList.add('large-text');
    if (!LS.get('sofra_lang', '')) I18n.setLang((navigator.language || 'tr').slice(0, 2));
  } catch (e) { /* yok say */ }

  const A = window.A = { S, screens: {}, TABS: ['home', 'search', 'cart', 'orders', 'profile'] };
  A.t = t; A.lang = lang; A.L3 = L3; A.ic = ic; A.esc = esc; A.money = money; A.r2 = r2; A.$ = $; A.$$ = $$; A.LS = LS;
  A.ACTIVE = ['new', 'accepted', 'preparing', 'ready', 'onway'];

  /* ================= API ================= */
  async function api(path, opts) {
    opts = opts || {};
    try {
      const res = await fetch(path, { method: opts.method || 'GET', headers: { 'Content-Type': 'application/json' }, body: opts.body ? JSON.stringify(opts.body) : undefined });
      let data = {};
      try { data = await res.json(); } catch (e) { /* yok say */ }
      return { ok: res.ok, status: res.status, data };
    } catch (e) { return { ok: false, status: 0, data: { error: 'network' } }; }
  }
  A.api = api;

  /* ================= Kucuk yardimcilar ================= */
  const PALETTES = [['#FDE68A', '#F59E0B'], ['#FECACA', '#EF4444'], ['#BBF7D0', '#22C55E'], ['#BFDBFE', '#3B82F6'], ['#DDD6FE', '#8B5CF6'], ['#FBCFE8', '#EC4899'], ['#FED7AA', '#F97316'], ['#A7F3D0', '#10B981']];
  function pal(seed) { let h = 0; const s = String(seed || 'x'); for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return PALETTES[h % PALETTES.length]; }
  const grad = (g) => 'background:linear-gradient(135deg,' + g[0] + ',' + g[1] + ')';
  /** gorsel varsa <img>, yoksa emoji + degrade kutucuk */
  function tile(emoji, seed, image, cls, styleExtra) {
    const g = pal(seed);
    if (image) return '<div class="' + cls + '"><img src="' + esc(image) + '" alt="" loading="lazy"></div>';
    return '<div class="' + cls + '" style="' + grad(g) + (styleExtra ? ';' + styleExtra : '') + '">' + (emoji || '🍽️') + '</div>';
  }
  const stars = (n, size) => '<span class="stars">' + Array.from({ length: 5 }, (_, i) => ic(i < Math.round(n) ? 'star' : 'starLine', size || 13)).join('') + '</span>';
  const STATUS_META = {
    new: { emoji: '📥', color: 'amber' }, accepted: { emoji: '✅', color: 'blue' }, preparing: { emoji: '👨‍🍳', color: 'amber' },
    ready: { emoji: '🛍️', color: 'violet' }, onway: { emoji: '🛵', color: 'brand' }, delivered: { emoji: '🎉', color: 'green' },
    cancelled: { emoji: '✖️', color: 'red' }, rejected: { emoji: '✖️', color: 'red' }
  };
  const SRC_LABEL = { app: 'Uygulama', phone: 'Telefon', whatsapp: 'WhatsApp', viber: 'Viber', facebook: 'Facebook' };
  const PAY_LABEL = { cash: 'Kapıda Nakit', pos: 'Kapıda Kart', card: 'Kart (online)' };
  const dow = (d) => (((d ? new Date(d) : new Date()).getDay() + 6) % 7) + 1;
  function dayName(n) {
    const L = lang();
    const arr = L === 'tr' ? ['Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi', 'Pazar'] : L === 'bg' ? ['понеделник', 'вторник', 'сряда', 'четвъртък', 'петък', 'събота', 'неделя'] : ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
    return arr[(n - 1 + 7) % 7];
  }
  function dayShort(n) { return dayName(n).slice(0, lang() === 'tr' ? 3 : 4); }
  function fmtDur(ms) {
    const mins = Math.max(0, Math.ceil(ms / 60000)); const h = Math.floor(mins / 60), m = mins % 60; const L = lang();
    const hh = L === 'tr' ? ' sa ' : L === 'bg' ? ' ч ' : 'h ', mm = L === 'tr' ? ' dk' : L === 'bg' ? ' мин' : 'm';
    return h > 0 ? h + hh + m + mm : m + mm;
  }
  function elapsedText(ms) { const m = Math.floor(ms / 60000); const L = lang(); if (m < 1) return L === 'tr' ? 'az önce' : L === 'bg' ? 'сега' : 'just now'; return m + (L === 'tr' ? ' dk' : L === 'bg' ? ' мин' : ' min'); }
  A.pal = pal; A.tile = tile; A.stars = stars; A.STATUS_META = STATUS_META; A.SRC_LABEL = SRC_LABEL; A.PAY_LABEL = PAY_LABEL;
  A.dayName = dayName; A.dayShort = dayShort; A.fmtDur = fmtDur; A.elapsedText = elapsedText; A.dow = dow;

  /* ================= Adres / bolge ================= */
  function currentAddress() {
    const u = S.data && S.data.user;
    if (u && u.addresses && u.addresses.length) {
      let a = u.addresses.find(x => x.id === S.addrId) || u.addresses.find(x => x.isDefault) || u.addresses[0];
      if (a.id !== S.addrId) { S.addrId = a.id; LS.set('sofra_addr', a.id); }
      return a;
    }
    const vil = (S.data && S.data.villages || []).find(v => v.id === 'v0') || (S.data && S.data.villages || [])[0];
    return { id: 'guest', label: t('home.guestAddr'), villageId: vil ? vil.id : 'v0', zoneId: vil ? vil.zoneId : 'zA', text: '', note: '', guest: true };
  }
  function currentVillage() { const a = currentAddress(); return (S.data.villages || []).find(v => v.id === (a && a.villageId)) || null; }
  function currentZone() { const v = currentVillage(); return (S.data.zones || []).find(z => z.id === (v && v.zoneId)) || null; }
  A.currentAddress = currentAddress; A.currentVillage = currentVillage; A.currentZone = currentZone;
  const merchantById = (id) => (S.data.merchants || []).find(m => m.id === id) || null;
  const itemById = (id) => (S.data.items || []).find(i => i.id === id) || null;
  const villageById = (id) => (S.data.villages || []).find(v => v.id === id) || null;
  const zoneById = (id) => (S.data.zones || []).find(z => z.id === id) || null;
  const orderById = (id) => ((S.data && S.data.orders) || []).find(o => o.id === id) || null;
  A.merchantById = merchantById; A.itemById = itemById; A.villageById = villageById; A.zoneById = zoneById; A.orderById = orderById;

  /* ================= Turlar ================= */
  function runDateTime(r) { const p = r.departTime.split(':').map(Number); const d = r.date.split('-').map(Number); return new Date(d[0], d[1] - 1, d[2], p[0], p[1]); }
  function runCutoff(r) { const p = (r.cutoffTime || '00:00').split(':').map(Number); const d = r.date.split('-').map(Number); return new Date(d[0], d[1] - 1, d[2], p[0], p[1]); }
  function upcomingRuns(zone) {
    if (!zone || zone.mode !== 'runs' || !S.data) return [];
    const now = Date.now();
    return (S.data.runs || []).filter(r => r.zoneId === zone.id && ['planned', 'active', 'delayed'].includes(r.status))
      .map(r => ({ r, dep: runDateTime(r), cut: runCutoff(r) }))
      .filter(x => x.dep.getTime() > now && (x.cut.getTime() > now || x.r.status === 'active' || x.r.status === 'delayed'))
      .sort((a, b) => a.dep - b.dep);
  }
  function nextRun(zone) { return upcomingRuns(zone)[0] || null; }
  /** Tur etiketi: "Bugün 18:30" / "Yarın 12:00" */
  function runLabel(r) {
    const d = runDateTime(r); const today = new Date(); today.setHours(0, 0, 0, 0);
    const diff = Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()) - today) / 86400000);
    const time = r.departTime;
    if (diff === 0) return t('co.runToday', { time });
    if (diff === 1) return t('co.runTomorrow', { time });
    return dayShort(dow(d)) + ' ' + time;
  }
  A.upcomingRuns = upcomingRuns; A.nextRun = nextRun; A.runLabel = runLabel; A.runDateTime = runDateTime; A.runCutoff = runCutoff;

  /* ================= Sepet ================= */
  function loadCart() {
    const c = LS.getJSON('sofra_cart', null);
    if (c && Array.isArray(c.items)) S.cart = { merchantId: c.merchantId || null, items: c.items };
  }
  function saveCart() { LS.setJSON('sofra_cart', S.cart); LS.set('sofra_coupon', S.coupon || ''); }
  function cartLines() {
    return S.cart.items.map((l, idx) => {
      const it = itemById(l.itemId);
      return Object.assign({}, l, { idx, emoji: it ? it.emoji : l.emoji, image: it ? it.image : null, exists: !!it, available: it ? it.available !== false : false });
    });
  }
  const cartCount = () => S.cart.items.reduce((s, l) => s + (l.qty || 0), 0);
  const cartSubtotal = () => r2(S.cart.items.reduce((s, l) => s + (l.price || 0), 0));
  const cartMerchant = () => (S.cart.merchantId ? merchantById(S.cart.merchantId) : null);
  const unitPrice = (it, choices) => r2(it.price + (choices || []).reduce((s, ch) => { for (const g of it.options || []) for (const c of g.choices) if (c.name === ch) return s + c.price; return s; }, 0));
  function makeLine(it, choices, note, qty, key) {
    choices = choices || [];
    const opts = [];
    choices.forEach(ch => { for (const g of it.options || []) for (const c of g.choices) if (c.name === ch) opts.push({ group: g.name, name: c.name, price: c.price }); });
    const qtyN = Math.max(1, Math.min(30, qty || 1));
    const unit = unitPrice(it, choices);
    return { key: it.id + '|' + choices.slice().sort().join(',') + '|' + (note || ''), itemId: it.id, name: it.name, emoji: it.emoji, price: r2(unit * qtyN), unitPrice: unit, qty: qtyN, choices: choices.slice(), options: opts, note: (note || '').trim().slice(0, 140) };
  }
  /** Sepete ekle; ayni urun+varyant varsa adet artirir. editKey verilirse o satiri degistirir. */
  function cartAdd(it, choices, note, qty, editKey) {
    if (S.cart.merchantId !== it.merchantId) S.cart = { merchantId: it.merchantId, items: [] };
    const line = makeLine(it, choices, note, qty);
    const items = S.cart.items;
    if (editKey) {
      const i = items.findIndex(x => x.key === editKey);
      if (i >= 0) { const j = items.findIndex((x, ix) => ix !== i && x.key === line.key); if (j >= 0) { items[j].qty = Math.min(30, items[j].qty + line.qty); items.splice(i, 1); } else items[i] = line; }
      else items.push(line);
    } else {
      const ex = items.find(x => x.key === line.key);
      if (ex) ex.qty = Math.min(30, ex.qty + line.qty); else items.push(line);
    }
    saveCart(); bumpBadge(); A.revalidateCoupon();
  }
  function bumpBadge() {
    renderTabbar();
    const b = $('#cartBadge'); if (b) { b.classList.remove('bump'); void b.offsetWidth; b.classList.add('bump'); }
  }
  /** Sepeti yeni isletmeye gecirmek icin onay ister */
  function ensureMerchant(merchantId, cont) {
    if (S.cart.merchantId && S.cart.merchantId !== merchantId && S.cart.items.length) {
      const m = merchantById(S.cart.merchantId);
      A.confirmSheet({ title: t('merchant.switchTitle'), text: t('merchant.switchText', { name: m ? m.name : '' }), okText: t('merchant.switchClear'), cancelText: t('cancel'), onOk: () => { S.cart = { merchantId: null, items: [] }; S.deliveryMode = 'home'; saveCart(); cont(); } });
      return false;
    }
    return true;
  }
  A.loadCart = loadCart; A.saveCart = saveCart; A.cartLines = cartLines; A.cartCount = cartCount; A.cartSubtotal = cartSubtotal;
  A.cartMerchant = cartMerchant; A.cartAdd = cartAdd; A.ensureMerchant = ensureMerchant; A.bumpBadge = bumpBadge;
  A.makeLine = makeLine; A.unitPrice = unitPrice;

  /* ================= Kupon (istemci tarafi onizleme — kesin hesap sunucuda) ================= */
  function couponCheck(code, ctx) {
    const c = (S.data.coupons || []).find(x => x.code === String(code || '').trim().toUpperCase());
    if (!c) return { ok: false, reason: 'not_found' };
    if (!c.active) return { ok: false, reason: 'inactive' };
    const now = new Date();
    if (c.expiresAt && new Date(c.expiresAt) < now) return { ok: false, reason: 'expired' };
    if (c.startsAt && new Date(c.startsAt) > now) return { ok: false, reason: 'not_started' };
    if (c.used >= c.usageLimit) return { ok: false, reason: 'limit' };
    if (c.minOrder && ctx.subtotal < c.minOrder) return { ok: false, reason: 'min_order', missing: r2(c.minOrder - ctx.subtotal), minOrder: c.minOrder };
    if (c.zoneIds && c.zoneIds.length && !c.zoneIds.includes(ctx.zoneId)) return { ok: false, reason: 'zone' };
    if (c.villageIds && c.villageIds.length && !c.villageIds.includes(ctx.villageId)) return { ok: false, reason: 'village', villageId: c.villageIds[0] };
    if (c.merchantIds && c.merchantIds.length && !c.merchantIds.includes(ctx.merchantId)) return { ok: false, reason: 'merchant', merchantId: c.merchantIds[0] };
    if (c.days && c.days.length && !c.days.includes(dow())) return { ok: false, reason: 'day', day: c.days[0] };
    if (c.newOnly) {
      if (!ctx.userId) return { ok: false, reason: 'login' };
      const cnt = (S.data.orders || []).filter(o => !['cancelled', 'rejected'].includes(o.status)).length;
      if (cnt > 0) return { ok: false, reason: 'new_only' };
    }
    if (ctx.userId && c.perUser) {
      const mine = (S.data.orders || []).filter(o => o.couponCode === c.code && !['cancelled', 'rejected'].includes(o.status)).length;
      if (mine >= c.perUser) return { ok: false, reason: 'user_limit' };
    }
    const fee = r2(ctx.deliveryFee || 0); let discount = 0, deliveryDiscount = 0;
    if (c.type === 'percent') discount = Math.min(r2(ctx.subtotal * c.value / 100), c.maxDiscount || Infinity);
    else if (c.type === 'fixed') discount = Math.min(c.value, ctx.subtotal);
    else if (c.type === 'freeDelivery') deliveryDiscount = fee;
    discount = r2(Math.min(discount, ctx.subtotal)); deliveryDiscount = r2(Math.min(deliveryDiscount, fee));
    return { ok: true, code: c.code, coupon: c, type: c.type, discount, deliveryDiscount };
  }
  function couponReasonText(v) {
    if (!v) return '';
    const vars = Object.assign({}, v);
    if (v.reason === 'village' && v.villageId) { const vil = villageById(v.villageId); vars.village = vil ? L3(vil.name) : ''; }
    if (v.reason === 'merchant' && v.merchantId) { const m = merchantById(v.merchantId); vars.merchant = m ? m.name : ''; }
    if (v.reason === 'day' && v.day) vars.day = dayName(v.day);
    if (v.reason === 'min_order') { vars.amount = money(v.minOrder); vars.missing = money(v.missing); }
    const key = 'coupon.' + v.reason;
    const s = t(key, vars);
    return s === key ? t('coupon.generic') : s;
  }
  function couponValueLabel(c) {
    if (c.type === 'percent') return { big: '%' + c.value, small: c.maxDiscount ? money(c.maxDiscount) + ' max' : t('cp.percent', { value: c.value }), grad: ['#F97316', '#E8590C'] };
    if (c.type === 'fixed') return { big: money(c.value).replace(' €', ''), small: '€', grad: ['#2B6B4F', '#10B981'] };
    return { big: '🚚', small: t('cp.freeDelivery'), grad: ['#7C5CFC', '#EC4899'] };
  }
  A.couponCheck = couponCheck; A.couponReasonText = couponReasonText; A.couponValueLabel = couponValueLabel;

  /* ================= Fiyat hesabi (sepet + odeme ekrani) ================= */
  function pricing() {
    const merchant = cartMerchant(), zone = currentZone(), village = currentVillage(), lines = cartLines();
    const subtotal = r2(cartSubtotal());
    if (!merchant || !zone || !lines.length) return { empty: true, merchant, zone, village, lines, subtotal: 0, baseFee: 0, deliveryDiscount: 0, discount: 0, tip: 0, total: 0, mode: 'home', minRequired: 0, minMissing: 0, coupon: null, couponCheck: null, threshold: S.data.settings.freeDeliveryThreshold || 0 };
    let mode = S.deliveryMode;
    if (mode === 'point' && !(village && village.pickupPoint)) mode = 'home';
    const baseFee = mode === 'pickup' ? 0 : mode === 'point' ? r2(zone.fee * 0.5) : zone.fee;
    let deliveryDiscount = 0, discount = 0, cc = null;
    const threshold = S.data.settings.freeDeliveryThreshold || 0;
    if (threshold && subtotal >= threshold && baseFee > 0) deliveryDiscount = baseFee;
    const ctx = { subtotal, deliveryFee: baseFee, zoneId: zone.id, villageId: village ? village.id : null, merchantId: merchant.id, userId: S.userId };
    if (S.coupon) {
      cc = couponCheck(S.coupon, ctx);
      if (cc.ok) {
        if (cc.type === 'freeDelivery') deliveryDiscount = Math.max(deliveryDiscount, Math.min(cc.deliveryDiscount, baseFee));
        else discount = cc.discount;
      }
    }
    const minRequired = Math.max(merchant.minOrder || 0, zone.minOrder || 0);
    const tip = (S.checkout && S.checkout.tip) || 0;
    const total = r2(Math.max(0, subtotal - discount) + Math.max(0, baseFee - deliveryDiscount) + tip);
    return { empty: false, merchant, zone, village, lines, subtotal, mode, baseFee, deliveryDiscount, discount, tip, total, minRequired, minMissing: r2(Math.max(0, minRequired - subtotal)), coupon: cc && cc.ok ? cc : null, couponCheck: cc, threshold };
  }
  A.pricing = pricing;

  /* ================= Gezinme ================= */
  const screenRoot = $('#screens'), tabbar = $('#tabbar'), sheetRoot = $('#sheetRoot'), bannerRoot = $('#bannerRoot');
  let stack = [], tabName = 'home', tabEl = null;

  function callRender(name, el, params) {
    const sc = A.screens[name];
    if (!sc) { el.innerHTML = '<div class="empty"><h4>404</h4></div>'; return; }
    el.innerHTML = '';
    sc.render(el, params || {});
    if (sc.after) { try { sc.after(el, params || {}); } catch (e) { console.error(e); } }
  }
  function buildScreen(name, params) {
    const el = document.createElement('section'); el.className = 'screen'; el.dataset.screen = name;
    callRender(name, el, params);
    return el;
  }
  function renderTabbar() {
    if (!S.data) { tabbar.innerHTML = ''; return; }
    const active = stack.length === 0 ? tabName : '';
    const cc = cartCount();
    const hasActive = (S.data.orders || []).some(o => A.ACTIVE.includes(o.status));
    const icons = { home: 'home', search: 'search', cart: 'cart', orders: 'receipt', profile: 'user' };
    tabbar.innerHTML = A.TABS.map(name =>
      '<button class="tab' + (active === name ? ' active' : '') + '" onclick="A.tab(\'' + name + '\')" aria-label="' + esc(t('tab.' + name)) + '">' +
      '<span class="tab-ic">' + ic(icons[name], 23) + (name === 'cart' && cc ? '<span class="badge" id="cartBadge">' + cc + '</span>' : '') + (name === 'orders' && hasActive ? '<span class="badge dot"></span>' : '') + '</span>' +
      '<span>' + esc(t('tab.' + name)) + '</span></button>').join('');
  }
  function showTab(name, opts) {
    opts = opts || {};
    stack.forEach(s => s.el.remove()); stack = [];
    document.body.classList.remove('stack-open');
    const old = tabEl;
    const el = buildScreen(name, {});
    el.classList.add('tab-pad');
    screenRoot.appendChild(el);
    if (old) { if (opts.silent) old.remove(); else { old.classList.add('fade-out'); setTimeout(() => old.remove(), 220); } }
    if (!opts.silent) el.classList.add('fade-in');
    tabEl = el; tabName = name;
    renderTabbar();
    if (!opts.silent) sound.tap();
  }
  function go(name, params, opts) {
    opts = opts || {};
    closeSheet(true);
    if (opts.replace && stack.length) { const top = stack.pop(); top.el.remove(); }
    if (opts.tab && !stack.length && tabEl) { /* tab uzerine ilk push */ }
    const el = buildScreen(name, params);
    if (!opts.noAnim) el.classList.add('push-in');
    screenRoot.appendChild(el);
    stack.push({ name, params: params || {}, el });
    document.body.classList.add('stack-open');
    renderTabbar();
  }
  function refreshTop() {
    if (stack.length) {
      const cur = stack[stack.length - 1];
      const st = cur.el.scrollTop;
      cur.el.classList.remove('push-in', 'fade-in');
      callRender(cur.name, cur.el, cur.params);
      cur.el.scrollTop = st;
    } else if (tabEl) {
      const st = tabEl.scrollTop;
      callRender(tabName, tabEl, {});
      tabEl.classList.add('tab-pad');
      tabEl.scrollTop = st;
    }
    renderTabbar();
  }
  function back() {
    if (!stack.length) return;
    const top = stack.pop();
    top.el.classList.remove('push-in');
    top.el.classList.add('push-out');
    setTimeout(() => top.el.remove(), 310);
    closeSheet(true);
    const cur = stack[stack.length - 1];
    if (cur) {
      cur.el.classList.remove('push-in'); void cur.el.offsetWidth;
      callRender(cur.name, cur.el, cur.params);
    } else {
      document.body.classList.remove('stack-open');
      if (tabEl) { const st = tabEl.scrollTop; callRender(tabName, tabEl, {}); tabEl.classList.add('tab-pad'); tabEl.scrollTop = st; }
    }
    renderTabbar();
  }
  A.showTab = showTab; A.go = go; A.back = back; A.refreshTop = refreshTop;
  A.tab = function (name) { closeSheet(true); if (stack.length === 0 && tabName === name && tabEl) { tabEl.scrollTo({ top: 0, behavior: 'smooth' }); return; } showTab(name); };
  A.topStack = () => (stack.length ? stack[stack.length - 1].name : tabName);

  /* ================= Sheet (alt pencere) ================= */
  let sheetOpen = false;
  function openSheet(html, opts) {
    opts = opts || {};
    closeSheet(true);
    const bd = document.createElement('div'); bd.className = 'sheet-backdrop';
    bd.innerHTML = '<div class="sheet" role="dialog" aria-modal="true">' + html + '</div>';
    sheetRoot.appendChild(bd);
    sheetOpen = true;
    requestAnimationFrame(() => requestAnimationFrame(() => bd.classList.add('open')));
    if (!opts.locked) bd.addEventListener('click', (e) => { if (e.target === bd) closeSheet(); });
    return bd;
  }
  function closeSheet(instant) {
    if (!sheetOpen) { sheetRoot.innerHTML = ''; return; }
    sheetOpen = false;
    const bd = sheetRoot.firstElementChild;
    if (!bd) return;
    bd.classList.remove('open');
    if (instant) bd.remove(); else setTimeout(() => { if (bd.parentNode) bd.remove(); }, 360);
    S.sheet = null; S.review = null; S.issue = null; S._confirmCb = null;
  }
  A.openSheet = openSheet; A.closeSheet = function () { closeSheet(); };
  A.confirmSheet = function (o) {
    if (o.instant) { if (o.onOk) o.onOk(); return; }
    S._confirmCb = o.onOk;
    openSheet(
      '<div class="sheet-grip"></div><div class="sheet-body" style="padding-top:8px;text-align:center">' +
      '<div style="width:60px;height:60px;border-radius:20px;margin:6px auto 12px;display:grid;place-items:center;background:' + (o.danger ? 'var(--red-soft);color:var(--red)' : 'var(--brand-soft);color:var(--brand)') + '">' + ic(o.icon || 'alert', 28) + '</div>' +
      '<h3 style="margin:0 0 6px;font-size:18px;font-weight:800">' + esc(o.title || '') + '</h3>' +
      (o.text ? '<p style="margin:0 0 16px;color:var(--muted);font-size:14px;line-height:1.5">' + esc(o.text) + '</p>' : '') +
      '<div class="row" style="gap:10px"><button class="btn grow" onclick="A.closeSheet()">' + esc(o.cancelText || t('cancel')) + '</button>' +
      '<button class="btn grow ' + (o.danger ? 'danger' : 'primary') + '" onclick="A._confirmOk()">' + esc(o.okText || t('ok')) + '</button></div></div>'
    );
  };
  A._confirmOk = function () { const cb = S._confirmCb; closeSheet(); if (cb) cb(); };

  /* ================= Uygulama ici bildirim balonu ================= */
  let bannerTimer = null;
  function banner(icon, title, text, onClick) {
    clearTimeout(bannerTimer);
    bannerRoot.innerHTML = '<div class="app-banner" id="appBanner"><div class="ab-ic">' + ic(icon || 'bell', 20) + '</div><div class="grow"><b>' + esc(title) + '</b>' + (text ? '<small>' + esc(text) + '</small>' : '') + '</div></div>';
    const el = $('#appBanner');
    requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('show')));
    if (onClick) el.addEventListener('click', () => { el.classList.remove('show'); onClick(); });
    bannerTimer = setTimeout(() => { el.classList.remove('show'); }, 4600);
  }
  A.banner = banner;

  /* ================= Veri yukleme + SSE ================= */
  function applyBootstrap(data) {
    S.data = data; S.offline = false;
    if (S.userId && (!data.user || data.user.id !== S.userId)) { S.userId = null; LS.del('sofra_uid'); }
    // Sepeti dogrula: silinmis / tukenmis urunleri cikar
    if (S.cart.items.length) {
      const m = merchantById(S.cart.merchantId);
      const items = S.cart.items.filter(l => { const it = itemById(l.itemId); return it && it.merchantId === S.cart.merchantId && it.available !== false && (!m || m.status === 'active'); });
      if (!m || !items.length || !m.isOpen) { S.cart = { merchantId: null, items: [] }; S.coupon = null; }
      else if (items.length !== S.cart.items.length) S.cart.items = items;
      saveCart();
    }
    A.revalidateCoupon();
  }
  async function refreshData(silent) {
    const r = await api('/api/app/bootstrap' + (S.userId ? '?userId=' + encodeURIComponent(S.userId) : ''));
    if (r.ok && r.data && r.data.merchants) { applyBootstrap(r.data); S.booted = true; return true; }
    if (r.status === 0) S.offline = true;
    return false;
  }
  A.refreshData = refreshData;
  A.applyBootstrap = applyBootstrap;
  A.revalidateCoupon = function () { /* kupon istemcide her cizimde yeniden hesaplanir; gerekirse mesaj temizle */ };

  function upsert(list, obj) { if (!list || !obj) return; const i = list.findIndex(x => x.id === obj.id); if (i >= 0) list[i] = Object.assign({}, list[i], obj); else list.push(obj); }
  function handleEvent(ev) {
    if (!S.data) return;
    const d = S.data;
    switch (ev.type) {
      case 'order:new': {
        if (!ev.order || ev.order.userId !== S.userId) break;
        upsert(d.orders, ev.order);
        if (ev.order.source !== 'app') { sound.order(); banner('receipt', t('ok.title'), t('tr.orderNo', { no: ev.order.no }), () => A.go('tracking', { orderId: ev.order.id })); }
        refreshTop();
        break;
      }
      case 'order:update': {
        const o = ev.order; if (!o || o.userId !== S.userId) break;
        const prev = orderById(o.id); const prevStatus = prev ? prev.status : null;
        upsert(d.orders, o);
        if (prevStatus && prevStatus !== o.status) {
          const meta = STATUS_META[o.status] || STATUS_META.new;
          sound.order();
          banner(meta.emoji, t('tr.status.' + o.status), t('tr.orderNo', { no: o.no }), () => A.go('tracking', { orderId: o.id }));
          if (o.status === 'delivered' && d.user && o.pointsEarned) d.user.points = (d.user.points || 0) + o.pointsEarned;
        }
        refreshTop();
        break;
      }
      case 'run:update': if (ev.run) { upsert(d.runs, ev.run); refreshTop(); } break;
      case 'courier:update': {
        const c = ev.courier; if (!c || !c.id) break;
        d.couriers = d.couriers || [];
        const ex = d.couriers.find(x => x.id === c.id);
        if (ex) Object.assign(ex, c); else d.couriers.push(c);
        if (c.x != null && A.trackCourierMoved) A.trackCourierMoved(ex || c);
        break;
      }
      case 'merchant:update': if (ev.merchant) { upsert(d.merchants, ev.merchant); refreshTop(); } break;
      case 'item:update': if (ev.item && merchantById(ev.item.merchantId)) { upsert(d.items, ev.item); refreshTop(); } break;
      case 'item:delete': if (ev.id) { d.items = d.items.filter(i => i.id !== ev.id); refreshTop(); } break;
      case 'zone:update': if (ev.zone) { upsert(d.zones, ev.zone); refreshTop(); } break;
      case 'village:update': if (ev.village) { upsert(d.villages, ev.village); refreshTop(); } break;
      case 'banners:update': if (ev.banners) { d.banners = ev.banners; refreshTop(); } break;
      case 'settings:update': if (ev.settings) { d.settings = ev.settings; refreshTop(); } break;
      case 'user:update': if (ev.user && ev.user.id === S.userId) { d.user = Object.assign({}, d.user, ev.user); refreshTop(); } break;
      case 'ticket:update': if (ev.ticket && ev.ticket.userId === S.userId) { upsert(d.tickets, ev.ticket); refreshTop(); } break;
      case 'notify': {
        const n = ev.notification; if (!n) break;
        if (n.audience === 'all' || (n.audience === 'user' && n.userId === S.userId)) {
          d.notifications = [n].concat(d.notifications || []);
          sound.order(); banner(n.type === 'promo' ? 'gift' : 'megaphone', L3(n.title), L3(n.body));
        }
        break;
      }
      case 'coupon:update': refreshData(true).then(() => refreshTop()); break;
      case 'reset': refreshData(true).then(() => { showTab('home', { silent: true }); toast(t('lg.title')); }); break;
      default: break;
    }
  }

  /* ================= Saatlik guncelleyiciler (geri sayim / gecen sure) ================= */
  setInterval(() => {
    $$('[data-cd]').forEach(el => { const left = new Date(el.dataset.cd).getTime() - Date.now(); el.textContent = left > 0 ? fmtDur(left) : (el.dataset.cdDone || ''); });
    $$('[data-elapsed]').forEach(el => { el.textContent = elapsedText(Date.now() - new Date(el.dataset.elapsed).getTime()); });
  }, 1000);
  function tickClock() { const el = $('#fakeClock'); if (el) el.textContent = Sf.pad2(new Date().getHours()) + ':' + Sf.pad2(new Date().getMinutes()); }
  setInterval(tickClock, 15000);

  /* ================= Baslatma ================= */
  async function boot() {
    loadCart();
    const fab = $('#fakeClock'); if (fab) { const d = new Date(); fab.textContent = Sf.pad2(d.getHours()) + ':' + Sf.pad2(d.getMinutes()); }
    await refreshData();
    hideSplash();
    if (!S.data) { renderFatal(); return; }
    showTab(tabName || 'home', { silent: true });
    if (!LS.get('sofra_lang', '')) openLangSheet(true);
    try {
      Sf.connectStream({ client: 'customer', id: S.userId || 'guest' }, handleEvent);
    } catch (e) { /* yok say */ }
    // Periyodik sessiz tazeleme (SSE kopmalarina karsi)
    setInterval(() => { if (document.visibilityState === 'visible') refreshData(true).then((ok) => { if (ok && !sheetOpen) { /* gorunur ekrani yumusak tazele */ } }); }, 45000);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') refreshData(true); });
    window.addEventListener('online', () => { toast(t('tab.home'), 'success'); refreshData(true); });
    window.addEventListener('offline', () => { S.offline = true; });
  }
  function hideSplash() { /* splash kapanisi yukaridaki zamanlayici ile yapilir */ }
  function renderFatal() {
    screenRoot.innerHTML = '<section class="screen active"><div class="empty" style="padding-top:120px"><div class="empty-ic">📡</div><h4>' + esc(t('toast.network')) + '</h4><p>' + esc(t('home.offline')) + '</p><button class="btn primary" onclick="location.reload()">' + esc(t('retry')) + '</button></div></section>';
  }
  function openLangSheet(required) {
    openSheet(
      '<div class="sheet-grip"></div><div class="sheet-head"><h3>' + esc(t('lang.title')) + '</h3></div><div class="sheet-body">' +
      '<p class="muted small" style="margin:0 0 12px">' + esc(t('lang.sub')) + '</p>' +
      ['tr', 'bg', 'en'].map(l => '<button class="lang-opt' + (lang() === l ? ' on' : '') + '" onclick="A.setLang(\'' + l + '\')"><span class="flag">' + (l === 'tr' ? '🇹🇷' : l === 'bg' ? '🇧🇬' : '🇬🇧') + '</span><span>' + esc(t('lang.' + l)) + '<small>' + (l === 'tr' ? 'Türkçe' : l === 'bg' ? 'Bulgaristan' : 'English') + '</small></span>' + ic('checkCircle', 22) + '</button>').join('') +
      '</div>', { locked: true });
  }
  A.openLangSheet = openLangSheet;
  A.setLang = function (l) {
    I18n.setLang(l); LS.set('sofra_lang', l); closeSheet(true); sound.tap();
    refreshData(true).then(() => {
      if (stack.length) refreshTop();
      else showTab(tabName, { silent: true });
    });
  };

  /* Ilk kullanici etkilesiminde ses motorunu ac */
  document.addEventListener('pointerdown', function unlock() { sound.unlock(); document.removeEventListener('pointerdown', unlock); }, { once: true });

  // Service worker (yalnizca guvenli baglamda: https veya localhost — telefonda LAN IP ile HTTP'de tarayici izin vermez)
  try {
    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
      window.addEventListener('load', () => { navigator.serviceWorker.register('/app/sw.js', { scope: '/app/' }).catch(() => {}); });
    }
  } catch (e) { /* yok say */ }

  // Acilis: splash animasyonu veri yuklemesini beklemeden kapanir
  setTimeout(() => { const sp = $('#splash'); if (sp) { sp.classList.add('hide'); setTimeout(() => sp.remove(), 650); } }, 1500);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => boot());
  else boot();
})();
