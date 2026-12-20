/* SOFRA Yönetim - Müşteriler (CRM) + Bölgeler, Köyler ve Turlar */
(function () {
  'use strict';
  const S = window.Sofra, Adm = window.Adm;
  const esc = S.esc, money = S.money, icon = S.icon;
  const Views = Adm.Views, actions = Adm.actions, forms = Adm.forms, changes = Adm.changes, inputs = Adm.inputs;

  /* ================================================================== */
  /* MÜŞTERİLER (CRM)                                                    */
  /* ================================================================== */
  function userStats(u) {
    const orders = Adm.state.orders.filter((o) => o.userId === u.id && o.status !== 'cancelled' && o.status !== 'rejected');
    const valid = Adm.state.orders.filter((o) => o.userId === u.id && !['cancelled', 'rejected'].includes(o.status));
    const last = valid.map((o) => o.createdAt).sort().pop() || null;
    const spent = valid.reduce((s, o) => s + o.total, 0);
    const days = last ? (Date.now() - new Date(last).getTime()) / 86400000 : 999;
    let seg = 'new', segLabel = 'Yeni', segC = 'c-orange';
    if (valid.length > 0 && days <= 14) { seg = 'active'; segLabel = 'Aktif'; segC = 'c-green'; }
    if (valid.length > 0 && days > 30) { seg = 'risk'; segLabel = 'Kayıp riski'; segC = 'c-red'; }
    if (valid.length >= 4 && days <= 30) { seg = 'loyal'; segLabel = 'Sadık'; segC = 'c-violet'; }
    if (spent >= 100) { seg = 'high'; segLabel = 'Yüksek harcama'; segC = 'c-blue'; }
    const def = (u.addresses || []).find((a) => a.isDefault) || (u.addresses || [])[0];
    return { orders, count: valid.length, last, spent, days, seg, segLabel, segC, villageId: def ? def.villageId : null };
  }

  Views.customers = {
    render() {
      const st = Adm.state, f = Adm.f.customers;
      let rows = st.users.map((u) => ({ u: u, s: userStats(u) }));
      if (f.seg) rows = rows.filter((r) => r.s.seg === f.seg);
      if (f.q) { const q = f.q.toLocaleLowerCase('tr'); rows = rows.filter((r) => (r.u.name + ' ' + r.u.phone + ' ' + (r.u.email || '')).toLocaleLowerCase('tr').includes(q)); }
      rows.sort((a, b) => (b.s.last || '').localeCompare(a.s.last || ''));
      const segs = [['', 'Tümü'], ['new', 'Yeni'], ['active', 'Aktif'], ['loyal', 'Sadık'], ['high', 'Yüksek harcama'], ['risk', 'Kayıp riski']];
      const cnt = (s) => st.users.map((u) => userStats(u)).filter((x) => !s || x.seg === s).length;
      const totalSpent = st.users.reduce((s, u) => s + (u.totalSpent || 0), 0);

      const table = '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Müşteri</th><th>Köy</th><th class="num">Sipariş</th><th class="num">Toplam harcama</th><th class="num">Puan</th><th>Son sipariş</th><th>Segment</th></tr></thead><tbody>' +
        (rows.length ? rows.map((r) => {
          const u = r.u, s = r.s;
          return '<tr class="click" data-act="user-open" data-id="' + u.id + '">' +
            '<td><div class="row gap-8">' + Adm.avatar(u.name) + '<div><div class="semibold">' + esc(u.name) + (u.blocked ? ' <span class="chip c-red">Engelli</span>' : '') + '</div><div class="sub">' + esc(u.phone) + (u.email ? ' · ' + esc(u.email) : '') + '</div></div></div></td>' +
            '<td>' + esc(s.villageId ? Adm.vName(s.villageId) : '—') + '</td>' +
            '<td class="num bold">' + s.count + '</td>' +
            '<td class="num bold">' + money(s.spent) + '</td>' +
            '<td class="num"><span class="chip c-orange">' + (u.points || 0) + '</span></td>' +
            '<td>' + (s.last ? '<span data-ago="' + s.last + '">' + S.timeAgo(s.last, Adm.lang) + '</span><div class="sub">' + S.fmtDate(s.last) + '</div>' : '<span class="muted">Hiç sipariş vermedi</span>') + '</td>' +
            '<td><span class="chip ' + s.segC + '">' + s.segLabel + '</span></td></tr>';
        }).join('') : '<tr><td colspan="7">' + Adm.empty('users', 'Müşteri bulunamadı') + '</td></tr>') + '</tbody></table></div>';

      return '<div class="page-head"><div><h2>' + rows.length + ' müşteri</h2><p>' + st.users.length + ' kayıtlı müşteri · toplam harcama ' + money(totalSpent) + ' · ' + cnt('risk') + ' kayıp riskinde</p></div></div>' +
        '<div class="card pad mb-12 row wrap gap-8" style="align-items:center">' +
          '<div class="search-box grow" style="min-width:220px;flex:1 1 240px">' + icon('search', 16) + '<input class="input" data-change="cust-filter" data-key="q" value="' + esc(f.q) + '" placeholder="Ad, telefon veya e-posta ara…"></div>' +
          '<div class="pills">' + segs.map((s) => '<button type="button" class="pill' + (f.seg === s[0] ? ' active' : '') + '" data-act="cust-seg" data-seg="' + s[0] + '">' + s[1] + ' <span class="cnt">' + cnt(s[0]) + '</span></button>').join('') + '</div>' +
        '</div>' + table;
    }
  };
  changes['cust-filter'] = (el) => { Adm.f.customers.q = el.value; Adm.render(); };
  actions['cust-seg'] = (el) => { Adm.f.customers.seg = el.dataset.seg; Adm.render(); };
  actions['user-open'] = (el) => { const u = Adm.userById(el.dataset.id); if (u) Adm.openDrawer(Adm.userDrawerHtml(u), { type: 'user', id: u.id }); };

  Adm.userDrawerHtml = function (u) {
    const st = Adm.state, s = userStats(u);
    const canEdit = Adm.can('customers');
    const orders = st.orders.filter((o) => o.userId === u.id).sort(Adm.byNewest);
    const favs = (u.favorites || []).map((id) => Adm.merchant(id));
    const tickets = st.tickets.filter((t) => t.userId === u.id);
    const coupons = (u.coupons || []).map((c) => st.coupons.find((x) => x.code === c)).filter(Boolean);
    return Adm.drawerHead(esc(u.name), esc(u.phone) + (u.email ? ' · ' + esc(u.email) : '')) +
      '<div class="drawer-body">' +
        '<div class="row top gap-14">' + Adm.avatar(u.name, 'lg') + '<div class="grow"><div class="row wrap gap-6"><span class="chip ' + s.segC + '">' + s.segLabel + '</span>' + (u.blocked ? '<span class="chip c-red">Engelli</span>' : '') + '<span class="chip c-gray">Üyelik: ' + S.fmtDate(u.createdAt) + '</span></div>' +
          '<div class="c-stats mt-12"><div class="c-stat"><div class="k">Sipariş</div><div class="v">' + s.count + '</div></div><div class="c-stat"><div class="k">Harcama</div><div class="v">' + money(s.spent) + '</div></div><div class="c-stat"><div class="k">Puan</div><div class="v">' + (u.points || 0) + '</div></div><div class="c-stat"><div class="k">Son sipariş</div><div class="v" style="font-size:12.5px">' + (s.last ? S.fmtDate(s.last) : '—') + '</div></div></div></div></div>' +

        (canEdit ? '<div class="od-sec"><h5>' + icon('zap', 13) + 'Müşteri işlemleri</h5>' +
          '<div class="row wrap gap-6 mb-12"><span class="small muted semibold">Puan:</span>' +
            '<button type="button" class="btn sm" data-act="user-points" data-id="' + u.id + '" data-delta="10">+10</button>' +
            '<button type="button" class="btn sm" data-act="user-points" data-id="' + u.id + '" data-delta="-10">−10</button>' +
            '<button type="button" class="btn sm" data-act="user-points" data-id="' + u.id + '" data-delta="50">+50</button>' +
            '<button type="button" class="btn sm ' + (u.blocked ? 'green' : 'danger-soft') + '" data-act="user-block" data-id="' + u.id + '">' + icon('shield', 14) + (u.blocked ? 'Engeli Kaldır' : 'Hesabı Engelle') + '</button></div>' +
          '<form data-form="user-coupon" data-id="' + u.id + '" class="row gap-6 mb-12"><select class="select sm grow" name="coupon"><option value="">Kupon seç…</option>' + st.coupons.filter((c) => c.active).map((c) => '<option value="' + c.code + '">' + c.code + ' · ' + esc((c.title || {}).tr || '') + '</option>').join('') + '</select><button type="submit" class="btn sm primary">' + icon('gift', 14) + 'Kupon Ata</button></form>' +
          '<form data-form="user-note" data-id="' + u.id + '" class="col gap-6"><textarea class="textarea" name="note" rows="2" placeholder="Yönetici notu (müşteri görmez)…">' + esc(u.adminNote || u.notes || '') + '</textarea><div class="row" style="justify-content:flex-end"><button type="submit" class="btn sm">' + icon('check', 14) + 'Notu Kaydet</button></div></form>' +
        '</div>' : '') +

        '<div class="od-sec"><h5>' + icon('mapPin', 13) + 'Adresler (' + (u.addresses || []).length + ')</h5>' +
          ((u.addresses || []).length ? u.addresses.map((a) => '<div class="home-note" style="background:var(--card-2);border:1px solid var(--line-2);margin-bottom:6px">' + icon('mapPin', 14) + '<span><b>' + esc(a.label) + '</b> · ' + esc(a.text) + ' <span class="muted">(' + esc(Adm.vName(a.villageId)) + ')</span>' + (a.note ? '<br><span class="muted">Ev tarifi: ' + esc(a.note) + '</span>' : '') + '</span></div>').join('') : '<div class="hint">Kayıtlı adres yok.</div>') + '</div>' +

        '<div class="od-sec"><h5>' + icon('heart', 13) + 'Favoriler & kuponlar</h5><div class="row wrap gap-6">' +
          (favs.length ? favs.map((m) => '<span class="chip c-orange">' + m.emoji + ' ' + esc(m.name) + '</span>').join('') : '<span class="hint">Favori işletme yok</span>') +
          coupons.map((c) => '<span class="chip c-green">' + icon('tag', 12) + esc(c.code) + '</span>').join('') +
        '</div></div>' +

        (tickets.length ? '<div class="od-sec"><h5>' + icon('message', 13) + 'Destek talepleri</h5>' + tickets.map((t) => '<div class="row between small" style="padding:4px 0"><span>' + esc(t.subject) + '</span>' + Adm.stChip(t.status) + '</div>').join('') + '</div>' : '') +

        '<div class="od-sec"><h5>' + icon('receipt', 13) + 'Sipariş geçmişi (' + orders.length + ')</h5>' +
          (orders.length ? orders.slice(0, 12).map((o) => '<div class="latest-row" data-act="open-order" data-id="' + o.id + '"><span class="od-emoji" style="width:30px;height:30px;font-size:16px;border-radius:10px">' + (o.merchantEmoji || '🍽️') + '</span><div class="grow"><div class="semibold">' + esc(o.no) + ' · ' + esc(o.merchantName) + '</div><div class="tiny muted">' + S.fmtDateTime(o.createdAt) + ' · ' + esc(Adm.vName(o.villageId)) + '</div></div><b class="mono">' + money(o.total) + '</b>' + Adm.stChip(o.status) + '</div>').join('') : Adm.empty('receipt', 'Henüz sipariş yok')) +
        '</div>' +
      '</div>';
  };

  actions['user-points'] = async (el) => {
    const r = await Adm.post('/api/admin/users/' + el.dataset.id, { pointsDelta: Number(el.dataset.delta) }, 'Puan güncellendi');
    if (!r) return; Adm.mutate(Adm.state.users, r.user); Adm.refreshDrawer(); Adm._animKey = Adm.view; Adm.render();
  };
  actions['user-block'] = (el) => {
    const u = Adm.userById(el.dataset.id); if (!u) return;
    const fn = async () => {
      const r = await Adm.post('/api/admin/users/' + u.id, { blocked: !u.blocked }, u.blocked ? 'Müşterinin engeli kaldırıldı' : 'Müşteri hesabı engellendi');
      if (!r) return; Adm.mutate(Adm.state.users, r.user); Adm.refreshDrawer(); Adm.render();
    };
    if (!u.blocked) Adm.confirm('Hesabı Engelle', '<b>' + esc(u.name) + '</b> adlı müşteri yeni sipariş veremeyecek. Devam edilsin mi?', 'Engelle', 'danger', fn);
    else fn();
  };
  forms['user-coupon'] = async function (d, form) {
    if (!d.coupon) { S.toast('Kupon seçin', 'warn'); return; }
    const r = await Adm.post('/api/admin/users/' + form.dataset.id, { coupon: d.coupon }, d.coupon + ' kuponu müşteriye atandı');
    if (!r) return; Adm.mutate(Adm.state.users, r.user); Adm.refreshDrawer(); Adm.render();
  };
  forms['user-note'] = async function (d, form) {
    const r = await Adm.post('/api/admin/users/' + form.dataset.id, { note: d.note }, 'Not kaydedildi');
    if (!r) return; Adm.mutate(Adm.state.users, r.user); Adm.refreshDrawer(); Adm.render();
  };

  /* ================================================================== */
  /* BÖLGELER, KÖYLER VE TURLAR                                          */
  /* ================================================================== */
  function dateList() {
    const out = []; const t = new Date(); t.setHours(0, 0, 0, 0);
    for (let i = 0; i < 4; i++) {
      const d = new Date(t.getTime() + i * 86400000);
      out.push({ ymd: S.ymd(d), label: i === 0 ? 'Bugün' : i === 1 ? 'Yarın' : d.toLocaleDateString('tr-TR', { weekday: 'short', day: 'numeric', month: 'short' }), dow: ((d.getDay() + 6) % 7) + 1 });
    }
    return out;
  }
  Adm.dateList = dateList;

  const RUN_LABEL = { planned: 'Planlandı', active: 'Aktif', delayed: 'Gecikti', done: 'Tamamlandı', cancelled: 'İptal' };

  Views.zones = {
    render() {
      const st = Adm.state, canManage = Adm.can('manage') || Adm.can('dispatch');
      const dates = dateList();
      if (!dates.some((d) => d.ymd === Adm.f.zones.date)) Adm.f.zones.date = dates[0].ymd;
      const selDate = dates.find((d) => d.ymd === Adm.f.zones.date);

      const zoneCards = '<div class="grid g3">' + st.zones.map((z) => {
        const vills = st.villages.filter((v) => v.zoneId === z.id);
        return '<div class="zone-card" style="--zc:' + z.color + '">' +
          '<div class="row between"><div class="row gap-8"><span class="c-ava" style="width:36px;height:36px;border-radius:11px;font-size:13px;background:' + z.color + '">' + esc(z.id.replace('z', '')) + '</span><div><b style="font-size:15.5px">' + esc(z.name.tr) + '</b><div class="tiny muted">' + esc(z.mode === 'runs' ? 'Tur saatli teslimat' : 'Sürekli teslimat') + ' · kapasite ' + z.capacity + '</div></div></div>' + Adm.stChip(z.active ? 'active' : 'closed') + '</div>' +
          '<div class="row wrap gap-6"><span class="chip c-gray">' + icon('truck', 12) + 'Ücret ' + money(z.fee) + '</span><span class="chip c-gray">Min. ' + money(z.minOrder) + '</span><span class="chip c-gray">' + icon('clock', 12) + '~' + Adm.etaText(z.etaMin) + '</span></div>' +
          '<div class="row wrap gap-4">' + Adm.DAYS.slice(1).map((d, i) => '<span class="z-flag' + ((z.serviceDays || []).indexOf(i + 1) >= 0 ? ' on' : '') + '">' + d + '</span>').join('') + '</div>' +
          '<div class="small muted">' + (z.mode === 'runs' ? 'Turlar: ' + (z.departures || []).join(', ') : 'Tüm gün talebe göre') + ' · ' + vills.length + ' köy</div>' +
          '<div class="small muted clamp2">' + vills.map((v) => esc(v.name.tr)).join(', ') + '</div>' +
          (canManage ? '<div class="row gap-6"><button type="button" class="btn sm" data-act="zone-edit" data-id="' + z.id + '">' + icon('edit', 14) + 'Düzenle</button><button type="button" class="btn sm" data-act="zone-toggle" data-id="' + z.id + '">' + icon(z.active ? 'pause' : 'play', 14) + (z.active ? 'Pasifleştir' : 'Aktifleştir') + '</button></div>' : '') +
        '</div>';
      }).join('') + '</div>';

      const villageRows = st.villages.map((v) => {
        const z = v.zoneId ? Adm.zone(v.zoneId) : null;
        return '<tr data-vid="' + v.id + '"><td><b>' + esc(v.name.tr) + '</b><div class="sub">' + esc(v.name.bg || '') + ' · ' + v.x + ', ' + v.y + '</div></td>' +
          '<td><select class="select sm" name="zoneId"><option value="">— Hizmet dışı —</option>' + st.zones.map((x) => '<option value="' + x.id + '"' + (v.zoneId === x.id ? ' selected' : '') + '>' + esc(x.name.tr) + '</option>').join('') + '</select></td>' +
          '<td><label class="sw green"><input type="checkbox" name="active"' + (v.active ? ' checked' : '') + '><span class="sw-ui"></span></label></td>' +
          '<td><input class="input sm" name="pickupPoint" value="' + esc(v.pickupPoint || '') + '" placeholder="Örn. Bakkal İvan"></td>' +
          '<td class="right">' + (canManage ? '<button type="button" class="btn sm primary" data-act="village-save" data-id="' + v.id + '">' + icon('check', 14) + 'Kaydet</button>' : '') + '</td></tr>';
      }).join('');

      const runs = st.runs.filter((r) => r.date === selDate.ymd).sort((a, b) => (a.departTime + a.zoneId).localeCompare(b.departTime + b.zoneId));
      const runCards = runs.length ? '<div class="grid g3">' + runs.map((r) => {
        const z = Adm.zone(r.zoneId); const c = r.courierId ? Adm.courier(r.courierId) : null;
        const ords = (r.orderIds || []).map((id) => st.orders.find((o) => o.id === id)).filter((o) => o && o.status !== 'cancelled' && o.status !== 'rejected');
        const pct = Math.min(100, Math.round((ords.length / Math.max(1, r.capacity || 15)) * 100));
        const rc = r.status === 'active' ? '#2B8A5C' : r.status === 'delayed' ? '#D9900F' : r.status === 'cancelled' ? '#DC3B3B' : r.status === 'done' ? '#9A8F83' : (z ? z.color : '#8A7F73');
        return '<div class="run-card" style="--rc:' + rc + '">' +
          '<div class="row between top"><div><div class="rtime">' + esc(r.departTime) + '</div><div class="semibold" style="color:' + (z ? z.color : 'inherit') + '">' + esc(z ? z.name.tr : r.zoneId) + '</div><div class="rcut">Kesim ' + esc(r.cutoffTime) + ' · <b data-cd-date="' + r.date + '" data-cd-time="' + r.cutoffTime + '">' + Adm.cdText(r.date, r.cutoffTime) + '</b></div></div>' + Adm.stChip(r.status, true) + '</div>' +
          '<div><div class="row between small muted"><span>' + ords.length + ' / ' + r.capacity + ' sipariş</span><span>' + pct + '% doluluk</span></div><div class="progress mt-8" style="margin-top:4px"><i style="width:' + pct + '%;background:' + rc + '"></i></div></div>' +
          (canManage ? '<div class="row gap-6"><select class="select sm grow" data-change="run-courier" data-id="' + r.id + '"><option value="">Kurye ata…</option>' + st.couriers.map((x) => '<option value="' + x.id + '"' + (r.courierId === x.id ? ' selected' : '') + '>' + esc(x.name) + ' · ' + esc(Adm.STATUS[x.status].t) + '</option>').join('') + '</select></div>' +
          '<div class="row wrap gap-6">' + (r.status === 'planned' ? '<button type="button" class="btn green sm" data-act="run-status" data-id="' + r.id + '" data-status="active">' + icon('play', 14) + 'Başlat</button>' : '') +
            (r.status === 'planned' || r.status === 'active' ? '<button type="button" class="btn sm" data-act="run-status" data-id="' + r.id + '" data-status="delayed">' + icon('clock', 14) + 'Gecikti</button><button type="button" class="btn danger-soft sm" data-act="run-status" data-id="' + r.id + '" data-status="cancelled">' + icon('x', 14) + 'İptal</button>' : '') +
            (r.status === 'done' ? '<span class="hint">' + icon('checkCircle', 13) + ' Teslim edildi · ' + (c ? esc(c.name) : 'Kurye kaydı yok') + '</span>' : '') + '</div>' : '<div class="small muted">' + (c ? icon('bike', 13) + ' ' + esc(c.name) : icon('alert', 13) + ' Kurye atanmadı') + '</div>') +
          '<div class="run-orders">' + (ords.length ? ords.map((o) => '<div class="run-order" data-act="open-order" data-id="' + o.id + '"><b>' + esc(o.no) + '</b><span class="grow ellipsis">' + esc(o.userName) + ' · ' + esc(Adm.vName(o.villageId)) + '</span><span class="mono">' + money(o.total) + '</span>' + Adm.stChip(o.status) + '</div>').join('') : '<div class="tiny muted" style="padding:2px 0">Bu tura bağlı sipariş yok.</div>') + '</div>' +
        '</div>';
      }).join('') + '</div>' : Adm.empty('truck', 'Bu gün için tur yok', (selDate.dow === 2 || selDate.dow === 5) ? 'Yeni tur oluşturabilirsiniz.' : 'Uzak köyler yalnızca Salı ve Cuma günleri hizmet alır.');

      return '<div class="page-head"><div><h2>Teslimat bölgeleri</h2><p>3 bölge · ' + st.villages.filter((v) => v.active).length + ' aktif köy · ' + st.villages.filter((v) => !v.active).length + ' hizmet dışı</p></div></div>' + zoneCards +

        '<div class="card mt-20"><div class="card-head"><div><div class="card-title">' + icon('truck', 17) + 'Turlar</div><div class="card-sub">Köy turlarını izleyin, kurye atayın; gecikme veya iptal durumunda müşterilere otomatik bildirim gider.</div></div>' +
          '<div class="row wrap gap-8"><div class="pills">' + dates.map((d) => '<button type="button" class="pill' + (d.ymd === selDate.ymd ? ' active' : '') + '" data-act="run-date" data-date="' + d.ymd + '">' + d.label + '</button>').join('') + '</div>' +
          (canManage ? '<button type="button" class="btn primary sm" data-act="run-new">' + icon('plus', 15) + 'Yeni Tur</button>' : '') + '</div></div>' +
          '<div class="card-body">' + runCards + '</div></div>' +

        '<div class="card mt-20"><div class="card-head"><div><div class="card-title">' + icon('mapPin', 17) + 'Köyler</div><div class="card-sub">Her köy bir teslimat bölgesine atanır. Bölgesi olmayan köyler hizmet dışıdır ve bekleme listesine talep toplar.</div></div></div>' +
          '<div class="card-body"><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Köy</th><th>Bölge</th><th>Aktif</th><th>Teslim noktası (bakkal / kahve)</th><th class="right">İşlem</th></tr></thead><tbody>' + villageRows + '</tbody></table></div></div></div>';
    }
  };

  actions['run-date'] = (el) => { Adm.f.zones.date = el.dataset.date; Adm.render(); };
  actions['run-status'] = async (el) => {
    const r0 = Adm.state.runs.find((r) => r.id === el.dataset.id); if (!r0) return;
    const status = el.dataset.status;
    const body = { status };
    if (status === 'delayed') body.note = 'Hava koşulları / yoğunluk nedeniyle turda gecikme bekleniyor.';
    if (status === 'cancelled') body.note = 'Tur iptal edildi.';
    const r = await Adm.post('/api/admin/runs/' + r0.id, body, 'Tur ' + (RUN_LABEL[status] || status).toLocaleLowerCase('tr'));
    if (!r) return; Adm.mutate(Adm.state.runs, r.run); Adm.render();
  };
  changes['run-courier'] = async (el) => {
    const r = await Adm.post('/api/admin/runs/' + el.dataset.id, { courierId: el.value || null });
    if (!r) { Adm.render(); return; }
    Adm.mutate(Adm.state.runs, r.run);
    S.toast(r.run.courierId ? 'Tura ' + (Adm.cName(r.run.courierId) || 'kurye') + ' atandı' : 'Kurye ataması kaldırıldı', 'success', 1800);
    Adm.render();
  };
  actions['run-new'] = () => {
    const st = Adm.state; const dates = dateList();
    Adm.openModal({
      title: icon('plus', 18) + ' Yeni Tur',
      body: '<form data-form="run-save" class="col gap-12">' +
        '<div class="grid g2" style="gap:12px">' +
          '<div class="field"><label>Tarih</label><select class="select" name="date" required>' + dates.map((d) => '<option value="' + d.ymd + '"' + (d.ymd === Adm.f.zones.date ? ' selected' : '') + '>' + d.label + ' (' + d.ymd + ')</option>').join('') + '</select></div>' +
          '<div class="field"><label>Kalkış saati</label><input class="input" type="time" name="departTime" value="18:30" required></div>' +
          '<div class="field"><label>Bölge</label><select class="select" name="zoneId" required>' + st.zones.map((z) => '<option value="' + z.id + '">' + esc(z.name.tr) + '</option>').join('') + '</select></div>' +
          '<div class="field"><label>Kurye (opsiyonel)</label><select class="select" name="courierId"><option value="">Sonra ata</option>' + st.couriers.map((c) => '<option value="' + c.id + '">' + esc(c.name) + '</option>').join('') + '</select></div>' +
        '</div>' +
        '<div class="hint">' + icon('info', 13) + ' Sipariş kesim saati kalkıştan 90 dk önce olarak otomatik hesaplanır.</div>' +
        '<div class="row" style="justify-content:flex-end"><button type="button" class="btn" data-act="close-modal">Vazgeç</button><button type="submit" class="btn primary">' + icon('check', 15) + 'Turu Oluştur</button></div>' +
      '</form>'
    });
  };
  forms['run-save'] = async function (d) {
    const r = await Adm.post('/api/admin/runs', { date: d.date, departTime: d.departTime, zoneId: d.zoneId, courierId: d.courierId || null }, 'Tur oluşturuldu');
    if (!r) return;
    Adm.mutate(Adm.state.runs, r.run); Adm.f.zones.date = d.date; Adm.closeModal(true); Adm.render();
  };

  actions['zone-edit'] = (el) => {
    const z = Adm.zone(el.dataset.id); if (!z) return;
    Adm.openModal({
      title: icon('edit', 18) + ' ' + esc(z.name.tr), wide: true,
      body: '<form data-form="zone-save" data-id="' + z.id + '" class="col gap-12">' +
        '<div class="grid g4" style="gap:12px">' +
          '<div class="field"><label>Teslimat ücreti (€)</label><input class="input" type="number" step="0.01" min="0" name="fee" value="' + z.fee + '" required></div>' +
          '<div class="field"><label>Minimum sipariş (€)</label><input class="input" type="number" step="0.5" min="0" name="minOrder" value="' + z.minOrder + '" required></div>' +
          '<div class="field"><label>Tahmini süre (dk)</label><input class="input" type="number" min="5" name="etaMin" value="' + z.etaMin + '" required></div>' +
          '<div class="field"><label>Tur kapasitesi</label><input class="input" type="number" min="1" name="capacity" value="' + (z.capacity || 15) + '" required></div>' +
        '</div>' +
        '<div class="grid g2" style="gap:12px">' +
          '<div class="field"><label>Teslimat modeli</label><select class="select" name="mode"><option value="continuous"' + (z.mode === 'continuous' ? ' selected' : '') + '>Sürekli (talebe göre)</option><option value="runs"' + (z.mode === 'runs' ? ' selected' : '') + '>Tur saatli</option></select></div>' +
          '<div class="field"><label>Tur kalkış saatleri (virgülle)</label><input class="input" name="departures" value="' + esc((z.departures || []).join(', ')) + '" placeholder="12:00, 18:30"></div>' +
        '</div>' +
        '<div class="field"><label>Hizmet günleri</label><div class="row wrap gap-6">' + Adm.DAYS.slice(1).map((d, i) => '<label class="sw"><input type="checkbox" name="day_' + (i + 1) + '"' + ((z.serviceDays || []).indexOf(i + 1) >= 0 ? ' checked' : '') + '><span class="sw-ui"></span><span class="sw-label">' + d + '</span></label>').join('') + '</div></div>' +
        '<div class="field"><label>Açıklama</label><input class="input" name="description" value="' + esc(z.description || '') + '"></div>' +
        '<div class="row" style="justify-content:flex-end"><button type="button" class="btn" data-act="close-modal">Vazgeç</button><button type="submit" class="btn primary">' + icon('check', 15) + 'Kaydet</button></div>' +
      '</form>'
    });
  };
  forms['zone-save'] = async function (d, form) {
    const days = []; for (let i = 1; i <= 7; i++) { const cb = form.querySelector('[name=day_' + i + ']'); if (cb && cb.checked) days.push(i); }
    const departures = (d.departures || '').split(',').map((s) => s.trim()).filter((s) => /^\d{1,2}:\d{2}$/.test(s)).map((s) => s.padStart(5, '0'));
    const body = { fee: Number(d.fee), minOrder: Number(d.minOrder), etaMin: Number(d.etaMin), capacity: Number(d.capacity), mode: d.mode, departures: departures, serviceDays: days, description: d.description };
    const r = await Adm.post('/api/admin/zones/' + form.dataset.id, body, 'Bölge güncellendi');
    if (!r) return;
    Adm.mutate(Adm.state.zones, r.zone); Adm.closeModal(true); Adm.render();
  };
  actions['zone-toggle'] = async (el) => {
    const z = Adm.zone(el.dataset.id); if (!z) return;
    const r = await Adm.post('/api/admin/zones/' + z.id, { active: !z.active }, z.name.tr + (z.active ? ' pasifleştirildi' : ' aktifleştirildi'));
    if (!r) return; Adm.mutate(Adm.state.zones, r.zone); Adm.render();
  };
  actions['village-save'] = async (el) => {
    const tr = el.closest('tr'); if (!tr) return;
    const zoneId = tr.querySelector('[name=zoneId]').value || null;
    const active = tr.querySelector('[name=active]').checked;
    const pickupPoint = tr.querySelector('[name=pickupPoint]').value.trim() || null;
    const r = await Adm.post('/api/admin/villages/' + el.dataset.id, { zoneId: zoneId, active: active && !!zoneId, pickupPoint: pickupPoint }, 'Köy güncellendi');
    if (!r) return;
    Adm.mutate(Adm.state.villages, r.village); Adm._animKey = Adm.view; Adm.render();
  };
})();
