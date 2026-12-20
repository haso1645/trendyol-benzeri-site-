/* SOFRA Yönetim - Pano (Dashboard) */
(function () {
  'use strict';
  const S = window.Sofra, Adm = window.Adm;
  const esc = S.esc, money = S.money, icon = S.icon;
  const Views = Adm.Views, actions = Adm.actions;

  Adm.ui.dashPeriod = Adm.ui.dashPeriod || 'today';

  function sum(arr) { return arr.reduce((s, o) => s + o.total, 0); }
  function valid(o) { return o.status !== 'cancelled' && o.status !== 'rejected'; }

  Views.dashboard = {
    render() {
      const st = Adm.state, now = Date.now();
      const period = Adm.ui.dashPeriod;
      const dayStart = new Date(); dayStart.setHours(0, 0, 0, 0);
      const len = period === 'today' ? Math.max(3600000, now - dayStart.getTime()) : (period === '7' ? 7 : 30) * 86400000;
      const from = period === 'today' ? dayStart.getTime() : now - len;
      const inRange = (o, a, b) => { const t = new Date(o.createdAt).getTime(); return t >= a && t < b; };
      const cur = st.orders.filter((o) => inRange(o, from, now + 1) && valid(o));
      const prev = st.orders.filter((o) => inRange(o, from - len, from) && valid(o));
      const revenue = sum(cur), prevRevenue = sum(prev);
      const avg = cur.length ? revenue / cur.length : 0;
      const prevAvg = prev.length ? sum(prev) / prev.length : 0;
      const delta = prevRevenue > 0 ? Math.round(((revenue - prevRevenue) / prevRevenue) * 100) : (revenue > 0 ? 100 : 0);
      const deltaCount = prev.length > 0 ? Math.round(((cur.length - prev.length) / prev.length) * 100) : (cur.length > 0 ? 100 : 0);
      const periodLabel = period === 'today' ? 'düne göre' : (period === '7' ? 'önceki 7 güne göre' : 'önceki 30 güne göre');

      // Anlık göstergeler
      const active = st.orders.filter((o) => Adm.ACTIVE_STATUSES.indexOf(o.status) >= 0);
      const waiting = active.filter((o) => o.status === 'new');
      const delayed = active.filter(Adm.isDelayed);
      const onlineCouriers = st.couriers.filter((c) => c.status !== 'offline');
      const openMerchants = st.merchants.filter((m) => Adm.isOpenNow(m));
      const openTickets = st.tickets.filter((t) => t.status === 'open');
      const todayValid = st.orders.filter((o) => Adm.isToday(o.createdAt) && valid(o));
      const todayRevenue = sum(todayValid);

      // Uyarılar
      const alerts = [];
      waiting.filter((o) => Adm.ageMin(o.createdAt) > 5).forEach((o) => {
        alerts.push({ c: 'red', ic: 'alert', html: '<b>' + esc(o.no) + '</b> ' + Math.round(Adm.ageMin(o.createdAt)) + ' dk’dır onay bekliyor · ' + esc(o.merchantName), act: 'goto-order', id: o.id });
      });
      active.filter((o) => o.status === 'onway' && Adm.isDelayed(o)).forEach((o) => {
        alerts.push({ c: 'amber', ic: 'clock', html: '<b>' + esc(o.no) + '</b> yolda gecikme: ' + Math.round(Adm.ageMin(o.onwayAt || o.createdAt)) + ' dk (tahmini ' + (o.etaMin || 30) + ' dk)', act: 'goto-order', id: o.id });
      });
      const todayRuns = st.runs.filter((r) => r.date === S.ymd() && (r.status === 'planned' || r.status === 'active'));
      todayRuns.filter((r) => !r.courierId).forEach((r) => {
        alerts.push({ c: 'red', ic: 'bike', html: '<b>' + esc(Adm.zName(r.zoneId)) + ' ' + esc(r.departTime) + '</b> turuna kurye atanmadı', act: 'goto-zones' });
      });
      openTickets.slice(0, 2).forEach((t) => {
        alerts.push({ c: 'blue', ic: 'message', html: 'Destek: <b>' + esc(t.subject) + '</b> açık (' + Math.round(Adm.ageMin(t.createdAt)) + ' dk)', act: 'goto-support', id: t.id });
      });
      const withCash = st.couriers.filter((c) => c.cashBalance > 0);
      if (withCash.length) alerts.push({ c: 'amber', ic: 'banknote', html: 'Kuryelerde teslim edilmemiş <b>' + money(withCash.reduce((s, c) => s + c.cashBalance, 0)) + '</b> nakit var (' + withCash.map((c) => esc(c.name.split(' ')[0])).join(', ') + ')', act: 'goto-couriers' });
      (st.waitlist || []).slice(0, 1).forEach((w) => {
        const c = (st.waitlist || []).length;
        alerts.push({ c: 'blue', ic: 'mapPin', html: 'Bekleme listesinde <b>' + c + '</b> talep var (' + Array.from(new Set((st.waitlist || []).map((x) => x.villageName))).join(', ') + ')', act: 'goto-content' });
      });
      st.merchants.filter((m) => m.status === 'pending').forEach((m) => alerts.push({ c: 'blue', ic: 'store', html: 'İşletme başvurusu: <b>' + esc(m.name) + '</b> onay bekliyor', act: 'goto-merchants' }));
      if (!alerts.length) alerts.push({ c: 'green', ic: 'checkCircle', html: 'Her şey yolunda — bekleyen uyarı yok.', act: null });

      // Saatlik grafik
      const hours = []; for (let h = 10; h <= 23; h++) hours.push(h);
      const countAt = (dayOffset, h) => st.orders.filter((o) => {
        const d = new Date(o.createdAt); const y = new Date(now - dayOffset * 86400000);
        return valid(o) && d.getHours() === h && S.ymd(d) === S.ymd(y);
      }).length;
      const todayVals = hours.map((h) => countAt(0, h));
      const yestVals = hours.map((h) => countAt(1, h));
      const hourly = Adm.charts.lineArea({
        labels: hours.map((h) => h + ':00'),
        series: [{ name: 'Bugün', color: '#E8590C', values: todayVals }, { name: 'Dün', color: '#9A8F83', values: yestVals }],
        height: 240
      });

      // Bölge geliri
      const zoneItems = st.zones.map((z) => ({ label: z.name.tr, value: cur.filter((o) => o.zoneId === z.id).reduce((s, o) => s + o.total, 0), color: z.color })).sort((a, b) => b.value - a.value);
      // Kaynak donut
      const srcItems = Object.keys(Adm.SOURCES).map((k) => ({ label: Adm.SOURCES[k].t, value: cur.filter((o) => (o.source || 'app') === k).length, color: { app: '#E8590C', phone: '#2F7FE8', whatsapp: '#2B8A5C', viber: '#7C5CFC', facebook: '#0E9BC4' }[k] })).filter((x) => x.value > 0);
      // Ödeme
      const payParts = Object.keys(Adm.PAY).map((k) => ({ label: Adm.PAY[k].t, value: cur.filter((o) => o.paymentMethod === k).length, color: Adm.PAY[k].c }));
      // En iyi işletmeler
      const merMap = {};
      cur.forEach((o) => { merMap[o.merchantId] = (merMap[o.merchantId] || 0) + o.total; });
      const topMer = Object.keys(merMap).map((id) => { const m = Adm.merchant(id); return { label: m.emoji + ' ' + m.name, value: merMap[id] }; }).sort((a, b) => b.value - a.value).slice(0, 5);

      const kpi = (cls, ic, label, valHtml, sub) =>
        '<div class="kpi ' + cls + '"><div class="kpi-top"><span class="kpi-label">' + label + '</span><span class="kpi-ico">' + icon(ic, 18) + '</span></div>' +
        '<div class="kpi-val">' + valHtml + '</div><div class="kpi-sub">' + (sub || '') + '</div></div>';
      const upDown = (d, label) => '<span class="' + (d >= 0 ? 'up' : 'down') + '">' + (d >= 0 ? '▲' : '▼') + ' ' + Math.abs(d) + '%</span> ' + label;

      const latest = st.orders.slice().sort(Adm.byNewest).slice(0, 7);

      return '' +
        '<div class="page-head"><div><h2>Günlük özet</h2><p>Bugün ' + todayValid.length + ' geçerli sipariş · ' + money(todayRevenue) + ' ciro · Son güncelleme ' + S.fmtTime(new Date().toISOString()) + '</p></div>' +
          '<div class="pills">' + [['today', 'Bugün'], ['7', '7 gün'], ['30', '30 gün']].map((p) => '<button type="button" class="pill' + (period === p[0] ? ' active' : '') + '" data-act="dash-period" data-period="' + p[0] + '">' + p[1] + '</button>').join('') + '</div></div>' +

        '<div class="kpi-grid">' +
          kpi('hot', 'cart', 'Sipariş (' + (period === 'today' ? 'bugün' : period + ' gün') + ')', '<span data-count="' + cur.length + '" data-fmt="int">' + cur.length + '</span>', upDown(deltaCount, periodLabel)) +
          kpi('green', 'wallet', 'Ciro', '<span data-count="' + revenue + '" data-fmt="money">' + money(revenue) + '</span>', upDown(delta, periodLabel)) +
          kpi('blue', 'receipt', 'Ortalama sepet', '<span data-count="' + avg + '" data-fmt="money">' + money(avg) + '</span>', '<span class="' + (avg >= prevAvg ? 'up' : 'down') + '">' + (avg >= prevAvg ? '▲' : '▼') + ' ' + Math.abs(prevAvg ? Math.round(((avg - prevAvg) / prevAvg) * 100) : 0) + '%</span> ' + periodLabel) +
          kpi('violet', 'activity', 'Aktif sipariş', '<span data-count="' + active.length + '">' + active.length + '</span>', 'Şu an hazırlanan / yolda') +
        '</div>' +

        '<div class="kpi-grid mt-16">' +
          kpi('amber', 'clock', 'Onay bekleyen', '<span data-count="' + waiting.length + '">' + waiting.length + '</span>', waiting.length ? 'En eski ' + Math.round(Math.max.apply(null, waiting.map((o) => Adm.ageMin(o.createdAt)))) + ' dk önce' : 'Bekleyen yok') +
          kpi('red', 'alert', 'Gecikmeli sipariş', '<span data-count="' + delayed.length + '">' + delayed.length + '</span>', delayed.length ? 'SLA eşiği aşıldı' : 'Gecikme yok') +
          kpi('teal', 'bike', 'Çevrimiçi kurye', '<span data-count="' + onlineCouriers.length + '">' + onlineCouriers.length + ' / ' + st.couriers.length + '</span>', onlineCouriers.filter((c) => c.status === 'busy').length + ' kurye şu an görevde') +
          kpi('green', 'store', 'Açık işletme', '<span data-count="' + openMerchants.length + '">' + openMerchants.length + ' / ' + st.merchants.filter((m) => m.status === 'active').length + '</span>', openTickets.length + ' açık destek bileti') +
        '</div>' +

        '<div class="grid g-2-1 mt-16">' +
          '<div class="card"><div class="card-head"><div><div class="card-title">' + icon('barChart', 17) + 'Saatlik siparişler</div><div class="card-sub">Bugün ile dünün aynı saatleri (10:00 – 23:00)</div></div>' +
            '<div class="chart-legend"><span><i class="legend-dot" style="background:#E8590C"></i>Bugün</span><span><i class="legend-dot" style="background:#9A8F83"></i>Dün</span></div></div>' +
            '<div class="card-body">' + hourly + '</div></div>' +
          '<div class="card"><div class="card-head"><div class="card-title">' + icon('bell', 17) + 'Uyarılar</div><span class="chip ' + (alerts.length > 1 ? 'c-red' : 'c-green') + '">' + alerts.length + ' madde</span></div>' +
            '<div class="card-body alert-box">' + alerts.map((a) => (a.act ? '<div class="alert-item ' + a.c + '" style="cursor:pointer" data-act="' + a.act + '"' + (a.id ? ' data-id="' + a.id + '"' : '') + '>' : '<div class="alert-item ' + a.c + '">') + icon(a.ic, 17) + '<span class="grow">' + a.html + '</span>' + (a.act ? icon('chevronRight', 15) : '') + '</div>').join('') + '</div></div>' +
        '</div>' +

        '<div class="grid g2 mt-16">' +
          '<div class="card"><div class="card-head"><div><div class="card-title">' + icon('map', 17) + 'Bölge bazlı ciro</div><div class="card-sub">' + (period === 'today' ? 'Bugün' : 'Son ' + period + ' gün') + ' · geçerli siparişler</div></div></div><div class="card-body">' + Adm.charts.hbars(zoneItems, { money: true }) + '</div></div>' +
          '<div class="card"><div class="card-head"><div><div class="card-title">' + icon('zap', 17) + 'Sipariş kaynağı</div><div class="card-sub">Uygulama, telefon ve mesaj kanalları</div></div></div><div class="card-body">' + Adm.charts.donut(srcItems, { center: cur.length, centerSub: 'sipariş' }) + '</div></div>' +
        '</div>' +

        '<div class="grid g2 mt-16">' +
          '<div class="card"><div class="card-head"><div class="card-title">' + icon('banknote', 17) + 'Ödeme yöntemleri</div></div><div class="card-body">' + Adm.charts.stackBar(payParts) +
            '<div class="mt-16"><div class="card-title" style="font-size:14px">' + icon('flame', 15) + 'En çok ciro yapan işletmeler</div><div class="mt-12">' + Adm.charts.hbars(topMer, { money: true }) + '</div></div></div></div>' +
          '<div class="card"><div class="card-head"><div class="card-title">' + icon('receipt', 17) + 'Son siparişler</div><button class="btn ghost sm" data-act="nav" data-view="orders">Tümü ' + icon('arrowRight', 14) + '</button></div><div class="card-body" style="padding-top:6px">' +
            (latest.length ? latest.map((o) => '<div class="latest-row' + (Adm.ui.flash[o.id] && Date.now() - Adm.ui.flash[o.id] < 4000 ? ' new-row' : '') + '" data-act="goto-order" data-id="' + o.id + '">' +
              '<span class="od-emoji" style="width:34px;height:34px;font-size:18px;border-radius:11px">' + (o.merchantEmoji || '🍽️') + '</span>' +
              '<div class="grow"><div class="semibold">' + esc(o.no) + ' · ' + esc(o.userName) + '</div><div class="tiny muted">' + esc(o.merchantName) + ' · ' + esc(Adm.vName(o.villageId)) + ' · ' + S.fmtTime(o.createdAt) + '</div></div>' +
              '<b class="mono">' + money(o.total) + '</b>' + Adm.stChip(o.status) + '</div>').join('') : Adm.empty('receipt', 'Henüz sipariş yok')) +
          '</div></div>' +
        '</div>';
    }
  };

  actions['dash-period'] = (el) => { Adm.ui.dashPeriod = el.dataset.period; Adm.render(); };
  actions['goto-order'] = (el) => { Adm.ui.selectedOrder = el.dataset.id; Adm.go('dispatch'); };
  actions['goto-zones'] = () => Adm.go('zones');
  actions['goto-support'] = (el) => { Adm.ui.ticketId = el.dataset.id || null; Adm.go('support'); };
  actions['goto-couriers'] = () => Adm.go('couriers');
  actions['goto-content'] = () => Adm.go('content');
  actions['goto-merchants'] = () => Adm.go('merchants');
})();
