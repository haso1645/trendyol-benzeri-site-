/* SOFRA İşletme (Partner) Paneli - çekirdek: oturum, API, kabuk, modal, canlı akış, sayaçlar */
(function () {
  'use strict';
  const S = window.Sofra;
  const { icon, logo, money, esc, el, fmtTime, fmtDate, fmtDateTime, timeAgo, toast, sound, debounce } = S;

  const LS_TOKEN = 'sofra_partner_token';
  const LS_THEME = 'sofra_partner_theme';
  const LS_SOUND = 'sofra_partner_sound';

  // charts.js önce yüklenip P.charts'ı tanımlar; aynı nesneyi koruyarak devam et
  const P = window.P = Object.assign(window.P || {}, {
    token: localStorage.getItem(LS_TOKEN) || '',
    merchantId: '',
    state: null,
    view: 'orders',
    views: {},
    modal: null,
    deferred: false,
    soundOn: localStorage.getItem(LS_SOUND) !== '0',
    bell: [],
    unreadBell: 0,
    flash: new Set(),
    bellOpen: false,
    sse: null,
    closeSSE: null,
    refreshTimer: null,
    remindCount: 0,
    _renderQueued: false,
    _ringTimer: null
  });

  P.icon = icon; P.money = money; P.esc = esc; P.el = el;

  /* ------------------------------------------------------------------ */
  /* API                                                                 */
  /* ------------------------------------------------------------------ */
  P.api = async function (path, opts) {
    opts = opts || {};
    const headers = Object.assign({ 'Content-Type': 'application/json' }, opts.headers || {});
    if (P.token) headers.Authorization = 'Bearer ' + P.token;
    let res;
    try {
      res = await fetch(path, { method: opts.method || 'GET', headers, body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined });
    } catch (e) {
      throw Object.assign(new Error('Ağ bağlantısı kurulamadı. İnternetinizi kontrol edip tekrar deneyin.'), { code: 'network' });
    }
    let data = null;
    try { data = await res.json(); } catch (e) { /* boş gövde */ }
    if (res.status === 401 && path !== '/api/partner/login') {
      P.logout(true);
      throw Object.assign(new Error('Oturumunuz sona erdi. Lütfen tekrar giriş yapın.'), { code: 'unauthorized' });
    }
    if (!res.ok) {
      const code = (data && data.error) || ('http_' + res.status);
      const msg = P.errorMessage(code, data);
      throw Object.assign(new Error(msg), { code, data, status: res.status });
    }
    return data;
  };
  P.post = function (path, body) { return P.api(path, { method: 'POST', body: body || {} }); };

  P.errorMessage = function (code, data) {
    const map = {
      wrong_password: 'Şifre hatalı. Lütfen tekrar deneyin.',
      not_found: 'Kayıt bulunamadı.',
      suspended: 'İşletme hesabı geçici olarak askıya alınmış. Destek ile iletişime geçin.',
      invalid_transition: 'Bu işlem şu anki sipariş durumunda yapılamaz.',
      invalid_status: 'Bu teslimat zaten işlenmiş.',
      signature_required: 'Lütfen imza alanına imzanızı çizin.',
      signer_required: 'İmzalayan kişinin adını girin.',
      bad_request: 'Eksik veya hatalı bilgi gönderildi.',
      code_exists: 'Bu kupon kodu zaten kullanılıyor. Farklı bir kod deneyin.',
      unauthorized: 'Oturumunuz sona erdi. Lütfen tekrar giriş yapın.',
      forbidden: 'Bu işlem için yetkiniz yok.',
      no_eligible_orders: 'Uygun sipariş bulunamadı.'
    };
    return map[code] || 'Bir şeyler ters gitti (' + code + '). Lütfen tekrar deneyin.';
  };

  /* ------------------------------------------------------------------ */
  /* Tarih / biçim yardımcıları                                          */
  /* ------------------------------------------------------------------ */
  P.village = function (id) { return P.state && (P.state.villages || []).find(v => v.id === id); };
  P.villageName = function (id) { const v = P.village(id); return v ? v.name.tr : '—'; };
  P.zoneName = function (id) { const z = P.state && (P.state.zones || []).find(x => x.id === id); return z ? z.name.tr : ''; };
  P.isOpenNow = function (m) {
    if (!m) return false;
    if (m.status !== 'active') return false;
    if (m.openOverride === true) return true;
    if (m.openOverride === false) return false;
    const now = new Date(); const t = S.pad2(now.getHours()) + ':' + S.pad2(now.getMinutes());
    const open = (m.hours && m.hours.open) || '00:00', close = (m.hours && m.hours.close) || '23:59';
    return close < open ? (t >= open || t <= close) : (t >= open && t <= close);
  };

  const STATUS = {
    new: ['Yeni', 'amber'], accepted: ['Onaylandı', 'blue'], preparing: ['Hazırlanıyor', 'violet'], ready: ['Hazır', 'green'],
    onway: ['Yolda', 'teal'], delivered: ['Teslim edildi', 'green'], cancelled: ['İptal edildi', 'red'], rejected: ['Reddedildi', 'red']
  };
  P.statusLabel = function (st) { return (STATUS[st] || [st, 'gray'])[0]; };
  P.statusColor = function (st) { return (STATUS[st] || [st, 'gray'])[1]; };
  P.statusChip = function (st) {
    return '<span class="chip ' + P.statusColor(st) + '"><span class="dot"></span>' + esc(P.statusLabel(st)) + '</span>';
  };
  const SOURCES = { app: ['Uygulama', 'brand'], phone: ['Telefon', 'blue'], whatsapp: ['WhatsApp', 'green'], viber: ['Viber', 'violet'], facebook: ['Facebook', 'blue'] };
  P.sourceLabel = function (s) { return (SOURCES[s] || [s || 'Uygulama', 'gray'])[0]; };
  P.sourceChip = function (s) {
    const x = SOURCES[s] || [s || 'Uygulama', 'gray'];
    return '<span class="chip ' + x[1] + '">' + icon(s === 'phone' ? 'phone' : 'message', 12) + esc(x[0]) + '</span>';
  };
  P.payChip = function (o) {
    if (o.paymentMethod === 'cash') return '<span class="chip amber big">' + icon('banknote', 14) + 'Kapıda Nakit ' + money(o.total) + (o.changeFor ? ' · ' + esc(o.changeFor) + ' € verecek' : '') + '</span>';
    if (o.paymentMethod === 'pos') return '<span class="chip blue big">' + icon('creditCard', 14) + 'Kapıda Kart ' + money(o.total) + '</span>';
    return '<span class="chip green big">' + icon('creditCard', 14) + 'Kartla ödendi (online) · ' + money(o.total) + '</span>';
  };

  P.elapsedText = function (iso) {
    const ms = Date.now() - new Date(iso).getTime();
    if (ms < 0) return 'az önce';
    const m = Math.floor(ms / 60000);
    if (m < 1) return 'az önce';
    if (m < 60) return m + ' dk';
    const h = Math.floor(m / 60);
    if (h < 24) return h + ' sa ' + (m % 60) + ' dk';
    return Math.floor(h / 24) + ' gün';
  };
  P.countdownText = function (iso) {
    let s = Math.floor((new Date(iso).getTime() - Date.now()) / 1000);
    if (s <= 0) return 'Süresi doldu';
    const d = Math.floor(s / 86400); s -= d * 86400;
    const h = Math.floor(s / 3600); s -= h * 3600;
    const m = Math.floor(s / 60);
    if (d > 0) return d + 'g ' + h + 'sa';
    if (h > 0) return h + 'sa ' + m + 'dk';
    return m + 'dk ' + (s % 60) + 'sn';
  };
  P.today0 = function () { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
  P.itemsSummary = function (o, max) {
    const its = (o.items || []).map(i => i.qty + '× ' + i.name);
    return its.slice(0, max || 3).join(', ') + (its.length > (max || 3) ? ' +' + (its.length - (max || 3)) : '');
  };

  /* ------------------------------------------------------------------ */
  /* Tema                                                                */
  /* ------------------------------------------------------------------ */
  P.setTheme = function (t) {
    document.documentElement.setAttribute('data-theme', t);
    try { localStorage.setItem(LS_THEME, t); } catch (e) {}
    const meta = document.querySelector('meta[name="theme-color"]'); if (meta) meta.setAttribute('content', t === 'dark' ? '#14110F' : '#14201B');
  };
  P.toggleTheme = function () { P.setTheme(document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark'); renderTopbar(); };

  /* ------------------------------------------------------------------ */
  /* Toast / ses / bildirim                                              */
  /* ------------------------------------------------------------------ */
  P.setSound = function (on) {
    P.soundOn = !!on;
    try { localStorage.setItem(LS_SOUND, on ? '1' : '0'); } catch (e) {}
    if (on) { sound.unlock(); sound.pop(); }
  };
  P.alertSound = function (kind) {
    if (!P.soundOn) return;
    try { (sound[kind] || sound.order)(); } catch (e) {}
  };
  P.pushBell = function (title, text, kind) {
    P.bell.unshift({ title, text, kind: kind || 'info', at: new Date().toISOString() });
    if (P.bell.length > 30) P.bell.length = 30;
    P.unreadBell += 1;
    P.renderBell();
    const badge = document.getElementById('bellBadge');
    if (badge) { badge.hidden = false; badge.textContent = P.unreadBell > 9 ? '9+' : String(P.unreadBell); badge.classList.remove('bump'); void badge.offsetWidth; badge.classList.add('bump'); }
  };
  P.browserNotify = function (title, body) {
    try {
      if ('Notification' in window && Notification.permission === 'granted') {
        const n = new Notification(title, { body, icon: '/shared/icons/icon-192.png', tag: 'sofra-partner-' + Date.now() });
        n.onclick = () => { try { window.focus(); n.close(); } catch (e) {} };
      }
    } catch (e) { /* yok say */ }
  };
  P.askNotify = function () {
    try { if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission(); } catch (e) {}
  };
  P.renderBell = function () {
    const drop = document.getElementById('bellDrop');
    if (!drop) return;
    if (!P.bellOpen) { drop.innerHTML = ''; return; }
    const items = P.bell.length
      ? P.bell.map(b => '<div class="bell-item ' + (b.kind === 'order' ? '' : b.kind) + '">' + icon(b.kind === 'order' ? 'receipt' : b.kind === 'handover' ? 'banknote' : b.kind === 'alert' ? 'alert' : 'info', 18) + '<div class="grow"><div class="bell-t">' + esc(b.title) + '</div><div class="bell-x">' + esc(b.text || '') + '</div><div class="bell-at">' + esc(timeAgo(b.at)) + '</div></div></div>').join('')
      : '<div class="bell-empty">' + icon('bell', 26) + '<div>Henüz bildirim yok</div></div>';
    drop.innerHTML = '<div class="bell-drop"><h4>Bildirimler</h4>' + items + '</div>';
  };

  /* ------------------------------------------------------------------ */
  /* Yeni sipariş zili (ekranın üstünde kalıcı şerit)                    */
  /* ------------------------------------------------------------------ */
  P.removeRing = function () {
    clearTimeout(P._ringTimer);
    const root = document.getElementById('ring-root'); if (root) root.innerHTML = '';
  };
  P.showRing = function (order) {
    const root = document.getElementById('ring-root'); if (!root) return;
    root.innerHTML = '';
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'ring-banner'; b.dataset.p = 'ring-go'; b.dataset.id = order.id;
    b.innerHTML = '<span class="ring-ico">' + icon('bell', 20) + '</span>' +
      '<span class="ring-txt"><b>Yeni sipariş! ' + esc(order.no) + '</b><small>' + esc(order.userName) + ' · ' + money(order.total) + ' · ' + esc(P.villageName(order.villageId)) + '</small></span>' +
      '<span class="ring-btn">Görüntüle ' + icon('arrowRight', 16) + '</span>';
    root.appendChild(b);
    clearTimeout(P._ringTimer);
    P._ringTimer = setTimeout(() => { b.classList.add('out'); setTimeout(() => { if (b.parentNode === root) root.innerHTML = ''; }, 340); }, 12000);
  };
  P.pendingNewOrders = function () {
    if (!P.state) return [];
    const fresh = Date.now() - 10 * 60000;
    return (P.state.orders || []).filter(o => o.status === 'new' && new Date(o.createdAt).getTime() > fresh);
  };
  P.remindNew = function () {
    const pend = P.pendingNewOrders();
    if (!pend.length) { P.remindCount = 0; return; }
    if (P.soundOn && P.remindCount < 30) { P.remindCount += 1; try { sound.alert(); } catch (e) {} }
    const bellBtn = document.querySelector('[data-p="bell"]');
    if (bellBtn) { bellBtn.classList.remove('ringing'); void bellBtn.offsetWidth; bellBtn.classList.add('ringing'); }
  };

  /* ------------------------------------------------------------------ */
  /* Sayaç animasyonu                                                    */
  /* ------------------------------------------------------------------ */
  P.startCounters = function (root) {
    (root || document).querySelectorAll('[data-count]').forEach((n) => {
      const target = parseFloat(n.getAttribute('data-count')) || 0;
      const fmt = n.getAttribute('data-fmt') || 'int';
      const dec = fmt === 'money' || fmt === 'float' ? 2 : 0;
      const t0 = performance.now(), dur = 650;
      function step(t) {
        const k = Math.min(1, (t - t0) / dur);
        const e = 1 - Math.pow(1 - k, 3);
        const v = target * e;
        n.textContent = fmt === 'money' ? money(v) : v.toLocaleString('tr-TR', { minimumFractionDigits: dec, maximumFractionDigits: dec });
        if (k < 1) requestAnimationFrame(step);
      }
      requestAnimationFrame(step);
    });
  };
  /** HTML içinde sayaç üretir */
  P.count = function (value, fmt) {
    return '<span data-count="' + (Number(value) || 0) + '" data-fmt="' + (fmt || 'int') + '">' + (fmt === 'money' ? money(value) : String(Math.round(Number(value) || 0))) + '</span>';
  };

  /* ------------------------------------------------------------------ */
  /* Modal sistemi                                                       */
  /* ------------------------------------------------------------------ */
  P.openModal = function (cfg) {
    const root = document.getElementById('modal-root');
    root.innerHTML = '<div class="modal-backdrop" data-p="modal-backdrop">' +
      '<div class="modal ' + (cfg.size || '') + '" role="dialog" aria-modal="true">' +
        '<div class="modal-head">' + (cfg.icon ? '<div class="modal-ico">' + cfg.icon + '</div>' : '') +
          '<div class="grow"><div class="modal-title">' + cfg.title + '</div>' + (cfg.sub ? '<div class="modal-sub">' + cfg.sub + '</div>' : '') + '</div>' +
          (cfg.dismissible === false ? '' : '<button class="modal-x" type="button" data-p="modal-close" aria-label="Kapat">' + icon('x', 18) + '</button>') +
        '</div>' +
        '<div class="modal-body">' + (cfg.body || '') + '</div>' +
        (cfg.foot ? '<div class="modal-foot">' + cfg.foot + '</div>' : '') +
      '</div></div>';
    document.body.classList.add('no-scroll');
    const el = root.querySelector('.modal');
    P.modal = { cfg, el, root };
    requestAnimationFrame(() => { if (el) el.classList.add('in'); });
    if (cfg.onMount) { try { cfg.onMount(el, P.modal); } catch (e) { console.error(e); } }
    return P.modal;
  };
  P.closeModal = function (skipCb) {
    if (!P.modal) return;
    const m = P.modal; P.modal = null; P.bellOpen = false;
    document.body.classList.remove('no-scroll');
    m.root.innerHTML = '';
    if (!skipCb && m.cfg.onClose) { try { m.cfg.onClose(); } catch (e) {} }
    if (P.deferred) { P.deferred = false; P.renderView(true); }
  };
  P.confirmModal = function (cfg) {
    const danger = !!cfg.danger;
    P.openModal({
      title: cfg.title || 'Emin misiniz?', icon: icon(danger ? 'alert' : 'info', 20),
      body: '<div class="confirm-text">' + (cfg.text || '') + '</div>',
      foot: '<button class="btn" type="button" data-p="modal-close">Vazgeç</button><button class="btn ' + (danger ? 'danger' : 'primary') + '" type="button" id="mConfirmOk">' + esc(cfg.okLabel || 'Onayla') + '</button>',
      onMount: (el) => {
        el.querySelector('#mConfirmOk').addEventListener('click', async () => {
          const btn = el.querySelector('#mConfirmOk');
          S.setBusy(btn, true, 'İşleniyor…');
          try { await cfg.onOk(); P.closeModal(); } catch (e) { S.setBusy(btn, false); toast(e.message || 'İşlem başarısız', 'error'); }
        });
      }
    });
  };

  /* ------------------------------------------------------------------ */
  /* Giriş ekranı                                                        */
  /* ------------------------------------------------------------------ */
  const DEMOS = [
    { name: 'Fırın Zlaten Klas', phone: '+359864210105', emoji: '🥖', note: 'İmza bekleyen nakit teslimi var' },
    { name: 'Dulovo Kebap & Pide', phone: '+359864210101', emoji: '🥙', note: 'İmzalanmış teslim örneği' },
    { name: 'Bella Pizza', phone: '+359864210103', emoji: '🍕', note: 'Aktif kampanya ve siparişler' }
  ];

  P.renderLogin = function () {
    const app = document.getElementById('app-root'); if (app) app.hidden = true;
    const root = document.getElementById('login-root');
    root.hidden = false;
    root.innerHTML =
      '<div class="login-page">' +
        '<section class="login-hero">' +
          '<div class="hero-top">' +
            '<div class="hero-brand">' + logo(46) + '<div><div class="hero-brand-name">SOFRA</div><div class="hero-brand-sub">İşletme Paneli</div></div></div>' +
            '<div class="hero-badge">' + icon('shieldCheck', 15) + 'Güvenli işletme girişi</div>' +
          '</div>' +
          '<div class="hero-mid">' +
            '<h1>Sofranın mutfağı<br><em>sizin elinizde.</em></h1>' +
            '<p>Siparişleri canlı alın, menünüzü dakikalar içinde güncelleyin, nakit teslimlerinizi dijital imzayla onaylayın.</p>' +
            '<div class="login-feats">' +
              '<div class="login-feat">' + icon('bell', 19) + 'Canlı sipariş ekranı & sipariş zili</div>' +
              '<div class="login-feat">' + icon('store', 19) + 'Menü, fiyat ve stok yönetimi</div>' +
              '<div class="login-feat">' + icon('eye', 19) + 'Ürün fotoğrafı, logo ve kapak yükleme</div>' +
              '<div class="login-feat">' + icon('banknote', 19) + 'Nakit teslimi & dijital imza</div>' +
              '<div class="login-feat">' + icon('tag', 19) + 'Kampanya ve kupon oluşturma</div>' +
              '<div class="login-feat">' + icon('barChart', 19) + 'Günlük ciro ve raporlar</div>' +
            '</div>' +
          '</div>' +
          '<div class="hero-foot">' + logo(26) + '<span>Dulovo’nun sofrası, kapınızda. <b>·</b> Sofra Delivery EOOD</span></div>' +
        '</section>' +
        '<section class="login-panel">' +
          '<div class="login-card">' +
            '<div class="login-mobile-brand">' + logo(40) + '<div><b>SOFRA</b><span>İşletme Paneli</span></div></div>' +
            '<h2>İşletmenize giriş yapın</h2>' +
            '<p>Kayıtlı telefon numaranız ve şifrenizle panele girin.</p>' +
            '<form class="login-form" id="loginForm" novalidate>' +
              '<div class="field"><label for="lgPhone">Telefon numarası</label><div class="input-ico">' + icon('phone', 17) + '<input class="input lg" id="lgPhone" name="phone" type="tel" inputmode="tel" autocomplete="username" placeholder="+359 86 421 105" required></div></div>' +
              '<div class="field"><label for="lgPass">Şifre</label><div class="input-ico">' + icon('lock', 17) + '<input class="input lg" id="lgPass" name="password" type="password" autocomplete="current-password" placeholder="••••••••" required><button type="button" class="pw-eye" id="lgEye" aria-label="Şifreyi göster">' + icon('eye', 17) + '</button></div></div>' +
              '<div class="login-err" id="lgErr" hidden></div>' +
              '<button class="btn primary lg block" id="lgSubmit" type="submit">' + icon('logout', 18) + 'Panele Giriş Yap</button>' +
            '</form>' +
            '<div class="login-demo">' +
              '<div class="login-demo-title"><span>Demo işletmeleri</span></div>' +
              DEMOS.map((d, i) => '<button type="button" class="demo-chip" data-p="demo-login" data-i="' + i + '"><span class="demo-emoji">' + d.emoji + '</span><span class="grow"><b>' + esc(d.name) + '</b><small>' + esc(d.phone) + ' · ' + esc(d.note) + '</small></span><span class="demo-go">' + icon('arrowRight', 16) + '</span></button>').join('') +
              '<div class="login-hint">' + icon('info', 14) + ' Demo şifresi: <code>sofra123</code> — Demo işletmeye tıklayarak hızlı giriş yapabilirsiniz.</div>' +
            '</div>' +
            '<div class="login-foot">Yardım için: <b>+359 86 421 000</b> · Hafta içi 09:00–22:00</div>' +
          '</div>' +
        '</section>' +
      '</div>';

    const form = root.querySelector('#loginForm');
    const err = root.querySelector('#lgErr');
    const showErr = (m) => { err.hidden = false; err.innerHTML = icon('alert', 16) + '<span>' + esc(m) + '</span>'; err.classList.remove('shake'); void err.offsetWidth; err.classList.add('shake'); };
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      err.hidden = true;
      const phone = form.phone.value.trim(), password = form.password.value;
      if (!phone || !password) return showErr('Telefon numarası ve şifrenizi girin.');
      const btn = root.querySelector('#lgSubmit');
      S.setBusy(btn, true, 'Giriş yapılıyor…');
      try { await P.login(phone, password); }
      catch (er) { S.setBusy(btn, false); showErr(er.message || 'Giriş yapılamadı.'); }
    });
    root.querySelector('#lgEye').addEventListener('click', () => { const p = form.password; p.type = p.type === 'password' ? 'text' : 'password'; });
    root.addEventListener('click', (e) => {
      const b = e.target.closest('[data-p="demo-login"]'); if (!b) return;
      const d = DEMOS[Number(b.dataset.i)];
      form.phone.value = d.phone; form.password.value = 'sofra123'; err.hidden = true;
      form.requestSubmit();
    });
  };

  P.login = async function (phone, password) {
    const res = await P.post('/api/partner/login', { phone, password });
    P.token = res.token;
    try { localStorage.setItem(LS_TOKEN, res.token); } catch (e) {}
    P.enterApp(res.state);
  };

  P.logout = async function (silent) {
    if (!silent && P.token) { try { await P.post('/api/partner/logout', {}); } catch (e) {} }
    if (P.closeSSE) { try { P.closeSSE(); } catch (e) {} P.closeSSE = null; }
    try { localStorage.removeItem(LS_TOKEN); } catch (e) {}
    P.token = ''; P.state = null; P.merchantId = ''; P.modal = null; P.bell = []; P.unreadBell = 0; P.bellOpen = false;
    for (const k in P.views) { if (P.views[k] && typeof P.views[k].onLogout === 'function') { try { P.views[k].onLogout(); } catch (e) {} } }
    // Bir sonraki girişte her zaman canlı sipariş ekranından başla
    try { history.replaceState(null, '', location.pathname); } catch (e) {}
    document.body.classList.remove('no-scroll');
    const mr = document.getElementById('modal-root'); if (mr) mr.innerHTML = '';
    P.removeRing();
    P.renderLogin();
  };

  /* ------------------------------------------------------------------ */
  /* Uygulama kabuğu                                                     */
  /* ------------------------------------------------------------------ */
  P.enterApp = function (state) {
    P.state = state;
    P.merchantId = state.merchant.id;
    const lg = document.getElementById('login-root'); if (lg) { lg.hidden = true; lg.innerHTML = ''; }
    const app = document.getElementById('app-root'); app.hidden = false;
    P.flash = new Set();
    document.body.classList.remove('nav-collapsed');
    renderSidebar(); renderTopbar(); renderFooter();
    P.connectSSE();
    const startView = (location.hash || '').replace('#', '');
    P.nav(P.views[startView] ? startView : 'orders', true);
    P.askNotify();
    if (!P._timersStarted) { P._timersStarted = true; setInterval(P.tick, 1000); setInterval(() => { if (P.state && !document.hidden) P.refreshState(); }, 60000); }
    P.tick();
  };

  P.refreshState = async function () {
    if (!P.token) return;
    try {
      const st = await P.api('/api/partner/state');
      P.state = st; P.merchantId = st.merchant.id;
      P.scheduleRender();
    } catch (e) { /* sessiz */ }
  };

  P.scheduleRender = function () {
    if (P._renderQueued) return;
    P._renderQueued = true;
    setTimeout(() => { P._renderQueued = false; updateShell(); P.renderView(true); }, 60);
  };

  function merchantTile(m, cls) {
    if (m.logo) return '<span class="mtile ' + (cls || '') + '"><img src="' + esc(m.logo) + '" alt=""></span>';
    return '<span class="mtile ' + (cls || '') + '" style="background:linear-gradient(135deg,' + ((m.gradient || ['#F97316', '#D9480C'])[0]) + ',' + ((m.gradient || ['#F97316', '#D9480C'])[1]) + ')">' + esc(m.emoji || '🍽️') + '</span>';
  }
  P.merchantTile = merchantTile;

  const NAV = [
    { group: 'Operasyon' },
    { id: 'orders', label: 'Siparişler', ic: 'receipt' },
    { id: 'menu', label: 'Menü Yönetimi', ic: 'store' },
    { id: 'campaigns', label: 'Kampanyalar', ic: 'tag' },
    { group: 'İşletme' },
    { id: 'profile', label: 'İşletme Profili', ic: 'settings' },
    { id: 'handovers', label: 'Teslimatlar & Nakit', ic: 'banknote' },
    { id: 'reviews', label: 'Değerlendirmeler', ic: 'star' },
    { id: 'reports', label: 'Raporlar', ic: 'barChart' }
  ];

  function renderSidebar() {
    const sb = document.getElementById('sidebar'); if (!sb || !P.state) return;
    const m = P.state.merchant;
    const open = P.isOpenNow(m);
    const newCount = (P.state.orders || []).filter(o => o.status === 'new').length;
    const prepCount = (P.state.orders || []).filter(o => ['accepted', 'preparing'].includes(o.status)).length;
    const offered = (P.state.handovers || []).filter(h => h.status === 'offered').length;
    const nav = NAV.map(n => {
      if (n.group) return '<div class="sb-group-label">' + n.group + '</div>';
      let badge = '';
      if (n.id === 'orders') badge = newCount ? '<span class="sb-count hot">' + newCount + '</span>' : (prepCount ? '<span class="sb-count">' + prepCount + '</span>' : '');
      if (n.id === 'handovers' && offered) badge = '<span class="sb-count hot">' + offered + ' imza</span>';
      return '<button type="button" class="sb-item' + (P.view === n.id ? ' active' : '') + '" data-p="nav" data-view="' + n.id + '">' + icon(n.ic, 19) + '<span>' + n.label + '</span>' + badge + '</button>';
    }).join('');
    sb.innerHTML =
      '<div class="sb-brand">' + logo(36) + '<div class="grow"><div class="sb-title">SOFRA</div><div class="sb-sub">İşletme Paneli</div></div></div>' +
      '<div class="sb-merchant">' +
        merchantTile(m, 'lg') +
        '<div class="grow" style="min-width:0"><div class="sb-m-name ellipsis">' + esc(m.name) + '</div><div class="sb-m-owner ellipsis">' + esc(m.owner || '') + '</div></div>' +
        '<span class="sb-status ' + (open ? 'on' : 'off') + '"><span class="dot"></span>' + (open ? 'Açık' : 'Kapalı') + '</span>' +
      '</div>' +
      '<nav class="sb-nav">' + nav + '</nav>' +
      '<div class="sb-foot"><div class="sb-help">' + icon('headphones', 15) + '<span>Destek: ' + esc((P.state.settings && P.state.settings.supportPhone) || '+359 86 421 000') + '</span></div></div>';
  }

  function renderTopbar() {
    const tb = document.getElementById('topbar'); if (!tb || !P.state) return;
    const m = P.state.merchant;
    const v = P.views[P.view];
    const dark = document.documentElement.getAttribute('data-theme') === 'dark';
    tb.innerHTML =
      '<button type="button" class="tb-btn tb-menu-btn" data-p="open-sidebar" aria-label="Menü">' + icon('list', 20) + '</button>' +
      '<div class="tb-left"><div style="min-width:0"><div class="tb-title">' + esc(v ? v.title : '') + '</div><div class="tb-sub">' + esc(v ? v.sub : '') + '</div></div></div>' +
      '<div class="tb-right">' +
        '<div class="tb-clock" title="Yerel saat">' + icon('clock', 15) + '<span id="tbClock">' + fmtTime(new Date().toISOString()) + '</span></div>' +
        '<span class="tb-live off" id="tbLive" title="Canlı bağlantı"><span class="live-dot"></span><span class="tb-live-txt">Bağlanıyor</span></span>' +
        '<button type="button" class="tb-btn" data-p="theme" title="Açık / koyu tema" aria-label="Tema değiştir">' + icon(dark ? 'sun' : 'moon', 19) + '</button>' +
        '<div class="bell-wrap"><button type="button" class="tb-btn" data-p="bell" title="Bildirimler" aria-label="Bildirimler">' + icon('bell', 19) + '<span class="bell-badge" id="bellBadge" hidden>0</span></button><div id="bellDrop"></div></div>' +
        '<div class="tb-user" title="' + esc(m.owner || m.name) + '">' + merchantTile(m, 'sm') + '<div class="tb-user-txt"><div class="tb-user-name">' + esc(m.owner || m.name) + '</div><div class="tb-user-role">' + esc(m.name) + '</div></div></div>' +
        '<button type="button" class="tb-btn tb-logout" data-p="logout" title="Çıkış yap" aria-label="Çıkış yap">' + icon('logout', 19) + '</button>' +
      '</div>';
    const badge = document.getElementById('bellBadge');
    if (badge && P.unreadBell) { badge.hidden = false; badge.textContent = P.unreadBell > 9 ? '9+' : String(P.unreadBell); }
    if (P.sseReady) setLive(true);
    P.renderBell();
  }

  function renderFooter() {
    const f = document.getElementById('pfoot'); if (!f) return;
    const s = (P.state.settings || {});
    f.innerHTML = '<span>' + logo(18) + ' SOFRA İşletme Paneli · v1.0</span><span>Yardım: <b>' + esc(s.supportPhone || '+359 86 421 000') + '</b> · ' + esc(s.supportHours || '09:00 - 22:00') + '</span>';
  }

  function updateShell() {
    if (!P.state) return;
    renderSidebar();
    // başlık + avatar bilgisi
    const v = P.views[P.view];
    const t = document.querySelector('.tb-title'); if (t && v) t.textContent = v.title;
    const st = document.querySelector('.tb-sub'); if (st && v) st.textContent = v.sub;
    const av = document.querySelector('.tb-user'); if (av) { const m = P.state.merchant; av.title = (m.owner || m.name) + ' · ' + m.name; }
  }
  P.updateShell = updateShell;

  function setLive(on) {
    P.sseReady = !!on;
    const live = document.getElementById('tbLive'); if (!live) return;
    live.classList.toggle('off', !on);
    const tx = live.querySelector('.tb-live-txt'); if (tx) tx.textContent = on ? 'Canlı' : 'Bağlantı yok';
  }

  /* ------------------------------------------------------------------ */
  /* Görünüm yönlendirme                                                 */
  /* ------------------------------------------------------------------ */
  P.nav = function (view, replaceHash) {
    if (!P.views[view]) view = 'orders';
    P.view = view;
    if (!replaceHash) { try { history.replaceState(null, '', '#' + view); } catch (e) {} }
    document.body.classList.remove('nav-open');
    renderTopbar(); renderSidebar();
    P.renderView(false);
    window.scrollTo({ top: 0, behavior: 'instant' in window ? 'instant' : 'auto' });
  };

  P.renderView = function (keepScroll) {
    const el = document.getElementById('view'); if (!el || !P.state) return;
    const v = P.views[P.view]; if (!v) return;
    const sc = window.scrollY;
    el.innerHTML = '';
    const inner = document.createElement('div'); inner.className = 'view-inner';
    el.appendChild(inner);
    try { v.render(inner); } catch (e) { console.error('[partner] görünüm hatası', e); inner.innerHTML = '<div class="card pad"><div class="empty">' + icon('alert', 30) + '<strong>Bu bölüm yüklenemedi</strong><span>' + esc(e.message || '') + '</span><button class="btn" data-p="nav" data-view="' + P.view + '">Tekrar dene</button></div></div>'; }
    P.startCounters(inner);
    P.tick();
    if (keepScroll) window.scrollTo(0, sc);
  };

  /* ------------------------------------------------------------------ */
  /* Canlı akış (SSE)                                                    */
  /* ------------------------------------------------------------------ */
  P.connectSSE = function () {
    if (P.closeSSE) { try { P.closeSSE(); } catch (e) {} }
    let retry = 0, closed = false, es = null;
    P.sseReady = false;
    function open() {
      if (closed) return;
      try { es = new EventSource('/api/stream?client=partner&id=' + encodeURIComponent(P.merchantId)); }
      catch (e) { setLive(false); setTimeout(open, 3000); return; }
      P.sse = es;
      es.onopen = () => { setLive(true); retry = 0; };
      es.onmessage = (e) => { try { const d = JSON.parse(e.data); if (d.type && d.type !== 'hello') P.onEvent(d); } catch (err) { /* yok say */ } };
      es.onerror = () => { setLive(false); try { es.close(); } catch (er) {} if (!closed) { retry++; setTimeout(open, Math.min(8000, 1000 * retry)); } };
    }
    open();
    P.closeSSE = () => { closed = true; try { es && es.close(); } catch (e) {} P.sse = null; P.sseReady = false; };
  };

  P.onEvent = function (d) {
    if (!P.state || !P.merchantId) return;
    const me = P.merchantId;
    const st = P.state;
    switch (d.type) {
      case 'order:new': {
        const o = d.order;
        if (!o || o.merchantId !== me) return;
        if (!st.orders.some(x => x.id === o.id)) { st.orders.unshift(o); P.flash.add(o.id); }
        P.remindCount = 0;
        P.alertSound('order');
        toast('Yeni sipariş! ' + o.no + ' · ' + o.userName + ' · ' + money(o.total), 'success', 5000);
        P.pushBell('Yeni sipariş ' + o.no, o.userName + ' · ' + money(o.total) + ' · ' + P.villageName(o.villageId), 'order');
        P.browserNotify('Yeni sipariş! ' + o.no, o.userName + ' · ' + money(o.total) + ' · ' + P.villageName(o.villageId));
        P.showRing(o);
        P.scheduleRender();
        break;
      }
      case 'order:update': {
        const o = d.order; if (!o || o.merchantId !== me) return;
        const i = st.orders.findIndex(x => x.id === o.id);
        if (i >= 0) st.orders[i] = o; else st.orders.unshift(o);
        P.scheduleRender();
        break;
      }
      case 'item:update': {
        const it = d.item; if (!it || it.merchantId !== me) return;
        const i = st.items.findIndex(x => x.id === it.id);
        if (i >= 0) st.items[i] = it; else st.items.push(it);
        P.scheduleRender();
        break;
      }
      case 'item:delete': {
        if (d.merchantId !== me) return;
        st.items = st.items.filter(x => x.id !== d.id);
        P.scheduleRender();
        break;
      }
      case 'merchant:update': {
        const m = d.merchant; if (!m || m.id !== me) return;
        st.merchant = Object.assign({}, st.merchant, m);
        P.scheduleRender();
        break;
      }
      case 'handover:new':
      case 'handover:update': {
        const h = d.handover; if (!h || h.merchantId !== me) return;
        st.handovers = st.handovers || [];
        const i = st.handovers.findIndex(x => x.id === h.id);
        if (i >= 0) st.handovers[i] = h; else st.handovers.unshift(h);
        if (d.type === 'handover:new') {
          P.alertSound('order');
          toast('Yeni nakit teslimi: ' + h.no + ' · ' + money(h.amount) + ' — imzanız bekleniyor', 'success', 5000);
          P.pushBell('Nakit teslimi ' + h.no, money(h.amount) + ' teslim edildi, onayınız bekleniyor.', 'handover');
          P.browserNotify('Nakit teslimi ' + h.no, money(h.amount) + ' — onayınız bekleniyor');
        }
        P.scheduleRender();
        break;
      }
      case 'coupon:update': {
        P.refreshStateSoon();
        break;
      }
      case 'notify': {
        const n = d.notification; if (!n) return;
        if (!['merchant', 'all'].includes(n.audience)) return;
        const title = (n.title && (n.title.tr || n.title.en)) || '';
        const body = (n.body && (n.body.tr || n.body.en)) || '';
        toast(title + (body ? ' — ' + body : ''), n.type === 'alert' ? 'warn' : 'info', 5000);
        P.pushBell(title, body, n.type === 'alert' ? 'alert' : 'info');
        P.alertSound(n.type === 'alert' ? 'alert' : 'pop');
        break;
      }
      case 'reset': {
        P.refreshState();
        break;
      }
      default: break;
    }
  };
  P.refreshStateSoon = debounce(function () { P.refreshState(); }, 400);

  /* ------------------------------------------------------------------ */
  /* Saniyelik güncelleyici: saat, geçen süre, geri sayım, hatırlatma     */
  /* ------------------------------------------------------------------ */
  P.tick = function () {
    const clock = document.getElementById('tbClock');
    if (clock) clock.textContent = fmtTime(new Date().toISOString());
    document.querySelectorAll('[data-since]').forEach((n) => {
      n.textContent = P.elapsedText(n.getAttribute('data-since'));
      const urgent = n.getAttribute('data-urgent');
      if (urgent) {
        const card = n.closest('.ocard'); if (!card) return;
        const mins = (Date.now() - new Date(n.getAttribute('data-since')).getTime()) / 60000;
        const [warnAt, lateAt] = urgent.split(',').map(Number);
        card.classList.toggle('urgent-warn', mins >= warnAt && mins < lateAt);
        card.classList.toggle('urgent-late', mins >= lateAt);
      }
    });
    document.querySelectorAll('[data-until]').forEach((n) => {
      const txt = n.getAttribute('data-until-prefix') || '';
      n.textContent = txt + P.countdownText(n.getAttribute('data-until'));
      const done = new Date(n.getAttribute('data-until')).getTime() <= Date.now();
      n.classList.toggle('expired', done);
    });
    if (P._secTick) P._secTick();
  };
  // her 12 saniyede bir bekleyen yeni sipariş hatırlatması
  let sec = 0;
  setInterval(() => {
    sec += 1;
    if (sec % 12 === 0 && P.state && P.token) P.remindNew();
  }, 1000);

  /* ------------------------------------------------------------------ */
  /* Fiş yazdırma                                                        */
  /* ------------------------------------------------------------------ */
  P.printReceipt = function (o) {
    const area = document.getElementById('print-area');
    const v = P.village(o.villageId);
    const lines = (o.items || []).map(i => '<tr><td>' + i.qty + '× ' + esc(i.name) + (i.options && i.options.length ? '<br><small>' + i.options.map(x => esc(x.name)).join(', ') + '</small>' : '') + (i.note ? '<br><small>Not: ' + esc(i.note) + '</small>' : '') + '</td><td class="r">' + money(i.price) + '</td></tr>').join('');
    area.innerHTML =
      '<div class="receipt"><div class="r-head"><div class="r-mer">' + esc(P.state.merchant.name) + '</div><div class="r-sub">Sipariş Fişi · Mutfak Kopyası</div></div>' +
      '<div class="r-row"><span>Sipariş</span><b>' + esc(o.no) + '</b></div>' +
      '<div class="r-row"><span>Tarih</span><span>' + fmtDateTime(o.createdAt) + '</span></div>' +
      '<div class="r-row"><span>Kaynak</span><span>' + esc(P.sourceLabel(o.source)) + '</span></div>' +
      (o.runId ? '<div class="r-row"><span>Teslimat</span><span>' + esc(P.zoneName(o.zoneId)) + ' · ' + esc(o.departTime || '') + ' turu</span></div>' : '<div class="r-row"><span>Teslimat</span><span>Merkez – hızlı teslimat</span></div>') +
      '<hr><div class="r-sec">MÜŞTERİ</div><div>' + esc(o.userName) + ' · ' + esc(o.userPhone || '') + '</div><div>' + esc(v ? v.name.tr : '') + ' — ' + esc(o.address && o.address.text || '') + '</div>' + (o.address && o.address.note ? '<div><b>Ev tarifi:</b> ' + esc(o.address.note) + '</div>' : '') +
      '<hr><div class="r-sec">ÜRÜNLER</div><table class="r-tbl">' + lines + '</table>' +
      (o.note ? '<hr><div class="r-sec">MÜŞTERİ NOTU</div><div>' + esc(o.note) + '</div>' : '') +
      '<hr><div class="r-row"><span>Ara toplam</span><span>' + money(o.subtotal) + '</span></div>' +
      (o.discount ? '<div class="r-row"><span>İndirim' + (o.couponCode ? ' (' + esc(o.couponCode) + ')' : '') + '</span><span>−' + money(o.discount) + '</span></div>' : '') +
      (o.deliveryDiscount ? '<div class="r-row"><span>Teslimat indirimi</span><span>−' + money(o.deliveryDiscount) + '</span></div>' : '') +
      (o.deliveryFee ? '<div class="r-row"><span>Teslimat ücreti</span><span>' + money(o.deliveryFee) + '</span></div>' : '') +
      (o.tip ? '<div class="r-row"><span>Bahşiş (kurye)</span><span>' + money(o.tip) + '</span></div>' : '') +
      '<div class="r-row r-total"><span>TOPLAM</span><b>' + money(o.total) + '</b></div>' +
      '<div class="r-row"><span>Ödeme</span><b>' + (o.paymentMethod === 'cash' ? 'KAPIDA NAKİT' + (o.changeFor ? ' (' + esc(o.changeFor) + ' €)' : '') : 'KARTLA ÖDENDE') + '</b></div>' +
      '<hr><div class="r-foot">SOFRA · Dulovo · Afiyet olsun!</div></div>';
    try { window.print(); } catch (e) { toast('Yazdırma açılamadı', 'error'); }
  };

  /* ------------------------------------------------------------------ */
  /* Global tıklama / klavye yönlendirmesi                               */
  /* ------------------------------------------------------------------ */
  document.addEventListener('pointerdown', function unlockOnce() { sound.unlock(); document.removeEventListener('pointerdown', unlockOnce); }, { once: true });
  document.addEventListener('keydown', function unlockKey() { sound.unlock(); document.removeEventListener('keydown', unlockKey); }, { once: true });

  document.addEventListener('click', function (e) {
    const t = e.target.closest('[data-p]');
    if (!t) return;
    const act = t.getAttribute('data-p');
    switch (act) {
      case 'nav': P.nav(t.getAttribute('data-view')); break;
      case 'logout': P.logout(); break;
      case 'theme': P.toggleTheme(); break;
      case 'open-sidebar': document.body.classList.add('nav-open'); break;
      case 'close-sidebar': document.body.classList.remove('nav-open'); break;
      case 'modal-close': P.closeModal(); break;
      case 'modal-backdrop': if (e.target === t && P.modal && P.modal.cfg.dismissible !== false) P.closeModal(); break;
      case 'bell': {
        e.stopPropagation();
        P.bellOpen = !P.bellOpen;
        if (P.bellOpen) { P.unreadBell = 0; const b = document.getElementById('bellBadge'); if (b) b.hidden = true; }
        P.renderBell();
        break;
      }
      case 'ring-go': { P.removeRing(); P.nav('orders'); if (P.views.orders && P.views.orders.setTab) P.views.orders.setTab('new'); break; }
      default: break;
    }
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') {
      if (P.modal && P.modal.cfg.dismissible !== false) P.closeModal();
      else if (P.bellOpen) { P.bellOpen = false; P.renderBell(); }
      else document.body.classList.remove('nav-open');
    }
  });

  // Bell açıkken dışına tıklanınca kapat
  document.addEventListener('click', function (e) {
    if (P.bellOpen && !e.target.closest('.bell-wrap')) { P.bellOpen = false; P.renderBell(); }
  });
})();
