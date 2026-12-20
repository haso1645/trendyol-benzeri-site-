/* SOFRA Yönetim - ortak sipariş detayı, sipariş eylemleri ve Siparişler görünümü */
(function () {
  'use strict';
  const S = window.Sofra, Adm = window.Adm;
  const esc = S.esc, money = S.money, icon = S.icon;
  const Views = Adm.Views, actions = Adm.actions, forms = Adm.forms, changes = Adm.changes, inputs = Adm.inputs;

  const ACTIVE = ['new', 'accepted', 'preparing', 'ready', 'onway'];
  const ST_COLORS = { new: '#E8590C', accepted: '#2F7FE8', preparing: '#D9900F', ready: '#7C5CFC', onway: '#0E9BC4', delivered: '#2B8A5C', cancelled: '#9A8F83', rejected: '#DC3B3B' };
  Adm.ST_COLORS = ST_COLORS;
  Adm.ACTIVE_STATUSES = ACTIVE;
  Adm.byNewest = (a, b) => new Date(b.createdAt) - new Date(a.createdAt);
  Adm.isDelayed = function (o) {
    if (o.status === 'new') return Adm.ageMin(o.createdAt) > 5;
    if (o.status === 'onway') return Adm.ageMin(o.onwayAt || o.createdAt) > (o.etaMin || 30);
    if (o.status === 'ready') return Adm.ageMin(o.readyAt || o.createdAt) > 20;
    return false;
  };
  Adm.canOpOrders = () => Adm.can('orders') || Adm.can('dispatch');

  /* ------------------------------------------------------------------ */
  /* Sipariş detayı (Dispatch sağ paneli + Siparişler çekmecesi)         */
  /* ------------------------------------------------------------------ */
  Adm.orderDetailHtml = function (o) {
    const canOp = Adm.canOpOrders();
    const active = ACTIVE.indexOf(o.status) >= 0;
    const next = Adm.orderNext(o);
    const pay = Adm.PAY[o.paymentMethod] || { t: o.paymentMethod, i: 'banknote' };
    const src = Adm.SOURCES[o.source] || { t: o.source, i: 'info', c: 'c-gray' };
    const courier = o.courierId ? Adm.courier(o.courierId) : null;
    const run = o.runId ? Adm.state.runs.find((r) => r.id === o.runId) : null;
    const delayed = Adm.isDelayed(o);
    const zone = Adm.zone(o.zoneId);

    let actionsHtml = '';
    if (canOp && active) {
      let btns = next.map((n) => '<button class="btn ' + n.cls + ' sm" type="button" data-act="order-status" data-id="' + o.id + '" data-to="' + n.to + '">' + icon(n.ic, 15) + n.label + '</button>').join('');
      if (['new', 'accepted', 'preparing', 'ready'].indexOf(o.status) >= 0) {
        const opts = '<option value="">Kurye seç (otomatik)</option>' + Adm.state.couriers.slice().sort((a, b) => (a.status === 'offline') - (b.status === 'offline')).map((c) => '<option value="' + c.id + '"' + (o.courierId === c.id ? ' selected' : '') + '>' + esc(c.name) + ' · ' + esc(Adm.STATUS[c.status].t) + '</option>').join('');
        btns += '<select class="select sm js-courier-sel" data-order="' + o.id + '" title="Kurye">' + opts + '</select>';
      }
      if (o.status === 'new') btns += '<button class="btn danger-soft sm" type="button" data-act="order-cancel" data-id="' + o.id + '">' + icon('x', 15) + 'Reddet</button>';
      else btns += '<button class="btn danger-soft sm" type="button" data-act="order-cancel" data-id="' + o.id + '">' + icon('x', 15) + 'İptal Et</button>';
      actionsHtml = '<div class="od-sec"><h5>' + icon('zap', 13) + 'Hızlı işlemler</h5><div class="od-actions">' + btns + '</div>' +
        (courier ? '' : '<div class="hint mt-8">' + icon('info', 13) + ' Yolda adımında seçilen kurye siparişe atanır.</div>') + '</div>';
    } else if (!canOp && active) {
      actionsHtml = '<div class="od-sec"><div class="hint">' + icon('lock', 13) + ' Sipariş durumunu değiştirmek için operasyon yetkisi gerekir.</div></div>';
    }
    let compHtml = '';
    if (canOp && ['onway', 'delivered', 'cancelled'].indexOf(o.status) >= 0) {
      compHtml = '<div class="od-sec"><h5>' + icon('gift', 13) + 'Tazminat kuponu</h5><div class="od-actions">' +
        '<button class="btn sm" type="button" data-act="order-comp" data-id="' + o.id + '" data-amount="1">1 € ver</button>' +
        '<button class="btn sm" type="button" data-act="order-comp" data-id="' + o.id + '" data-amount="3">3 € ver</button>' +
        (o.compensation ? '<span class="chip c-green">Verilen: ' + money(o.compensation) + '</span>' : '') + '</div></div>';
    }

    const items = (o.items || []).map((it) =>
      '<div class="od-item"><span class="q">' + it.qty + '×</span><div class="grow"><div class="semibold">' + (it.emoji ? it.emoji + ' ' : '') + esc(it.name) + '</div>' +
      ((it.options || []).length ? '<div class="opts">' + it.options.map((x) => esc(x.name) + (x.price ? ' (+' + money(x.price) + ')' : '')).join(' · ') + '</div>' : '') +
      (it.note ? '<div class="opts">' + icon('message', 11) + ' ' + esc(it.note) + '</div>' : '') + '</div><span class="pr">' + money(it.price) + '</span></div>').join('');

    const tl = (o.timeline || []).map((t) => {
      const m = Adm.STATUS[t.status] || { t: t.status, c: 'c-gray' };
      const color = ST_COLORS[t.status] || 'var(--muted-2)';
      return '<div class="tl-item" style="--c:' + color + '"><span class="tl-dot"></span><div class="grow"><div class="tl-t">' + esc(m.t) + '</div><div class="tl-m">' + S.fmtTime(t.at) + ' · ' + esc(t.by || 'Sistem') + '</div></div></div>';
    }).join('');

    const prefMap = { ring: 'Zili çal', door: 'Kapıya bırak', call: 'Ara' };
    const dmMap = { home: 'Adrese teslim', point: 'Teslim noktası', pickup: 'Gel al' };

    return '' +
      '<div class="od-head"><div class="od-emoji">' + (o.merchantEmoji || '🍽️') + '</div><div class="grow">' +
        '<div class="od-no">' + esc(o.no) + Adm.stChip(o.status) + (delayed ? '<span class="chip c-red">' + icon('clock', 12) + 'Gecikme</span>' : '') + (o.unreachable ? '<span class="chip c-red">Ulaşılamadı</span>' : '') + '</div>' +
        '<div class="od-mer">' + esc(o.merchantName) + ' · ' + S.fmtDateTime(o.createdAt) + ' · <span data-ago="' + o.createdAt + '">' + S.timeAgo(o.createdAt, Adm.lang) + '</span></div>' +
      '</div></div>' +
      actionsHtml +
      '<div class="od-sec"><h5>' + icon('user', 13) + 'Müşteri</h5><div class="od-grid">' +
        '<div class="od-kv"><div class="k">Ad</div><div class="v">' + esc(o.userName) + '</div></div>' +
        '<div class="od-kv"><div class="k">Telefon</div><div class="v"><a href="tel:' + esc(o.userPhone) + '" style="text-decoration:none">' + esc(o.userPhone || '—') + '</a></div></div>' +
        '<div class="od-kv" style="grid-column:1/-1"><div class="k">Adres · ' + esc(Adm.vName(o.villageId)) + ' (' + esc(zone ? zone.name.tr : '—') + ')</div><div class="v">' + esc(o.address ? o.address.text : '—') + '</div>' +
          (o.address && o.address.note ? '<div class="home-note">' + icon('mapPin', 14) + '<span><b>Ev tarifi:</b> ' + esc(o.address.note) + '</span></div>' : '') +
        '</div>' +
      '</div></div>' +
      '<div class="od-sec"><h5>' + icon('package', 13) + 'Ürünler (' + (o.items || []).length + ')</h5>' + items + '</div>' +
      '<div class="od-sec"><h5>' + icon('wallet', 13) + 'Ödeme</h5><div class="od-totals">' +
        '<div class="tr-row"><span>Ara toplam</span><span class="mono">' + money(o.subtotal) + '</span></div>' +
        '<div class="tr-row"><span>Teslimat ücreti' + (o.deliveryMode === 'point' ? ' (teslim noktası %50)' : o.deliveryMode === 'pickup' ? ' (gel al)' : '') + '</span><span class="mono">' + money(o.deliveryFee) + '</span></div>' +
        (o.deliveryDiscount ? '<div class="tr-row disc"><span>Teslimat indirimi</span><span class="mono">−' + money(o.deliveryDiscount) + '</span></div>' : '') +
        (o.discount ? '<div class="tr-row disc"><span>İndirim' + (o.couponCode ? ' (' + esc(o.couponCode) + ')' : '') + '</span><span class="mono">−' + money(o.discount) + '</span></div>' : '') +
        (o.tip ? '<div class="tr-row"><span>Bahşiş</span><span class="mono">' + money(o.tip) + '</span></div>' : '') +
        '<div class="tr-row grand"><span>Toplam</span><span class="mono">' + money(o.total) + '</span></div>' +
      '</div><div class="row wrap mt-8"><span class="chip ' + (o.paymentMethod === 'cash' ? 'c-green' : 'c-blue') + '">' + icon(pay.i, 13) + esc(pay.t) + '</span>' +
        (o.changeFor ? '<span class="chip c-amber">Para üstü: ' + esc(o.changeFor) + ' €</span>' : '') +
        '<span class="chip ' + (o.paymentStatus === 'paid' ? 'c-green' : 'c-gray') + '">' + (o.paymentStatus === 'paid' ? 'Ödendi' : 'Teslimatta tahsil') + '</span></div></div>' +
      '<div class="od-sec"><h5>' + icon('route', 13) + 'Teslimat & kaynak</h5><div class="od-grid">' +
        '<div class="od-kv"><div class="k">Kaynak</div><div class="v"><span class="chip ' + src.c + '">' + icon(src.i, 12) + esc(src.t) + '</span></div></div>' +
        '<div class="od-kv"><div class="k">Teslimat tercihi</div><div class="v">' + esc(prefMap[o.deliveryPref] || o.deliveryPref || 'Zili çal') + ' · ' + esc(dmMap[o.deliveryMode] || 'Adrese teslim') + '</div></div>' +
        '<div class="od-kv"><div class="k">Kurye</div><div class="v">' + (courier ? esc(courier.name) : (o.courierId ? esc(o.courierId) : 'Atanmadı')) + '</div></div>' +
        '<div class="od-kv"><div class="k">Tur</div><div class="v">' + (run ? esc(Adm.zName(run.zoneId)) + ' · ' + esc(run.departTime) + ' (' + esc(run.date) + ')' : (o.departTime ? esc(o.departTime) + ' turu' : 'Sürekli teslimat')) + '</div></div>' +
        '<div class="od-kv"><div class="k">Tahmini süre</div><div class="v">' + Adm.etaText(o.etaMin || 30) + '</div></div>' +
        '<div class="od-kv"><div class="k">Teslim kodu</div><div class="v"><span class="code-box">' + esc(o.deliveryCode || '----') + '</span></div></div>' +
      '</div>' + (o.note ? '<div class="home-note" style="background:var(--brand-softer);margin-top:8px">' + icon('message', 14) + '<span><b>Sipariş notu:</b> ' + esc(o.note) + '</span></div>' : '') + '</div>' +
      compHtml +
      '<div class="od-sec"><h5>' + icon('clock', 13) + 'Zaman çizelgesi</h5><div class="timeline">' + tl + '</div></div>';
  };

  Adm.orderDrawerHtml = function (o) {
    return Adm.drawerHead(esc(o.no), esc(o.merchantName) + ' · ' + esc(Adm.vName(o.villageId))) + '<div class="drawer-body">' + Adm.orderDetailHtml(o) + '</div>';
  };
  Adm.openOrderDrawer = function (id) {
    const o = Adm.state.orders.find((x) => x.id === id); if (!o) return;
    Adm.openDrawer(Adm.orderDrawerHtml(o), { type: 'order', id: id });
  };

  /* ------------------------------------------------------------------ */
  /* Eylemler                                                            */
  /* ------------------------------------------------------------------ */
  actions['select-order'] = (el) => {
    Adm.ui.selectedOrder = el.dataset.id;
    Adm.ui.bellOpen = false;
    Adm.render();
    if (window.innerWidth <= 900) { const rp = document.querySelector('.dp-right'); if (rp) rp.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
  };
  actions['open-order'] = (el) => Adm.openOrderDrawer(el.dataset.id);

  actions['order-status'] = async function (el) {
    const id = el.dataset.id, to = el.dataset.to;
    const body = { status: to };
    if (to === 'onway') {
      const sel = document.querySelector('.js-courier-sel[data-order="' + id + '"]');
      if (sel && sel.value) body.courierId = sel.value;
    }
    const d = await Adm.post('/api/admin/orders/' + id + '/status', body);
    if (!d) return;
    if (d.order) Adm.mutate(Adm.state.orders, d.order);
    S.sound.success();
    const st = Adm.STATUS[to] ? Adm.STATUS[to].t : to;
    S.toast(d.order.no + ' → ' + st, 'success', 1800);
    Adm._animKey = Adm.view; // sayaç animasyonu tetiklemeden yenile
    if (Adm.ui.drawer && Adm.ui.drawer.type === 'order') Adm.refreshDrawer();
    Adm.render();
  };

  actions['order-cancel'] = function (el) {
    const id = el.dataset.id; const o = Adm.state.orders.find((x) => x.id === id); if (!o) return;
    const isNew = o.status === 'new';
    const reasons = isNew ? ['Ürün tükendi', 'İşletme çok yoğun', 'Teslimat bölgesi dışında', 'Müşteri iptal istedi', 'Diğer'] : ['Müşteri talebiyle', 'Uzun gecikme', 'Ürün tedarik sorunu', 'Kurye bulunamadı', 'Diğer'];
    Adm.openModal({
      title: (isNew ? 'Siparişi Reddet' : 'Siparişi İptal Et') + ' · ' + esc(o.no),
      body: '<form data-form="order-cancel" data-id="' + id + '" data-to="' + (isNew ? 'rejected' : 'cancelled') + '" class="col gap-14">' +
        '<div class="field"><label>Neden</label><select class="select" name="reason">' + reasons.map((r) => '<option>' + esc(r) + '</option>').join('') + '</select></div>' +
        '<div class="hint">' + icon('info', 13) + ' İptal/ret sonrası kullanılan kupon otomatik olarak müşteriye geri verilir. ' + money(o.total) + ' tutarındaki sipariş kapanır.</div>' +
        '<div class="row" style="justify-content:flex-end"><button type="button" class="btn" data-act="close-modal">Vazgeç</button><button type="submit" class="btn danger">' + icon('x', 15) + (isNew ? 'Reddet' : 'İptal Et') + '</button></div>' +
      '</form>'
    });
  };
  forms['order-cancel'] = async function (d, form) {
    const id = form.dataset.id;
    const r = await Adm.post('/api/admin/orders/' + id + '/status', { status: form.dataset.to, reason: d.reason });
    if (!r) return;
    if (r.order) Adm.mutate(Adm.state.orders, r.order);
    Adm.closeModal(true);
    S.toast(r.order.no + ' ' + (form.dataset.to === 'rejected' ? 'reddedildi' : 'iptal edildi'), 'warn', 2200);
    if (Adm.ui.drawer && Adm.ui.drawer.type === 'order') Adm.refreshDrawer();
    Adm.render();
  };

  actions['order-comp'] = async function (el) {
    const id = el.dataset.id, amount = Number(el.dataset.amount);
    const r = await Adm.post('/api/admin/orders/' + id + '/compensate', { amount }, money(amount) + ' tazminat kuponu tanımlandı');
    if (!r) return;
    if (r.order) Adm.mutate(Adm.state.orders, r.order);
    S.sound.cash();
    if (Adm.ui.drawer && Adm.ui.drawer.type === 'order') Adm.refreshDrawer();
    Adm.render();
  };

  /* ------------------------------------------------------------------ */
  /* SİPARİŞLER görünümü                                                 */
  /* ------------------------------------------------------------------ */
  function filteredOrders() {
    const f = Adm.f.orders, st = Adm.state;
    const now = Date.now();
    let list = st.orders.slice();
    if (f.date === 'today') list = list.filter((o) => Adm.isToday(o.createdAt));
    else if (f.date === '7') list = list.filter((o) => new Date(o.createdAt).getTime() >= now - 7 * 86400000);
    else if (f.date === '30') list = list.filter((o) => new Date(o.createdAt).getTime() >= now - 30 * 86400000);
    if (f.status) list = list.filter((o) => o.status === f.status);
    if (f.merchantId) list = list.filter((o) => o.merchantId === f.merchantId);
    if (f.villageId) list = list.filter((o) => o.villageId === f.villageId);
    if (f.source) list = list.filter((o) => o.source === f.source);
    if (f.pay) list = list.filter((o) => o.paymentMethod === f.pay);
    if (f.q) {
      const q = f.q.toLocaleLowerCase('tr');
      list = list.filter((o) => (o.no + ' ' + o.userName + ' ' + o.merchantName + ' ' + (o.userPhone || '') + ' ' + (o.courierId || '')).toLocaleLowerCase('tr').includes(q));
    }
    return list.sort(Adm.byNewest);
  }

  Views.orders = {
    render() {
      const st = Adm.state, f = Adm.f.orders;
      const list = filteredOrders();
      const per = 14; const pages = Math.max(1, Math.ceil(list.length / per));
      if (f.page > pages) f.page = pages; if (f.page < 1) f.page = 1;
      const pageRows = list.slice((f.page - 1) * per, f.page * per);
      const canOp = Adm.canOpOrders();
      const fchip = (key, val) => 'data-change="orders-filter" data-key="' + key + '"';
      const todayCount = st.orders.filter((o) => Adm.isToday(o.createdAt)).length;

      const head =
        '<div class="page-head"><div><h2>' + list.length + ' sipariş</h2><p>Bugün ' + todayCount + ' sipariş · Tüm zamanlar ' + st.orders.length + ' sipariş</p></div>' +
        '<div class="row wrap">' +
          '<a class="btn" href="/api/admin/export/orders.csv?token=' + encodeURIComponent(Adm.token) + '" download>' + icon('download', 16) + 'CSV indir</a>' +
          (Adm.can('operator') ? '<button class="btn primary" data-act="nav" data-view="operator">' + icon('plus', 16) + 'Telefon Siparişi</button>' : '') +
        '</div></div>';

      const bar =
        '<div class="card pad mb-12 row wrap gap-8" style="align-items:flex-end">' +
          '<div class="search-box grow" style="min-width:200px;flex:1 1 220px"><input class="input" placeholder="Sipariş no, müşteri, işletme, telefon…" value="' + esc(f.q) + '" ' + fchip('q', '') + ' data-change="orders-filter" data-key="q">' + '</div>' +
          '<select class="select" style="width:auto" ' + fchip('status') + '>' + '<option value="">Tüm durumlar</option>' + Object.keys(Adm.STATUS).filter((k) => ['new', 'accepted', 'preparing', 'ready', 'onway', 'delivered', 'cancelled', 'rejected'].indexOf(k) >= 0).map((k) => '<option value="' + k + '"' + (f.status === k ? ' selected' : '') + '>' + Adm.STATUS[k].t + '</option>').join('') + '</select>' +
          '<select class="select" style="width:auto" ' + fchip('merchantId') + '>' + '<option value="">Tüm işletmeler</option>' + st.merchants.map((m) => '<option value="' + m.id + '"' + (f.merchantId === m.id ? ' selected' : '') + '>' + esc(m.name) + '</option>').join('') + '</select>' +
          '<select class="select" style="width:auto" ' + fchip('villageId') + '>' + '<option value="">Tüm köyler</option>' + st.villages.map((v) => '<option value="' + v.id + '"' + (f.villageId === v.id ? ' selected' : '') + '>' + esc(v.name.tr) + '</option>').join('') + '</select>' +
          '<select class="select" style="width:auto" ' + fchip('source') + '>' + '<option value="">Tüm kaynaklar</option>' + Object.keys(Adm.SOURCES).map((k) => '<option value="' + k + '"' + (f.source === k ? ' selected' : '') + '>' + Adm.SOURCES[k].t + '</option>').join('') + '</select>' +
          '<select class="select" style="width:auto" ' + fchip('pay') + '>' + '<option value="">Tüm ödemeler</option>' + Object.keys(Adm.PAY).map((k) => '<option value="' + k + '"' + (f.pay === k ? ' selected' : '') + '>' + Adm.PAY[k].t + '</option>').join('') + '</select>' +
          '<div class="pills">' + [['today', 'Bugün'], ['7', '7 gün'], ['30', '30 gün'], ['all', 'Tümü']].map((d) => '<button type="button" class="pill' + (f.date === d[0] ? ' active' : '') + '" data-act="orders-date" data-date="' + d[0] + '">' + d[1] + '</button>').join('') + '</div>' +
          (f.q || f.status || f.merchantId || f.villageId || f.source || f.pay ? '<button class="btn ghost sm" data-act="orders-clear">' + icon('x', 14) + 'Temizle</button>' : '') +
        '</div>';

      let table;
      if (!pageRows.length) table = Adm.empty('receipt', 'Sipariş bulunamadı', 'Filtreleri değiştirmeyi deneyin.');
      else {
        table = '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Sipariş</th><th>Müşteri</th><th>İşletme</th><th>Köy / Bölge</th><th>Kaynak</th><th>Ödeme</th><th class="num">Tutar</th><th>Durum</th><th class="right">Hızlı işlem</th></tr></thead><tbody>' +
          pageRows.map((o) => {
            const flash = Adm.ui.flash[o.id] && Date.now() - Adm.ui.flash[o.id] < 3000;
            const next = canOp ? Adm.orderNext(o).slice(0, 1) : [];
            return '<tr class="click' + (flash ? ' row-flash' : '') + '" data-act="open-order" data-id="' + o.id + '">' +
              '<td><div class="bold">' + esc(o.no) + '</div><div class="sub">' + S.fmtTime(o.createdAt) + ' · <span data-ago="' + o.createdAt + '">' + S.timeAgo(o.createdAt, Adm.lang) + '</span></div></td>' +
              '<td><div class="semibold">' + esc(o.userName) + '</div><div class="sub">' + esc(o.userPhone || '') + '</div></td>' +
              '<td><div class="semibold">' + (o.merchantEmoji || '') + ' ' + esc(o.merchantName) + '</div><div class="sub">' + esc(o.courierId ? (Adm.cName(o.courierId) || o.courierId) : 'Kurye atanmadı') + '</div></td>' +
              '<td><div>' + esc(Adm.vName(o.villageId)) + '</div><div class="sub">' + esc(Adm.zName(o.zoneId)) + '</div></td>' +
              '<td>' + Adm.srcChip(o.source) + '</td>' +
              '<td><span class="chip ' + (o.paymentMethod === 'cash' ? 'c-green' : 'c-blue') + '">' + icon((Adm.PAY[o.paymentMethod] || {}).i || 'banknote', 12) + esc((Adm.PAY[o.paymentMethod] || {}).s || o.paymentMethod) + '</span></td>' +
              '<td class="num bold">' + money(o.total) + '</td>' +
              '<td>' + Adm.stChip(o.status) + (Adm.isDelayed(o) ? ' <span class="chip c-red">Gecikme</span>' : '') + '</td>' +
              '<td class="right nowrap">' + next.map((n) => '<button class="btn ' + n.cls + ' xs" type="button" data-act="order-status" data-id="' + o.id + '" data-to="' + n.to + '">' + icon(n.ic, 13) + n.label + '</button>').join(' ') + (!next.length ? '<button class="btn xs" type="button" data-act="open-order" data-id="' + o.id + '">' + icon('eye', 13) + 'Detay</button>' : '') + '</td>' +
            '</tr>';
          }).join('') + '</tbody></table></div>' +
          '<div class="pager"><span>' + ((f.page - 1) * per + 1) + '–' + Math.min(list.length, f.page * per) + ' / ' + list.length + '</span>' +
          '<div class="row gap-6"><button class="btn sm" data-act="orders-page" data-page="' + (f.page - 1) + '"' + (f.page <= 1 ? ' disabled' : '') + '>' + icon('chevronLeft', 15) + 'Önceki</button>' +
          '<span class="semibold">' + f.page + ' / ' + pages + '</span>' +
          '<button class="btn sm" data-act="orders-page" data-page="' + (f.page + 1) + '"' + (f.page >= pages ? ' disabled' : '') + '>Sonraki' + icon('chevronRight', 15) + '</button></div></div>';
      }
      return head + bar + table;
    }
  };

  changes['orders-filter'] = (el) => {
    Adm.f.orders[el.dataset.key] = el.value; Adm.f.orders.page = 1;
    Adm._animKey = Adm.view; Adm.render();
    if (el.dataset.key === 'q') { const inp = document.querySelector('[data-change="orders-filter"][data-key="q"]'); if (inp) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); } }
  };
  actions['orders-date'] = (el) => { Adm.f.orders.date = el.dataset.date; Adm.f.orders.page = 1; Adm._animKey = Adm.view; Adm.render(); };
  actions['orders-page'] = (el) => { Adm.f.orders.page = Math.max(1, Number(el.dataset.page) || 1); Adm.render(); };
  actions['orders-clear'] = () => { Adm.f.orders = Object.assign(Adm.f.orders, { q: '', status: '', merchantId: '', villageId: '', source: '', pay: '' }); Adm.f.orders.page = 1; Adm.render(); };
})();
