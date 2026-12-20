/* SOFRA Yönetim - Finans & Raporlar */
(function () {
  'use strict';
  const S = window.Sofra, Adm = window.Adm;
  const esc = S.esc, money = S.money, icon = S.icon;
  const Views = Adm.Views, actions = Adm.actions;
  const sum = (arr, f) => arr.reduce((s, o) => s + (f ? f(o) : o.total), 0);
  const r2 = (n) => Math.round(n * 100) / 100;
  Adm.ui.finPeriod = Adm.ui.finPeriod || 7;
  Adm.ui.repPeriod = Adm.ui.repPeriod || 7;

  function inLastDays(iso, days) { return iso && new Date(iso).getTime() >= Date.now() - days * 86400000; }
  function couponOf(o) { return o.couponCode ? Adm.state.coupons.find((c) => c.code === o.couponCode) : null; }

  /* ================================================================== */
  /* FİNANS                                                              */
  /* ================================================================== */
  Views.finance = {
    render() {
      const st = Adm.state, days = Adm.ui.finPeriod;
      const delivered = st.orders.filter((o) => o.status === 'delivered' && inLastDays(o.deliveredAt || o.createdAt, days));
      const gross = sum(delivered);
      const subtotalSum = sum(delivered, (o) => o.subtotal);
      const deliveryRev = sum(delivered, (o) => Math.max(0, (o.deliveryFee || 0) - (o.deliveryDiscount || 0)));
      let commission = 0, platformDisc = 0, merchantDisc = 0;
      delivered.forEach((o) => {
        const m = Adm.merchant(o.merchantId);
        commission += o.subtotal * (m.commissionRate || 0) / 100;
        const d = (o.discount || 0) + (o.deliveryDiscount || 0);
        const c = couponOf(o);
        if (c && c.funding === 'merchant') merchantDisc += d; else platformDisc += d;
      });
      commission = r2(commission); platformDisc = r2(platformDisc); merchantDisc = r2(merchantDisc);
      const net = r2(commission + deliveryRev - platformDisc);
      const avgCommissionRate = subtotalSum > 0 ? (commission / subtotalSum) * 100 : 0;

      // Günlük ciro
      const dayLabels = [], dayVals = [];
      for (let i = days - 1; i >= 0; i--) {
        const d = new Date(Date.now() - i * 86400000);
        const key = S.ymd(d);
        dayLabels.push(S.pad2(d.getDate()) + '.' + S.pad2(d.getMonth() + 1));
        dayVals.push(r2(sum(delivered.filter((o) => S.ymd(new Date(o.deliveredAt || o.createdAt)) === key))));
      }
      const dailyChart = Adm.charts.barsV(dayLabels.map((l, i) => ({ label: l, value: dayVals[i] })), { money: true, height: 210, showValues: days <= 7 });

      // Ödeme dağılımı
      const payParts = Object.keys(Adm.PAY).map((k) => ({ label: Adm.PAY[k].t, value: r2(sum(delivered.filter((o) => o.paymentMethod === k))), color: Adm.PAY[k].c }));
      const cashTotal = payParts[0].value;

      // İşletme hakedişleri
      const byMer = {};
      delivered.forEach((o) => {
        const b = byMer[o.merchantId] || (byMer[o.merchantId] = { gross: 0, subtotal: 0, count: 0, mDisc: 0 });
        b.gross += o.total; b.subtotal += o.subtotal; b.count += 1;
        const c = couponOf(o); if (c && c.funding === 'merchant') b.mDisc += (o.discount || 0) + (o.deliveryDiscount || 0);
      });
      const payoutRows = Object.keys(byMer).map((id) => {
        const m = Adm.merchant(id), b = byMer[id];
        const comm = r2(b.subtotal * (m.commissionRate || 0) / 100);
        return { m: m, count: b.count, gross: r2(b.gross), comm: comm, mDisc: r2(b.mDisc), net: r2(b.gross - comm - b.mDisc) };
      }).sort((a, b) => b.gross - a.gross);
      const payoutTable = '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>İşletme</th><th class="num">Sipariş</th><th class="num">Brüt ciro</th><th class="num">Komisyon</th><th class="num">İşletme indirimi</th><th class="num">Net hakediş</th></tr></thead><tbody>' +
        (payoutRows.length ? payoutRows.map((r) => '<tr><td><div class="row gap-8"><span class="od-emoji" style="width:32px;height:32px;font-size:17px;border-radius:10px">' + r.m.emoji + '</span><div><div class="semibold">' + esc(r.m.name) + '</div><div class="sub">Komisyon %' + r.m.commissionRate + '</div></div></div></td>' +
          '<td class="num">' + r.count + '</td><td class="num bold">' + money(r.gross) + '</td><td class="num" style="color:var(--green)">−' + money(r.comm) + '</td><td class="num" style="color:var(--red)">−' + money(r.mDisc) + '</td><td class="num bold">' + money(r.net) + '</td></tr>').join('') : '<tr><td colspan="6">' + Adm.empty('wallet', 'Bu dönemde teslim edilmiş sipariş yok') + '</td></tr>') + '</tbody></table></div>';

      const cashCouriers = st.couriers.filter((c) => (c.cashBalance || 0) > 0);
      const cashLog = (st.cashLog || []).slice(0, 8);

      /* --- İşletmelere ödemeler: gönder + dijital imza --- */
      const hos = (st.handovers || []).slice().sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
      const usedHo = new Set(); hos.forEach((h) => (h.orderIds || []).forEach((id) => usedHo.add(id)));
      const eligFor = (merchantId, method) => {
        const m = Adm.merchant(merchantId) || {};
        const ords = st.orders.filter((o) => o.merchantId === merchantId && o.status === 'delivered' && o.paymentMethod === method && !usedHo.has(o.id));
        const sales = r2(ords.reduce((s, o) => s + (o.subtotal - (o.discount || 0)), 0));
        const comm = r2(sales * (m.commissionRate || 0) / 100);
        return { count: ords.length, sales, comm, net: r2(sales - comm) };
      };
      Adm.eligFor = eligFor;
      const hoAwait = hos.filter((h) => h.status === 'offered');
      const hoDone = hos.filter((h) => h.status === 'confirmed');
      const hoMethod = (h) => h.method === 'card'
        ? '<span class="pill" style="background:var(--blue-soft);color:var(--blue);font-weight:700">' + icon('creditCard', 13) + ' Kart → uygulama hesabı</span>'
        : '<span class="pill" style="background:var(--amber-soft);color:#9A6300;font-weight:700">' + icon('banknote', 13) + ' Nakit teslimi (elden)</span>';
      const hoStatus = (h) => h.status === 'confirmed'
        ? '<span class="pill" style="background:var(--green-soft);color:var(--green);font-weight:700">' + icon('checkCircle', 13) + ' İmzalandı ve onaylandı</span>'
        : h.status === 'disputed'
          ? '<span class="pill" style="background:var(--red-soft);color:var(--red);font-weight:700">' + icon('alert', 13) + ' İtiraz edildi</span>'
          : '<span class="pill" style="background:var(--amber-soft);color:#9A6300;font-weight:700">' + icon('clock', 13) + ' ' + (h.method === 'card' ? 'Hesaba aktarıldı · imza bekliyor' : 'Teslim edildi · imza bekliyor') + '</span>';
      const hoRows = hos.map((h) => '<tr>' +
        '<td><b class="mono">' + esc(h.no) + '</b>' + (h.custom ? ' <span class="pill" style="background:var(--violet-soft);color:var(--violet);font-weight:700">Elle tutar</span>' : '') + '</td>' +
        '<td><div class="row gap-8"><span class="od-emoji" style="width:32px;height:32px;font-size:17px;border-radius:10px">' + (h.merchantEmoji || '🏪') + '</span><div><div class="semibold">' + esc(h.merchantName) + '</div><div class="sub">' + S.fmtDateTime(h.createdAt) + ' · ' + (h.ordersCount || 0) + ' sipariş' + (h.note ? ' · ' + esc(h.note) : '') + '</div></div></div></td>' +
        '<td>' + hoMethod(h) + '</td>' +
        '<td class="num bold">' + money(h.amount) + '</td>' +
        '<td>' + hoStatus(h) + '</td>' +
        '<td>' + (h.signature ? '<button type="button" class="btn xs soft" data-act="ho-sign" data-id="' + h.id + '">' + icon('edit', 13) + ' İmzayı gör</button>' : '<span class="muted">—</span>') + '</td>' +
        '<td>' + (h.status === 'confirmed' && h.signerName ? '<div class="semibold small">' + esc(h.signerName) + '</div><div class="sub">' + S.fmtDateTime(h.confirmedAt) + '</div>' : h.status === 'disputed' ? '<div class="sub" style="color:var(--red)">' + esc(h.disputeNote || 'İtiraz edildi') + '</div>' : '<span class="muted small">İşletme onayı bekleniyor</span>') + '</td>' +
        '</tr>').join('');
      const balList = st.merchants.filter((m) => (m.accountBalance || 0) > 0 || hos.some((h) => h.merchantId === m.id));
      const paymentsCard = '<div class="card mt-16" id="payments-card"><div class="card-head"><div><div class="card-title">' + icon('wallet', 17) + 'İşletmelere ödemeler — gönder ve imza</div><div class="card-sub">Tutarı buradan gönderirsiniz; işletme kendi uygulamasında/panelinde görür ve dijital imzayla teslim aldığını onaylar. Kart hakedişleri işletmenin uygulama hesabına anında aktarılır.</div></div>' +
        '<button class="btn primary" type="button" data-act="pay-open">' + icon('send', 16) + 'Ödeme Gönder</button></div>' +
        '<div class="card-body">' +
          '<div class="row wrap gap-8" style="margin-bottom:12px">' +
            '<span class="pill" style="background:var(--amber-soft);color:#9A6300;font-weight:700">' + icon('clock', 13) + ' Onay bekleyen: ' + hoAwait.length + ' · ' + money(r2(hoAwait.reduce((s, h) => s + h.amount, 0))) + '</span>' +
            '<span class="pill" style="background:var(--green-soft);color:var(--green);font-weight:700">' + icon('checkCircle', 13) + ' İmzalanan: ' + hoDone.length + ' · ' + money(r2(hoDone.reduce((s, h) => s + h.amount, 0))) + '</span>' +
            '<span class="pill" style="background:var(--blue-soft);color:var(--blue);font-weight:700">' + icon('creditCard', 13) + ' Kart hesabına aktarılan: ' + money(r2(hos.filter((h) => h.method === 'card' && h.status !== 'disputed').reduce((s, h) => s + h.amount, 0))) + '</span>' +
          '</div>' +
          '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>No</th><th>İşletme</th><th>Yöntem</th><th class="num">Tutar</th><th>Durum</th><th>İmza</th><th>İşletme onayı</th></tr></thead><tbody>' + (hoRows || '<tr><td colspan="7">' + Adm.empty('wallet', 'Henüz ödeme gönderilmedi') + '</td></tr>') + '</tbody></table></div>' +
          (balList.length ? '<div class="od-sec"><h5>' + icon('wallet', 14) + 'İşletme uygulama hesapları</h5><div class="row wrap gap-8">' + balList.map((m) => '<span class="pill" style="background:var(--line-2);font-weight:700;color:var(--ink)">' + m.emoji + ' ' + esc(m.name) + ': <b style="color:var(--green)">' + money(m.accountBalance || 0) + '</b></span>').join('') + '</div></div>' : '') +
        '</div></div>';

      const card = (cls, ic, label, val, sub) => '<div class="kpi ' + cls + '"><div class="kpi-top"><span class="kpi-label">' + label + '</span><span class="kpi-ico">' + icon(ic, 18) + '</span></div><div class="kpi-val" data-count="' + val + '" data-fmt="money">' + money(val) + '</div><div class="kpi-sub">' + (sub || '') + '</div></div>';

      return '<div class="page-head"><div><h2>Finans özeti</h2><p>Son ' + days + ' gün · ' + delivered.length + ' teslim edilmiş sipariş üzerinden hesaplanır</p></div>' +
        '<div class="pills">' + [[7, '7 gün'], [30, '30 gün']].map((p) => '<button type="button" class="pill' + (days === p[0] ? ' active' : '') + '" data-act="fin-period" data-days="' + p[0] + '">' + p[1] + '</button>').join('') + '</div></div>' +

        '<div class="kpi-grid">' +
          card('green', 'wallet', 'Brüt ciro', gross, delivered.length + ' sipariş · ort. ' + money(delivered.length ? gross / delivered.length : 0)) +
          card('blue', 'percent', 'Komisyon geliri', commission, 'Ortalama komisyon oranı %' + avgCommissionRate.toFixed(1)) +
          card('teal', 'truck', 'Teslimat geliri', r2(deliveryRev), 'Teslimat ücretleri (indirim sonrası)') +
          card('violet', 'sparkles', 'Net platform geliri', net, 'Komisyon + teslimat − platform indirimleri') +
        '</div>' +
        '<div class="kpi-grid mt-16">' +
          card('amber', 'tag', 'Platform indirim maliyeti', platformDisc, 'Platformun finanse ettiği kampanyalar') +
          card('red', 'gift', 'İşletme indirim maliyeti', merchantDisc, 'Hakedişten düşülür') +
          card('green', 'banknote', 'Kapıda nakit tahsilat', cashTotal, 'Teslim edilen siparişlerde') +
          card(days === 7 ? 'orange hot' : 'hot', 'receipt', 'İşletmelere hakediş', r2(payoutRows.reduce((s, r) => s + r.net, 0)), payoutRows.length + ' işletme · ödeme dönemi') +
        '</div>' +

        '<div class="grid g-2-1 mt-16">' +
          '<div class="card"><div class="card-head"><div><div class="card-title">' + icon('barChart', 17) + 'Günlük ciro</div><div class="card-sub">Teslim edilen siparişlerin toplam tutarı</div></div></div><div class="card-body">' + dailyChart + '</div></div>' +
          '<div class="card"><div class="card-head"><div class="card-title">' + icon('creditCard', 17) + 'Ödeme yöntemi dağılımı</div></div><div class="card-body">' + Adm.charts.stackBar(payParts) +
            '<div class="od-sec"><h5>' + icon('banknote', 13) + 'Kuryelerdeki nakit</h5>' + (cashCouriers.length ? cashCouriers.map((c) => '<div class="row between" style="padding:4px 0;font-size:13.5px"><span class="semibold">' + esc(c.name) + '</span><b class="mono bg-red">' + money(c.cashBalance) + '</b></div>').join('') : '<div class="hint">Tüm nakit teslim alındı.</div>') + '</div>' +
            (cashLog.length ? '<div class="od-sec"><h5>' + icon('clock', 13) + 'Son nakit teslimleri</h5>' + cashLog.map((e) => '<div class="row between small" style="padding:3px 0"><span>' + esc(e.courierName) + '</span><span class="muted">' + S.fmtDateTime(e.at) + '</span><b class="mono">' + money(e.amount) + '</b></div>').join('') + '</div>' : '') +
          '</div></div>' +
        '</div>' +

        '<div class="card mt-16"><div class="card-head"><div><div class="card-title">' + icon('store', 17) + 'İşletme hakediş dökümü</div><div class="card-sub">Net hakediş = Brüt ciro − komisyon − işletme kaynaklı indirimler. Onay sonrası banka dosyası (CSV) olarak dışa aktarılabilir.</div></div>' +
          '<button class="btn sm" type="button" data-act="fin-csv">' + icon('download', 15) + 'Hakediş CSV</button></div>' +
          '<div class="card-body">' + payoutTable + '</div></div>' +

        paymentsCard;
    }
  };

  /* İşletmeye ödeme gönderme modalı + imza görüntüleme */
  function methodHint(merchantId, method) {
    const e = Adm.eligFor ? Adm.eligFor(merchantId, method) : { count: 0, net: 0, sales: 0, comm: 0 };
    if (method === 'card') return e.count
      ? 'Otomatik tutar: <b>' + money(e.net) + '</b> (' + e.count + ' karta ödenmiş teslim edilmiş sipariş · satış ' + money(e.sales) + ' − komisyon ' + money(e.comm) + '). Tutar işletmenin uygulama hesabına aktarılır.'
      : 'Karta ödenmiş uygun sipariş yok. İsterseniz aşağıya elle tutar girin.';
    return e.count
      ? 'Otomatik tutar: <b>' + money(e.net) + '</b> (' + e.count + ' nakit teslim edilmiş sipariş · satış ' + money(e.sales) + ' − komisyon ' + money(e.comm) + '). Kurye/admin nakdi işletmeye elden teslim eder, işletme imzalar.'
      : 'Uygun nakit sipariş yok. İsterseniz aşağıya elle tutar girin.';
  }
  function openPayModal() {
    const ms = Adm.state.merchants.filter((m) => m.status === 'active');
    Adm.ui.pay = { merchantId: ms[0] ? ms[0].id : '', method: 'card' };
    Adm.openModal({
      id: 'pay', title: icon('send', 18) + ' İşletmeye ödeme gönder',
      body: '<div class="field"><label>İşletme</label><select class="select" id="payMerchant">' + ms.map((m) => '<option value="' + m.id + '">' + m.emoji + ' ' + esc(m.name) + ' — uygulama hesabı: ' + money(m.accountBalance || 0) + '</option>').join('') + '</select></div>' +
        '<div class="field" style="margin-top:12px"><label>Ödeme yöntemi</label><div class="pills" id="payMethod">' +
          '<button type="button" class="pill active" data-act="pay-method" data-m="card">' + icon('creditCard', 15) + ' Kart hakedişi → uygulama hesabına</button>' +
          '<button type="button" class="pill" data-act="pay-method" data-m="cash">' + icon('banknote', 15) + ' Nakit teslimi (elden)</button>' +
        '</div></div>' +
        '<div class="hint" id="payHint" style="margin:8px 0 12px;line-height:1.55">' + methodHint(Adm.ui.pay.merchantId, Adm.ui.pay.method) + '</div>' +
        '<div class="field"><label>Tutar (€) — boş bırakırsanız otomatik hesaplanır</label><input class="input" id="payAmount" type="number" min="0.5" step="0.01" inputmode="decimal" placeholder="Otomatik">' +
          '<div class="hint">Elle tutar girerseniz sipariş eşleştirmesi yapılmaz; girdiğiniz net tutar gönderilir.</div></div>' +
        '<div class="field" style="margin-top:12px"><label>İşletmeye not (isteğe bağlı)</label><input class="input" id="payNote" maxlength="200" placeholder="Örn. 19 Aralık hakediş ödemesi"></div>' +
        '<div style="margin-top:12px;padding:10px 12px;border-radius:12px;background:var(--brand-soft);color:var(--brand-700);font-size:12.5px;line-height:1.55">' + icon('info', 14) + ' Gönderimden sonra işletmenin uygulamasında/panelinde “Onayınız bekleniyor” kartı çıkar. İşletme <b>Teslim Aldım – İmzala</b> deyip imzayı attığında ödeme “İmzalandı ve onaylandı” durumuna geçer; imza görseli burada görünür.</div>',
      foot: '<button class="btn" type="button" data-act="close-modal">Vazgeç</button><button class="btn primary" type="button" data-act="pay-submit">' + icon('send', 15) + 'Ödemeyi Gönder</button>',
      onMount() {
        const q = (s) => document.querySelector(s);
        const sel = q('#payMerchant');
        if (sel) sel.addEventListener('change', () => { Adm.ui.pay.merchantId = sel.value; const h = q('#payHint'); if (h) h.innerHTML = methodHint(sel.value, Adm.ui.pay.method); });
      }
    });
  }
  actions['pay-open'] = openPayModal;
  actions['pay-method'] = (el) => {
    Adm.ui.pay.method = el.dataset.m === 'cash' ? 'cash' : 'card';
    document.querySelectorAll('#payMethod .pill').forEach((b) => b.classList.toggle('active', b.dataset.m === Adm.ui.pay.method));
    const h = document.querySelector('#payHint'); if (h) h.innerHTML = methodHint(Adm.ui.pay.merchantId, Adm.ui.pay.method);
  };
  actions['pay-submit'] = async (el) => {
    const sel = document.querySelector('#payMerchant'); const merchantId = sel ? sel.value : Adm.ui.pay.merchantId;
    const amtRaw = (document.querySelector('#payAmount') || {}).value; const note = ((document.querySelector('#payNote') || {}).value || '').trim();
    const body = { merchantId, method: Adm.ui.pay.method, note };
    if (amtRaw && String(amtRaw).trim() !== '') {
      const amt = Number(String(amtRaw).replace(',', '.'));
      if (!(amt > 0)) { S.toast('Geçerli bir tutar girin.', 'warn'); return; }
      body.amount = amt;
    }
    el.disabled = true;
    const r = await Adm.api('/api/admin/handovers', body);
    el.disabled = false;
    if (!r.ok) {
      const er = (r.data || {}).error;
      S.toast(er === 'no_eligible_orders' ? 'Bu yöntem için uygun (ödeme bekleyen) teslim edilmiş sipariş yok. Elle tutar girin veya diğer yöntemi seçin.' : er === 'invalid_amount' ? 'Geçerli bir tutar girin.' : Adm.errMsg(r), 'error', 4200);
      return;
    }
    const h = r.data.handover;
    Adm.closeModal();
    S.sound.success();
    S.toast(h.no + ' oluşturuldu: ' + h.merchantName + ' · ' + money(h.amount) + (h.method === 'card' ? ' — uygulama hesabına aktarıldı, işletme imzası bekleniyor' : ' — işletme imzası bekleniyor'), 'success', 4500);
    Adm.reload();
  };
  actions['ho-sign'] = (el) => {
    const h = (Adm.state.handovers || []).find((x) => x.id === el.dataset.id); if (!h) return;
    Adm.openModal({
      id: 'ho-sign', title: icon('fileText', 18) + ' Ödeme belgesi · ' + esc(h.no),
      body: '<div class="row between" style="margin-bottom:10px"><div><div class="semibold">' + esc(h.merchantName) + '</div><div class="sub">' + (h.method === 'card' ? 'Kart hakedişi → uygulama hesabı' : 'Nakit teslimi (elden)') + (h.custom ? ' · elle tutar' : '') + '</div></div><div style="font-size:20px;font-weight:800">' + money(h.amount) + '</div></div>' +
        '<div style="background:#fff;border:1px solid var(--line);border-radius:14px;padding:10px;text-align:center"><img src="' + esc(h.signature) + '" alt="İmza" style="max-width:100%;height:auto;max-height:180px"></div>' +
        '<div class="hint" style="margin-top:8px">İmzalayan: <b>' + esc(h.signerName || '—') + '</b> · ' + S.fmtDateTime(h.confirmedAt) + (h.note ? '<br>Not: ' + esc(h.note) : '') + '</div>',
      foot: '<button class="btn" type="button" data-act="close-modal">Kapat</button>'
    });
  };
  actions['fin-period'] = (el) => { Adm.ui.finPeriod = Number(el.dataset.days); Adm._animKey = Adm.view; Adm.render(); };
  actions['fin-csv'] = () => {
    const st = Adm.state, days = Adm.ui.finPeriod;
    const delivered = st.orders.filter((o) => o.status === 'delivered' && inLastDays(o.deliveredAt || o.createdAt, days));
    const byMer = {};
    delivered.forEach((o) => { const b = byMer[o.merchantId] || (byMer[o.merchantId] = { gross: 0, subtotal: 0, count: 0, mDisc: 0 }); b.gross += o.total; b.subtotal += o.subtotal; b.count += 1; const c = couponOf(o); if (c && c.funding === 'merchant') b.mDisc += (o.discount || 0) + (o.deliveryDiscount || 0); });
    const rows = [['Isletme', 'Siparis', 'Brut Ciro', 'Komisyon', 'Isletme Indirimi', 'Net Hakedis']].concat(Object.keys(byMer).map((id) => { const m = Adm.merchant(id), b = byMer[id]; const comm = r2(b.subtotal * (m.commissionRate || 0) / 100); return [m.name, b.count, r2(b.gross).toFixed(2), comm.toFixed(2), r2(b.mDisc).toFixed(2), r2(b.gross - comm - b.mDisc).toFixed(2)]; }));
    Adm.downloadCsv('sofra-hakedis-' + days + 'gun.csv', rows);
  };

  /* ================================================================== */
  /* RAPORLAR                                                            */
  /* ================================================================== */
  Views.reports = {
    render() {
      const st = Adm.state, days = Adm.ui.repPeriod;
      const orders = st.orders.filter((o) => inLastDays(o.createdAt, days) && o.status !== 'cancelled' && o.status !== 'rejected');
      const delivered = orders.filter((o) => o.status === 'delivered');
      const revenue = sum(orders);

      // Günlük ciro (son 7 / 30 gün)
      const dLabels = [], dVals = [];
      for (let i = days - 1; i >= 0; i--) {
        const d = new Date(Date.now() - i * 86400000); const key = S.ymd(d);
        dLabels.push(S.pad2(d.getDate()) + '.' + S.pad2(d.getMonth() + 1));
        dVals.push(r2(sum(orders.filter((o) => S.ymd(new Date(o.createdAt)) === key))));
      }
      const daily = Adm.charts.barsV(dLabels.map((l, i) => ({ label: l, value: dVals[i] })), { money: true, height: 220, showValues: days <= 7 });

      // En çok satan ürünler
      const prod = {};
      orders.forEach((o) => (o.items || []).forEach((it) => { const p = prod[it.name] || (prod[it.name] = { qty: 0, rev: 0 }); p.qty += it.qty; p.rev += it.price; }));
      const topProd = Object.keys(prod).map((k) => ({ label: k, value: prod[k].qty, sub: prod[k].qty + ' adet · ' + money(prod[k].rev) })).sort((a, b) => b.value - a.value).slice(0, 8);

      // Köy talebi
      const byV = {};
      orders.forEach((o) => { byV[o.villageId] = (byV[o.villageId] || 0) + 1; });
      const villageItems = Object.keys(byV).map((id) => { const z = Adm.village(id); return { label: Adm.vName(id), value: byV[id], sub: byV[id] + ' sipariş', color: z && z.zoneId ? Adm.zColor(z.zoneId) : undefined }; }).sort((a, b) => b.value - a.value).slice(0, 9);

      // İşletme performansı
      const byM = {};
      orders.forEach((o) => { const b = byM[o.merchantId] || (byM[o.merchantId] = { count: 0, rev: 0 }); b.count += 1; b.rev += o.total; });
      const merRows = Object.keys(byM).map((id) => { const m = Adm.merchant(id); return { m: m, count: byM[id].count, rev: byM[id].rev, avg: byM[id].rev / byM[id].count }; }).sort((a, b) => b.rev - a.rev);

      // Kurye performansı
      const byC = {};
      delivered.forEach((o) => { if (o.courierId) byC[o.courierId] = (byC[o.courierId] || 0) + 1; });
      const courRows = st.couriers.map((c) => ({ c: c, cnt: byC[c.id] || 0 })).sort((a, b) => b.cnt - a.cnt);

      // Puan dağılımı
      const rated = orders.filter((o) => o.rating);
      const ratingDist = [5, 4, 3, 2, 1].map((r) => ({ label: r + ' ★', value: rated.filter((o) => o.rating === r).length }));
      const avgRating = rated.length ? rated.reduce((s, o) => s + o.rating, 0) / rated.length : 0;

      // Kaynak
      const srcItems = Object.keys(Adm.SOURCES).map((k) => ({ label: Adm.SOURCES[k].t, value: orders.filter((o) => (o.source || 'app') === k).length, color: { app: '#E8590C', phone: '#2F7FE8', whatsapp: '#2B8A5C', viber: '#7C5CFC', facebook: '#0E9BC4' }[k] })).filter((x) => x.value > 0);

      return '<div class="page-head"><div><h2>Raporlar ve analiz</h2><p>Son ' + days + ' gün · ' + orders.length + ' geçerli sipariş · ' + money(revenue) + ' ciro</p></div>' +
        '<div class="row wrap gap-8"><div class="pills">' + [[7, '7 gün'], [30, '30 gün']].map((p) => '<button type="button" class="pill' + (days === p[0] ? ' active' : '') + '" data-act="rep-period" data-days="' + p[0] + '">' + p[1] + '</button>').join('') + '</div>' +
        '<a class="btn" href="/api/admin/export/orders.csv?token=' + encodeURIComponent(Adm.token) + '" download>' + icon('download', 16) + 'Siparişleri CSV indir</a></div></div>' +

        '<div class="grid g-2-1">' +
          '<div class="card"><div class="card-head"><div><div class="card-title">' + icon('barChart', 17) + 'Günlük ciro eğilimi</div><div class="card-sub">Son ' + days + ' gün · geçerli siparişler</div></div></div><div class="card-body">' + daily + '</div></div>' +
          '<div class="card"><div class="card-head"><div><div class="card-title">' + icon('zap', 17) + 'Sipariş kaynağı</div><div class="card-sub">Uygulama, telefon, mesaj kanalları</div></div></div><div class="card-body">' + Adm.charts.donut(srcItems, { center: orders.length, centerSub: 'sipariş' }) + '</div></div>' +
        '</div>' +

        '<div class="grid g2 mt-16">' +
          '<div class="card"><div class="card-head"><div><div class="card-title">' + icon('flame', 17) + 'En çok satan 8 ürün</div><div class="card-sub">Adet bazında</div></div></div><div class="card-body">' + Adm.charts.hbars(topProd) + '</div></div>' +
          '<div class="card"><div class="card-head"><div><div class="card-title">' + icon('mapPin', 17) + 'Köy bazlı talep</div><div class="card-sub">Sipariş sayısı</div></div></div><div class="card-body">' + Adm.charts.hbars(villageItems) + '</div></div>' +
        '</div>' +

        '<div class="grid g2 mt-16">' +
          '<div class="card"><div class="card-head"><div><div class="card-title">' + icon('store', 17) + 'İşletme performansı</div><div class="card-sub">Sipariş, ciro, ortalama sepet ve puan</div></div></div><div class="card-body"><div class="tbl-wrap"><table class="tbl"><thead><tr><th>İşletme</th><th class="num">Sipariş</th><th class="num">Ciro</th><th class="num">Ort. sepet</th><th class="num">Puan</th></tr></thead><tbody>' +
            (merRows.length ? merRows.map((r) => '<tr><td><b>' + r.m.emoji + ' ' + esc(r.m.name) + '</b></td><td class="num">' + r.count + '</td><td class="num bold">' + money(r.rev) + '</td><td class="num">' + money(r.avg) + '</td><td class="num">' + icon('star', 12) + ' ' + r.m.rating + ' <span class="sub">(' + r.m.ratingCount + ')</span></td></tr>').join('') : '<tr><td colspan="5">' + Adm.empty('store', 'Veri yok') + '</td></tr>') + '</tbody></table></div></div></div>' +
          '<div class="card"><div class="card-head"><div><div class="card-title">' + icon('bike', 17) + 'Kurye performansı</div><div class="card-sub">Teslimat, puan ve zamanında teslim</div></div></div><div class="card-body"><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Kurye</th><th>Durum</th><th class="num">Teslimat (' + days + 'g)</th><th class="num">Puan</th><th class="num">Zamanında</th></tr></thead><tbody>' +
            courRows.map((r) => '<tr><td><b>' + esc(r.c.name) + '</b><div class="sub">' + esc(r.c.vehicle) + '</div></td><td>' + Adm.stChip(r.c.status) + '</td><td class="num bold">' + r.cnt + '</td><td class="num">' + icon('star', 12) + ' ' + r.c.rating + '</td><td class="num">%' + (r.c.onTimeRate || 0) + '</td></tr>').join('') + '</tbody></table></div></div></div>' +
        '</div>' +

        '<div class="grid g2 mt-16">' +
          '<div class="card"><div class="card-head"><div><div class="card-title">' + icon('star', 17) + 'Puan dağılımı</div><div class="card-sub">' + rated.length + ' değerlendirme · ortalama ' + (Math.round(avgRating * 10) / 10).toFixed(1) + ' / 5</div></div></div><div class="card-body">' + Adm.charts.hbars(ratingDist.map((r) => ({ label: r.label, value: r.value, sub: r.value + ' yorum', color: r.label[0] >= '4' ? 'linear-gradient(90deg,#3D9270,#2B6B4F)' : r.label[0] === '3' ? 'linear-gradient(90deg,#F5A524,#D9900F)' : 'linear-gradient(90deg,#F06464,#DC3B3B)' }))) + '</div></div>' +
          '<div class="card"><div class="card-head"><div><div class="card-title">' + icon('info', 17) + 'Özet göstergeler</div></div></div><div class="card-body"><div class="c-stats" style="grid-template-columns:repeat(2,1fr)">' +
            '<div class="c-stat"><div class="k">Ortalama sepet</div><div class="v">' + money(orders.length ? revenue / orders.length : 0) + '</div></div>' +
            '<div class="c-stat"><div class="k">İptal oranı</div><div class="v">%' + (st.orders.filter((o) => inLastDays(o.createdAt, days)).length ? Math.round((st.orders.filter((o) => inLastDays(o.createdAt, days) && ['cancelled', 'rejected'].includes(o.status)).length / st.orders.filter((o) => inLastDays(o.createdAt, days)).length) * 100) : 0) + '</div></div>' +
            '<div class="c-stat"><div class="k">Tekrar eden müşteri</div><div class="v">%' + (function () { const ids = {}; orders.forEach((o) => { ids[o.userId] = (ids[o.userId] || 0) + 1; }); const k = Object.keys(ids); return k.length ? Math.round((k.filter((x) => ids[x] > 1).length / k.length) * 100) : 0; })() + '</div></div>' +
            '<div class="c-stat"><div class="k">Kurye başına teslimat</div><div class="v">' + (st.couriers.length ? (delivered.length / st.couriers.length).toFixed(1) : '0') + '</div></div>' +
          '</div></div></div>' +
        '</div>';
    }
  };
  actions['rep-period'] = (el) => { Adm.ui.repPeriod = Number(el.dataset.days); Adm._animKey = Adm.view; Adm.render(); };

  Adm.downloadCsv = function (filename, rows) {
    const csv = '﻿' + rows.map((r) => r.map((c) => { const s = String(c == null ? '' : c); return /[";\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }).join(';')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = filename; document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
    S.toast(filename + ' indirildi', 'success');
  };
})();
