/* SOFRA İşletme Paneli - Siparişler (Canlı) görünümü */
(function () {
  'use strict';
  const S = window.Sofra;
  const { icon, money, esc, toast, sound } = S;
  const P = window.P;

  let tab = 'new';            // new | prep | ready | all
  let rootEl = null;

  const TABS = [
    { id: 'new', label: 'Yeni', ic: 'bell' },
    { id: 'prep', label: 'Hazırlanıyor', ic: 'flame' },
    { id: 'ready', label: 'Hazır', ic: 'package' },
    { id: 'all', label: 'Tümü', ic: 'list' }
  ];

  function counts() {
    const os = P.state.orders || [];
    return {
      new: os.filter(o => o.status === 'new').length,
      prep: os.filter(o => o.status === 'accepted' || o.status === 'preparing').length,
      ready: os.filter(o => o.status === 'ready').length,
      all: os.length
    };
  }

  function listOrders() {
    const os = P.state.orders || [];
    if (tab === 'new') return os.filter(o => o.status === 'new').sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    if (tab === 'prep') return os.filter(o => o.status === 'accepted' || o.status === 'preparing').sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    if (tab === 'ready') return os.filter(o => o.status === 'ready').sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    return os.slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  function deliveryInfo(o) {
    if (o.runId) {
      const z = P.zoneName(o.zoneId);
      return '<span class="meta-item">' + icon('truck', 15) + '<span>' + esc(z) + ' · <b>' + esc(o.departTime || '—') + ' turu</b></span></span>';
    }
    if (o.deliveryMode === 'pickup') return '<span class="meta-item">' + icon('store', 15) + '<span>Müşteri gel-al</span></span>';
    return '<span class="meta-item">' + icon('zap', 15) + '<span>Merkez · hızlı teslimat</span></span>';
  }

  function orderCard(o) {
    const v = P.village(o.villageId);
    const addr = o.address || {};
    const flash = P.flash.has(o.id) ? ' flash' : '';
    const isNew = o.status === 'new';
    const items = (o.items || []).map(i => {
      const opts = (i.options || []).map(x => esc(x.name)).join(', ');
      return '<li class="oitem">' +
        '<span class="oqty">' + i.qty + '×</span>' +
        '<div class="oitem-main"><div class="oitem-name">' + esc(i.name) + '</div>' +
          (opts ? '<div class="oitem-opts">' + opts + '</div>' : '') +
          (i.note ? '<div class="oitem-note">' + icon('edit', 12) + ' Not: ' + esc(i.note) + '</div>' : '') +
        '</div>' +
        '<span class="oitem-price">' + money(i.price) + '</span>' +
      '</li>';
    }).join('');

    const initials = String(o.userName || '?').trim().split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase();

    let actions = '';
    if (o.status === 'new') {
      actions =
        '<button type="button" class="btn primary lg grow" data-oact="accept" data-id="' + o.id + '">' + icon('check', 18) + 'Kabul Et</button>' +
        '<button type="button" class="btn danger-soft lg" data-oact="reject" data-id="' + o.id + '">' + icon('x', 17) + 'Reddet</button>';
    } else if (o.status === 'accepted') {
      actions = '<button type="button" class="btn primary lg grow" data-oact="set" data-to="preparing" data-id="' + o.id + '">' + icon('flame', 18) + 'Hazırlamaya Başla</button>';
    } else if (o.status === 'preparing') {
      actions = '<button type="button" class="btn green lg grow" data-oact="set" data-to="ready" data-id="' + o.id + '">' + icon('checkCircle', 18) + 'Hazır — Kuryeye Bildir</button>';
    } else if (o.status === 'ready') {
      actions = '<div class="o-wait">' + icon('truck', 19) + '<div><b>Sipariş hazır — kurye teslim alacak</b><small>' + (o.courierName ? 'Kurye: ' + esc(o.courierName) : (o.courierId ? 'Kurye atandı, teslim alması bekleniyor' : 'Kurye atanması bekleniyor')) + '</small></div></div>';
    } else if (o.status === 'onway') {
      actions = '<div class="o-wait teal">' + icon('navigation', 19) + '<div><b>Kurye yolda</b><small>' + (o.courierName ? esc(o.courierName) + ' müşteriye doğru yola çıktı.' : 'Sipariş müşteriye götürülüyor.') + '</small></div></div>';
    } else if (o.status === 'delivered') {
      const r = o.rating ? '<div class="o-wait green">' + icon('star', 18) + '<div><b>Müşteri puanı: ' + o.rating + ' / 5</b><small>' + (o.review ? '“' + esc(o.review) + '”' : 'Yorum yazılmadı') + '</small></div></div>' : '';
      actions = '<div class="o-wait green">' + icon('checkCircle', 19) + '<div><b>Teslim edildi</b><small>' + (o.deliveredAt ? S.fmtDateTime(o.deliveredAt) : '') + ' · ' + (o.paymentMethod === 'cash' ? 'Nakit tahsil edildi' : 'Kartla ödendi') + '</small></div></div>' + r;
    } else if (o.status === 'cancelled' || o.status === 'rejected') {
      actions = '<div class="o-wait red">' + icon('alert', 19) + '<div><b>' + esc(P.statusLabel(o.status)) + '</b><small>Neden: ' + esc(o.cancelReason || 'Belirtilmedi') + '</small></div></div>';
    }

    const timeline = (o.timeline || []).map(t => '<div class="tl-row"><span class="tl-dot"></span><span class="tl-st">' + esc(P.statusLabel(t.status) === t.status ? (t.status === 'assign' ? 'Kurye ataması' : t.status === 'note' ? 'Not' : t.status === 'compensation' ? 'Tazminat' : t.status) : P.statusLabel(t.status)) + '</span><span class="tl-by">' + esc(t.by || '') + '</span><span class="tl-at">' + esc(S.fmtTime(t.at)) + ' · ' + esc(S.fmtDate(t.at)) + '</span></div>').join('');

    const disc = [];
    if (o.deliveryDiscount) disc.push('Teslimat indirimi −' + money(o.deliveryDiscount));
    if (o.tip) disc.push('Bahşiş +' + money(o.tip));

    return '<article class="ocard st-' + o.status + flash + '" data-id="' + o.id + '">' +
      '<header class="ocard-head">' +
        '<div class="ocard-no-wrap"><span class="ocard-no">' + esc(o.no) + '</span>' + P.sourceChip(o.source) + (o.couponCode ? '<span class="chip violet">' + icon('tag', 12) + esc(o.couponCode) + '</span>' : '') + '</div>' +
        '<span class="ocard-timer" data-since="' + esc(o.createdAt) + '"' + (isNew ? ' data-urgent="3,5"' : '') + ' title="Sipariş zamanı">' + icon('clock', 14) + '<span>' + esc(P.elapsedText(o.createdAt)) + '</span></span>' +
      '</header>' +
      '<div class="ocard-cust">' +
        '<span class="avatar">' + esc(initials) + '</span>' +
        '<div class="grow" style="min-width:0">' +
          '<div class="ocard-cust-line"><b>' + esc(o.userName) + '</b><span class="chip gray">' + icon('mapPin', 12) + esc(v ? v.name.tr : '') + '</span></div>' +
          '<div class="ocard-addr">' + esc(addr.text || 'Adres belirtilmedi') + (addr.label ? ' <span class="muted">(' + esc(addr.label) + ')</span>' : '') + '</div>' +
          (addr.note ? '<div class="ocard-homenote">' + icon('home', 14) + '<span><b>Ev tarifi:</b> ' + esc(addr.note) + '</span></div>' : '') +
        '</div>' +
      '</div>' +
      '<div class="ocard-pay">' + P.payChip(o) + '</div>' +
      '<ul class="ocard-items">' + items + '</ul>' +
      (o.note ? '<div class="ocard-note">' + icon('message', 15) + '<span><b>Müşteri notu:</b> ' + esc(o.note) + '</span></div>' : '') +
      '<div class="ocard-meta">' + deliveryInfo(o) + '<span class="meta-item">' + icon('clock', 15) + '<span>Sipariş: ' + esc(S.fmtTime(o.createdAt)) + '</span></span>' + (o.prepTime ? '<span class="meta-item">' + icon('flame', 15) + '<span>Hazırlık: ' + o.prepTime + ' dk</span></span>' : '') + '</div>' +
      '<div class="ocard-total">' +
        '<div class="ocard-total-l"><span>Toplam</span><small>Ara toplam ' + money(o.subtotal) + (o.discount ? ' · İndirim −' + money(o.discount) : '') + (o.deliveryFee ? ' · Teslimat ' + money(o.deliveryFee) + (o.deliveryDiscount ? ' (−' + money(o.deliveryDiscount) + ')' : '') : '') + (disc.length ? ' · ' + esc(disc.join(' · ')) : '') + '</small></div>' +
        '<b class="ocard-total-v">' + money(o.total) + '</b>' +
      '</div>' +
      '<div class="ocard-actions">' + actions + '</div>' +
      '<footer class="ocard-foot">' +
        '<details class="ocard-details"><summary>' + icon('chevronDown', 15) + ' Ayrıntılar ve geçmiş</summary>' +
          '<div class="tl">' + timeline + '</div>' +
          '<div class="ocard-extra"><span>' + icon('phone', 13) + ' ' + esc(o.userPhone || '—') + '</span><span>' + icon('key', 13) + ' Teslim kodu: ' + esc(o.deliveryCode || '—') + '</span><span>Sipariş no: ' + esc(o.no) + '</span></div>' +
        '</details>' +
        '<button type="button" class="btn ghost sm" data-oact="print" data-id="' + o.id + '">' + icon('printer', 16) + 'Yazdır</button>' +
      '</footer>' +
    '</article>';
  }

  function emptyState(id) {
    const map = {
      new: ['bell', 'Şu an yeni sipariş yok', 'Yeni bir sipariş geldiğinde zil çalacak ve burada görünecek.'],
      prep: ['flame', 'Hazırlanan sipariş yok', 'Kabul ettiğiniz siparişler burada hazırlık aşamasında görünür.'],
      ready: ['package', 'Hazır bekleyen sipariş yok', 'Hazır işaretlediğiniz siparişler kurye teslim alana kadar burada bekler.'],
      all: ['receipt', 'Henüz sipariş yok', 'İlk siparişiniz geldiğinde burada listelenecek.']
    };
    const m = map[id] || map.all;
    return '<div class="empty big"><div class="empty-ic">' + icon(m[0], 34) + '</div><strong>' + m[1] + '</strong><span>' + m[2] + '</span></div>';
  }

  function historyRow(o) {
    return '<div class="hrow" data-id="' + o.id + '">' +
      '<span class="hrow-no">' + esc(o.no) + '</span>' +
      '<span class="hrow-cust"><b>' + esc(o.userName) + '</b><small>' + esc(P.villageName(o.villageId)) + ' · ' + esc(S.fmtDateTime(o.createdAt)) + '</small></span>' +
      '<span class="hrow-items ellipsis">' + esc(P.itemsSummary(o, 2)) + '</span>' +
      P.statusChip(o.status) +
      '<span class="hrow-total">' + money(o.total) + '</span>' +
      '<button type="button" class="btn ghost sm" data-oact="print" data-id="' + o.id + '" title="Fiş yazdır">' + icon('printer', 15) + '</button>' +
    '</div>';
  }

  function renderList() {
    const box = rootEl && rootEl.querySelector('#ordList'); if (!box) return;
    const os = listOrders();
    P.flash.forEach(id => setTimeout(() => P.flash.delete(id), 50));
    if (tab === 'all') {
      const active = os.filter(o => ['new', 'accepted', 'preparing', 'ready', 'onway'].includes(o.status));
      const past = os.filter(o => !['new', 'accepted', 'preparing', 'ready', 'onway'].includes(o.status)).slice(0, 40);
      box.innerHTML =
        (active.length ? '<div class="ord-grid">' + active.map(orderCard).join('') + '</div>' : emptyState('all')) +
        (past.length ? '<div class="hist-block"><div class="sec-title">' + icon('clock', 17) + ' Geçmiş siparişler <span class="cnt">' + past.length + '</span></div><div class="hist-list">' + past.map(historyRow).join('') + '</div></div>' : '');
    } else {
      box.innerHTML = os.length ? '<div class="ord-grid' + (tab === 'new' ? ' single' : '') + '">' + os.map(orderCard).join('') + '</div>' : emptyState(tab);
    }
  }

  function renderToolbar() {
    const box = rootEl && rootEl.querySelector('#ordToolbar'); if (!box) return;
    const c = counts();
    box.innerHTML =
      '<div class="pills ord-tabs">' + TABS.map(t => '<button type="button" class="pill' + (tab === t.id ? ' active' : '') + '" data-otab="' + t.id + '">' + icon(t.ic, 15) + t.label + '<span class="cnt">' + c[t.id] + '</span></button>').join('') + '</div>' +
      '<div class="ord-tools">' +
        '<label class="sound-tgl" title="Yeni sipariş geldiğinde sesli uyarı">' +
          '<span class="switch sm"><input type="checkbox" id="ordSound"' + (P.soundOn ? ' checked' : '') + '><span class="slider"></span></span>' +
          '<span>' + icon(P.soundOn ? 'bell' : 'bell', 15) + ' Sipariş zili <b>' + (P.soundOn ? 'açık' : 'kapalı') + '</b></span>' +
        '</label>' +
        '<button type="button" class="btn sm" data-oact="test-sound" title="Zili dene">' + icon('play', 14) + 'Sesi dene</button>' +
      '</div>';
  }

  /* ---------------- Eylemler ---------------- */
  async function quickSet(id, to, btn) {
    const o = P.state.orders.find(x => x.id === id); if (!o) return;
    S.setBusy(btn, true, to === 'preparing' ? 'Başlatılıyor…' : 'İşleniyor…');
    try {
      const res = await P.post('/api/partner/orders/' + id + '/status', { status: to });
      upsert(res.order);
      try { sound.pop(); } catch (e) {}
      toast(to === 'preparing' ? o.no + ' hazırlanıyor' : o.no + ' hazır! Kuryeye bildirildi.', 'success');
      P.scheduleRender();
    } catch (e) { S.setBusy(btn, false); toast(e.message, 'error'); }
  }

  function upsert(order) {
    const i = P.state.orders.findIndex(x => x.id === order.id);
    if (i >= 0) P.state.orders[i] = order; else P.state.orders.unshift(order);
  }

  function openAccept(id) {
    const o = P.state.orders.find(x => x.id === id); if (!o) return;
    const opts = [10, 15, 20, 30, 45];
    let sel = o.prepTime || (P.state.merchant.prepTime || 20);
    if (!opts.includes(sel)) opts.push(sel);
    P.openModal({
      title: 'Siparişi Kabul Et', sub: esc(o.no) + ' · ' + esc(o.userName) + ' · ' + money(o.total),
      icon: icon('check', 20),
      body: '<div class="hint mb-12">Hazırlık süresini seçin. Süre müşteriye ve kuryeye bildirilir.</div>' +
        '<div class="prep-grid" id="prepGrid">' + opts.map(n => '<button type="button" class="prep-btn' + (n === sel ? ' active' : '') + '" data-prep="' + n + '"><b>' + n + '</b><span>dakika</span></button>').join('') + '</div>' +
        '<div class="accept-sum">' + (o.items || []).slice(0, 4).map(i => '<span>' + i.qty + '× ' + esc(i.name) + '</span>').join('') + ((o.items || []).length > 4 ? '<span>+' + ((o.items || []).length - 4) + ' ürün</span>' : '') + '</div>',
      foot: '<button type="button" class="btn" data-p="modal-close">Vazgeç</button><button type="button" class="btn primary" id="mAcceptOk">' + icon('check', 17) + 'Kabul Et ve Başla</button>',
      onMount: (el) => {
        el.querySelector('#prepGrid').addEventListener('click', (e) => {
          const b = e.target.closest('[data-prep]'); if (!b) return;
          sel = Number(b.getAttribute('data-prep'));
          el.querySelectorAll('.prep-btn').forEach(x => x.classList.toggle('active', x === b));
        });
        el.querySelector('#mAcceptOk').addEventListener('click', async () => {
          const btn = el.querySelector('#mAcceptOk');
          S.setBusy(btn, true, 'Kabul ediliyor…');
          try {
            const res = await P.post('/api/partner/orders/' + id + '/status', { status: 'accepted', prepTime: sel });
            upsert(res.order);
            P.closeModal();
            try { sound.success(); } catch (e) {}
            toast(o.no + ' kabul edildi · Hazırlık süresi ' + sel + ' dk', 'success');
            P.scheduleRender();
          } catch (e) { S.setBusy(btn, false); toast(e.message, 'error'); }
        });
      }
    });
  }

  function openReject(id) {
    const o = P.state.orders.find(x => x.id === id); if (!o) return;
    const reasons = ['Ürün tükendi', 'Çok yoğunuz', 'Teslimat bölgesi dışında', 'Kurye yok', 'Diğer'];
    let sel = '';
    P.openModal({
      title: 'Siparişi Reddet', sub: esc(o.no) + ' · ' + esc(o.userName), icon: icon('x', 20),
      body: '<div class="hint mb-12">Red nedeni müşteriye gösterilir. Lütfen doğru nedeni seçin.</div>' +
        '<div class="reason-grid" id="reasonGrid">' + reasons.map(r => '<button type="button" class="reason-btn" data-reason="' + esc(r) + '">' + esc(r) + '</button>').join('') + '</div>' +
        '<div class="field mt-12"><label for="rejNote">Ek açıklama (isteğe bağlı)</label><textarea class="textarea" id="rejNote" maxlength="160" placeholder="Örn. fırın arızası nedeniyle bugün pide yapamıyoruz."></textarea></div>',
      foot: '<button type="button" class="btn" data-p="modal-close">Vazgeç</button><button type="button" class="btn danger" id="mRejectOk" disabled>' + icon('x', 17) + 'Siparişi Reddet</button>',
      onMount: (el) => {
        const ok = el.querySelector('#mRejectOk');
        el.querySelector('#reasonGrid').addEventListener('click', (e) => {
          const b = e.target.closest('[data-reason]'); if (!b) return;
          sel = b.getAttribute('data-reason');
          el.querySelectorAll('.reason-btn').forEach(x => x.classList.toggle('active', x === b));
          ok.disabled = false;
        });
        ok.addEventListener('click', async () => {
          if (!sel) return;
          const note = el.querySelector('#rejNote').value.trim();
          const reason = sel + (note ? ' – ' + note : '');
          S.setBusy(ok, true, 'Reddediliyor…');
          try {
            const res = await P.post('/api/partner/orders/' + id + '/status', { status: 'rejected', reason });
            upsert(res.order);
            P.closeModal();
            toast(o.no + ' reddedildi.', 'warn');
            P.scheduleRender();
          } catch (e) { S.setBusy(ok, false); toast(e.message, 'error'); }
        });
      }
    });
  }

  function onClick(e) {
    const tabBtn = e.target.closest('[data-otab]');
    if (tabBtn) { tab = tabBtn.getAttribute('data-otab'); renderToolbar(); renderList(); return; }
    const soundBox = e.target.closest('#ordSound');
    if (soundBox) { P.setSound(soundBox.checked); renderToolbar(); toast(soundBox.checked ? 'Sipariş zili açıldı' : 'Sipariş zili kapatıldı', soundBox.checked ? 'success' : 'info', 1800); return; }
    const act = e.target.closest('[data-oact]');
    if (!act) return;
    const a = act.getAttribute('data-oact'); const id = act.getAttribute('data-id');
    const o = (P.state.orders || []).find(x => x.id === id);
    if (a === 'test-sound') { P.setSound(true); try { sound.order(); } catch (er) {} toast('Zil sesi çalındı', 'info', 1600); return; }
    if (a === 'print') { if (o) P.printReceipt(o); return; }
    if (a === 'accept') { openAccept(id); return; }
    if (a === 'reject') { openReject(id); return; }
    if (a === 'set') { quickSet(id, act.getAttribute('data-to'), act); return; }
  }

  P.views.orders = {
    title: 'Siparişler',
    sub: 'Canlı sipariş ekranı — yeni siparişler anında burada görünür',
    setTab(t) { tab = t; if (rootEl) { renderToolbar(); renderList(); } },
    render(root) {
      rootEl = root;
      // Bekleyen yeni sipariş varsa ilk açılışta "Yeni" sekmesi zaten varsayılan
      root.innerHTML =
        '<div class="card pad ord-head">' +
          '<div class="ord-head-top">' +
            '<div><div class="ord-greet">' + icon('store', 16) + ' <b>' + esc(P.state.merchant.name) + '</b> mutfağı · ' + esc(P.isOpenNow(P.state.merchant) ? 'Açık' : 'Şu an kapalı') + '</div>' +
            '<div class="ord-note">' + icon('info', 14) + ' Yeni sipariş geldiğinde zil çalar, ekranın üstünde bildirim çıkar. Siparişi kabul edene kadar hatırlatma devam eder.</div></div>' +
            '<div id="ordToolbar" class="ord-toolbar"></div>' +
          '</div>' +
        '</div>' +
        '<div id="ordList" class="mt-16"></div>';
      renderToolbar();
      renderList();
      root.addEventListener('click', onClick);
      root.addEventListener('change', (e) => { if (e.target && e.target.id === 'ordSound') { /* click yakalar */ } });
    }
  };
})();
