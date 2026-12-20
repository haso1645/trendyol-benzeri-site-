/* SOFRA İşletme Paneli - Teslimatlar & Nakit (imzalı hakediş), Değerlendirmeler, Raporlar */
(function () {
  'use strict';
  const S = window.Sofra;
  const { icon, money, esc, toast, sound } = S;
  const P = window.P;
  const C = () => P.charts;

  /* ================================================================== */
  /* TESLİMATLAR & NAKİT                                                 */
  /* ================================================================== */
  const H_STATUS = { offered: ['Onayınız bekleniyor', 'amber'], confirmed: ['İmzalandı ve onaylandı', 'green'], disputed: ['İtiraz edildi', 'red'] };

  function hOrders(h) {
    return (h.orderIds || []).map(id => (P.state.orders || []).find(o => o.id === id)).filter(Boolean);
  }

  function handoverCard(h) {
    const isCard = h.method === 'card';
    const st = H_STATUS[h.status] || [h.status, 'gray'];
    const stTxt = (h.status === 'offered' && isCard) ? 'Hesaba aktarıldı · onayınız bekleniyor' : st[0];
    const ords = hOrders(h);
    let action = '';
    if (h.status === 'offered') {
      action =
        '<div class="h-offer-note">' + icon('info', 16) + '<span>' + (isCard
          ? 'Kart hakediş tutarı <b>uygulama hesabınıza aktarıldı</b>. Hesabınızı kontrol edip <b>dijital imzanızla</b> onaylayın.'
          : 'Nakit tarafınıza teslim edildi. Tutarı kontrol edip <b>dijital imzanızla</b> teslim aldığınızı onaylayın.') + '</span></div>' +
        '<div class="h-actions">' +
          '<button type="button" class="btn primary lg grow" data-hact="sign" data-id="' + h.id + '">' + icon('edit', 18) + 'Teslim Aldım – İmzala</button>' +
          '<button type="button" class="btn ghost" data-hact="dispute" data-id="' + h.id + '">' + icon('alert', 16) + 'İtiraz Et</button>' +
        '</div>';
    } else if (h.status === 'confirmed') {
      action =
        '<div class="h-confirmed">' +
          '<div class="h-conf-txt"><div class="h-conf-line">' + icon('checkCircle', 20) + '<b>' + (isCard ? 'Onaylandı ve imzalandı' : 'Teslim alındı ve onaylandı') + '</b></div>' +
          '<div class="h-conf-who">' + esc(h.signerName || '—') + ' · ' + esc(S.fmtDateTime(h.confirmedAt)) + (h.note ? ' · “' + esc(h.note) + '”' : '') + '</div></div>' +
          (h.signature ? '<div class="sig-paper"><img src="' + esc(h.signature) + '" alt="Dijital imza"><small>Dijital imza · ' + esc(h.signerName || '') + '</small></div>' : '') +
        '</div>';
    } else if (h.status === 'disputed') {
      action = '<div class="h-disputed">' + icon('alert', 18) + '<div><b>İtiraz edildi · ' + esc(S.fmtDateTime(h.disputedAt)) + '</b><small>' + esc(h.disputeNote || '') + '</small></div></div>';
    }
    let breakdown;
    if (h.custom) {
      breakdown = '<div class="h-row total"><span>' + (isCard ? 'Uygulama hesabınıza aktarılan tutar' : 'Tarafınıza teslim edilen tutar') + ' <small>(elle girildi)</small></span><b>' + money(h.amount) + '</b></div>' +
        '<div class="h-note">Bu ödeme SOFRA yönetimi tarafından belirlenen net tutar üzerinden gönderilmiştir.</div>';
    } else if (isCard) {
      breakdown = '<div class="h-row"><span>Kart satışı <small>(uygulamada ödenen siparişler, indirimler sonrası)</small></span><b>' + money(h.sales) + '</b></div>' +
        '<div class="h-row neg"><span>SOFRA komisyonu <small>(%' + (h.commissionRate || 0) + ')</small></span><b>−' + money(h.commission) + '</b></div>' +
        '<div class="h-row total"><span>Uygulama hesabınıza aktarılan net tutar</span><b>' + money(h.amount) + '</b></div>' +
        '<div class="h-note">Kart hakedişleri nakit taşınmadan doğrudan SOFRA uygulama hesabınıza aktarılır; teslimat ücretleri ve bahşişler dahil değildir.</div>';
    } else {
      breakdown = '<div class="h-row"><span>Tahsil edilen nakit <small>(müşterilerden)</small></span><b>' + money(h.cashCollected) + '</b></div>' +
        '<div class="h-row"><span>Ürün satışı <small>(indirimler sonrası)</small></span><b>' + money(h.sales) + '</b></div>' +
        '<div class="h-row neg"><span>SOFRA komisyonu <small>(%' + (h.commissionRate || 0) + ')</small></span><b>−' + money(h.commission) + '</b></div>' +
        '<div class="h-row total"><span>İşletmeye teslim edilen net tutar</span><b>' + money(h.amount) + '</b></div>' +
        '<div class="h-note">Teslimat ücretleri ve bahşişler platform/kurye payıdır; net tutara dahil değildir.</div>';
    }
    return '<article class="hcard hs-' + h.status + '" data-id="' + h.id + '">' +
      '<header class="hcard-head">' +
        '<span class="hcard-emoji">' + (isCard ? icon('creditCard', 20) : esc(P.state.merchant.emoji || '🧾')) + '</span>' +
        '<div class="grow"><div class="hcard-title">' + (isCard ? 'Kart Hakedişi' : 'Nakit Teslimi') + ' <span class="mono">' + esc(h.no) + '</span>' + (h.custom ? ' <span class="chip violet">Elle tutar</span>' : '') + '</div><div class="hcard-sub">' + esc(S.fmtDateTime(h.offeredAt || h.createdAt)) + ' · ' + (h.ordersCount || 0) + ' sipariş · ' + (isCard ? 'Gönderen: ' : 'Teslim eden: ') + esc(h.createdBy || '—') + '</div></div>' +
        '<span class="chip big ' + st[1] + '"><span class="dot"></span>' + stTxt + '</span>' +
      '</header>' +
      '<div class="hcard-body">' +
        '<div class="h-break">' + breakdown + '</div>' +
        '<div class="h-orders">' +
          '<details class="h-details"' + (h.status === 'offered' ? '' : '') + '><summary>' + icon('chevronDown', 15) + ' Sipariş dökümü (' + ords.length + ')</summary>' +
            '<div class="h-tbl-wrap"><table class="tbl sm"><thead><tr><th>Sipariş</th><th>Tarih</th><th>Müşteri</th><th class="num">Tutar</th></tr></thead><tbody>' +
              (ords.length ? ords.map(o => '<tr><td class="mono">' + esc(o.no) + '</td><td>' + esc(S.fmtDate(o.createdAt)) + ' ' + esc(S.fmtTime(o.createdAt)) + '</td><td>' + esc(o.userName) + '</td><td class="num">' + money(o.total) + (isCard ? ' <small class="muted">kart</small>' : '') + '</td></tr>').join('') : '<tr><td colspan="4" class="muted">Sipariş kaydı bulunamadı</td></tr>') +
            '</tbody></table></div>' +
          '</details>' +
        '</div>' +
      '</div>' +
      '<footer class="hcard-foot">' + action + '</footer>' +
    '</article>';
  }

  function openSignModal(h) {
    const isCard = h.method === 'card';
    const ords = hOrders(h);
    const owner = P.state.merchant.owner || '';
    P.openModal({
      title: isCard ? 'Kart Hakedişi Onayı' : 'Nakit Teslimi Onayı', sub: esc(h.no) + ' · ' + esc(S.fmtDateTime(h.offeredAt || h.createdAt)), icon: icon(isCard ? 'creditCard' : 'banknote', 20), size: 'wide',
      dismissible: false,
      body:
        '<div id="signBody">' +
          '<div class="sign-sum">' +
            '<div class="sign-sum-amt"><small>' + (isCard ? 'Hesabınıza aktarılan net tutar' : 'Teslim aldığınız net tutar') + '</small><b>' + money(h.amount) + '</b><span>' + (h.custom ? 'SOFRA yönetimi tarafından gönderilen tutar' : h.ordersCount + ' sipariş · Komisyon %' + h.commissionRate + ' (' + money(h.commission) + ') düşülmüştür') + '</span></div>' +
            (h.custom ? '' : '<div class="sign-sum-mini">' + (isCard
              ? '<div><small>Kart satışı</small><b>' + money(h.sales) + '</b></div><div><small>SOFRA komisyonu</small><b>−' + money(h.commission) + '</b></div>'
              : '<div><small>Tahsil edilen nakit</small><b>' + money(h.cashCollected) + '</b></div><div><small>Ürün satışı</small><b>' + money(h.sales) + '</b></div>') + '</div>') +
          '</div>' +
          '<details class="h-details mt-12"><summary>' + icon('chevronDown', 15) + ' Sipariş dökümünü göster (' + ords.length + ' sipariş)</summary><div class="h-tbl-wrap"><table class="tbl sm"><thead><tr><th>Sipariş</th><th>Tarih</th><th class="num">Tutar</th></tr></thead><tbody>' + (ords.length ? ords.map(o => '<tr><td class="mono">' + esc(o.no) + '</td><td>' + esc(S.fmtDate(o.createdAt)) + ' ' + esc(S.fmtTime(o.createdAt)) + '</td><td class="num">' + money(o.total) + '</td></tr>').join('') : '<tr><td colspan="3" class="muted">Kayıt yok</td></tr>') + '</tbody></table></div></details>' +
          '<div class="grid-2 mt-16">' +
            '<div class="field"><label for="sigName">Teslim alan adı soyadı *</label><input class="input" id="sigName" maxlength="80" value="' + esc(owner) + '" placeholder="Ad Soyad"></div>' +
            '<div class="field"><label for="sigNote">Not (isteğe bağlı)</label><input class="input" id="sigNote" maxlength="120" placeholder="Örn. Elden teslim alındım, teşekkürler."></div>' +
          '</div>' +
          '<div class="sig-block mt-16">' +
            '<div class="sig-label"><b>' + icon('edit', 15) + ' Dijital imza *</b><span class="hint">Fare veya parmağınızla aşağıdaki alana imzanızı çizin</span></div>' +
            '<div class="sig-wrap" id="sigWrap"><canvas id="sigPad"></canvas><div class="sig-ph" id="sigPh">' + icon('edit', 24) + '<span>Buraya imzalayın</span></div><div class="sig-line"></div></div>' +
          '</div>' +
          '<div class="sign-legal">' + icon('shieldCheck', 18) + '<span>' + (isCard
            ? 'İmzalayarak <b class="mono">' + esc(h.no) + '</b> numaralı kart hakedişinde belirtilen <b>' + money(h.amount) + '</b> tutarın uygulama hesabınıza aktarıldığını ve hesabınıza geçtiğini onaylarsınız. İmzanız ve onay zamanı kayıt altına alınır.'
            : 'İmzalayarak <b class="mono">' + esc(h.no) + '</b> numaralı nakit tesliminde belirtilen <b>' + money(h.amount) + '</b> net tutarı eksiksiz teslim aldığınızı onaylarsınız. İmzanız ve onay zamanı kayıt altına alınır.') + '</span></div>' +
        '</div>',
      foot: '<button type="button" class="btn" id="sigClear">' + icon('trash', 15) + 'Temizle</button><button type="button" class="btn ghost" data-p="modal-close" style="margin-right:auto">Vazgeç</button><button type="button" class="btn green lg" id="sigOk" disabled>' + icon('check', 18) + 'Teslim Aldım ve Onayla</button>',
      onMount: (el) => {
        const canvas = el.querySelector('#sigPad'), ph = el.querySelector('#sigPh'), ok = el.querySelector('#sigOk'), clearBtn = el.querySelector('#sigClear');
        const pad = S.SignaturePad(canvas);
        function fit() { pad.resize(); }
        requestAnimationFrame(fit); setTimeout(fit, 80); setTimeout(fit, 380);
        window.addEventListener('resize', fit);
        const sync = () => {
          const empty = pad.isEmpty();
          ph.style.display = empty ? '' : 'none';
          const name = (el.querySelector('#sigName').value || '').trim();
          ok.disabled = empty || !name;
        };
        ['pointerup', 'pointermove', 'pointerdown', 'pointercancel'].forEach(ev => canvas.addEventListener(ev, sync));
        el.querySelector('#sigName').addEventListener('input', sync);
        clearBtn.addEventListener('click', () => { pad.clear(); sync(); });
        ok.addEventListener('click', async () => {
          const name = (el.querySelector('#sigName').value || '').trim();
          if (pad.isEmpty()) { toast('Lütfen imza alanına imzanızı çizin', 'error'); return; }
          if (!name) { toast('Teslim alanın adını girin', 'error'); return; }
          S.setBusy(ok, true, 'İmza kaydediliyor…');
          try {
            const res = await P.post('/api/partner/handovers/' + h.id + '/confirm', { signature: pad.toDataURL(), signerName: name, note: (el.querySelector('#sigNote').value || '').trim() });
            const hv = res.handover;
            P.state.handovers = P.state.handovers || [];
            const i = P.state.handovers.findIndex(x => x.id === hv.id); if (i >= 0) P.state.handovers[i] = hv; else P.state.handovers.unshift(hv);
            P.modal.cfg.dismissible = true;
            window.removeEventListener('resize', fit);
            try { sound.success(); } catch (e2) {}
            // Başarı ekranı
            el.querySelector('.modal-body').innerHTML =
              '<div class="sign-success">' +
                '<div class="ss-check"><svg viewBox="0 0 64 64" width="82" height="82"><circle class="ss-c" cx="32" cy="32" r="28" fill="none" stroke="currentColor" stroke-width="4"/><path class="ss-p" d="M18 33.5 28 43l18-21" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></svg></div>' +
                '<h3>Teslim alındı ve imzalandı</h3>' +
                '<p><b>' + money(hv.amount) + '</b> net tutar <b>' + esc(hv.signerName) + '</b> adına kayda geçti.</p>' +
                '<div class="sig-paper mt-12"><img src="' + esc(hv.signature) + '" alt="İmza"><small>' + esc(hv.no) + ' · ' + esc(S.fmtDateTime(hv.confirmedAt)) + '</small></div>' +
                '<div class="ss-confetti"><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div>' +
              '</div>';
            const foot = el.querySelector('.modal-foot');
            foot.innerHTML = '<button type="button" class="btn primary lg block" data-p="modal-close">Tamam</button>';
            toast('Nakit teslimi onaylandı ve imzalandı', 'success', 3500);
            P.scheduleRender();
          } catch (e2) { S.setBusy(ok, false); toast(e2.message, 'error'); }
        });
        sync();
      },
      onClose: () => { if (P.deferred) { P.deferred = false; P.renderView(true); } }
    });
  }

  function openDisputeModal(h) {
    P.openModal({
      title: 'Nakit Teslimine İtiraz', sub: esc(h.no) + ' · ' + money(h.amount), icon: icon('alert', 20),
      body: '<div class="hint mb-12">Tutarda veya sipariş dökümünde bir uyuşmazlık varsa açıklayın. İtirazınız SOFRA finans ekibine iletilir ve sizinle iletişime geçilir.</div>' +
        '<div class="field"><label for="dspNote">İtiraz açıklaması *</label><textarea class="textarea" id="dspNote" maxlength="300" placeholder="Örn. 2 siparişin tutarı eksik görünüyor."></textarea></div>',
      foot: '<button type="button" class="btn" data-p="modal-close">Vazgeç</button><button type="button" class="btn danger" id="dspOk">' + icon('send', 16) + 'İtirazı Gönder</button>',
      onMount: (el) => {
        const ok = el.querySelector('#dspOk');
        ok.addEventListener('click', async () => {
          const note = el.querySelector('#dspNote').value.trim();
          if (!note) { toast('Lütfen itiraz nedeninizi yazın', 'error'); return; }
          S.setBusy(ok, true, 'Gönderiliyor…');
          try {
            const res = await P.post('/api/partner/handovers/' + h.id + '/dispute', { note });
            const hv = res.handover; const arr = P.state.handovers || []; const i = arr.findIndex(x => x.id === hv.id); if (i >= 0) arr[i] = hv;
            P.closeModal(); toast('İtirazınız iletildi. Finans ekibi en kısa sürede sizinle iletişime geçecek.', 'warn', 4000);
            P.scheduleRender();
          } catch (e) { S.setBusy(ok, false); toast(e.message, 'error'); }
        });
      }
    });
  }

  P.views.handovers = {
    title: 'Teslimatlar & Nakit',
    sub: 'Nakit hakedişleriniz — teslim aldığınızda dijital imzayla onaylayın',
    render(root) {
      const hs = (P.state.handovers || []).slice().sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
      const offered = hs.filter(h => h.status === 'offered');
      const confirmed = hs.filter(h => h.status === 'confirmed');
      const sum = (arr) => arr.reduce((s, h) => s + (Number(h.amount) || 0), 0);
      const totalNet = sum(hs.filter(h => h.status !== 'disputed'));
      const delivered = (P.state.orders || []).filter(o => o.status === 'delivered').sort((a, b) => String(b.deliveredAt || b.createdAt).localeCompare(String(a.deliveredAt || a.createdAt))).slice(0, 25);

      const acct = Number(P.state.merchant.accountBalance || 0);
      const txs = (P.state.accountTx || []).slice(0, 8);
      const offeredCard = offered.filter(h => h.method === 'card').length;
      const offeredCash = offered.length - offeredCard;
      root.innerHTML =
        '<div class="kpi-grid h-kpis">' +
          '<div class="kpi amber"><div class="kpi-top"><span class="kpi-label">Onayınız bekleyen</span><span class="kpi-ico">' + icon('edit', 18) + '</span></div><div class="kpi-val">' + P.count(sum(offered), 'money') + '</div><div class="kpi-sub">' + (offered.length ? offered.length + ' ödeme imza bekliyor' : 'Bekleyen ödeme yok') + '</div></div>' +
          '<div class="kpi green"><div class="kpi-top"><span class="kpi-label">Onaylanan toplam</span><span class="kpi-ico">' + icon('shieldCheck', 18) + '</span></div><div class="kpi-val">' + P.count(sum(confirmed), 'money') + '</div><div class="kpi-sub">' + confirmed.length + ' imzalı ödeme</div></div>' +
          '<div class="kpi brand"><div class="kpi-top"><span class="kpi-label">Toplam net hakediş</span><span class="kpi-ico">' + icon('banknote', 18) + '</span></div><div class="kpi-val">' + P.count(totalNet, 'money') + '</div><div class="kpi-sub">Komisyon oranı: %' + (P.state.merchant.commissionRate || 0) + '</div></div>' +
          '<div class="kpi blue"><div class="kpi-top"><span class="kpi-label">Uygulama hesabınız</span><span class="kpi-ico">' + icon('creditCard', 18) + '</span></div><div class="kpi-val" data-count="' + acct + '" data-fmt="money">' + money(acct) + '</div><div class="kpi-sub">Kart hakedişleri bu hesaba aktarılır</div></div>' +
        '</div>' +
        (offered.length ? '<div class="h-alert mt-16">' + icon('bell', 18) + '<span><b>' + offered.length + ' ödeme imzanızı bekliyor' + (offeredCard ? ' (' + offeredCard + ' kart hakedişi hesabınıza aktarıldı' + (offeredCash ? ', ' + offeredCash + ' nakit teslimi' : '') + ')' : '') + '.</b> Tutarı kontrol edip aşağıdaki karttan “Teslim Aldım – İmzala” butonuna basın.</span></div>' : '') +
        '<div class="sec-title mt-20">' + icon('banknote', 18) + ' Teslimatlar &amp; hakedişler <span class="cnt">' + hs.length + '</span></div>' +
        (hs.length ? '<div class="h-list">' + hs.map(handoverCard).join('') + '</div>' : '<div class="card pad"><div class="empty big"><div class="empty-ic">' + icon('banknote', 34) + '</div><strong>Henüz ödeme yok</strong><span>SOFRA yönetimi size ödeme gönderdiğinde (nakit teslimi veya kart hakedişinin uygulama hesabınıza aktarılması) burada onayınıza sunulur ve dijital imzanızla onaylarsınız.</span></div></div>') +
        (txs.length ? '<div class="sec-title mt-24">' + icon('creditCard', 18) + ' Uygulama hesabı hareketleri <span class="cnt">son ' + txs.length + '</span></div>' +
          '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Tarih</th><th>Belge</th><th>Açıklama</th><th class="num">Tutar</th></tr></thead><tbody>' +
            txs.map(tx => '<tr><td class="nowrap">' + esc(S.fmtDate(tx.at)) + ' ' + esc(S.fmtTime(tx.at)) + '</td><td class="mono">' + esc(tx.handoverNo || '—') + '</td><td>' + esc(tx.note || 'Kart hakedişi hesaba aktarıldı') + '</td><td class="num bold" style="color:var(--green)">+' + money(tx.amount) + '</td></tr>').join('') +
          '</tbody></table></div>' : '') +
        '<div class="sec-title mt-24">' + icon('truck', 18) + ' Geçmiş teslimatlar <span class="cnt">son ' + delivered.length + '</span></div>' +
        '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Tarih</th><th>Sipariş</th><th>Müşteri</th><th>Köy</th><th>Ürünler</th><th class="num">Ürün tutarı</th><th>Ödeme</th><th>Durum</th></tr></thead><tbody>' +
          (delivered.length ? delivered.map(o => '<tr><td class="nowrap">' + esc(S.fmtDate(o.createdAt)) + ' ' + esc(S.fmtTime(o.createdAt)) + '</td><td class="mono">' + esc(o.no) + '</td><td>' + esc(o.userName) + '</td><td>' + esc(P.villageName(o.villageId)) + '</td><td class="ellipsis" style="max-width:220px" title="' + esc(P.itemsSummary(o, 8)) + '">' + esc(P.itemsSummary(o, 2)) + '</td><td class="num">' + money((o.subtotal || 0) - (o.discount || 0)) + '</td><td>' + (o.paymentMethod === 'cash' ? '<span class="chip amber">Nakit</span>' : '<span class="chip green">Kart</span>') + '</td><td><span class="chip green"><span class="dot"></span>Teslim edildi</span></td></tr>').join('') : '<tr><td colspan="8" class="muted center">Henüz teslim edilmiş sipariş yok</td></tr>') +
        '</tbody></table></div>';

      root.addEventListener('click', (e) => {
        const b = e.target.closest('[data-hact]'); if (!b) return;
        const h = (P.state.handovers || []).find(x => x.id === b.getAttribute('data-id')); if (!h) return;
        if (b.getAttribute('data-hact') === 'sign') openSignModal(h);
        else if (b.getAttribute('data-hact') === 'dispute') openDisputeModal(h);
      });
    }
  };

  /* ================================================================== */
  /* DEĞERLENDİRMELER                                                    */
  /* ================================================================== */
  P.views.reviews = {
    title: 'Değerlendirmeler',
    sub: 'Müşterilerinizin puanları ve yorumları',
    render(root) {
      const rated = (P.state.orders || []).filter(o => o.rating).sort((a, b) => String(b.deliveredAt || b.createdAt).localeCompare(String(a.deliveredAt || a.createdAt)));
      const avg = rated.length ? rated.reduce((s, o) => s + o.rating, 0) / rated.length : 0;
      const dist = [5, 4, 3, 2, 1].map(n => ({ n, c: rated.filter(o => Math.round(o.rating) === n).length }));
      const courierRated = rated.filter(o => o.courierRating);
      const courierAvg = courierRated.length ? courierRated.reduce((s, o) => s + o.courierRating, 0) / courierRated.length : 0;

      root.innerHTML = rated.length
        ? '<div class="rev-grid">' +
            '<div class="card pad rev-sum">' +
              '<div class="rev-avg"><div class="rev-big">' + avg.toFixed(1) + '</div>' + C().stars(avg, 20) + '<small>' + rated.length + ' değerlendirme</small></div>' +
              '<div class="rev-dist">' + dist.map(d => '<div class="rd-row"><span>' + d.n + ' ' + icon('star', 13) + '</span><div class="rd-track"><i style="width:' + (rated.length ? Math.round(d.c / rated.length * 100) : 0) + '%"></i></div><b>' + d.c + '</b></div>').join('') + '</div>' +
              '<div class="rev-courier">' + icon('bike', 17) + '<span>Kurye puanı ortalaması: ' + C().stars(courierAvg, 14) + ' <b>' + courierAvg.toFixed(1) + '</b></span></div>' +
            '</div>' +
            '<div class="rev-list">' + rated.map(o => '<article class="card pad rv-card">' +
              '<div class="rv-head"><div class="grow"><div class="rv-stars">' + C().stars(o.rating, 16) + '<b>' + o.rating + '.0</b></div><div class="rv-meta"><b>' + esc(o.userName) + '</b> · ' + esc(P.villageName(o.villageId)) + ' · ' + esc(S.fmtDate(o.deliveredAt || o.createdAt)) + ' · <span class="mono">' + esc(o.no) + '</span></div></div>' + (o.courierRating ? '<span class="chip teal">' + icon('bike', 12) + 'Kurye ' + o.courierRating + '★</span>' : '') + '</div>' +
              (o.review ? '<div class="rv-text">“' + esc(o.review) + '”</div>' : '<div class="rv-text muted">Yorum yazılmadı, yalnızca puan verildi.</div>') +
              '<div class="rv-items">' + icon('store', 13) + ' ' + esc(P.itemsSummary(o, 4)) + '</div>' +
            '</article>').join('') + '</div>' +
          '</div>'
        : '<div class="card pad"><div class="empty big"><div class="empty-ic">' + icon('star', 34) + '</div><strong>Henüz değerlendirme yok</strong><span>Teslim edilen siparişlerin ardından müşterilerin verdiği puan ve yorumlar burada görünür.</span></div></div>';
    }
  };

  /* ================================================================== */
  /* RAPORLAR                                                            */
  /* ================================================================== */
  let period = 'today';
  const PERIODS = [['today', 'Bugün'], ['7d', '7 gün'], ['30d', '30 gün']];
  const DOW = ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt'];

  function periodStart(p) {
    const d = new Date(); d.setHours(0, 0, 0, 0);
    if (p === '7d') d.setDate(d.getDate() - 6);
    if (p === '30d') d.setDate(d.getDate() - 29);
    return d.getTime();
  }

  P.views.reports = {
    title: 'Raporlar',
    sub: 'Ciro, siparişler, ürün performansı ve müşteri memnuniyeti',
    render(root) {
      const orders = P.state.orders || [];
      const start = periodStart(period);
      const inP = orders.filter(o => new Date(o.createdAt).getTime() >= start);
      const valid = inP.filter(o => !['cancelled', 'rejected'].includes(o.status));
      const delivered = valid.filter(o => o.status === 'delivered');
      const revenue = delivered.reduce((s, o) => s + ((o.subtotal || 0) - (o.discount || 0)), 0);
      const avgBasket = delivered.length ? delivered.reduce((s, o) => s + ((o.subtotal || 0) - (o.discount || 0)), 0) / delivered.length : 0;
      const bad = inP.filter(o => ['cancelled', 'rejected'].includes(o.status)).length;
      const badRate = inP.length ? (bad / inP.length * 100) : 0;
      const rated = orders.filter(o => o.rating && new Date(o.createdAt).getTime() >= start);
      const avgRating = rated.length ? rated.reduce((s, o) => s + o.rating, 0) / rated.length : 0;

      // Son 7 gün ciro
      const today0 = P.today0().getTime();
      const days7 = [];
      for (let i = 6; i >= 0; i--) {
        const d = new Date(today0 - i * 86400000);
        const a = d.getTime(), b = a + 86400000;
        const rev = orders.filter(o => o.status === 'delivered' && new Date(o.createdAt).getTime() >= a && new Date(o.createdAt).getTime() < b).reduce((s, o) => s + ((o.subtotal || 0) - (o.discount || 0)), 0);
        days7.push({ label: i === 0 ? 'Bugün' : DOW[d.getDay()], title: S.fmtDate(d.toISOString()), value: Math.round(rev * 100) / 100, display: rev > 0 ? '€' + (rev >= 100 ? Math.round(rev) : rev.toFixed(0)) : '' });
      }
      // Bugün saatlik dağılım (09-23)
      const hours = [];
      for (let h = 9; h <= 23; h++) {
        const c = orders.filter(o => { const t = new Date(o.createdAt); return t.getTime() >= today0 && t.getHours() === h; }).length;
        hours.push({ label: String(h), title: h + ':00 – ' + (h + 1) + ':00', value: c, color: c ? undefined : 'var(--line)' });
      }
      // En çok satan 5 ürün (dönem, teslim edilen)
      const prod = {};
      delivered.forEach(o => (o.items || []).forEach(i => { prod[i.name] = prod[i.name] || { qty: 0, rev: 0 }; prod[i.name].qty += i.qty; prod[i.name].rev += i.price; }));
      const top = Object.keys(prod).map(n => ({ name: n, qty: prod[n].qty, rev: prod[n].rev })).sort((a, b) => b.qty - a.qty).slice(0, 5);
      // Ödeme dağılımı
      const pay = { cash: 0, card: 0, pos: 0 };
      valid.forEach(o => { pay[o.paymentMethod || 'cash'] = (pay[o.paymentMethod || 'cash'] || 0) + 1; });
      // Durum dağılımı
      const stCount = {};
      inP.forEach(o => { stCount[o.status] = (stCount[o.status] || 0) + 1; });
      const stColors = { delivered: '#2B8A5C', onway: '#0E9BC4', ready: '#E8590C', preparing: '#7C5CFC', accepted: '#3B82F6', new: '#F5A524', cancelled: '#DC3B3B', rejected: '#B91C1C' };
      const stSeg = Object.keys(stCount).map(k => ({ label: P.statusLabel(k), value: stCount[k], color: stColors[k] || '#8A7F73' }));
      const paySeg = [
        { label: 'Kapıda Nakit', value: pay.cash, color: '#E8590C' },
        { label: 'Online Kart', value: pay.card, color: '#2B8A5C' },
        { label: 'Kapıda Kart', value: pay.pos, color: '#3B82F6' }
      ].filter(x => x.value > 0);

      root.innerHTML =
        '<div class="rep-bar">' +
          '<div class="pills">' + PERIODS.map(([id, l]) => '<button type="button" class="pill' + (period === id ? ' active' : '') + '" data-rperiod="' + id + '">' + l + '</button>').join('') + '</div>' +
          '<span class="hint">' + icon('info', 14) + ' Ciro = teslim edilen siparişlerin indirim sonrası ürün tutarı (teslimat ücreti ve bahşiş hariç).</span>' +
        '</div>' +
        '<div class="kpi-grid rep-kpis mt-12">' +
          '<div class="kpi brand"><div class="kpi-top"><span class="kpi-label">Sipariş sayısı</span><span class="kpi-ico">' + icon('receipt', 18) + '</span></div><div class="kpi-val">' + P.count(valid.length, 'int') + '</div><div class="kpi-sub">' + delivered.length + ' teslim edildi</div></div>' +
          '<div class="kpi green"><div class="kpi-top"><span class="kpi-label">Ciro</span><span class="kpi-ico">' + icon('banknote', 18) + '</span></div><div class="kpi-val">' + P.count(revenue, 'money') + '</div><div class="kpi-sub">Teslim edilen siparişler</div></div>' +
          '<div class="kpi blue"><div class="kpi-top"><span class="kpi-label">Ortalama sepet</span><span class="kpi-ico">' + icon('cart', 18) + '</span></div><div class="kpi-val">' + P.count(avgBasket, 'money') + '</div><div class="kpi-sub">' + delivered.length + ' sipariş ortalaması</div></div>' +
          '<div class="kpi red"><div class="kpi-top"><span class="kpi-label">İptal / ret oranı</span><span class="kpi-ico">' + icon('alert', 18) + '</span></div><div class="kpi-val">' + badRate.toFixed(1).replace('.', ',') + '%</div><div class="kpi-sub">' + bad + ' iptal/ret · ' + inP.length + ' sipariş</div></div>' +
          '<div class="kpi amber"><div class="kpi-top"><span class="kpi-label">Puan ortalaması</span><span class="kpi-ico">' + icon('star', 18) + '</span></div><div class="kpi-val">' + (rated.length ? avgRating.toFixed(1).replace('.', ',') : '—') + '</div><div class="kpi-sub">' + rated.length + ' değerlendirme</div></div>' +
        '</div>' +
        '<div class="rep-grid mt-16">' +
          '<div class="card pad rep-span2"><div class="card-title">' + icon('barChart', 18) + ' Son 7 gün ciro</div><div class="card-sub mb-12">Günlük net ürün cirosu (€)</div>' + C().vbars(days7, { height: 200 }) + '</div>' +
          '<div class="card pad"><div class="card-title">' + icon('clock', 18) + ' Bugün saatlik siparişler</div><div class="card-sub mb-12">09:00 – 24:00 arası sipariş adedi</div>' + C().vbars(hours, { height: 200, color: 'linear-gradient(180deg,#7C5CFC,#5B3FD6)' }) + '</div>' +
          '<div class="card pad"><div class="card-title">' + icon('flame', 18) + ' En çok satan 5 ürün</div><div class="card-sub mb-12">' + (PERIODS.find(p => p[0] === period)[1]) + ' · adet bazında</div>' + C().hbars(top.map((t, i) => ({ label: t.name, value: t.qty, display: t.qty + ' adet', color: ['#E8590C', '#F59E0B', '#2B8A5C', '#3B82F6', '#7C5CFC'][i] })), { empty: 'Bu dönemde teslim edilmiş sipariş yok' }) + '</div>' +
          '<div class="card pad"><div class="card-title">' + icon('creditCard', 18) + ' Ödeme yöntemleri</div><div class="card-sub mb-12">Sipariş adedine göre</div>' + (paySeg.length ? C().donut(paySeg, { centerTop: valid.length, centerSub: 'sipariş' }) : '<div class="chart-empty">Bu dönemde sipariş yok</div>') + '</div>' +
          '<div class="card pad"><div class="card-title">' + icon('activity', 18) + ' Sipariş durumları</div><div class="card-sub mb-12">Dönem içindeki tüm siparişler</div>' + (stSeg.length ? C().donut(stSeg, { centerTop: inP.length, centerSub: 'sipariş' }) : '<div class="chart-empty">Bu dönemde sipariş yok</div>') + '</div>' +
        '</div>';

      root.addEventListener('click', (e) => {
        const b = e.target.closest('[data-rperiod]'); if (!b) return;
        period = b.getAttribute('data-rperiod'); P.renderView(false);
      });
    }
  };
})();
