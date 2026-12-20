/* SOFRA Yönetim - çekirdek: durum, API, yardımcılar, giriş, kabuk (sidebar/topbar), canlı akış */
(function () {
  'use strict';
  const S = window.Sofra;
  const Adm = window.Adm = window.Adm || {};

  /* ------------------------------------------------------------------ */
  /* Temel durum                                                         */
  /* ------------------------------------------------------------------ */
  Adm.token = localStorage.getItem('sofra_admin_token') || '';
  try { Adm.user = JSON.parse(localStorage.getItem('sofra_admin_user') || 'null'); } catch (e) { Adm.user = null; }
  Adm.lang = localStorage.getItem('sofra_admin_lang') || 'tr';
  Adm.theme = localStorage.getItem('sofra_admin_theme') || 'light';
  Adm.state = null;
  Adm.view = 'dashboard';
  Adm.stream = null;
  Adm._animKey = '';
  Adm._tri = {};
  Adm.ui = {
    alerts: [], alertsRead: 0, bellOpen: false,
    selectedOrder: null, drawer: null, flash: {}
  };
  Adm.f = {
    orders: { q: '', status: '', merchantId: '', villageId: '', source: '', pay: '', date: 'today', page: 1 },
    merchants: { status: 'all' },
    items: { q: '', merchantId: '', cat: '', onlyOff: false },
    customers: { q: '', seg: '' },
    coupons: {},
    zones: { date: '' },
    content: { q: '' },
    audit: { q: '' }
  };
  Adm.busy = {};
  Adm.op = null;       // operatör formu (kalıcı yerel durum)
  Adm.charts = {};     // grafik üreticileri (charts.js doldurur)
  Adm.Views = {};      // görünümler (views.js / views2.js doldurur)
  Adm.actions = {};    // tıklama eylemleri
  Adm.forms = {};      // form gönderimleri
  Adm.changes = {};    // change olayları
  Adm.inputs = {};     // input olayları

  const $ = Adm.$ = (sel, root) => (root || document).querySelector(sel);
  const $$ = Adm.$$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
  const esc = S.esc, money = S.money, icon = S.icon;

  /* ------------------------------------------------------------------ */
  /* Dil (TR / EN / BG) - menü ve başlıklar                              */
  /* ------------------------------------------------------------------ */
  const I18N = {
    tr: {
      groups: { genel: 'Genel', katalog: 'Katalog', operasyon: 'Operasyon', sistem: 'Sistem' },
      nav: {
        dashboard: 'Pano', dispatch: 'Canlı Operasyon', orders: 'Siparişler', operator: 'Operatör Girişi',
        merchants: 'İşletmeler', items: 'Menüler ve Ürünler', couriers: 'Kuryeler', customers: 'Müşteriler',
        zones: 'Bölgeler ve Turlar', coupons: 'Kampanya ve Kuponlar', notifications: 'Bildirim Merkezi',
        finance: 'Finans', support: 'Destek Merkezi', reports: 'Raporlar ve Analiz', content: 'İçerik Yönetimi',
        settings: 'Ayarlar', audit: 'Denetim Kaydı', roles: 'Roller ve Yetkiler'
      },
      sub: {
        dashboard: 'Platformun anlık nabzı: siparişler, ciro ve uyarılar',
        dispatch: 'Canlı sipariş panosu, harita ve kurye yönlendirme',
        orders: 'Tüm siparişleri filtreleyin, inceleyin ve yönetin',
        operator: 'Telefon, WhatsApp ve Viber siparişlerini sisteme girin',
        merchants: 'İşletmeleri, çalışma durumlarını ve menülerini yönetin',
        items: 'Tüm ürünler, fiyatlar ve tükendi durumları',
        couriers: 'Kurye durumları, performans ve nakit mutabakatı',
        customers: 'Müşteri 360° görünüm, puanlar ve kuponlar',
        zones: 'Teslimat bölgeleri, köyler ve tur saatleri',
        coupons: 'Kupon oluşturun, bütçeyi ve kullanımı izleyin',
        notifications: 'Duyuru ve bildirim gönderin, geçmişi görün',
        finance: 'Gelir kırılımı, hakedişler ve nakit akışı',
        support: 'Destek biletleri ve müşteri mesajları',
        reports: 'Satış, ürün, köy ve kurye performansı',
        content: 'Bannerlar ve hizmet bekleyen köyler',
        settings: 'Özellik anahtarları, kriz modu ve ekip',
        audit: 'Kim, ne zaman, neyi değiştirdi?',
        roles: 'Rol tanımları ve yetki kapsamı'
      }
    },
    en: {
      groups: { genel: 'General', katalog: 'Catalog', operasyon: 'Operations', sistem: 'System' },
      nav: {
        dashboard: 'Dashboard', dispatch: 'Live Operations', orders: 'Orders', operator: 'Operator Entry',
        merchants: 'Businesses', items: 'Menus & Products', couriers: 'Couriers', customers: 'Customers',
        zones: 'Zones & Runs', coupons: 'Campaigns & Coupons', notifications: 'Notification Center',
        finance: 'Finance', support: 'Support Center', reports: 'Reports & Analytics', content: 'Content',
        settings: 'Settings', audit: 'Audit Log', roles: 'Roles & Permissions'
      },
      sub: {
        dashboard: 'Real-time pulse: orders, revenue and alerts', dispatch: 'Live order board, map and courier dispatch',
        orders: 'Filter, inspect and manage all orders', operator: 'Enter phone, WhatsApp and Viber orders',
        merchants: 'Manage businesses, opening status and menus', items: 'All products, prices and sold-out status',
        couriers: 'Courier status, performance and cash reconciliation', customers: 'Customer 360° view, points and coupons',
        zones: 'Delivery zones, villages and run times', coupons: 'Create coupons, track budget and usage',
        notifications: 'Send announcements and view history', finance: 'Revenue breakdown, payouts and cash flow',
        support: 'Support tickets and customer messages', reports: 'Sales, product, village and courier performance',
        content: 'Banners and villages on the waitlist', settings: 'Feature flags, crisis mode and team',
        audit: 'Who changed what and when', roles: 'Role definitions and permission scope'
      }
    },
    bg: {
      groups: { genel: 'Общи', katalog: 'Каталог', operasyon: 'Операции', sistem: 'Система' },
      nav: {
        dashboard: 'Табло', dispatch: 'На живо', orders: 'Поръчки', operator: 'Оператор',
        merchants: 'Обекти', items: 'Менюта и продукти', couriers: 'Куриери', customers: 'Клиенти',
        zones: 'Зони и турове', coupons: 'Кампании и купони', notifications: 'Известия',
        finance: 'Финанси', support: 'Поддръжка', reports: 'Отчети', content: 'Съдържание',
        settings: 'Настройки', audit: 'Одитен дневник', roles: 'Роли и права'
      },
      sub: {
        dashboard: 'Пулсът на платформата: поръчки, приходи и сигнали', dispatch: 'Дъска на живо, карта и куриери',
        orders: 'Филтриране, преглед и управление на поръчките', operator: 'Въвеждане на телефонни и WhatsApp поръчки',
        merchants: 'Управление на обектите, статуса и менютата', items: 'Всички продукти, цени и изчерпани',
        couriers: 'Статус, представяне и отчет на куриерите', customers: 'Профил 360°, точки и купони',
        zones: 'Зони за доставка, села и турове', coupons: 'Създаване на купони и следене на бюджета',
        notifications: 'Изпращане на съобщения и история', finance: 'Приходи, изплащания и паричен поток',
        support: 'Тикети и съобщения от клиенти', reports: 'Продажби, продукти, села и куриери',
        content: 'Банери и села в списъка на чакащите', settings: 'Функции, кризисен режим и екип',
        audit: 'Кой какво и кога е променил', roles: 'Роли и обхват на правата'
      }
    }
  };
  Adm.t = (id) => (I18N[Adm.lang] && I18N[Adm.lang].nav[id]) || I18N.tr.nav[id] || id;
  Adm.tsub = (id) => (I18N[Adm.lang] && I18N[Adm.lang].sub[id]) || I18N.tr.sub[id] || '';
  Adm.tg = (id) => (I18N[Adm.lang] && I18N[Adm.lang].groups[id]) || I18N.tr.groups[id] || id;

  /* ------------------------------------------------------------------ */
  /* Menü tanımı & yetki                                                 */
  /* ------------------------------------------------------------------ */
  Adm.NAV = [
    { group: 'genel', items: [
      { id: 'dashboard', icon: 'grid', perm: ['dashboard'] },
      { id: 'dispatch', icon: 'activity', perm: ['dispatch'] },
      { id: 'orders', icon: 'receipt', perm: ['orders', 'orders.view'] },
      { id: 'operator', icon: 'headphones', perm: ['operator'] }
    ] },
    { group: 'katalog', items: [
      { id: 'merchants', icon: 'store', perm: ['manage', 'merchants.view'] },
      { id: 'items', icon: 'package', perm: ['manage'] },
      { id: 'couriers', icon: 'bike', perm: ['couriers', 'manage', 'couriers.view'] },
      { id: 'customers', icon: 'users', perm: ['customers', 'customers.view'] }
    ] },
    { group: 'operasyon', items: [
      { id: 'zones', icon: 'map', perm: ['manage', 'dispatch'] },
      { id: 'coupons', icon: 'tag', perm: ['campaigns', 'campaigns.view'] },
      { id: 'notifications', icon: 'megaphone', perm: ['notifications'] },
      { id: 'finance', icon: 'wallet', perm: ['finance'] },
      { id: 'support', icon: 'message', perm: ['support'] },
      { id: 'reports', icon: 'barChart', perm: ['reports'] },
      { id: 'content', icon: 'layers', perm: ['content'] }
    ] },
    { group: 'sistem', items: [
      { id: 'settings', icon: 'settings', perm: ['settings'] },
      { id: 'audit', icon: 'fileText', perm: ['audit'] },
      { id: 'roles', icon: 'shield', perm: ['roles'] }
    ] }
  ];

  Adm.can = function (perm) {
    if (!Adm.user) return false;
    const defs = Adm.state && Adm.state.roleDefs;
    const role = (defs && defs[Adm.user.role] && defs[Adm.user.role].perms) || (Adm.user.role === 'superadmin' ? ['*'] : []);
    return role.includes('*') || role.includes(perm);
  };
  Adm.canAny = (list) => (list || []).some((p) => Adm.can(p));
  Adm.canView = function (id) {
    for (const g of Adm.NAV) for (const it of g.items) if (it.id === id) return Adm.canAny(it.perm);
    return true;
  };
  Adm.visibleNav = function () {
    return Adm.NAV.map((g) => ({ group: g.group, items: g.items.filter((it) => Adm.canAny(it.perm)) })).filter((g) => g.items.length);
  };

  /* ------------------------------------------------------------------ */
  /* Etiketler & yardımcılar                                             */
  /* ------------------------------------------------------------------ */
  Adm.STATUS = {
    new: { t: 'Yeni', c: 'st-new' }, accepted: { t: 'Onaylandı', c: 'st-accepted' }, preparing: { t: 'Hazırlanıyor', c: 'st-preparing' },
    ready: { t: 'Hazır', c: 'st-ready' }, onway: { t: 'Yolda', c: 'st-onway' }, delivered: { t: 'Teslim edildi', c: 'st-delivered' },
    cancelled: { t: 'İptal', c: 'st-cancelled' }, rejected: { t: 'Reddedildi', c: 'st-rejected' },
    planned: { t: 'Planlandı', c: 'st-planned' }, active: { t: 'Aktif', c: 'st-active' }, delayed: { t: 'Gecikti', c: 'st-delayed' }, done: { t: 'Tamamlandı', c: 'st-done' },
    open: { t: 'Açık', c: 'st-open' }, closed: { t: 'Kapalı', c: 'st-closed' },
    online: { t: 'Çevrimiçi', c: 'st-online' }, busy: { t: 'Meşgul', c: 'st-busy' }, offline: { t: 'Çevrimdışı', c: 'st-offline' },
    pending: { t: 'Onay bekliyor', c: 'st-delayed' }, suspended: { t: 'Askıda', c: 'st-rejected' },
    assign: { t: 'Kurye atandı', c: 'st-accepted' }, compensation: { t: 'Tazminat', c: 'st-delivered' }, note: { t: 'Not', c: 'st-planned' }
  };
  Adm.stChip = function (s, big) {
    const m = Adm.STATUS[s] || { t: s || '—', c: 'c-gray' };
    return '<span class="chip ' + (big ? 'big ' : '') + m.c + '"><span class="dot"></span>' + esc(m.t) + '</span>';
  };
  Adm.SOURCES = {
    app: { t: 'Uygulama', c: 'c-orange', i: 'zap' }, phone: { t: 'Telefon', c: 'c-blue', i: 'phone' },
    whatsapp: { t: 'WhatsApp', c: 'c-green', i: 'message' }, viber: { t: 'Viber', c: 'c-violet', i: 'message' }, facebook: { t: 'Facebook', c: 'c-blue', i: 'message' }
  };
  Adm.PAY = {
    cash: { t: 'Kapıda Nakit', s: 'Nakit', i: 'banknote', c: '#2B8A5C' },
    card: { t: 'Kart (Online)', s: 'Kart', i: 'creditCard', c: '#2F7FE8' },
    pos: { t: 'Kapıda Kart', s: 'POS', i: 'creditCard', c: '#7C5CFC' }
  };
  Adm.DAYS = ['', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'];
  Adm.srcChip = function (s) { const m = Adm.SOURCES[s] || { t: s || '—', c: 'c-gray', i: 'info' }; return '<span class="chip ' + m.c + '">' + icon(m.i, 12) + esc(m.t) + '</span>'; };

  Adm.merchant = (id) => (Adm.state.merchants.find((m) => m.id === id) || { id: id, name: '—', emoji: '🏪', gradient: ['#999', '#666'], commissionRate: 0 });
  Adm.village = (id) => Adm.state.villages.find((v) => v.id === id) || null;
  Adm.zone = (id) => Adm.state.zones.find((z) => z.id === id) || null;
  Adm.courier = (id) => Adm.state.couriers.find((c) => c.id === id) || null;
  Adm.userById = (id) => Adm.state.users.find((u) => u.id === id) || null;
  Adm.itemById = (id) => Adm.state.items.find((i) => i.id === id) || null;
  Adm.vName = (id) => { const v = Adm.village(id); return v ? v.name.tr : '—'; };
  Adm.zName = (id) => { const z = Adm.zone(id); return z ? z.name.tr : '—'; };
  Adm.zColor = (id) => { const z = Adm.zone(id); return z ? z.color : '#8A7F73'; };
  Adm.cName = (id) => { const c = Adm.courier(id); return c ? c.name : null; };
  Adm.digits = (p) => String(p || '').replace(/\D/g, '');
  Adm.ageMin = (iso) => iso ? Math.max(0, (Date.now() - new Date(iso).getTime()) / 60000) : 0;
  Adm.isToday = (iso) => !!iso && S.ymd(new Date(iso)) === S.ymd();
  Adm.isOpenNow = function (m) {
    if (!m || m.status !== 'active') return false;
    if (m.openOverride === false) return false;
    if (m.openOverride === true) return true;
    const d = new Date(); const t = S.pad2(d.getHours()) + ':' + S.pad2(d.getMinutes());
    const h = m.hours || { open: '00:00', close: '23:59' };
    return h.close < h.open ? (t >= h.open || t <= h.close) : (t >= h.open && t <= h.close);
  };
  Adm.etaText = (n) => n >= 60 ? Math.floor(n / 60) + ' sa ' + (n % 60 ? (n % 60) + ' dk' : '') : n + ' dk';
  Adm.initials = (name) => String(name || '?').trim().split(/\s+/).slice(0, 2).map((s) => s[0]).join('').toUpperCase();
  Adm.hueColor = (hue, l) => 'hsl(' + (hue || 22) + ' 62% ' + (l || 46) + '%)';
  Adm.orderNext = function (o) {
    const map = {
      new: [{ to: 'accepted', label: 'Kabul Et', cls: 'green', ic: 'check' }],
      accepted: [{ to: 'preparing', label: 'Hazırlanıyor', cls: 'primary', ic: 'flame' }],
      preparing: [{ to: 'ready', label: 'Hazır', cls: 'soft', ic: 'checkCircle' }],
      ready: [{ to: 'onway', label: 'Yola Çıkar', cls: 'blue-soft', ic: 'bike' }],
      onway: [{ to: 'delivered', label: 'Teslim Edildi', cls: 'green', ic: 'checkCircle' }]
    };
    return map[o.status] || [];
  };
  Adm.sw = function (attrs, checked, green) {
    return '<label class="sw' + (green ? ' green' : '') + '"><input type="checkbox" ' + (checked ? 'checked ' : '') + attrs + '><span class="sw-ui"></span></label>';
  };
  Adm.empty = function (ic, title, sub) {
    return '<div class="empty">' + icon(ic || 'info', 34) + '<strong>' + esc(title || 'Kayıt yok') + '</strong>' + (sub ? '<span>' + esc(sub) + '</span>' : '') + '</div>';
  };
  Adm.avatar = function (name, cls) { return '<span class="avatar ' + (cls || '') + '">' + esc(Adm.initials(name)) + '</span>'; };

  /**
   * Seçilen görsel dosyasını tarayıcıda küçültüp sıkıştırarak data URL'e çevirir.
   * Sunucu yalnızca data:image (<= ~1.5 MB) veya /uploads yollarını kabul eder (cleanImage).
   * Şeffaflık gerektirmeyen görseller JPEG'e, PNG/WebP'ler WebP'ye (destekleniyorsa) çevrilir.
   */
  Adm.fileToDataUrl = function (file, maxSize, quality) {
    return new Promise(function (resolve, reject) {
      if (!file) return reject(new Error('Dosya seçilmedi'));
      if (!/^image\//.test(file.type)) return reject(new Error('Lütfen bir görsel dosyası seçin (JPG, PNG, WebP).'));
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = function () {
        try {
          const max = maxSize || 600;
          const scale = Math.min(1, max / Math.max(img.width || 1, img.height || 1));
          const w = Math.max(1, Math.round((img.width || 1) * scale)), h = Math.max(1, Math.round((img.height || 1) * scale));
          const c = document.createElement('canvas'); c.width = w; c.height = h;
          const ctx = c.getContext('2d'); ctx.imageSmoothingQuality = 'high'; ctx.drawImage(img, 0, 0, w, h);
          const keepAlpha = file.type === 'image/png' || file.type === 'image/webp' || file.type === 'image/svg+xml';
          let out = '';
          if (keepAlpha) { try { out = c.toDataURL('image/webp', quality || 0.86); } catch (e) { out = ''; } }
          if (!/^data:image\/webp/.test(out)) out = keepAlpha && file.type === 'image/png' && !quality ? c.toDataURL('image/png') : c.toDataURL('image/jpeg', quality || 0.84);
          URL.revokeObjectURL(url);
          if (out.length > 1800000 && !quality) { Adm.fileToDataUrl(file, Math.round(max * 0.6), 0.68).then(resolve, reject); return; }
          resolve(out);
        } catch (e) { URL.revokeObjectURL(url); reject(new Error('Görsel işlenemedi: ' + e.message)); }
      };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('Görsel okunamadı. Başka bir dosya deneyin.')); };
      img.src = url;
    });
  };

  /* ------------------------------------------------------------------ */
  /* API                                                                 */
  /* ------------------------------------------------------------------ */
  Adm.api = async function (path, body, opts) {
    opts = opts || {};
    const headers = { 'Content-Type': 'application/json' };
    if (Adm.token && !opts.noAuth) headers['Authorization'] = 'Bearer ' + Adm.token;
    let res;
    try {
      res = await fetch(path, { method: body === undefined ? 'GET' : 'POST', headers: headers, body: body === undefined ? undefined : JSON.stringify(body) });
    } catch (e) {
      const err = new Error('Sunucuya ulaşılamadı. Bağlantınızı kontrol edin.'); err.userMsg = err.message; throw err;
    }
    if (res.status === 401 && !opts.noAuth) {
      Adm.logout(true);
      const err = new Error('Oturum süresi doldu'); err.unauthorized = true; throw err;
    }
    let data = {};
    try { data = await res.json(); } catch (e) { /* boş yanıt */ }
    return { ok: res.ok, status: res.status, data: data };
  };
  const ERR = {
    forbidden: 'Bu işlem için yetkiniz yok.', invalid_transition: 'Bu durum geçişi geçerli değil.',
    min_order: 'Sepet minimum tutarın altında.', coupon_invalid: 'Kupon bu sipariş için geçerli değil.',
    zone_closed: 'Bölge şu anda hizmet dışı.', no_run: 'Bu bölge için uygun tur bulunamadı.',
    item_unavailable: 'Ürün şu anda tükendi.', missing_option: 'Zorunlu ürün seçeneği eksik.',
    empty: 'Sepete en az bir ürün ekleyin.', address_required: 'Teslimat adresi gerekli.',
    out_of_zone: 'Bu köye/bölgeye şu anda hizmet verilmiyor.', user_blocked: 'Müşteri hesabı engellenmiş.',
    not_found: 'Kayıt bulunamadı.', bad_request: 'Eksik veya hatalı bilgi.', merchant_inactive: 'İşletme aktif değil.' };
  Adm.errMsg = function (r) {
    const d = (r && r.data) || {};
    let m = ERR[d.error] || d.error || 'İşlem tamamlanamadı';
    if (d.error === 'coupon_invalid' && d.reason) {
      const R = { not_found: 'Kupon bulunamadı', expired: 'Kuponun süresi dolmuş', min_order: 'Sepet minimum tutarın altında', zone: 'Kupon bu bölgede geçerli değil', village: 'Kupon bu köyde geçerli değil', merchant: 'Kupon bu işletmede geçerli değil', day: 'Kupon bugün geçerli değil', limit: 'Kupon kullanım limiti dolmuş', user_limit: 'Kuponu zaten kullandınız', new_only: 'Kupon yalnızca yeni müşteriler için', inactive: 'Kupon pasif' };
      m = 'Kupon: ' + (R[d.reason] || d.reason);
    }
    return m;
  };
  Adm.handleErr = function (e) {
    if (!e || e.unauthorized) return;
    console.error(e);
    S.toast(e.userMsg || e.message || 'İşlem tamamlanamadı', 'error');
  };
  /** Onaylı yazma isteği: hata olursa toast gösterir, başarılıysa data döner (aksi halde null). */
  Adm.post = async function (path, body, okMsg) {
    const r = await Adm.api(path, body || {});
    if (!r.ok) { S.toast(Adm.errMsg(r), 'error'); return null; }
    if (okMsg) S.toast(okMsg, 'success');
    return r.data || {};
  };
  Adm.mutate = function (list, item) {
    const i = list.findIndex((x) => x.id === item.id);
    if (i >= 0) list[i] = Object.assign({}, list[i], item); else list.push(item);
    return list[i];
  };

  /* ------------------------------------------------------------------ */
  /* Oturum                                                              */
  /* ------------------------------------------------------------------ */
  Adm.renderLogin = function (errMsg) {
    const root = $('#login-root');
    document.getElementById('app-root').hidden = true;
    if (Adm.stream) { Adm.stream.close(); Adm.stream = null; }
    root.hidden = false;
    root.innerHTML =
      '<div class="login-page">' +
        '<div class="login-hero">' +
          '<div class="lh-top">' + S.logo(44) + '<div><div class="lh-title">SOFRA</div><div class="lh-sub">Dulovo\'nun sofrası, kapınızda</div></div></div>' +
          '<div class="lh-mid">' +
            '<h1>Platformun <em>kontrol kulesi</em></h1>' +
            '<p>Dulovo ve çevre köylerin yemek & market sipariş operasyonunu tek ekrandan yönetin: canlı siparişler, kuryeler, turlar, kampanyalar ve finans.</p>' +
            '<div class="login-feats">' +
              '<div class="login-feat">' + icon('activity', 18) + 'Canlı sipariş & kurye takibi</div>' +
              '<div class="login-feat">' + icon('map', 18) + 'Bölge, köy ve tur yönetimi</div>' +
              '<div class="login-feat">' + icon('tag', 18) + 'Kupon ve kampanya motoru</div>' +
              '<div class="login-feat">' + icon('wallet', 18) + 'Hakediş ve finans raporları</div>' +
            '</div>' +
          '</div>' +
          '<div class="lh-foot"><span>© ' + new Date().getFullYear() + ' Sofra Delivery EOOD</span><span>admin.sofra.bg</span><span>Yalnızca yetkili personel</span></div>' +
        '</div>' +
        '<div class="login-panel"><div class="login-card">' +
          '<div class="row mb-16" style="gap:8px">' + S.logo(34) + '<b style="font-size:15px;letter-spacing:.6px">SOFRA YÖNETİM</b></div>' +
          '<h2>Tekrar hoş geldiniz</h2>' +
          '<p>Yönetici hesabınızla giriş yapın. Oturumlar güvenlik için 12 saat sonra kapanır.</p>' +
          '<form class="login-form" data-form="login" autocomplete="off">' +
            '<div id="login-err">' + (errMsg ? '<div class="login-err">' + icon('alert', 16) + esc(errMsg) + '</div>' : '') + '</div>' +
            '<div class="field"><label>E-posta</label><input class="input" name="email" type="email" placeholder="ornek@sofra.bg" required></div>' +
            '<div class="field"><label>Şifre</label><input class="input" name="password" type="password" placeholder="••••••••" required></div>' +
            '<div class="field"><label>2FA kodu (Authenticator)</label><input class="input" name="totp" inputmode="numeric" maxlength="6" placeholder="6 haneli kod"><span class="hint">Demo ortamında 2FA kodu her zaman <b>123456</b></span></div>' +
            '<button class="btn primary lg block" type="submit">' + icon('lock', 18) + 'Giriş Yap</button>' +
          '</form>' +
          '<div class="demo-accounts"><span class="label">DEMO HESAPLARI — tıklayınca doldurulur (şifre: sofra2026)</span>' +
            [['admin@sofra.bg', 'Selin Aydın', 'Süper Admin'], ['operator@sofra.bg', 'Merve Koç', 'Operatör'], ['finans@sofra.bg', 'Deniz Arslan', 'Finans'], ['pazarlama@sofra.bg', 'Burak Şen', 'Pazarlama']]
              .map((a) => '<button type="button" class="demo-acc" data-act="demo-acc" data-email="' + a[0] + '">' + Adm.avatar(a[1], 'sm') + '<span class="grow"><b>' + a[1] + '</b> <small>· ' + a[2] + '</small><br><small>' + a[0] + '</small></span>' + icon('arrowRight', 15) + '</button>').join('') +
          '</div>' +
        '</div></div>' +
      '</div>';
  };

  Adm.logout = function (silent) {
    const token = Adm.token;
    Adm.token = ''; Adm.user = null; Adm.state = null; Adm._animKey = '';
    localStorage.removeItem('sofra_admin_token'); localStorage.removeItem('sofra_admin_user');
    if (Adm.stream) { Adm.stream.close(); Adm.stream = null; }
    if (token && !silent) { fetch('/api/admin/logout', { method: 'POST', headers: { Authorization: 'Bearer ' + token } }).catch(() => {}); }
    Adm.renderLogin(silent ? 'Oturumunuz sona erdi. Lütfen tekrar giriş yapın.' : '');
  };

  Adm.enterApp = function () {
    $('#login-root').hidden = true; $('#login-root').innerHTML = '';
    document.getElementById('app-root').hidden = false;
    const hashView = (location.hash || '').replace(/^#\/?/, '').split('?')[0];
    Adm.view = Adm.Views[hashView] && Adm.canView(hashView) ? hashView : (Adm.visibleNav()[0].items[0] || { id: 'dashboard' }).id;
    Adm._animKey = '';
    Adm.render();
    Adm.connect();
  };

  Adm.loadState = async function () {
    const r = await Adm.api('/api/admin/state');
    if (!r.ok) throw Object.assign(new Error('Durum yüklenemedi'), { userMsg: Adm.errMsg(r) });
    Adm.state = r.data;
    Adm.afterState();
  };
  Adm.afterState = function () {
    if (Adm.user) {
      const u = (Adm.state.adminUsers || []).find((x) => x.id === Adm.user.id);
      if (u) { Adm.user.role = u.role; Adm.user.title = u.title; Adm.user.name = u.name; localStorage.setItem('sofra_admin_user', JSON.stringify(Adm.user)); }
    }
    if (!Adm.ui.alerts.length) {
      Adm.ui.alerts = (Adm.state.notifications || []).filter((n) => n.audience === 'admin' || n.audience === 'all' || n.type === 'alert').slice(0, 12).map((n) => ({ id: n.id, title: n.title, body: n.body, type: n.type, at: n.at, audience: n.audience }));
    }
    if (!Adm.f.zones.date) Adm.f.zones.date = S.ymd();
  };

  Adm.boot = async function () {
    // tema & dil
    document.documentElement.setAttribute('data-theme', Adm.theme);
    document.documentElement.setAttribute('lang', Adm.lang);
    if (!Adm.token || !Adm.user) return Adm.renderLogin();
    try {
      await Adm.loadState();
      Adm.enterApp();
    } catch (e) {
      if (e.unauthorized) return;
      Adm.renderLogin(e.userMsg || 'Sunucuya ulaşılamadı. Sunucunun çalıştığından emin olun.');
    }
  };

  /* ------------------------------------------------------------------ */
  /* Kabuk: sidebar & topbar                                             */
  /* ------------------------------------------------------------------ */
  Adm.renderNav = function () {
    const sb = $('#sidebar');
    const openTickets = Adm.state.tickets.filter((t) => t.status === 'open').length;
    const newOrders = Adm.state.orders.filter((o) => o.status === 'new').length;
    let html = '<div class="sb-brand">' + S.logo(40) + '<div><div class="sb-title">SOFRA</div><div class="sb-sub">Yönetim Paneli</div></div>' +
      '<div class="sb-live' + (Adm.live ? '' : ' off') + '" title="Canlı veri akışı"><span class="live-dot"></span>' + (Adm.live ? 'Canlı' : 'Bağlantı yok') + '</div></div>';
    html += '<nav class="sb-nav">';
    Adm.visibleNav().forEach((g) => {
      html += '<div class="sb-group"><div class="sb-group-label">' + esc(Adm.tg(g.group)) + '</div>';
      g.items.forEach((it) => {
        let badge = '';
        if (it.id === 'dispatch' && newOrders) badge = '<span class="sb-count hot">' + newOrders + '</span>';
        if (it.id === 'support' && openTickets) badge = '<span class="sb-count">' + openTickets + '</span>';
        html += '<button class="sb-item' + (Adm.view === it.id ? ' active' : '') + '" data-act="nav" data-view="' + it.id + '">' + icon(it.icon, 19) + '<span class="grow">' + esc(Adm.t(it.id)) + '</span>' + badge + '</button>';
      });
      html += '</div>';
    });
    html += '</nav>';
    html += '<div class="sb-foot"><div class="sb-user">' + Adm.avatar(Adm.user.name) + '<div class="grow"><div class="sb-user-name">' + esc(Adm.user.name) + '</div><div class="sb-user-role">' + esc(Adm.user.title || Adm.user.role) + '</div></div></div>' +
      '<button class="sb-logout" data-act="logout">' + icon('logout', 16) + 'Çıkış Yap</button></div>';
    sb.innerHTML = html;
  };

  Adm.renderTopbar = function () {
    const tb = $('#topbar');
    const unread = Math.max(0, Adm.ui.alerts.length - Adm.ui.alertsRead);
    const alerts = Adm.ui.alerts;
    const bellHtml = Adm.ui.bellOpen ? '<div class="bell-drop"><h4>Uyarılar & Bildirimler</h4>' +
      (alerts.length ? alerts.slice(0, 15).map((a) => {
        const t = typeof a.title === 'object' ? (a.title[Adm.lang] || a.title.tr) : a.title;
        const b = typeof a.body === 'object' ? (a.body[Adm.lang] || a.body.tr) : a.body;
        const isAlert = a.type === 'alert' || a.audience === 'admin';
        return '<div class="bell-item' + (isAlert ? ' alert' : '') + '">' + icon(isAlert ? 'alert' : 'bell', 17) + '<div class="grow"><div class="semibold" style="font-size:13.5px">' + esc(t) + '</div><div class="small muted">' + esc(b || '') + '</div><div class="tiny muted" style="margin-top:2px">' + S.timeAgo(a.at, Adm.lang) + '</div></div></div>';
      }).join('') : '<div class="bell-empty">Henüz uyarı yok. Her şey yolunda görünüyor.</div>') + '</div>' : '';
    tb.innerHTML =
      '<div class="tb-left">' +
        '<button class="tb-btn tb-menu-btn" data-act="toggle-sidebar" title="Menü">' + icon('list', 20) + '</button>' +
        '<div class="grow"><div class="tb-title">' + esc(Adm.t(Adm.view)) + '</div><div class="tb-sub">' + esc(Adm.tsub(Adm.view)) + '</div></div>' +
      '</div>' +
      '<div class="tb-right">' +
        '<div class="tb-clock" title="Sunucu saati">' + icon('clock', 15) + '<span id="tb-clock-time">' + new Date().toLocaleTimeString('tr-TR', { hour12: false }) + '</span><small id="tb-clock-date"></small></div>' +
        '<button class="tb-btn' + (Adm.live ? '' : '') + '" data-act="toggle-theme" title="Tema">' + icon(Adm.theme === 'dark' ? 'sun' : 'moon', 19) + '</button>' +
        '<select class="tb-lang" data-change="lang" title="Dil" aria-label="Dil">' + [['tr', 'TR'], ['en', 'EN'], ['bg', 'BG']].map((l) => '<option value="' + l[0] + '"' + (Adm.lang === l[0] ? ' selected' : '') + '>' + l[1] + '</option>').join('') + '</select>' +
        '<div style="position:relative"><button class="tb-btn" data-act="toggle-bell" title="Uyarılar">' + icon('bell', 19) + (unread ? '<span class="bell-badge">' + unread + '</span>' : '') + '</button>' + bellHtml + '</div>' +
        '<div class="tb-user">' + Adm.avatar(Adm.user.name) + '<div class="tb-user-text"><div class="tb-user-name">' + esc(Adm.user.name) + '</div><div class="tb-user-role">' + esc(Adm.user.title || Adm.user.role) + '</div></div></div>' +
      '</div>';
    const dEl = $('#tb-clock-date'); if (dEl) dEl.textContent = new Date().toLocaleDateString('tr-TR', { day: '2-digit', month: 'short', weekday: 'short' });
  };

  Adm.pushAlert = function (a) {
    Adm.ui.alerts = [a].concat(Adm.ui.alerts || []).slice(0, 30);
    if (Adm.state && a.full) Adm.state.notifications.unshift(a.full);
  };

  /* ------------------------------------------------------------------ */
  /* Render                              */
  /* ------------------------------------------------------------------ */
  Adm.currentView = function () {
    return (Adm.Views[Adm.view] && Adm.canView(Adm.view)) ? Adm.Views[Adm.view] : { render: () => Adm.empty('lock', 'Bu sayfaya erişim yetkiniz yok', 'Sol menüden yetkili olduğunuz bir bölüme geçin.') };
  };

  Adm.animateCounts = function (root, animate) {
    $$('[data-count]', root).forEach((el) => {
      const target = parseFloat(el.dataset.count) || 0;
      const fmt = el.dataset.fmt || 'int';
      const format = (v) => {
        if (fmt === 'money') return money(v);
        if (fmt === 'pct') return Math.round(v) + '%';
        if (fmt === 'dec1') return (Math.round(v * 10) / 10).toFixed(1).replace('.', ',');
        return Math.round(v).toLocaleString('tr-TR');
      };
      if (!animate) { el.textContent = format(target); return; }
      const dur = 700; const start = performance.now(); const from = 0;
      const step = (now) => {
        const p = Math.min(1, (now - start) / dur); const e = 1 - Math.pow(1 - p, 3);
        el.textContent = format(from + (target - from) * e);
        if (p < 1) requestAnimationFrame(step); else el.textContent = format(target);
      };
      requestAnimationFrame(step);
    });
  };

  Adm.cdText = function (dateStr, timeStr) {
    if (!dateStr || !timeStr) return '';
    const [y, m, d] = dateStr.split('-').map(Number); const [hh, mm] = timeStr.split(':').map(Number);
    const target = new Date(y, m - 1, d, hh, mm).getTime();
    const diff = target - Date.now();
    if (diff <= 0) return 'Kesim kapandı';
    const mins = Math.floor(diff / 60000); const dys = Math.floor(mins / 1440); const hrs = Math.floor((mins % 1440) / 60); const rm = mins % 60;
    if (dys > 0) return dys + 'g ' + hrs + 's';
    if (hrs > 0) return hrs + 's ' + rm + 'dk';
    return rm + ' dk';
  };
  Adm.updateCountdowns = function () {
    $$('[data-cd-date]').forEach((el) => { el.textContent = Adm.cdText(el.dataset.cdDate, el.dataset.cdTime); });
    $$('[data-ago]').forEach((el) => { el.textContent = S.timeAgo(el.dataset.ago, Adm.lang); });
  };

  Adm.canAutoRender = function () {
    if (!Adm.state) return false;
    if (Adm.ui.modal) return false;
    if (Adm.view === 'operator') return false;
    const ae = document.activeElement;
    if (ae && ae.closest && ae.closest('#view') && ['INPUT', 'TEXTAREA', 'SELECT'].includes(ae.tagName)) return false;
    return true;
  };

  Adm.render = function () {
    if (!Adm.state || !Adm.token) return;
    Adm.renderNav(); Adm.renderTopbar();
    const v = Adm.currentView();
    const viewEl = $('#view');
    const animate = Adm._animKey !== Adm.view; Adm._animKey = Adm.view;
    viewEl.innerHTML = '<div class="view-inner">' + v.render() + '</div>';
    Adm.animateCounts(viewEl, animate);
    if (v.mount) { try { v.mount(viewEl); } catch (e) { console.error('[mount]', Adm.view, e); } }
    Adm.updateCountdowns();
    Adm._pendingRender = false;
  };
  Adm.scheduleRender = function (force) {
    if (Adm._pendingRender && !force) return;
    Adm._pendingRender = true;
    clearTimeout(Adm._rt);
    Adm._rt = setTimeout(() => {
      if (force || Adm.canAutoRender()) Adm.render();
      else Adm._pendingRender = true;
    }, 160);
  };
  Adm.go = function (view, opts) {
    if (!Adm.Views[view] || !Adm.canView(view)) { S.toast('Bu bölüme erişim yetkiniz yok', 'warn'); return; }
    if (Adm.view === 'operator' && view !== 'operator') Adm.op = null; // formu sıfırla
    Adm.view = view; Adm.ui.bellOpen = false; Adm.ui.selectedOrder = opts && opts.orderId ? opts.orderId : (view === 'dispatch' ? Adm.ui.selectedOrder : Adm.ui.selectedOrder);
    Adm.closeDrawer(true); Adm.closeModal(true);
    document.body.classList.remove('sidebar-open');
    if (location.hash !== '#/' + view) { try { history.replaceState(null, '', '#/' + view); } catch (e) { /* yok say */ } }
    Adm.render();
    $('#view').scrollTop = 0; window.scrollTo(0, 0);
  };

  /* ------------------------------------------------------------------ */
  /* Modal & Drawer                                                      */
  /* ------------------------------------------------------------------ */
  Adm.openModal = function (o) {
    Adm.ui.modal = { id: o.id || 'modal' };
    $('#modal-root').innerHTML =
      '<div class="modal-backdrop" data-act="modal-bg"><div class="modal' + (o.wide ? ' wide' : '') + (o.xwide ? ' xwide' : '') + '" role="dialog" aria-modal="true">' +
        '<div class="modal-head"><div class="modal-title">' + (o.title || '') + '</div><button class="modal-x" type="button" data-act="close-modal" aria-label="Kapat">' + icon('x', 18) + '</button></div>' +
        '<div class="modal-body">' + (o.body || '') + '</div>' +
        (o.foot ? '<div class="modal-foot">' + o.foot + '</div>' : '') +
      '</div></div>';
    document.body.classList.add('no-scroll');
    if (o.onMount) { try { o.onMount($('#modal-root')); } catch (e) { console.error(e); } }
    const first = $('#modal-root input:not([type=hidden]):not([type=checkbox]), #modal-root textarea, #modal-root select');
    if (first && o.focus !== false) setTimeout(() => { try { first.focus(); } catch (e) {} }, 60);
  };
  Adm.closeModal = function (quiet) {
    if (!Adm.ui.modal) return;
    Adm.ui.modal = null; $('#modal-root').innerHTML = ''; document.body.classList.remove('no-scroll');
    if (!quiet && Adm._pendingRender && Adm.canAutoRender()) Adm.scheduleRender();
  };
  Adm.openDrawer = function (html, opts) {
    opts = opts || {};
    Adm.ui.drawer = { type: opts.type || 'generic', id: opts.id || null };
    $('#drawer-root').innerHTML = '<div class="drawer-backdrop" data-act="drawer-bg"><aside class="drawer' + (opts.wide ? ' wide' : '') + '" role="dialog">' + html + '</aside></div>';
    document.body.classList.add('no-scroll');
  };
  Adm.closeDrawer = function (quiet) {
    if (!Adm.ui.drawer) return;
    Adm.ui.drawer = null; $('#drawer-root').innerHTML = ''; document.body.classList.remove('no-scroll');
    if (!quiet && Adm._pendingRender && Adm.canAutoRender()) Adm.scheduleRender();
  };
  Adm.drawerHead = function (title, sub) {
    return '<div class="drawer-head"><div class="grow"><h3>' + title + '</h3>' + (sub ? '<div class="small muted">' + sub + '</div>' : '') + '</div><button class="drawer-x" type="button" data-act="close-drawer" aria-label="Kapat">' + icon('x', 18) + '</button></div>';
  };

  /* ------------------------------------------------------------------ */
  /* Canlı akış (SSE)                                                    */
  /* ------------------------------------------------------------------ */
  Adm.connect = function () {
    if (Adm.stream) { Adm.stream.close(); Adm.stream = null; }
    Adm.stream = S.connectStream({ client: 'admin', token: Adm.token }, Adm.onEvent);
    Adm.live = true;
    Adm._liveWatch = setInterval(() => {
      // EventSource bağlantı durumu görünür değil; son olay zamanına göre canlılık göstergesi
      const sb = $('.sb-live');
      if (sb) { sb.classList.toggle('off', !Adm.live); const t = sb.lastChild; if (t) t.textContent = Adm.live ? 'Canlı' : 'Bağlantı yok'; }
    }, 5000);
  };

  Adm.onEvent = function (ev) {
    if (!Adm.state || !ev) return;
    Adm.live = true;
    const st = Adm.state;
    switch (ev.type) {
      case 'order:new': {
        if (!ev.order) return;
        Adm.mutate(st.orders, ev.order);
        Adm.ui.flash[ev.order.id] = Date.now();
        S.sound.order();
        S.toast('Yeni sipariş: ' + ev.order.no + ' · ' + ev.order.merchantName + ' · ' + money(ev.order.total), 'info', 3600);
        Adm.scheduleRender(true);
        break;
      }
      case 'order:update': {
        if (!ev.order) return;
        Adm.mutate(st.orders, ev.order);
        if (Adm.ui.drawer && Adm.ui.drawer.type === 'order' && Adm.ui.drawer.id === ev.order.id) Adm.refreshDrawer();
        Adm.scheduleRender(Adm.view === 'dispatch' || Adm.view === 'orders');
        break;
      }
      case 'courier:update': {
        const c = ev.courier; if (!c) return;
        const cur = st.couriers.find((x) => x.id === c.id);
        if (cur) Object.assign(cur, c); else st.couriers.push(c);
        if (c.partial) {
          // haritadaki işaretçiyi DOM üzerinde yumuşakça taşı (tam yeniden çizim yok)
          const mk = document.querySelector('.mk-courier[data-id="' + c.id + '"]');
          if (mk) mk.style.transform = 'translate(' + c.x + 'px,' + c.y + 'px)';
          const dot = document.querySelector('.mini-map i[data-cid="' + c.id + '"]');
          if (dot) { dot.style.left = c.x + '%'; dot.style.top = c.y + '%'; }
          // Gerçek haritada kuryeyi yumuşakça taşı (harita yeniden çizilmeden, canlı)
          if (Adm.dispatchMap && c.x != null && c.y != null && window.SofraMap) {
            try {
              const ll = window.SofraMap.gridToLatLng(c.x, c.y);
              Adm.dispatchMap.moveMarker('c-' + c.id, ll.lat, ll.lng);
              if (Adm.drawDispatchRoutes) Adm.drawDispatchRoutes();
            } catch (e) { /* yok say */ }
          }
          break;
        }
        Adm.scheduleRender();
        break;
      }
      case 'run:update': if (ev.run) { Adm.mutate(st.runs, ev.run); Adm.scheduleRender(Adm.view === 'dispatch'); } break;
      case 'merchant:update': if (ev.merchant) { Adm.mutate(st.merchants, ev.merchant); Adm.scheduleRender(); } break;
      case 'item:update': if (ev.item) { Adm.mutate(st.items, ev.item); Adm.scheduleRender(); if (Adm.ui.drawer && Adm.ui.drawer.type === 'menu') Adm.refreshDrawer(); } break;
      case 'item:delete': if (ev.id) { st.items = st.items.filter((i) => i.id !== ev.id); Adm.scheduleRender(); if (Adm.ui.drawer && Adm.ui.drawer.type === 'menu') Adm.refreshDrawer(); } break;
      case 'zone:update': if (ev.zone) { Adm.mutate(st.zones, ev.zone); Adm.scheduleRender(); } break;
      case 'village:update': if (ev.village) { Adm.mutate(st.villages, ev.village); Adm.scheduleRender(); } break;
      case 'coupon:update': Adm.refreshCoupons(); break;
      case 'user:update': if (ev.user) { Adm.mutate(st.users, ev.user); if (Adm.ui.drawer && Adm.ui.drawer.type === 'user' && Adm.ui.drawer.id === ev.user.id) Adm.refreshDrawer(); Adm.scheduleRender(); } break;
      case 'ticket:update': {
        const t = ev.ticket; if (!t) return;
        Adm.mutate(st.tickets, t);
        if (ev.isNew) { S.sound.alert(); S.toast('Yeni destek talebi: ' + t.subject, 'warn', 3600); }
        if (Adm.ui.drawer && Adm.ui.drawer.type === 'user') Adm.refreshDrawer();
        Adm.scheduleRender(Adm.view === 'support');
        break;
      }
      case 'notify': {
        const n = ev.notification; if (!n) return;
        Adm.pushAlert({ id: n.id, title: n.title, body: n.body, type: n.type, at: n.at, audience: n.audience, full: n.audience !== 'admin' ? n : null });
        const title = typeof n.title === 'object' ? (n.title[Adm.lang] || n.title.tr) : n.title;
        if (n.audience === 'admin' || n.type === 'alert') { S.sound.alert(); S.toast(title, 'error', 5000); }
        else { S.toast(title, 'info', 3600); }
        Adm.renderTopbar();
        break;
      }
      case 'banners:update': if (ev.banners) { st.banners = ev.banners; Adm.scheduleRender(); } break;
      case 'settings:update': if (ev.settings) { st.settings = Object.assign({}, st.settings, ev.settings); Adm.scheduleRender(); } break;
      case 'waitlist:new': if (ev.entry) { st.waitlist = [ev.entry].concat(st.waitlist || []); Adm.scheduleRender(); } break;
      case 'audit:new': if (ev.entry && !st.auditLog.some((a) => a.id === ev.entry.id)) { st.auditLog.unshift(ev.entry); if (Adm.view === 'audit') Adm.scheduleRender(); } break;
      case 'cash:new': if (ev.entry) { st.cashLog = [ev.entry].concat(st.cashLog || []); Adm.scheduleRender(); } break;
      case 'handover:new': if (ev.handover) { st.handovers = [ev.handover].concat((st.handovers || []).filter((h) => h.id !== ev.handover.id)); Adm.scheduleRender(Adm.view === 'finance'); } break;
      case 'handover:update': if (ev.handover) { st.handovers = st.handovers || []; Adm.mutate(st.handovers, ev.handover); if (Adm.view === 'finance') Adm.scheduleRender(); } break;
      case 'account:tx': if (ev.tx) { st.accountTx = [ev.tx].concat(st.accountTx || []); if (Adm.view === 'finance') Adm.scheduleRender(); } break;
      case 'reset': Adm.reload(); break;
      default: break;
    }
  };

  Adm.refreshCoupons = S.debounce(async function () {
    try {
      const r = await Adm.api('/api/admin/state');
      if (r.ok && Adm.state) { Adm.state.coupons = r.data.coupons; Adm.state.merchants = r.data.merchants; Adm.scheduleRender(); }
    } catch (e) { /* yok say */ }
  }, 350);

  Adm.reload = async function () {
    try {
      await Adm.loadState();
      if (Adm.ui.drawer) Adm.refreshDrawer();
      Adm._animKey = ''; Adm.render();
    } catch (e) { Adm.handleErr(e); }
  };

  Adm.refreshDrawer = function () {
    if (!Adm.ui.drawer) return;
    const d = Adm.ui.drawer;
    let out = null;
    if (d.type === 'order') { const o = Adm.state.orders.find((x) => x.id === d.id); if (o) out = Adm.orderDrawerHtml(o); }
    else if (d.type === 'user') { const u = Adm.userById(d.id); if (u) out = Adm.userDrawerHtml(u); }
    else if (d.type === 'menu') { const m = Adm.merchant(d.id); out = Adm.menuDrawerHtml(m); }
    if (out) {
      const wide = d.type === 'menu';
      $('#drawer-root').innerHTML = '<div class="drawer-backdrop" data-act="drawer-bg"><aside class="drawer' + (wide ? ' wide' : '') + '" role="dialog">' + out + '</aside></div>';
    }
  };

  /* ------------------------------------------------------------------ */
  /* Global olay yönlendirme                                             */
  /* ------------------------------------------------------------------ */
  document.addEventListener('click', function (ev) {
    const el = ev.target.closest('[data-act]');
    if (!el) return;
    const act = el.dataset.act;
    if (act === 'modal-bg') { if (ev.target === el) Adm.closeModal(); return; }
    if (act === 'drawer-bg') { if (ev.target === el) Adm.closeDrawer(); return; }
    const fn = Adm.actions[act];
    if (!fn) return;
    if (el.tagName === 'A') ev.preventDefault();
    if (el.tagName === 'BUTTON' && el.type !== 'submit') ev.preventDefault();
    try { const r = fn(el, ev); if (r && r.catch) r.catch((e) => Adm.handleErr(e)); } catch (e) { Adm.handleErr(e); }
  });

  document.addEventListener('submit', function (ev) {
    const form = ev.target.closest('form[data-form]');
    if (!form) return;
    ev.preventDefault();
    const fn = Adm.forms[form.dataset.form];
    if (!fn) return;
    const data = {};
    const fd = new FormData(form);
    for (const [k, v] of fd.entries()) { data[k] = typeof v === 'string' ? v.trim() : v; }
    form.querySelectorAll('input[type=checkbox][data-multi]').forEach((cb) => {
      const k = cb.dataset.multi; if (!Array.isArray(data[k])) data[k] = []; if (cb.checked) data[k].push(cb.value);
    });
    const btn = form.querySelector('button[type=submit]');
    if (btn) { if (btn.disabled) return; btn.disabled = true; btn.dataset.oldHtml = btn.innerHTML; btn.innerHTML = '<span class="spinner"></span>Lütfen bekleyin…'; }
    const restore = () => { if (btn && btn.isConnected) { btn.disabled = false; if (btn.dataset.oldHtml) btn.innerHTML = btn.dataset.oldHtml; } };
    Promise.resolve().then(() => fn(data, form)).then(restore).catch((e) => { restore(); Adm.handleErr(e); });
  });

  document.addEventListener('change', function (ev) {
    const el = ev.target.closest('[data-change]');
    if (!el) return;
    const fn = Adm.changes[el.dataset.change];
    if (fn) { try { const r = fn(el, ev); if (r && r.catch) r.catch((e) => Adm.handleErr(e)); } catch (e) { Adm.handleErr(e); } }
  });

  document.addEventListener('input', function (ev) {
    const el = ev.target.closest('[data-input]');
    if (!el) return;
    const key = el.dataset.input;
    if (!Adm._inputBounce) Adm._inputBounce = {};
    if (!Adm._inputBounce[key]) Adm._inputBounce[key] = S.debounce((target) => { const fn = Adm.inputs[key]; if (fn) { try { const r = fn(target); if (r && r.catch) r.catch((e) => Adm.handleErr(e)); } catch (e) { Adm.handleErr(e); } } }, 220);
    Adm._inputBounce[key](el);
  });

  document.addEventListener('keydown', function (ev) {
    if (ev.key === 'Escape') {
      if (Adm.ui.modal) Adm.closeModal();
      else if (Adm.ui.drawer) Adm.closeDrawer();
      else if (Adm.ui.bellOpen) { Adm.ui.bellOpen = false; Adm.renderTopbar(); }
    }
  });

  /* ---------- Ortak eylemler ---------- */
  Adm.actions['nav'] = (el) => Adm.go(el.dataset.view);
  Adm.actions['logout'] = () => Adm.logout();
  Adm.actions['close-sidebar'] = () => { document.body.classList.remove('sidebar-open'); };
  Adm.actions['toggle-sidebar'] = () => {
    if (window.innerWidth <= 1120) document.body.classList.toggle('sidebar-open');
    else document.body.classList.toggle('nav-collapsed');
  };
  Adm.actions['toggle-theme'] = () => {
    Adm.theme = Adm.theme === 'dark' ? 'light' : 'dark';
    localStorage.setItem('sofra_admin_theme', Adm.theme);
    document.documentElement.setAttribute('data-theme', Adm.theme);
    Adm.renderTopbar();
    if (Adm.view === 'dispatch') Adm.scheduleRender(true);
  };
  Adm.actions['toggle-bell'] = () => {
    Adm.ui.bellOpen = !Adm.ui.bellOpen;
    if (Adm.ui.bellOpen) Adm.ui.alertsRead = Adm.ui.alerts.length;
    Adm.renderTopbar();
  };
  Adm.actions['close-modal'] = () => Adm.closeModal();
  Adm.actions['close-drawer'] = () => Adm.closeDrawer();
  Adm.actions['demo-acc'] = (el) => {
    const f = document.querySelector('form[data-form="login"]'); if (!f) return;
    f.email.value = el.dataset.email; f.password.value = 'sofra2026'; f.totp.value = '123456';
    f.querySelector('button[type=submit]').focus();
    S.sound.tap();
  };
  Adm.actions['copy'] = async (el) => {
    try { await navigator.clipboard.writeText(el.dataset.copy || ''); S.toast('Kopyalandı: ' + el.dataset.copy, 'success', 1600); } catch (e) { S.toast('Kopyalanamadı', 'warn'); }
  };
  Adm.changes['lang'] = (el) => {
    Adm.lang = el.value; localStorage.setItem('sofra_admin_lang', Adm.lang);
    document.documentElement.setAttribute('lang', Adm.lang);
    Adm.render();
  };

  Adm.forms['login'] = async function (d, form) {
    const errBox = $('#login-err', form);
    const r = await Adm.api('/api/admin/login', { email: d.email, password: d.password, totp: d.totp || '' }, { noAuth: true });
    if (!r.ok) {
      const msg = r.data.error === 'invalid_totp' ? '2FA kodu hatalı. Demo kodu: 123456' : 'E-posta veya şifre hatalı.';
      if (errBox) errBox.innerHTML = '<div class="login-err">' + icon('alert', 16) + msg + '</div>';
      S.sound.alert();
      return;
    }
    Adm.token = r.data.token; Adm.user = r.data.user;
    localStorage.setItem('sofra_admin_token', Adm.token); localStorage.setItem('sofra_admin_user', JSON.stringify(Adm.user));
    S.sound.success();
    try {
      await Adm.loadState();
      Adm.enterApp();
      S.toast('Hoş geldiniz, ' + Adm.user.name, 'success');
    } catch (e) {
      if (!e.unauthorized) Adm.renderLogin(e.userMsg || 'Durum yüklenemedi');
    }
  };

  /* ---------- Saat & geri sayım döngüsü ---------- */
  setInterval(() => {
    const c = document.getElementById('tb-clock-time');
    if (c) c.textContent = new Date().toLocaleTimeString('tr-TR', { hour12: false });
  }, 1000);
  Adm._tick = 0;
  setInterval(() => {
    if (!Adm.state || !Adm.token) return;
    Adm._tick++;
    Adm.updateCountdowns();
    if (Adm._tick % 4 === 0 && Adm.canAutoRender() && ['dashboard', 'dispatch', 'zones', 'couriers'].includes(Adm.view)) Adm.render();
  }, 15000);

  window.addEventListener('hashchange', () => {
    if (!Adm.state) return;
    const v = (location.hash || '').replace(/^#\/?/, '').split('?')[0];
    if (Adm.Views[v] && v !== Adm.view && Adm.canView(v)) Adm.go(v);
  });

  document.addEventListener('DOMContentLoaded', () => { Adm.boot(); });
})();
