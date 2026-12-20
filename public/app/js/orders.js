/* SOFRA Musteri Uygulamasi - Sepet, Odeme, Basari, Takip, Siparisler, Puanlama */
(function () {
  'use strict';
  const A = window.A, S = A.S, t = A.t, L3 = A.L3, ic = A.ic, esc = A.esc, money = A.money, r2 = A.r2, $ = A.$, $$ = A.$$;
  const Sf = window.Sofra, toast = Sf.toast, sound = Sf.sound;

  const STEPS = ['new', 'accepted', 'preparing', 'ready', 'onway', 'delivered'];
  const STEP_KEYS = { new: 'received', accepted: 'accepted', preparing: 'preparing', ready: 'ready', onway: 'onway', delivered: 'delivered' };
  const TL_LABEL = { new: 'tr.status.new', accepted: 'tr.status.accepted', preparing: 'tr.status.preparing', ready: 'tr.status.ready', onway: 'tr.status.onway', delivered: 'tr.status.delivered', cancelled: 'tr.status.cancelled', rejected: 'tr.status.rejected', assign: 'tr.tl.assign', compensation: 'tr.tl.comp' };
  // tl anahtarlari sozlukte yoksa Turkce karsiliklar
  const TL_FALLBACK = { assign: 'Kurye atandı', compensation: 'Tazminat tanımlandı', note: 'Not' };
  function tlText(status) {
    if (status === 'note') return TL_FALLBACK.note;
    if (status === 'address') return L3({ tr: 'Teslimat adresi değiştirildi', bg: 'Адресът за доставка е променен', en: 'Delivery address changed' });
    const k = TL_LABEL[status]; if (!k) return status;
    const s = t(k);
    if (s !== k) return s;
    return TL_FALLBACK[status] || status;
  }
  function head(title, right) { return '<div class="topbar"><h2 style="text-align:left;padding-left:4px;font-size:21px">' + esc(title) + '</h2>' + (right || '') + '</div>'; }

  /* ================= SEPET ================= */
  function miniCoupon(c, ctx) {
    const cc = A.couponCheck(c.code, ctx);
    const v = A.couponValueLabel(c);
    const on = S.coupon === c.code && cc.ok;
    let note = '';
    if (!cc.ok) note = A.couponReasonText(cc);
    const expired = cc.reason === 'expired';
    return '<button class="coupon-mini' + (on ? ' on' : '') + (cc.ok || on ? '' : ' bad') + '" onclick="A.applyCouponCode(\'' + c.code + '\',false)"' + (expired ? ' disabled' : '') + '>' +
      '<span class="code">' + esc(c.code) + '</span><b>' + esc(L3(c.title)) + '</b><small>' + esc(cc.ok ? t('cp.minOrder', { amount: money(c.minOrder || 0) }) : note) + '</small></button>';
  }
  function couponList() {
    const u = S.data.user; const owned = (u && u.coupons) || [];
    return (S.data.coupons || []).slice().sort((a, b) => (owned.includes(b.code) ? 1 : 0) - (owned.includes(a.code) ? 1 : 0));
  }
  function totalsHtml(p, optionalTip) {
    return '<div class="card"><h4>' + ic('receipt', 17) + esc(t('co.summary')) + '</h4>' +
      '<div class="sum-row"><span>' + esc(t('cart.subtotal')) + '</span><span>' + money(p.subtotal) + '</span></div>' +
      (p.baseFee > 0 ? '<div class="sum-row"><span>' + esc(t('cart.deliveryFee')) + '</span><span>' + money(p.baseFee) + '</span></div>' : '') +
      (p.deliveryDiscount > 0 ? '<div class="sum-row green"><span>' + esc(t('cart.deliveryDiscount')) + '</span><span>−' + money(p.deliveryDiscount) + '</span></div>' : '') +
      (p.discount > 0 ? '<div class="sum-row green"><span>' + esc(t('cart.discount')) + (p.coupon ? ' (' + esc(p.coupon.code) + ')' : '') + '</span><span>−' + money(p.discount) + '</span></div>' : '') +
      (p.tip > 0 ? '<div class="sum-row"><span>' + esc(t('co.tip')) + '</span><span>' + money(p.tip) + '</span></div>' : '') +
      '<div class="sum-row total"><span>' + esc(t('cart.total')) + '</span><span>' + money(p.total) + '</span></div>' +
      (optionalTip && S.data.settings.pointsPerEuro ? '<div class="sum-row points" style="margin-top:6px"><span>' + ic('sparkles', 14) + ' ' + esc(t('cart.pointsEarn', { points: Math.floor(p.subtotal * S.data.settings.pointsPerEuro) })) + '</span></div>' : '') +
      '</div>';
  }

  A.screens.cart = {
    render(el) {
      const p = A.pricing();
      if (p.empty) {
        el.innerHTML = head(t('cart.title')) +
          '<div class="empty" style="padding-top:70px"><div class="empty-ic">' + ic('cart', 38) + '</div><h4>' + esc(t('cart.empty')) + '</h4><p>' + esc(t('cart.emptySub')) + '</p>' +
          '<button class="btn primary" onclick="A.tab(\'home\')">' + esc(t('cart.browse')) + '</button>' +
          (S.coupon ? '<p class="muted small" style="margin-top:14px">' + ic('tag', 13) + ' ' + esc(S.coupon) + '</p>' : '') + '</div>';
        return;
      }
      const m = p.merchant, zone = p.zone, village = p.village;
      const cc = p.couponCheck;
      const earnPts = Math.floor(p.subtotal * (S.data.settings.pointsPerEuro || 2));
      const ctx = { subtotal: p.subtotal, deliveryFee: p.baseFee, zoneId: zone.id, villageId: village ? village.id : null, merchantId: m.id, userId: S.userId };
      const coupons = couponList();
      const modeLabel = { home: t('cart.deliveryHome'), point: t('cart.deliveryPoint'), pickup: t('cart.deliveryPickup') };
      const modes = ['home'].concat(village && village.pickupPoint ? ['point'] : []).concat(['pickup']);

      el.innerHTML =
        head(t('cart.title'), '<button class="btn ghost sm" style="color:var(--muted)" onclick="A.cartClear()">' + ic('trash', 15) + '</button>') +
        '<div class="cart-merchant">' + A.tile(m.emoji, m.id, m.logo || m.cover, 'cm-emoji') +
          '<div class="grow"><b style="font-size:15px;font-weight:800;display:block">' + esc(m.name) + '</b><small class="muted">' + esc(L3(village ? village.name : { tr: '' })) + ' · ' + esc(m.isOpen ? m.cuisine : t('merchant.closed')) + '</small></div>' +
          '<button class="link" style="font-size:12.5px;font-weight:800;color:var(--brand-700);background:none;border:0" onclick="A.openMerchant(\'' + m.id + '\')">+ ' + esc(t('add')) + '</button></div>' +

        '<div style="margin:0 16px 6px" id="cartItems">' + p.lines.map(l =>
          '<div class="cart-item" data-idx="' + l.idx + '" style="padding-left:0;padding-right:0;border-bottom:1px solid var(--line-2)">' +
            A.tile(l.emoji, l.itemId, l.image, 'ci-thumb') +
            '<div class="ci-info"><b>' + esc(l.name) + '</b>' +
              (l.options && l.options.length ? '<div class="ci-opts">' + esc(l.options.map(o => o.name).join(', ')) + '</div>' : '') +
              (l.note ? '<div class="ci-note">“' + esc(l.note) + '”</div>' : '') +
              '<button class="link-danger" onclick="A.cartRemove(' + l.idx + ')">' + ic('trash', 13) + ' ' + esc(t('remove')) + '</button>' +
              (l.exists === false || l.available === false ? '<div class="pill red" style="margin-top:4px">' + esc(t('merchant.soldOut')) + '</div>' : '') +
            '</div>' +
            '<div class="ci-right"><span class="ci-price">' + money(l.price) + '</span>' +
              '<div class="stepper"><button onclick="A.cartDelta(' + l.idx + ',-1)">' + ic('minus', 15) + '</button><b>' + l.qty + '</b><button onclick="A.cartDelta(' + l.idx + ',1)">' + ic('plus', 15) + '</button></div>' +
            '</div>' +
          '</div>').join('') + '</div>' +

        '<div class="card" style="padding:12px 14px">' +
          '<div class="between" style="margin-bottom:7px"><span style="font-size:13px;font-weight:700">' + (p.minMissing > 0 ? esc(t('cart.minNeed', { amount: money(p.minMissing) })) : esc(t('cart.minOk'))) + '</span>' +
          '<span class="small muted">' + money(p.subtotal) + ' / ' + money(p.minRequired) + '</span></div>' +
          '<div class="progress' + (p.minMissing > 0 ? '' : ' ok') + '"><i style="width:' + Math.min(100, Math.round(p.subtotal / Math.max(1, p.minRequired) * 100)) + '%"></i></div>' +
          (p.threshold ? '<div class="small muted" style="margin-top:8px">' + ic('bike', 13) + ' ' + esc(p.subtotal >= p.threshold ? t('home.freeDelivery') : t('cart.freeOver', { amount: money(p.threshold - p.subtotal) })) + '</div>' : '') +
        '</div>' +

        (modes.length > 1 ? '<div class="card"><h4>' + ic('truck', 17) + esc(t('co.pref')) + '</h4><div class="seg">' +
          modes.map(md => '<button class="' + (p.mode === md ? 'on' : '') + '" onclick="A.setDeliveryMode(\'' + md + '\')">' + esc(modeLabel[md]) + '</button>').join('') + '</div>' +
          '<div class="small muted" style="margin-top:8px">' + (p.mode === 'point' ? (village.pickupPoint ? esc(village.pickupPoint) + ' · %50' : '') : p.mode === 'pickup' ? esc(m.name) + ' · ' + esc(t('common.free')) : esc(t('merchant.minOrder', { amount: money(m.minOrder) }))) + '</div></div>' : '') +

        '<div class="card"><h4>' + ic('tag', 17) + esc(t('cart.couponsForYou')) + '</h4>' +
          (S.coupon ? '' :
            '<div class="coupon-apply"><input class="input" id="couponInput" maxlength="24" placeholder="' + esc(t('cart.couponPh')) + '" onkeydown="if(event.key===\'Enter\')A.applyCoupon()"><button class="btn dark" onclick="A.applyCoupon()">' + esc(t('apply')) + '</button></div>') +
          (cc && cc.ok ? '<div class="applied-coupon" style="margin-top:2px">' + ic('checkCircle', 18) + '<span class="grow"><b>' + esc(cc.code) + '</b> · ' + esc(t('cart.couponApplied', { code: '', amount: money(cc.discount + cc.deliveryDiscount) }).replace(' · ', ' ')) + '</span><button onclick="A.removeCoupon()">' + ic('x', 15) + '</button></div>' : '') +
          (S.coupon && cc && !cc.ok ? '<div class="coupon-msg err">' + ic('alert', 15) + '<span>' + esc(A.couponReasonText(cc)) + '</span><button style="margin-left:auto;background:none;border:0;color:inherit" onclick="A.removeCoupon()">' + ic('x', 15) + '</button></div>' : '') +
          (cc && cc.ok ? (function () { let best = null; coupons.forEach(c => { if (c.code === cc.code) return; const o = A.couponCheck(c.code, ctx); if (o.ok) { const s = o.discount + o.deliveryDiscount; if (s > (cc.discount + cc.deliveryDiscount) + 0.01 && (!best || s > best.s)) best = { code: c.code, s }; } }); return best ? '<div class="coupon-msg hint">' + ic('sparkles', 15) + '<span>' + esc(t('cart.couponHint', { code: best.code, amount: money(best.s) })) + '</span></div>' : ''; })() : '') +
          (!S.coupon && S.cart.items.length && cc === null ? '' : '') +
          '<div class="coupon-chip-list">' + coupons.map(c => miniCoupon(c, ctx)).join('') + '</div>' +
          (!S.userId ? '<div class="small muted" style="margin-top:8px">' + ic('info', 13) + ' ' + esc(t('coupon.login')) + '</div>' : '') +
        '</div>' +

        totalsHtml(p, true) +

        '<div class="bottom-cta">' +
          (p.minMissing > 0
            ? '<button class="btn primary block" disabled>' + esc(t('cart.needMore', { amount: money(p.minMissing) })) + '</button>'
            : '<button class="btn primary block" onclick="A.startCheckout()">' + esc(t('cart.checkout')) + ' · ' + money(p.total) + '</button>') +
          (!S.userId && p.minMissing <= 0 ? '<div class="small muted" style="text-align:center;margin-top:8px">' + esc(t('co.err.login')) + '</div>' : '') +
        '</div>';
    }
  };

  A.applyCoupon = function (code) {
    let c = code;
    if (c == null) { const inp = $('#couponInput'); c = inp ? inp.value : ''; }
    c = String(c || '').trim().toUpperCase();
    if (!c) return;
    S.coupon = c; A.saveCart();
    const p = A.pricing(); const cc = p.couponCheck;
    if (!S.cart.items.length) { toast(t('cp.emptyCartToast'), 'info'); A.refreshTop(); return; }
    if (cc && cc.ok) { sound.success(); toast(t('cp.appliedToast', { code: c }), 'success'); }
    else if (cc) { sound.alert(); toast(A.couponReasonText(cc), 'error', 3600); }
    A.refreshTop();
  };
  A.applyCouponCode = function (code, goCart) {
    code = String(code || '').trim().toUpperCase(); if (!code) return;
    S.coupon = code; A.saveCart();
    const p = A.pricing(); const cc = p.couponCheck;
    if (!S.cart.items.length) {
      toast(t('cp.appliedToast', { code }), 'success');
      if (goCart) A.showTab('cart'); else A.refreshTop();
      return;
    }
    if (cc && cc.ok) { sound.success(); toast(t('cp.appliedToast', { code }), 'success'); if (goCart) A.showTab('cart'); else A.refreshTop(); }
    else if (cc) { sound.alert(); toast(A.couponReasonText(cc), 'error', 3800); A.refreshTop(); }
  };
  A.removeCoupon = function () { S.coupon = null; A.saveCart(); A.refreshTop(); };
  A.setDeliveryMode = function (m) { S.deliveryMode = m; sound.tap(); A.refreshTop(); };
  A.cartDelta = function (idx, d) {
    const it = S.cart.items[idx]; if (!it) return;
    if (it.qty + d <= 0) { A.cartRemove(idx); return; }
    it.qty = Math.max(1, Math.min(30, it.qty + d)); it.price = r2(it.unitPrice * it.qty);
    A.saveCart(); sound.tap(); A.refreshTop();
  };
  A.cartRemove = function (idx) {
    const row = $('.cart-item[data-idx="' + idx + '"]');
    const done = () => { S.cart.items.splice(idx, 1); if (!S.cart.items.length) { S.cart = { merchantId: null, items: [] }; S.coupon = null; S.deliveryMode = 'home'; } A.saveCart(); A.refreshTop(); };
    if (row) { row.classList.add('removing'); setTimeout(done, 250); } else done();
  };
  A.cartEdit = function (idx) { const l = S.cart.items[idx]; if (l) A.openProduct(l.itemId, l.key); };
  A.cartClear = function () {
    if (!S.cart.items.length) return;
    A.confirmSheet({ title: t('cart.clear'), text: t('cart.clearConfirm'), okText: t('cart.clear'), danger: true, icon: 'trash', onOk: () => { S.cart = { merchantId: null, items: [] }; S.coupon = null; S.deliveryMode = 'home'; A.saveCart(); sound.tap(); toast(t('cart.clearDone')); if (A.topStack() === 'checkout' || A.topStack() === 'cart') A.back(); } });
  };

  /* ================= ADRES SECIM SHEET ================= */
  A.openAddrSheet = function (forCheckout) {
    const u = S.data.user;
    if (!u) {
      openGuestVillageSheet(); return;
    }
    const cur = A.currentAddress();
    const addrs = u.addresses || [];
    A.openSheet(
      '<div class="sheet-grip"></div><div class="sheet-head"><h3>' + esc(t('co.address')) + '</h3><button class="close" onclick="A.closeSheet()">' + ic('x', 18) + '</button></div>' +
      '<div class="sheet-body">' +
        (addrs.length ? addrs.map(a => {
          const v = A.villageById(a.villageId);
          return '<button class="addr-card' + (a.id === cur.id ? ' on' : '') + '" onclick="A.chooseAddr(\'' + a.id + '\',' + (forCheckout ? 'true' : 'false') + ')">' +
            '<span class="addr-ic">' + ic(a.label === 'İş' ? 'store' : 'home', 18) + '</span>' +
            '<span class="grow"><b style="font-size:14.5px;font-weight:800">' + esc(a.label || '') + (a.isDefault ? ' <span class="pill green" style="font-size:10px">' + esc(t('ad.default')) + '</span>' : '') + '</b>' +
            '<span class="small muted" style="display:block">' + esc(L3(v ? v.name : { tr: '' })) + ' · ' + esc(a.text || '') + '</span>' +
            (a.note ? '<span class="small" style="display:block;color:var(--brand-700);margin-top:2px">' + ic('info', 12) + ' ' + esc(a.note) + '</span>' : '') + '</span>' +
            (a.id === cur.id ? '<span style="color:var(--brand)">' + ic('checkCircle', 20) + '</span>' : '') + '</button>';
        }).join('') : '<div class="empty" style="padding:20px 10px"><div class="empty-ic">' + ic('mapPin', 32) + '</div><h4>' + esc(t('ad.empty')) + '</h4><p>' + esc(t('ad.emptySub')) + '</p></div>') +
        '<div class="row" style="gap:8px;margin-top:4px"><button class="btn soft grow" onclick="A.closeSheet();A.go(\'addressForm\',{})">' + ic('plus', 17) + ' ' + esc(t('ad.new')) + '</button>' +
        '<button class="btn grow" onclick="A.closeSheet();A.go(\'addresses\')">' + ic('edit', 16) + ' ' + esc(t('edit')) + '</button></div>' +
      '</div>'
    );
  };
  function openGuestVillageSheet() {
    const vil = A.villageById('v0');
    A.openSheet(
      '<div class="sheet-grip"></div><div class="sheet-head"><h3>' + esc(t('home.guestAddr')) + '</h3><button class="close" onclick="A.closeSheet()">' + ic('x', 18) + '</button></div>' +
      '<div class="sheet-body"><p class="muted small" style="margin:0 0 12px">' + esc(t('greet.guestSub')) + '</p>' +
      '<button class="addr-card on"><span class="addr-ic">' + ic('mapPin', 18) + '</span><span class="grow"><b>' + esc(L3(vil ? vil.name : { tr: t('home.guestAddr') })) + '</b><span class="small muted" style="display:block">' + esc(A.currentZone() ? L3(A.currentZone().name) : '') + '</span></span></button>' +
      '<p class="small muted" style="text-align:center;margin:10px 0">' + esc(t('pf.loginSub')) + '</p>' +
      '<button class="btn primary block" onclick="A.closeSheet();A.openLogin(\'addr\')">' + ic('user', 18) + ' ' + esc(t('pf.login')) + '</button></div>'
    );
  }
  A.chooseAddr = function (id, forCheckout) {
    S.addrId = id; A.LS.set('sofra_addr', id); A.closeSheet();
    S.deliveryMode = 'home';
    toast(t('ad.selected'), 'success', 1400);
    if (forCheckout === 'true' || forCheckout === true) A.refreshTop(); else A.refreshTop();
  };

  /* ================= ODEME ================= */
  A.startCheckout = function () {
    const p = A.pricing(); if (p.empty || p.minMissing > 0) return;
    if (!S.userId) { A.openLogin('checkout'); return; }
    if (!(S.data.user.addresses || []).length) { toast(t('co.noAddress'), 'warn'); A.go('addressForm', {}); return; }
    if (!S.data.user.addresses.find(a => a.id === S.addrId)) { const d = S.data.user.addresses.find(a => a.isDefault) || S.data.user.addresses[0]; S.addrId = d.id; A.LS.set('sofra_addr', d.id); }
    S.checkout = { payment: 'cash', pref: 'ring', note: '', changeFor: '', tip: 0, runId: null };
    if (p.zone.mode === 'runs') { const ur = A.upcomingRuns(p.zone); S.checkout.runId = ur.length ? ur[0].r.id : null; }
    A.go('checkout');
  };

  A.screens.checkout = {
    render(el) {
      if (!S.checkout) S.checkout = { payment: 'cash', pref: 'ring', note: '', changeFor: '', tip: 0, runId: null };
      const co = S.checkout;
      const p = A.pricing();
      if (p.empty) { el.innerHTML = '<div class="topbar"><button class="icon-btn" onclick="A.back()">' + ic('chevronLeft', 20) + '</button><h2>' + esc(t('co.title')) + '</h2><span class="tb-spacer"></span></div><div class="empty"><div class="empty-ic">' + ic('cart', 34) + '</div><h4>' + esc(t('cart.empty')) + '</h4></div>'; return; }
      const addr = A.currentAddress(), village = A.currentVillage(), zone = p.zone, m = p.merchant;
      const feats = S.data.settings.features;
      const runs = zone.mode === 'runs' ? A.upcomingRuns(zone) : [];
      const prefs = [['ring', 'bell'], ['door', 'package'], ['call', 'phone']];
      const payMethods = [['cash', 'banknote', 'co.pay.cash', 'co.pay.cashSub']].concat(feats.cardPayment ? [['pos', 'creditCard', 'co.pay.pos', 'co.pay.posSub'], ['card', 'wallet', 'co.pay.card', 'co.pay.cardSub']] : []);
      const changes = ['', '10', '20', '50'];
      const tips = [0, 0.5, 1, 2];

      el.innerHTML =
        '<div class="topbar"><button class="icon-btn" onclick="A.back()">' + ic('chevronLeft', 20) + '</button><h2>' + esc(t('co.title')) + '</h2><span class="tb-spacer"></span></div>' +
        '<div class="pad" style="display:flex;flex-direction:column;gap:12px;padding-bottom:12px">' +

          '<div class="card" style="margin:0"><h4>' + ic('mapPin', 17) + esc(t('co.address')) + '<button class="link" style="margin-left:auto;font-size:12.5px;font-weight:800;color:var(--brand-700);background:none;border:0" onclick="A.openAddrSheet(true)">' + esc(t('co.change')) + '</button></h4>' +
            '<div class="row" style="gap:10px;align-items:flex-start"><span class="addr-ic">' + ic('home', 18) + '</span><div class="grow"><b style="font-size:14.5px;font-weight:800">' + esc(addr.label || '') + ' · ' + esc(L3(village ? village.name : { tr: '' })) + '</b>' +
            '<div class="small muted">' + esc(addr.text || '') + '</div>' + (addr.note ? '<div class="small" style="color:var(--brand-700);margin-top:2px">' + ic('info', 12) + ' ' + esc(addr.note) + '</div>' : '') + '</div></div>' +
            '<div class="small muted" style="margin-top:8px">' + ic('layers', 13) + ' ' + esc(L3(zone.name)) + ' · ' + esc(t('merchant.minOrder', { amount: money(Math.max(m.minOrder || 0, zone.minOrder || 0)) })) + ' · ' + esc(p.baseFee === 0 ? t('common.free') : money(p.baseFee)) + '</div>' +
          '</div>' +

          '<div class="card" style="margin:0"><h4>' + ic('clock', 17) + esc(t('co.time')) + '</h4>' +
            (zone.mode === 'continuous'
              ? '<div class="pay-opt on" style="margin:0"><span class="po-ic">⚡</span><span class="grow"><b>' + esc(t('co.now')) + '</b><small>' + esc(t('co.nowSub', { min: zone.etaMin })) + '</small></span><span class="po-radio">' + ic('check', 13) + '</span></div>'
              : (runs.length ? runs.slice(0, 4).map(x =>
                  '<button class="pay-opt' + (co.runId === x.r.id ? ' on' : '') + '" onclick="A.setRun(\'' + x.r.id + '\')"><span class="po-ic">' + ic('truck', 20) + '</span><span class="grow"><b>' + esc(A.runLabel(x.r)) + '</b><small>' + esc(t('co.runCutoff', { time: x.r.cutoffTime })) + ' · <span data-cd="' + x.cut.toISOString() + '" data-cd-done="' + esc(t('co.cutoffPassed')) + '">' + esc(A.fmtDur(x.cut.getTime() - Date.now())) + '</span></small></span><span class="po-radio">' + ic('check', 13) + '</span></button>').join('')
                  : '<div class="coupon-msg err" style="margin:0">' + ic('alert', 15) + '<span>' + esc(t('co.err.no_run')) + '</span></div>')) +
          '</div>' +

          '<div class="card" style="margin:0"><h4>' + ic('bell', 17) + esc(t('co.pref')) + '</h4><div class="row" style="gap:8px">' +
            prefs.map(pr => '<button class="chip' + (co.pref === pr[0] ? ' on' : '') + '" style="flex:1;justify-content:center;padding:10px 6px" onclick="A.setPref(\'' + pr[0] + '\')">' + ic(pr[1], 16) + ' ' + esc(t('co.pref.' + pr[0])) + '</button>').join('') +
          '</div></div>' +

          '<div class="card" style="margin:0"><h4>' + ic('wallet', 17) + esc(t('co.payment')) + '</h4>' +
            payMethods.map(pm => '<button class="pay-opt' + (co.payment === pm[0] ? ' on' : '') + '" onclick="A.setPayment(\'' + pm[0] + '\')"><span class="po-ic">' + ic(pm[1], 21) + '</span><span class="grow"><b>' + esc(t(pm[2])) + '</b><small>' + esc(t(pm[3])) + '</small></span><span class="po-radio">' + ic('check', 13) + '</span></button>').join('') +
            (co.payment === 'cash' ? '<div style="margin-top:6px"><div class="small bold" style="margin-bottom:6px;color:var(--ink-2)">' + esc(t('co.changeFor')) + '</div><div class="row" style="gap:6px;flex-wrap:wrap">' +
              changes.map(ch => '<button class="chip' + (co.changeFor === ch ? ' on' : '') + '" style="padding:7px 12px" onclick="A.setChange(\'' + ch + '\')">' + (ch ? ch + ' €' : esc(t('co.changeNone'))) + '</button>').join('') + '</div></div>' : '') +
            (co.payment === 'card' ? '<div class="coupon-msg hint" style="margin-top:4px">' + ic('info', 15) + '<span>' + esc(L3({ tr: 'Demo: Kart bilgisi istenmez, ödeme simüle edilir.', bg: 'Демо: не се искат картови данни.', en: 'Demo: no card details required.' })) + '</span></div>' : '') +
          '</div>' +

          (feats.tip ? '<div class="card" style="margin:0"><h4>' + ic('heart', 17) + esc(t('co.tip')) + '</h4><div class="row" style="gap:6px;flex-wrap:wrap">' +
            tips.map(tp => '<button class="chip' + (Number(co.tip) === tp ? ' on' : '') + '" style="padding:8px 13px" onclick="A.setTip(' + tp + ')">' + (tp === 0 ? esc(t('co.tipNone')) : money(tp)) + '</button>').join('') + '</div></div>' : '') +

          '<div class="card" style="margin:0"><h4>' + ic('edit', 17) + esc(t('co.note')) + '</h4><textarea class="input" id="coNote" rows="2" maxlength="280" placeholder="' + esc(t('co.notePh')) + '" oninput="A.setCoNote(this.value)">' + esc(co.note) + '</textarea></div>' +

          '<div class="card" style="margin:0"><h4>' + ic('receipt', 17) + esc(t('co.summary')) + '</h4>' +
            p.lines.map(l => '<div class="sum-row"><span style="font-weight:600">' + l.qty + ' × ' + esc(l.name) + (l.options && l.options.length ? ' <small class="muted">(' + esc(l.options.map(o => o.name).join(', ')) + ')</small>' : '') + '</span><span>' + money(l.price) + '</span></div>').join('') +
            '<div style="height:1px;background:var(--line-2);margin:8px 0"></div>' +
            '<div class="sum-row"><span>' + esc(t('cart.subtotal')) + '</span><span>' + money(p.subtotal) + '</span></div>' +
            (p.baseFee > 0 ? '<div class="sum-row"><span>' + esc(t('cart.deliveryFee')) + '</span><span>' + money(p.baseFee) + '</span></div>' : '') +
            (p.deliveryDiscount > 0 ? '<div class="sum-row green"><span>' + esc(t('cart.deliveryDiscount')) + '</span><span>−' + money(p.deliveryDiscount) + '</span></div>' : '') +
            (p.discount > 0 ? '<div class="sum-row green"><span>' + esc(t('cart.discount')) + (p.coupon ? ' (' + esc(p.coupon.code) + ')' : '') + '</span><span>−' + money(p.discount) + '</span></div>' : '') +
            (co.tip > 0 ? '<div class="sum-row"><span>' + esc(t('co.tip')) + '</span><span>' + money(co.tip) + '</span></div>' : '') +
            '<div class="sum-row total"><span>' + esc(t('cart.total')) + '</span><span>' + money(p.total) + '</span></div>' +
            '<div class="sum-row points" style="margin-top:6px"><span>' + ic('sparkles', 14) + ' ' + esc(t('co.pointsEarn', { points: Math.floor(p.subtotal * (S.data.settings.pointsPerEuro || 2)) })) + '</span></div>' +
          '</div>' +
          '<div class="small muted" style="text-align:center;padding:0 10px">' + esc(t('co.terms')) + '</div>' +
        '</div>' +
        '<div class="bottom-cta"><button class="btn primary block" id="placeOrderBtn" onclick="A.submitOrder(this)">' + esc(t('co.confirm')) + ' · ' + money(p.total) + '</button></div>';
    }
  };
  A.setRun = function (id) { if (S.checkout) S.checkout.runId = id; sound.tap(); A.refreshTop(); };
  A.setPref = function (p) { if (S.checkout) S.checkout.pref = p; sound.tap(); A.refreshTop(); };
  A.setPayment = function (m) { if (S.checkout) { S.checkout.payment = m; if (m !== 'cash') S.checkout.changeFor = ''; } sound.tap(); A.refreshTop(); };
  A.setChange = function (c) { if (S.checkout) S.checkout.changeFor = c; sound.tap(); A.refreshTop(); };
  A.setTip = function (v) { if (S.checkout) S.checkout.tip = Number(v) || 0; sound.tap(); A.refreshTop(); };
  A.setCoNote = function (v) { if (S.checkout) S.checkout.note = v; };

  A.submitOrder = async function (btn) {
    const co = S.checkout; const p = A.pricing();
    if (!co || p.empty || btn.disabled || btn.dataset.busy) return;
    if (p.minMissing > 0) { toast(t('co.err.min_order'), 'warn'); return; }
    if (p.zone.mode === 'runs' && !co.runId) { toast(t('co.err.no_run'), 'warn'); return; }
    const addr = A.currentAddress();
    const payload = {
      userId: S.userId, merchantId: p.merchant.id, addressId: addr.guest ? undefined : addr.id, villageId: p.village.id,
      items: S.cart.items.map(l => ({ itemId: l.itemId, qty: l.qty, choices: l.choices, note: l.note || '' })),
      paymentMethod: co.payment, note: co.note || '', couponCode: p.coupon ? p.coupon.code : undefined, deliveryMode: S.deliveryMode,
      deliveryPref: co.pref, tip: co.tip || 0, changeFor: co.payment === 'cash' ? co.changeFor : '', runId: p.zone.mode === 'runs' ? co.runId : undefined
    };
    btn.dataset.busy = '1'; Sf.setBusy(btn, true, t('co.sending'));
    const r = await A.api('/api/orders', { method: 'POST', body: payload });
    delete btn.dataset.busy; Sf.setBusy(btn, false);
    if (!r.ok) {
      const err = (r.data && r.data.error) || 'generic';
      if (err === 'coupon_invalid') { S.coupon = null; A.saveCart(); toast(t('co.err.coupon_invalid'), 'error'); A.refreshTop(); return; }
      if (err === 'min_order') { toast(t('co.err.min_order'), 'error'); A.refreshTop(); return; }
      const key = 'co.err.' + err; const s = t(key);
      toast(s === key ? t('co.err.generic') : s, 'error', 3400);
      if (err === 'login_required') A.openLogin('checkout');
      return;
    }
    const order = r.data.order;
    S.data.orders = S.data.orders || []; S.data.orders.push(order);
    S.cart = { merchantId: null, items: [] }; S.coupon = null; S.deliveryMode = 'home'; S.checkout = null;
    A.saveCart(); sound.success();
    A.go('success', { orderId: order.id }, { replace: true });
  };

  /* ================= BASARI ================= */
  function confettiHtml(n) {
    const cols = ['#F97316', '#2B6B4F', '#F5A524', '#EC4899', '#3B82F6', '#7C5CFC'];
    let h = '<div class="confetti">';
    for (let i = 0; i < (n || 26); i++) {
      const ang = Math.random() * Math.PI * 2, dist = 90 + Math.random() * 170;
      h += '<i style="background:' + cols[i % cols.length] + ';--dx:' + Math.round(Math.cos(ang) * dist) + 'px;--dy:' + Math.round(Math.sin(ang) * dist - 40) + 'px;--rot:' + Math.round(Math.random() * 720 - 360) + 'deg;animation-delay:' + Math.round(Math.random() * 160) + 'ms"></i>';
    }
    return h + '</div>';
  }
  A.screens.success = {
    render(el, params) {
      const o = A.orderById(params.orderId);
      if (!o) { el.innerHTML = '<div class="empty"><div class="empty-ic">' + ic('checkCircle', 34) + '</div><h4>' + esc(t('ok.title')) + '</h4><button class="btn primary" onclick="A.showTab(\'home\')">' + esc(t('tab.home')) + '</button></div>'; return; }
      el.innerHTML = confettiHtml(30) +
        '<div class="success-wrap">' +
          '<div class="success-ring"><svg viewBox="0 0 60 60"><circle class="bg" cx="30" cy="30" r="27"/><path class="tick" d="M18 31l8 8 16-18"/></svg></div>' +
          '<h1 style="margin:0 0 6px;font-size:24px;font-weight:800;letter-spacing:-.4px">' + esc(t('ok.title')) + '</h1>' +
          '<p class="muted" style="margin:0 0 14px;font-size:14px;line-height:1.5;max-width:280px">' + esc(t('ok.sub', { merchant: o.merchantName })) + '</p>' +
          '<div class="row" style="gap:8px;justify-content:center;margin-bottom:16px;flex-wrap:wrap">' +
            '<span class="pill dark" style="font-size:13px;padding:7px 12px">' + esc(t('ok.no')) + ': ' + esc(o.no) + '</span>' +
            '<span class="pill brand" style="font-size:13px;padding:7px 12px">' + money(o.total) + '</span>' +
            '<span class="pill">' + esc(A.PAY_LABEL[o.paymentMethod] || o.paymentMethod) + '</span>' +
          '</div>' +
          (o.departTime ? '<div class="pill violet" style="padding:7px 12px;margin-bottom:16px;font-size:13px">' + ic('truck', 14) + ' ' + esc(t('tr.runInfo', { time: o.departTime, village: o.villageId ? L3((A.villageById(o.villageId) || {}).name || { tr: '' }) : '' })) + '</div><br>' : '') +
          '<div style="width:100%;max-width:300px;display:flex;flex-direction:column;gap:10px">' +
            '<button class="btn primary block" onclick="A.go(\'tracking\',{orderId:\'' + o.id + '\'},{replace:true})">' + ic('navigation', 18) + ' ' + esc(t('ok.track')) + '</button>' +
            '<button class="btn ghost block" style="color:var(--muted)" onclick="A.showTab(\'home\')">' + esc(t('tab.home')) + '</button>' +
          '</div>' +
        '</div>';
    }
  };

  /* ================= TAKIP ================= */
  function courierOf(o) {
    if (!o.courierId) return null;
    return ((S.data && S.data.couriers) || []).find(c => c.id === o.courierId) || { id: o.courierId, name: o.courierName || t('tr.courier'), vehicle: '', hue: 22, rating: 5 };
  }
  A.screens.tracking = {
    render(el, params) {
      const o = A.orderById(params.orderId);
      const topbar = '<div class="topbar"><button class="icon-btn" onclick="A.back()">' + ic('chevronLeft', 20) + '</button><h2>' + esc(t('tr.title')) + '</h2><button class="icon-btn" onclick="A.go(\'support\',{orderId:\'' + (params.orderId) + '\'})">' + ic('headphones', 19) + '</button></div>';
      if (!o) { el.innerHTML = topbar + '<div class="empty"><div class="empty-ic">' + ic('receipt', 34) + '</div><h4>' + esc(t('ord.empty')) + '</h4></div>'; return; }
      const meta = A.STATUS_META[o.status] || A.STATUS_META.new;
      const terminal = ['cancelled', 'rejected'].includes(o.status);
      const active = A.ACTIVE.includes(o.status);
      const idx = STEPS.indexOf(o.status);
      const m = A.merchantById(o.merchantId);
      const courier = courierOf(o);
      const village = A.villageById(o.villageId);
      const showCode = ['ready', 'onway'].includes(o.status);
      const delivered = o.status === 'delivered';

      const stepsHtml = terminal ? '' :
        '<div class="steps">' + STEPS.map((s, i) =>
          '<div class="step' + (i < idx ? ' done' : i === idx ? ' cur' : '') + '"><div class="dot">' + (i <= idx ? ic(i === idx && active ? 'truck' : 'check', 14) : '') + '</div><span>' + esc(t('tr.step.' + STEP_KEYS[s])) + '</span></div>').join('') + '</div>';

      const tl = (o.timeline || []).map(x => ({ label: x.status === 'note' ? (x.by || '') : (tlText(x.status) + (x.status === 'note' ? '' : '')) + (x.by ? ' · ' + x.by : ''), at: x.at, done: true }));
      // Zaman cizelgesini kronolojik goster
      el.innerHTML = topbar +
        '<div class="track-hero">' +
          '<div class="track-emoji' + (active ? ' live' : '') + '">' + (o.status === 'cancelled' || o.status === 'rejected' ? '✖️' : o.status === 'onway' ? '🛵' : o.status === 'delivered' ? '🎉' : o.status === 'ready' ? '🛍️' : o.status === 'preparing' ? '👨‍🍳' : o.status === 'accepted' ? '✅' : '📥') + '</div>' +
          '<h1>' + esc(t('tr.status.' + o.status)) + '</h1>' +
          '<p>' + esc(o.status === 'cancelled' || o.status === 'rejected' ? (o.cancelReason || t('tr.desc.' + o.status)) : t('tr.desc.' + o.status, { merchant: o.merchantName })) + '</p>' +
          '<div class="row" style="justify-content:center;gap:6px;margin-top:8px;flex-wrap:wrap">' +
            '<span class="pill dark">' + esc(o.no) + '</span>' +
            '<span class="pill">' + ic('store', 12) + ' ' + esc(o.merchantName) + '</span>' +
            (o.departTime ? '<span class="pill violet">' + ic('truck', 12) + ' ' + esc(t('tr.runInfo', { time: o.departTime, village: L3(village ? village.name : { tr: '' }) })) + '</span>' : '') +
          '</div>' +
        '</div>' + stepsHtml +
        '<div class="card" style="padding:0;overflow:hidden;margin:0 16px 12px" id="trackMapCard">' +
          '<div id="trackMap" style="position:relative;height:188px;background:#E9E3D7"></div>' +
          '<div class="row" style="padding:10px 12px;gap:7px;flex-wrap:wrap">' +
            '<span class="pill brand">' + ic('store', 12) + ' ' + esc(o.merchantName) + '</span>' + ic('arrowRight', 13) +
            '<span class="pill dark">' + ic('mapPin', 12) + ' ' + esc(L3(village ? village.name : { tr: '' })) + '</span>' +
            (o.status === 'onway' && courier ? '<span class="pill green">' + ic('bike', 12) + ' ' + esc(courier.name || '') + ' · ' + esc(L3({ tr: 'canlı', bg: 'на живо', en: 'live' })) + '</span>' : '') +
          '</div>' +
        '</div>' +
        (showCode ? '<div class="code-box" onclick="A.copyText(\'' + esc(o.deliveryCode) + '\')"><div><small>' + esc(t('tr.code')) + '</small><div class="code">' + esc(o.deliveryCode) + '</div></div><div style="text-align:right;font-size:12px;opacity:.8;max-width:120px">' + ic('key', 18) + '<br>' + esc(t('tr.codeSub')) + '</div></div>' : '') +
        (o.status === 'onway' && courier ? '<div class="road-anim"><div class="r-from">' + (m ? m.emoji : '🏪') + '</div><div class="road"></div><div class="rider">🛵</div><div class="r-to">' + ic('mapPin', 16) + '</div></div>' +
          '<div class="courier-card"><div class="courier-avatar" style="background:hsl(' + (courier.hue || 22) + ',62%,45%)">' + esc(courier.name.slice(0, 1)) + '</div>' +
          '<div class="grow"><small class="muted" style="font-size:11.5px;font-weight:700">' + esc(t('tr.courier')) + '</small><b style="display:block;font-size:15px;font-weight:800">' + esc(courier.name || o.courierName || '') + '</b>' +
          '<small class="muted">' + esc(courier.vehicle || '') + (courier.rating ? ' · ' + ic('star', 11) + ' ' + Number(courier.rating).toFixed(1) : '') + '</small></div>' +
          '<a class="icon-btn" style="background:var(--green);color:#fff" href="tel:+359887770101" aria-label="' + esc(t('tr.callCourier')) + '">' + ic('phone', 18) + '</a></div>' : '') +
        (o.status === 'ready' ? '<div class="muted small" style="text-align:center;padding:0 20px 12px">' + ic('info', 13) + ' ' + esc(t('tr.desc.ready')) + '</div>' : '') +

        (delivered ? '<div class="card" style="background:var(--green-soft);border-color:transparent"><div class="row" style="gap:10px">' + ic('checkCircle', 22) + '<div class="grow"><b style="font-size:14.5px">' + esc(t('tr.thanks')) + '</b><small style="display:block;color:var(--muted)">' + esc(t('tr.thanksSub')) + (o.pointsEarned ? ' · +' + o.pointsEarned + ' ' + esc(t('common.points')) : '') + '</small></div>' + ic('sparkles', 20) + '</div></div>' : '') +

        '<div class="card"><h4>' + ic('receipt', 17) + esc(t('tr.items')) + '</h4>' +
          o.items.map(l => '<div class="sum-row"><span style="font-weight:600">' + l.qty + ' × ' + esc(l.name) + (l.options && l.options.length ? ' <small class="muted">(' + esc(l.options.map(x => x.name).join(', ')) + ')</small>' : '') + '</span><span>' + money(l.price) + '</span></div>').join('') +
          (o.note ? '<div class="small" style="background:var(--brand-softer);color:var(--brand-700);padding:8px 10px;border-radius:10px;margin:6px 0">' + ic('edit', 13) + ' ' + esc(o.note) + '</div>' : '') +
          '<div style="height:1px;background:var(--line-2);margin:8px 0"></div>' +
          '<div class="sum-row"><span>' + esc(t('cart.subtotal')) + '</span><span>' + money(o.subtotal) + '</span></div>' +
          (o.deliveryFee > 0 ? '<div class="sum-row"><span>' + esc(t('cart.deliveryFee')) + '</span><span>' + money(o.deliveryFee) + '</span></div>' : '') +
          (o.deliveryDiscount > 0 ? '<div class="sum-row green"><span>' + esc(t('cart.deliveryDiscount')) + '</span><span>−' + money(o.deliveryDiscount) + '</span></div>' : '') +
          (o.discount > 0 ? '<div class="sum-row green"><span>' + esc(t('cart.discount')) + ' (' + esc(o.couponCode || '') + ')</span><span>−' + money(o.discount) + '</span></div>' : '') +
          (o.tip > 0 ? '<div class="sum-row"><span>' + esc(t('co.tip')) + '</span><span>' + money(o.tip) + '</span></div>' : '') +
          '<div class="sum-row total"><span>' + esc(t('cart.total')) + '</span><span>' + money(o.total) + '</span></div>' +
          '<div class="row" style="gap:6px;margin-top:8px;flex-wrap:wrap"><span class="pill ' + (o.paymentMethod === 'cash' ? 'amber' : 'green') + '">' + ic(o.paymentMethod === 'cash' ? 'banknote' : 'creditCard', 12) + ' ' + esc(A.PAY_LABEL[o.paymentMethod] || o.paymentMethod) + '</span>' + (o.changeFor ? '<span class="pill">' + esc(t('co.changeFor')) + ' ' + esc(o.changeFor) + ' €</span>' : '') + '<span class="pill">' + esc(t('co.pref.' + o.deliveryPref)) + '</span></div>' +
        '</div>' +

        '<div class="card"><h4>' + ic('mapPin', 17) + esc(t('co.address')) + '</h4><b style="font-size:14px">' + esc(o.address.label || '') + ' · ' + esc(L3(village ? village.name : { tr: '' })) + '</b><div class="small muted">' + esc(o.address.text || '') + '</div>' + (o.address.note ? '<div class="small" style="color:var(--brand-700)">' + ic('info', 12) + ' ' + esc(o.address.note) + '</div>' : '') + '</div>' +

        (delivered && o.rating ? '<div class="card"><h4>' + ic('star', 17) + esc(t('ord.review')) + '</h4>' + A.stars(o.rating, 15) + (o.review ? '<p style="margin:6px 0 0;font-size:13px">' + esc(o.review) + '</p>' : '') + (o.issue ? '<div class="coupon-msg hint" style="margin-top:8px">' + ic('alert', 14) + '<span>' + esc(t('rv.issueSent')) + '</span></div>' : '') + '</div>' : '') +

        '<div class="timeline"><div class="section-head" style="padding:6px 0 8px"><h3 style="font-size:15.5px">' + esc(t('tr.timeline')) + '</h3></div>' +
          tl.slice().reverse().map(x => '<div class="tl-item done"><div class="tl-dot">' + ic('check', 11) + '</div><div><b>' + esc(x.label) + '</b><small>' + esc(Sf.fmtTime(x.at) + ' · ' + Sf.fmtDate(x.at)) + '</small></div></div>').join('') +
        '</div>' +

        '<div class="pad" style="display:flex;flex-direction:column;gap:9px;padding-bottom:26px">' +
          (delivered && !o.rating ? '<button class="btn primary block" onclick="A.openReview(\'' + o.id + '\')">' + ic('star', 18) + ' ' + esc(t('tr.rate')) + '</button>' : '') +
          (delivered ? '<button class="btn soft block" onclick="A.reorder(\'' + o.id + '\')">' + ic('refresh', 18) + ' ' + esc(t('tr.reorder')) + '</button>' : '') +
          (delivered && !o.issue ? '<button class="btn block" onclick="A.openIssue(\'' + o.id + '\')">' + ic('alert', 17) + ' ' + esc(t('tr.issue')) + '</button>' : '') +
          (['new', 'accepted', 'preparing'].includes(o.status) ? '<button class="btn soft block" onclick="A.openOrderAddrSheet(\'' + o.id + '\')">' + ic('mapPin', 17) + ' ' + esc(L3({ tr: 'Teslimat adresini değiştir', bg: 'Промени адреса за доставка', en: 'Change delivery address' })) + '</button>' : '') +
          (['new', 'accepted'].includes(o.status) ? '<button class="btn danger block" onclick="A.cancelOrder(\'' + o.id + '\')">' + ic('x', 17) + ' ' + esc(t('tr.cancelOrder')) + '</button>' : '') +
          (['preparing', 'ready', 'onway'].includes(o.status) ? '<button class="btn block" onclick="A.cancelOrder(\'' + o.id + '\')">' + ic('info', 17) + ' ' + esc(t('tr.cancelOrder')) + '</button>' : '') +
          '<div class="row" style="gap:9px"><button class="btn grow" onclick="A.go(\'support\',{orderId:\'' + o.id + '\'})">' + ic('headphones', 17) + ' ' + esc(t('tr.support')) + '</button>' +
          (m ? '<a class="btn grow" href="tel:' + esc(m.phone) + '">' + ic('store', 17) + ' ' + esc(t('tr.callMerchant')) + '</a>' : '') + '</div>' +
        '</div>';

      // sadece takip ekraninda scroll'u koru
      el.dataset.orderId = o.id;
    },
    after(el, params) {
      const o = params && params.orderId ? A.orderById(params.orderId) : null;
      if (o) mountTrackMap(el, o, A.merchantById(o.merchantId), courierOf(o));
      if (o && o.status === 'delivered' && !S.celebrated[o.id]) {
        S.celebrated[o.id] = true;
        sound.success();
        const c = confettiHtml(26);
        el.insertAdjacentHTML('afterbegin', c);
        setTimeout(() => { const node = el.querySelector('.confetti'); if (node) node.remove(); }, 1800);
      }
    }
  };
  /* ---------- Takip ekranı: gerçek harita (işletme → adres, yolda kurye canlı) ---------- */
  function destroyTrackMap() { if (A.trackMap) { try { A.trackMap.destroy(); } catch (e) { /* yok say */ } A.trackMap = null; } }
  function mountTrackMap(el, o, m, courier) {
    destroyTrackMap();
    const box = el.querySelector('#trackMap'); if (!box || !window.SofraMap) return;
    const map = window.SofraMap.create(box, { center: window.SofraMap.GRID_CENTER, zoom: 11, tiles: 'osm', interactive: false });
    A.trackMap = map; A.trackOrderId = o.id;
    const g2l = window.SofraMap.gridToLatLng;
    const dest = g2l(o.address && o.address.x != null ? o.address.x : 50, o.address && o.address.y != null ? o.address.y : 50);
    const src = m ? g2l(m.x != null ? m.x : 50, m.y != null ? m.y : 50) : null;
    const pts = [dest];
    if (src) { map.addMarker({ id: 'src', lat: src.lat, lng: src.lng, type: 'pin', color: '#2B6B4F', emoji: m.emoji || '🏪', label: m.name, z: 3 }); pts.push(src); }
    map.addMarker({ id: 'dest', lat: dest.lat, lng: dest.lng, type: 'pin', color: '#E8590C', emoji: '🏠', label: o.address.label || L3((A.villageById(o.villageId) || {}).name || { tr: '' }), z: 4 });
    const draw = () => {
      const routes = [];
      if (src) routes.push({ id: 'plan', points: [src, dest], color: '#8A7F73', width: 3, dashed: '2 8', opacity: 0.8 });
      const c = courierOf(o);
      if (o.status === 'onway' && c && c.x != null) { const cl = g2l(c.x, c.y); routes.push({ id: 'live', points: [cl, dest], color: '#E8590C', width: 4 }); }
      map.setRoutes(routes);
    };
    if (o.status === 'onway' && courier && courier.x != null) {
      const cl = g2l(courier.x, courier.y);
      map.addMarker({ id: 'courier', lat: cl.lat, lng: cl.lng, type: 'courier', color: 'hsl(' + (courier.hue || 22) + ' 62% 46%)', label: String(courier.name || '').split(' ')[0], z: 9 });
      pts.push(cl);
    }
    draw(); A.trackDrawRoutes = draw;
    map.fitBounds(pts, 38);
  }
  A.trackCourierMoved = function (c) {
    const map = A.trackMap; if (!map || !window.SofraMap || c.x == null) return;
    const o = A.orderById(A.trackOrderId); if (!o || o.courierId !== c.id) return;
    const cl = window.SofraMap.gridToLatLng(c.x, c.y);
    if (map.hasMarker('courier')) map.moveMarker('courier', cl.lat, cl.lng);
    else map.addMarker({ id: 'courier', lat: cl.lat, lng: cl.lng, type: 'courier', color: 'hsl(' + (c.hue || 22) + ' 62% 46%)', label: String(c.name || '').split(' ')[0], z: 9 });
    if (A.trackDrawRoutes) A.trackDrawRoutes();
  };

  /* ---------- Aktif siparişte teslimat adresi değiştirme ---------- */
  A.openOrderAddrSheet = function (orderId) {
    const o = A.orderById(orderId); if (!o) return;
    if (!['new', 'accepted', 'preparing'].includes(o.status)) { toast(L3({ tr: 'Kurye yola çıktıktan sonra adres değiştirilemez.', bg: 'Адресът не може да се промени, след като куриерът е тръгнал.', en: 'The address cannot be changed after the courier has left.' }), 'info', 3200); return; }
    const u = S.data.user; const addrs = (u && u.addresses) || [];
    const cur = o.address || {};
    const rows = addrs.map(a => {
      const v = A.villageById(a.villageId); const sameZone = a.zoneId === o.zoneId;
      const isCur = a.text === cur.text && a.villageId === o.villageId && a.label === cur.label;
      return '<button class="addr-card' + (isCur ? ' on' : '') + '" style="' + (sameZone || isCur ? '' : 'opacity:.6') + '"' + (sameZone && !isCur ? ' onclick="A.changeOrderAddr(\'' + orderId + '\',\'' + a.id + '\')"' : ' disabled') + '>' +
        '<span class="addr-ic">' + ic(a.label === 'İş' ? 'store' : 'home', 18) + '</span>' +
        '<span class="grow" style="text-align:left"><b style="font-size:14.5px;font-weight:800">' + esc(a.label || '') + (isCur ? ' <span class="pill green" style="font-size:10px">' + esc(L3({ tr: 'Mevcut adres', bg: 'Текущ адрес', en: 'Current address' })) + '</span>' : '') + '</b>' +
        '<span class="small muted" style="display:block">' + esc(L3(v ? v.name : { tr: '' })) + ' · ' + esc(a.text || '') + '</span>' +
        (a.note ? '<span class="small" style="display:block;color:var(--brand-700);margin-top:2px">' + ic('info', 12) + ' ' + esc(a.note) + '</span>' : '') +
        (!sameZone ? '<span class="small" style="display:block;color:var(--red);margin-top:3px">' + esc(L3({ tr: 'Farklı teslimat bölgesi — bu sipariş yalnızca ' + (A.zoneById(o.zoneId) ? L3(A.zoneById(o.zoneId).name) : '') + ' bölgesinde değiştirilebilir', bg: 'Друга зона — адресът може да се смени само в зоната на поръчката', en: 'Different zone — can only change within the order zone' })) + '</span>' : '') +
        '</span>' + (sameZone && !isCur ? ic('chevronRight', 18) : '') + '</button>';
    }).join('');
    A.openSheet(
      '<div class="sheet-grip"></div><div class="sheet-head"><h3>' + esc(L3({ tr: 'Teslimat adresini değiştir', bg: 'Промени адреса', en: 'Change delivery address' })) + '</h3><button class="close" onclick="A.closeSheet()">' + ic('x', 18) + '</button></div>' +
      '<div class="sheet-body">' +
        '<div class="coupon-msg hint" style="margin:0 0 12px">' + ic('info', 15) + '<span>' + esc(L3({ tr: 'Adresi kurye yola çıkmadan önce değiştirebilirsin. Yalnızca aynı teslimat bölgesindeki adresler seçilebilir; teslimat ücreti değişmez.', bg: 'Можеш да смениш адреса преди куриерът да тръгне. Само адреси в същата зона; цената не се променя.', en: 'You can change the address before the courier leaves. Only addresses in the same zone; the delivery fee stays the same.' })) + '</span></div>' +
        (rows || '<div class="empty" style="padding:14px 6px"><div class="empty-ic">' + ic('mapPin', 30) + '</div><h4>' + esc(t('ad.empty')) + '</h4><p>' + esc(t('ad.emptySub')) + '</p></div>') +
        '<button class="btn soft block" style="margin-top:8px" onclick="A.newAddrForOrder(\'' + orderId + '\')">' + ic('plus', 17) + ' ' + esc(t('ad.new')) + '</button>' +
      '</div>'
    );
  };
  A.changeOrderAddr = async function (orderId, addressId) {
    const r = await A.api('/api/orders/' + orderId + '/address', { method: 'POST', body: { userId: S.userId, addressId } });
    if (r.ok && r.data.order) {
      const i = S.data.orders.findIndex(x => x.id === orderId);
      if (i >= 0) S.data.orders[i] = r.data.order; else { S.data.orders = S.data.orders || []; S.data.orders.push(r.data.order); }
      A.closeSheet(); sound.success();
      toast(L3({ tr: 'Teslimat adresi güncellendi. Kurye ve işletme bilgilendirildi.', bg: 'Адресът е обновен. Куриерът и обектът са уведомени.', en: 'Delivery address updated. The courier and business are notified.' }), 'success', 3200);
      A.refreshTop();
      return;
    }
    const er = (r.data || {}).error;
    const ERR = {
      too_late: { tr: 'Kurye yola çıktıktan sonra adres değiştirilemez.', bg: 'След тръгването на куриера адресът не може да се промени.', en: 'The address cannot be changed after the courier has left.' },
      different_zone: { tr: 'Bu adres farklı bir teslimat bölgesinde. Yalnızca aynı bölgedeki adresler seçilebilir.', bg: 'Адресът е в друга зона. Избери адрес в същата зона.', en: 'This address is in a different zone. Choose an address in the same zone.' },
      coupon_village: { tr: 'Kuponun köy kuralı nedeniyle bu adrese değiştirilemez.', bg: 'Поради условието на купона адресът не може да се промени.', en: 'Cannot change to this address because of the coupon village rule.' },
      out_of_zone: { tr: 'Bu adrese şu an hizmet verilmiyor.', bg: 'Този адрес не се обслужва.', en: 'This address is not served.' },
      zone_closed: { tr: 'Bu bölge şu an hizmet dışı.', bg: 'Зоната временно не се обслужва.', en: 'This zone is currently unavailable.' },
      address_not_found: { tr: 'Adres bulunamadı.', bg: 'Адресът не е намерен.', en: 'Address not found.' }
    };
    toast(L3(ERR[er] || { tr: 'Adres değiştirilemedi.', bg: 'Адресът не можа да се промени.', en: 'Could not change the address.' }), 'error', 3600);
  };
  A.newAddrForOrder = function (orderId) {
    const o = A.orderById(orderId); if (!o) return;
    A.closeSheet(true);
    const cv = A.villageById(o.villageId) || A.currentVillage();
    S.addrForm = { id: null, label: t('ad.labelHome'), villageId: cv ? cv.id : 'v0', text: '', note: '', isDefault: false, forOrder: orderId, forZone: o.zoneId, forZoneName: L3((A.zoneById(o.zoneId) || {}).name || { tr: '' }) };
    A.go('addressForm');
  };

  A.copyText = function (txt) {
    try { navigator.clipboard.writeText(txt).then(() => toast(t('toast.copied'), 'success', 1200)).catch(() => {}); } catch (e) { /* yok say */ }
  };
  A.cancelOrder = function (orderId) {
    const o = A.orderById(orderId); if (!o) return;
    if (!['new', 'accepted'].includes(o.status)) { toast(t('tr.cancelTooLate'), 'info', 3600); return; }
    A.confirmSheet({
      title: t('tr.cancelConfirm'), text: o.no + ' · ' + o.merchantName, okText: t('tr.cancelOrder'), cancelText: t('cancel'), danger: true, icon: 'x',
      onOk: async () => {
        const r = await A.api('/api/orders/' + o.id + '/cancel', { method: 'POST', body: { userId: S.userId, by: 'customer', reason: t('tr.cancelledToast') } });
        if (r.ok && r.data.order) { const i = S.data.orders.findIndex(x => x.id === o.id); if (i >= 0) S.data.orders[i] = r.data.order; toast(t('tr.cancelledToast'), 'success'); sound.tap(); A.refreshTop(); }
        else toast(t('toast.error'), 'error');
      }
    });
  };

  /* ================= PUANLAMA + SORUN BILDIRIMI ================= */
  function reviewSheetHtml() {
    const rv = S.review; const o = A.orderById(rv.orderId);
    const starRow = (target, val) => '<div class="star-pick big" id="stars-' + target + '">' + [1, 2, 3, 4, 5].map(n => '<button class="' + (n <= val ? 'on' : '') + '" onclick="A.pickStars(\'' + target + '\',' + n + ')">' + ic('star', 36) + '</button>').join('') + '</div>';
    return '<div class="sheet-grip"></div>' +
      '<div class="sheet-body" style="text-align:center;padding-top:4px">' +
        '<h3 style="margin:0 0 4px;font-size:19px;font-weight:800">' + esc(t('rv.title')) + '</h3>' +
        '<p class="muted small" style="margin:0 0 12px">' + esc(o ? o.no + ' · ' + o.merchantName : '') + '</p>' +
        '<div style="font-weight:800;font-size:14.5px;margin-bottom:2px">' + esc(t('rv.merchant', { name: o ? o.merchantName : '' })) + '</div>' + starRow('m', rv.rating) +
        (o && o.courierId ? '<div style="font-weight:800;font-size:14.5px;margin:10px 0 2px">' + esc(t('rv.courier')) + '</div>' + starRow('c', rv.courierRating) : '') +
        '<textarea class="input" id="rvText" rows="3" maxlength="400" style="margin-top:12px;text-align:left" placeholder="' + esc(t('rv.textPh')) + '" oninput="A.setReviewText(this.value)">' + esc(rv.text) + '</textarea>' +
      '</div>' +
      '<div class="sheet-foot"><button class="btn primary block" onclick="A.submitReview(this)">' + esc(t('rv.submit')) + '</button></div>';
  }
  A.openReview = function (orderId) {
    const o = A.orderById(orderId); if (!o) return;
    if (o.status !== 'delivered') { toast(t('tr.notDelivered'), 'warn'); return; }
    S.review = { orderId, rating: o.rating || 0, courierRating: o.courierRating || 5, text: o.review || '' };
    A.openSheet(reviewSheetHtml()); sound.tap();
  };
  A.pickStars = function (target, n) {
    if (!S.review) return;
    if (target === 'm') S.review.rating = n; else S.review.courierRating = n;
    const row = $('#stars-' + target); if (row) Array.from(row.children).forEach((b, i) => b.classList.toggle('on', i < n));
    sound.pop();
  };
  A.setReviewText = function (v) { if (S.review) S.review.text = v; };
  A.submitReview = async function (btn) {
    const rv = S.review; if (!rv) return;
    if (!rv.rating) { toast(t('rv.bad'), 'warn'); const row = $('#stars-m'); if (row) { row.classList.add('shake'); setTimeout(() => row.classList.remove('shake'), 400); } return; }
    Sf.setBusy(btn, true);
    const r = await A.api('/api/orders/' + rv.orderId + '/review', { method: 'POST', body: { rating: rv.rating, text: rv.text || '', courierRating: rv.courierRating || 0 } });
    Sf.setBusy(btn, false);
    if (r.ok && r.data.order) {
      const i = S.data.orders.findIndex(x => x.id === rv.orderId); if (i >= 0) S.data.orders[i] = r.data.order;
      A.closeSheet(); sound.success(); toast(t('rv.thanks'), 'success'); A.refreshTop();
    } else toast(t('toast.error'), 'error');
  };
  const ISSUE_CATS = ['missing', 'wrong', 'cold', 'late', 'other'];
  function issueSheetHtml() {
    const is = S.issue;
    return '<div class="sheet-grip"></div>' +
      '<div class="sheet-body" style="padding-top:4px">' +
        '<h3 style="margin:0 0 10px;font-size:19px;font-weight:800">' + esc(t('rv.issueTitle')) + '</h3>' +
        '<div class="row" style="gap:7px;flex-wrap:wrap;margin-bottom:12px">' + ISSUE_CATS.map(c => '<button class="chip' + (is.category === c ? ' on' : '') + '" onclick="A.pickIssue(\'' + c + '\')">' + esc(t('rv.issue.' + c)) + '</button>').join('') + '</div>' +
        '<textarea class="input" id="issueText" rows="3" maxlength="500" placeholder="' + esc(t('rv.issuePh')) + '" oninput="A.setIssueText(this.value)">' + esc(is.text) + '</textarea>' +
      '</div>' +
      '<div class="sheet-foot"><button class="btn primary block" onclick="A.submitIssue(this)">' + esc(t('rv.issueSubmit')) + '</button></div>';
  }
  A.openIssue = function (orderId) {
    const o = A.orderById(orderId); if (!o) return;
    if (o.issue) { toast(t('rv.issueSent'), 'info'); return; }
    S.issue = { orderId, category: 'missing', text: '' };
    A.openSheet(issueSheetHtml()); sound.tap();
  };
  A.pickIssue = function (c) { if (S.issue) { S.issue.category = c; const b = A.openSheet(issueSheetHtml()); } };
  A.setIssueText = function (v) { if (S.issue) S.issue.text = v; };
  A.submitIssue = async function (btn) {
    const is = S.issue; if (!is) return;
    Sf.setBusy(btn, true);
    const r = await A.api('/api/orders/' + is.orderId + '/issue', { method: 'POST', body: { category: is.category, text: is.text || t('rv.issue.' + is.category) } });
    Sf.setBusy(btn, false);
    if (r.ok) {
      const o = A.orderById(is.orderId); if (o) o.issue = { category: is.category, text: is.text, at: new Date().toISOString() };
      if (r.data.ticket) { S.data.tickets = S.data.tickets || []; S.data.tickets.unshift(r.data.ticket); }
      A.closeSheet(); sound.success(); toast(t('rv.issueThanks'), 'success', 3800); A.refreshTop();
    } else toast(t('toast.error'), 'error');
  };

  /* ================= SIPARISLER SEKMESI ================= */
  function orderCard(o, idx) {
    const m = A.merchantById(o.merchantId);
    const meta = A.STATUS_META[o.status] || A.STATUS_META.new;
    const active = A.ACTIVE.includes(o.status);
    const emoji = o.merchantEmoji || (m ? m.emoji : '🍽️');
    const itemsTxt = o.items.map(l => l.qty + '× ' + l.name).join(', ');
    const dateLabel = Sf.fmtDate(o.createdAt) + ' ' + Sf.fmtTime(o.createdAt);
    return '<div class="ord-card' + (active ? ' active-ord' : '') + '" style="animation-delay:' + Math.min(idx * 40, 240) + 'ms">' +
      '<div class="ord-top" style="cursor:pointer" onclick="A.go(\'tracking\',{orderId:\'' + o.id + '\'})">' +
        A.tile(emoji, o.merchantId, m ? (m.logo || m.cover) : null, 'ord-emoji') +
        '<div class="grow"><div class="between" style="gap:6px"><b style="font-size:15px;font-weight:800;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + esc(o.merchantName) + '</b>' +
        '<span class="pill ' + meta.color + '">' + (active ? '<span class="pulse-dot"></span> ' : '') + esc(t('tr.status.' + o.status)) + '</span></div>' +
        '<div class="small muted" style="margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + esc(itemsTxt) + '</div>' +
        '<div class="small muted" style="margin-top:2px">' + esc(o.no) + ' · ' + esc(dateLabel) + (active ? ' · <span data-elapsed="' + o.createdAt + '">' + A.elapsedText(Date.now() - new Date(o.createdAt).getTime()) + '</span>' : '') + '</div></div>' +
        '<b style="font-size:15px;font-weight:800;white-space:nowrap">' + money(o.total) + '</b>' +
      '</div>' +
      (active
        ? '<div class="ord-actions"><button class="btn primary sm" style="flex:1.4" onclick="A.go(\'tracking\',{orderId:\'' + o.id + '\'})">' + ic('navigation', 16) + ' ' + esc(t('ord.track')) + '</button>' + (['new', 'accepted'].includes(o.status) ? '<button class="btn sm danger" onclick="A.cancelOrder(\'' + o.id + '\')">' + esc(t('cancel')) + '</button>' : '') + '</div>'
        : '<div class="ord-actions">' +
            (o.status === 'delivered' && !o.rating ? '<button class="btn primary sm" onclick="A.openReview(\'' + o.id + '\')">' + ic('star', 15) + ' ' + esc(t('ord.rate')) + '</button>' : '') +
            (o.status === 'delivered' ? '<button class="btn soft sm" onclick="A.reorder(\'' + o.id + '\')">' + ic('refresh', 15) + ' ' + esc(t('ord.reorder')) + '</button>' : '') +
            (o.status === 'delivered' && o.issue ? '<span class="pill amber" style="align-self:center">' + ic('alert', 12) + ' ' + esc(t('rv.issueSent')) + '</span>' : '') +
            (!['delivered'].includes(o.status) ? '<button class="btn sm" onclick="A.reorder(\'' + o.id + '\')">' + ic('refresh', 15) + ' ' + esc(t('ord.reorder')) + '</button>' : '') +
          '</div>') +
      (!active && o.rating ? '<div class="row" style="gap:6px;margin-top:9px">' + A.stars(o.rating, 13) + (o.review ? '<span class="small muted" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + esc(o.review) + '</span>' : '') + '</div>' : '') +
    '</div>';
  }
  A.screens.orders = {
    render(el) {
      if (!S.userId) {
        el.innerHTML = head(t('ord.title')) + '<div class="empty" style="padding-top:70px"><div class="empty-ic">' + ic('receipt', 36) + '</div><h4>' + esc(t('pf.login')) + '</h4><p>' + esc(t('pf.loginSub')) + '</p><button class="btn primary" onclick="A.openLogin(\'orders\')">' + ic('user', 18) + ' ' + esc(t('pf.login')) + '</button></div>';
        return;
      }
      const all = (S.data.orders || []).slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      const f = S.statusFilter || 'all';
      const list = all.filter(o => f === 'active' ? A.ACTIVE.includes(o.status) : f === 'past' ? !A.ACTIVE.includes(o.status) : true);
      el.innerHTML = head(t('ord.title'), '<span class="muted small bold">' + all.length + '</span>') +
        '<div class="chips">' + [['all', t('all')], ['active', t('ord.active')], ['past', t('ord.past')]].map(x => '<button class="chip' + (f === x[0] ? ' on' : '') + '" onclick="A.setOrderFilter(\'' + x[0] + '\')">' + esc(x[1]) + (x[0] === 'active' ? ' (' + all.filter(o => A.ACTIVE.includes(o.status)).length + ')' : '') + '</button>').join('') + '</div>' +
        '<div style="height:4px"></div>' +
        (list.length ? list.map(orderCard).join('') :
          '<div class="empty" style="padding-top:44px"><div class="empty-ic">' + ic('receipt', 36) + '</div><h4>' + esc(f === 'active' ? t('ord.emptyActive') : t('ord.empty')) + '</h4><p>' + esc(t('ord.emptySub')) + '</p>' + (f !== 'active' ? '<button class="btn primary" onclick="A.tab(\'home\')">' + esc(t('cart.browse')) + '</button>' : '') + '</div>') +
        '<div style="height:14px"></div>';
    }
  };
  A.setOrderFilter = function (f) { S.statusFilter = f; sound.tap(); A.refreshTop(); };

  A.reorder = function (orderId) {
    const o = A.orderById(orderId); if (!o) return;
    const m = A.merchantById(o.merchantId);
    if (!m || !m.isOpen) { toast(t('merchant.closed'), 'warn'); return; }
    const lines = []; let skipped = 0;
    o.items.forEach(l => {
      const it = A.itemById(l.itemId);
      if (!it || it.available === false || it.merchantId !== o.merchantId) { skipped++; return; }
      const choices = (l.options || []).map(x => x.name).filter(ch => (it.options || []).some(g => g.choices.some(c => c.name === ch)));
      const okReq = (it.options || []).every(g => !g.required || choices.some(ch => g.choices.some(c => c.name === ch)));
      if (!okReq) { skipped++; return; }
      const line = A.makeLine(it, choices, l.note || '', l.qty);
      const ex = lines.find(x => x.key === line.key); if (ex) ex.qty += line.qty, ex.price = r2(ex.unitPrice * ex.qty); else lines.push(line);
    });
    if (!lines.length) { toast(t('ord.reorderNone'), 'error'); return; }
    S.cart = { merchantId: o.merchantId, items: lines }; S.deliveryMode = 'home'; A.saveCart(); A.bumpBadge(); sound.pop();
    toast(skipped ? t('ord.reorderAdded') + ' · ' + skipped + ' ✕' : t('ord.reorderAdded'), 'success');
    A.showTab('cart');
  };
})();
