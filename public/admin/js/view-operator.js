/* SOFRA Yönetim - Operatör Sipariş Girişi (telefon / WhatsApp / Viber) */
(function () {
  'use strict';
  const S = window.Sofra, Adm = window.Adm;
  const esc = S.esc, money = S.money, icon = S.icon;
  const Views = Adm.Views, actions = Adm.actions, changes = Adm.changes, inputs = Adm.inputs;

  function opInit() {
    if (!Adm.op || !Adm.op._init) {
      Adm.op = { _init: true, phone: '', customerId: null, customerName: '', matches: [], notFound: false, source: 'phone', merchantId: '', cat: '', cart: [], villageId: 'v0', addressText: '', note: '', payment: 'cash', changeFor: '', success: null };
    }
    return Adm.op;
  }
  Adm.opInit = opInit;

  function opUnit(it, choices) {
    let unit = it.price;
    (it.options || []).forEach((g) => g.choices.forEach((c) => { if ((choices || []).indexOf(c.name) >= 0) unit += c.price; }));
    return Math.round(unit * 100) / 100;
  }
  function opLineTotal(line) {
    const it = Adm.itemById(line.itemId); if (!it) return 0;
    return Math.round(opUnit(it, line.choices) * line.qty * 100) / 100;
  }
  function opCartTotals(op, merchant) {
    const subtotal = op.cart.reduce((s, l) => s + opLineTotal(l), 0);
    const v = Adm.village(op.villageId); const z = v && v.zoneId ? Adm.zone(v.zoneId) : null;
    const fee = z ? z.fee : 0;
    const minRequired = Math.max(merchant ? (merchant.minOrder || 0) : 0, z ? (z.minOrder || 0) : 0);
    const free = Adm.state.settings.freeDeliveryThreshold && subtotal >= Adm.state.settings.freeDeliveryThreshold;
    const deliver = free ? 0 : fee;
    return { subtotal, fee: deliver, total: subtotal + deliver, minRequired, missing: Math.max(0, minRequired - subtotal), count: op.cart.reduce((s, l) => s + l.qty, 0) };
  }

  Views.operator = {
    render() {
      const st = Adm.state, op = opInit();

      if (op.success) {
        const o = op.success;
        return '<div class="card pad"><div class="success-box">' +
          '<div class="success-check">' + icon('check', 44) + '</div>' +
          '<h2 style="margin:0;font-size:22px;font-weight:800">Sipariş oluşturuldu</h2>' +
          '<p class="muted" style="margin:6px 0 0">' + esc(o.userName) + ' adına · ' + esc(o.merchantName) + ' · kaynak: ' + esc((Adm.SOURCES[o.source] || {}).t || o.source) + '</p>' +
          '<div class="big-no">' + esc(o.no) + '</div>' +
          '<div class="row" style="justify-content:center;gap:10px;flex-wrap:wrap"><span class="chip big c-orange">' + money(o.total) + '</span>' + Adm.stChip(o.status, true) + '<span class="chip big ' + (o.paymentMethod === 'cash' ? 'c-green' : 'c-blue') + '">' + esc((Adm.PAY[o.paymentMethod] || {}).t || o.paymentMethod) + '</span>' + (o.runId ? '<span class="chip big c-violet">' + esc(o.departTime) + ' turu</span>' : '') + '</div>' +
          '<div class="row mt-20" style="justify-content:center;gap:10px;flex-wrap:wrap"><button class="btn" data-act="op-new">' + icon('plus', 16) + 'Yeni Sipariş</button><button class="btn primary" data-act="op-go-dispatch" data-id="' + o.id + '">' + icon('activity', 16) + 'Canlı Panele Git</button></div>' +
          '</div></div>';
      }

      const digits = Adm.digits(op.phone);
      const customer = op.customerId ? Adm.userById(op.customerId) : null;
      const merchant = op.merchantId ? Adm.merchant(op.merchantId) : null;
      const openMers = st.merchants.filter((m) => m.status === 'active').sort((a, b) => Adm.isOpenNow(b) - Adm.isOpenNow(a));
      const items = merchant ? st.items.filter((i) => i.merchantId === merchant.id) : [];
      const cats = Array.from(new Set(items.map((i) => i.cat)));
      const shown = op.cat ? items.filter((i) => i.cat === op.cat) : items;
      const totals = opCartTotals(op, merchant);
      const matches = digits.length >= 3 && !customer ? st.users.filter((u) => Adm.digits(u.phone).indexOf(digits) >= 0).slice(0, 5) : [];

      /* --- Müşteri kartı --- */
      let custHtml = '';
      if (customer) {
        const uOrders = st.orders.filter((o) => o.userId === customer.id).sort(Adm.byNewest);
        custHtml = '<div class="cust-card mt-12 row top">' + Adm.avatar(customer.name, 'lg') + '<div class="grow">' +
          '<div class="row wrap gap-8"><b style="font-size:15.5px">' + esc(customer.name) + '</b><span class="chip c-orange">' + (customer.points || 0) + ' puan</span>' + (customer.blocked ? '<span class="chip c-red">Engelli</span>' : '') + '</div>' +
          '<div class="small muted">' + esc(customer.phone) + ' · ' + uOrders.length + ' sipariş · toplam ' + money(customer.totalSpent || 0) + '</div>' +
          '<div class="small mt-8">' + ((customer.addresses || []).length ? customer.addresses.map((a) => '<div>' + icon('mapPin', 12) + ' <b>' + esc(a.label) + '</b> · ' + esc(a.text) + ' <span class="muted">(' + esc(Adm.vName(a.villageId)) + ')</span></div>').join('') : '<span class="muted">Kayıtlı adres yok</span>') + '</div>' +
          (uOrders.length ? '<div class="small muted mt-8">Son sipariş: ' + esc(uOrders[0].no) + ' · ' + esc(uOrders[0].merchantName) + ' · ' + money(uOrders[0].total) + ' · ' + S.fmtDate(uOrders[0].createdAt) + '</div>' : '') +
          '</div><button class="btn ghost icon sm" data-act="op-clear-cust" title="Müşteriyi kaldır">' + icon('x', 15) + '</button></div>';
      } else if (op.notFound) {
        custHtml = '<div class="cust-card mt-12"><div class="row wrap"><span class="chip c-amber">' + icon('userPlus', 12) + 'Kayıtlı müşteri bulunamadı — yeni kayıt oluşturulacak</span></div>' +
          '<div class="field mt-8"><label>Müşteri adı</label><input class="input" data-input="op-name" value="' + esc(op.customerName) + '" placeholder="Örn. Ahmet Yılmaz"></div></div>';
      }

      /* --- Sepet satırları --- */
      let cartHtml = '';
      if (!op.cart.length) cartHtml = '<div class="empty" style="padding:26px 10px">' + icon('cart', 30) + '<span>Henüz ürün eklenmedi.<br>Soldaki menüden + ile ekleyin.</span></div>';
      else cartHtml = op.cart.map((line, idx) => {
        const it = Adm.itemById(line.itemId); if (!it) return '';
        const reqGroups = (it.options || []).filter((g) => g.required);
        return '<div class="cart-line"><div class="cl-top"><span style="font-size:18px">' + it.emoji + '</span><span class="cl-name">' + esc(it.name) + '</span>' +
          '<span class="qty"><button type="button" data-act="op-qty" data-line="' + idx + '" data-delta="-1">' + icon('minus', 14) + '</button><span>' + line.qty + '</span><button type="button" data-act="op-qty" data-line="' + idx + '" data-delta="1">' + icon('plus', 14) + '</button></span>' +
          '<b class="mono nowrap">' + money(opLineTotal(line)) + '</b><button type="button" class="btn ghost icon sm" data-act="op-remove" data-line="' + idx + '" title="Kaldır">' + icon('trash', 14) + '</button></div>' +
          (reqGroups.length ? '<div class="op-choices">' + reqGroups.map((g) => {
            const cur = g.choices.find((c) => line.choices.indexOf(c.name) >= 0);
            return '<select class="select sm" data-change="op-choice" data-line="' + idx + '" data-group="' + esc(g.name) + '">' + g.choices.map((c) => '<option value="' + esc(c.name) + '"' + (cur && cur.name === c.name ? ' selected' : '') + '>' + esc(g.name) + ': ' + esc(c.name) + (c.price ? ' (+' + money(c.price) + ')' : '') + '</option>').join('') + '</select>';
          }).join('') + '</div>' : '') +
          '</div>';
      }).join('');

      const villageOpts = st.zones.map((z) => '<optgroup label="' + esc(z.name.tr) + ' · ' + money(z.fee) + ' · min ' + money(z.minOrder) + '">' + st.villages.filter((v) => v.zoneId === z.id && v.active).map((v) => '<option value="' + v.id + '"' + (op.villageId === v.id ? ' selected' : '') + '>' + esc(v.name.tr) + '</option>').join('') + '</optgroup>').join('');
      const vSel = Adm.village(op.villageId); const zSel = vSel && vSel.zoneId ? Adm.zone(vSel.zoneId) : null;

      const menuHtml = merchant ?
        '<div class="menu-cats mt-12"><button type="button" class="pill' + (!op.cat ? ' active' : '') + '" data-act="op-cat" data-cat="">Tümü <span class="cnt">' + items.length + '</span></button>' + cats.map((c) => '<button type="button" class="pill' + (op.cat === c ? ' active' : '') + '" data-act="op-cat" data-cat="' + esc(c) + '">' + esc(c) + '</button>').join('') + '</div>' +
        '<div class="menu-list">' + (shown.length ? shown.map((it) =>
          '<div class="op-item' + (it.available ? '' : ' off') + '"><span class="oe' + (it.image ? ' has-img' : '') + '">' + (it.image ? '<img src="' + esc(it.image) + '" alt="">' : it.emoji) + '</span><div class="grow"><div class="nm">' + esc(it.name) + (it.popular ? ' <span class="chip c-orange">Popüler</span>' : '') + '</div><div class="ds clamp2">' + esc(it.desc || '') + '</div>' +
          ((it.options || []).some((g) => g.required) ? '<div class="tiny muted">Seçenekli: ' + (it.options || []).filter((g) => g.required).map((g) => esc(g.name)).join(', ') + ' (ilk seçenek otomatik)</div>' : '') +
          '</div><span class="pz">' + money(it.price) + '</span>' +
          (it.available ? '<button type="button" class="btn primary sm" data-act="op-add" data-item="' + it.id + '">' + icon('plus', 15) + 'Ekle</button>' : '<span class="chip c-red">Tükendi</span>') + '</div>').join('') : Adm.empty('package', 'Bu kategoride ürün yok')) + '</div>'
        : Adm.empty('store', 'Önce bir işletme seçin', 'Menü ürünleri burada listelenecek.');

      return '' +
        '<div class="page-head"><div><h2>Telefonla sipariş girişi</h2><p>Müşteri adına sipariş oluşturun. Sipariş kaynağı etiketlenir ve canlı panele düşer.</p></div>' +
          '<button class="btn" type="button" data-act="op-reset">' + icon('refresh', 15) + 'Formu Temizle</button></div>' +
        '<div class="op-grid">' +
          '<div class="col gap-14">' +
            '<div class="card pad">' +
              '<div class="card-title">' + icon('user', 17) + '1 · Müşteri & kaynak</div>' +
              '<div class="row wrap mt-12" style="align-items:flex-end">' +
                '<div class="field grow" style="min-width:220px;flex:2 1 240px"><label>Telefon numarası</label><div class="input-group">' +
                  '<input class="input" data-input="op-phone" value="' + esc(op.phone) + '" placeholder="+359 88 555 01 01" inputmode="tel" autocomplete="off">' +
                  '<button type="button" class="btn primary" data-act="op-find">' + icon('search', 16) + 'Müşteriyi Bul</button></div></div>' +
                '<div class="field"><label>Kaynak</label><div class="pills">' + Object.keys(Adm.SOURCES).map((k) => '<button type="button" class="pill' + (op.source === k ? ' active' : '') + '" data-act="op-source" data-src="' + k + '">' + icon(Adm.SOURCES[k].i, 13) + Adm.SOURCES[k].t + '</button>').join('') + '</div></div>' +
              '</div>' +
              (matches.length ? '<div class="suggest-list">' + matches.map((u) => '<button type="button" class="suggest" data-act="op-pick" data-id="' + u.id + '">' + Adm.avatar(u.name, 'sm') + '<span class="grow"><b>' + esc(u.name) + '</b> <span class="muted">· ' + esc(u.phone) + '</span></span><span class="tiny muted">' + esc(u.addresses && u.addresses[0] ? Adm.vName(u.addresses[0].villageId) : '') + '</span></button>').join('') + '</div>' : '') +
              custHtml +
            '</div>' +
            '<div class="card pad">' +
              '<div class="card-title">' + icon('store', 17) + '2 · İşletme ve ürünler</div>' +
              '<div class="row wrap mt-12" style="align-items:flex-end">' +
                '<div class="field grow" style="min-width:240px"><label>İşletme</label><select class="select" data-change="op-merchant"><option value="">İşletme seçin…</option>' + openMers.map((m) => '<option value="' + m.id + '"' + (op.merchantId === m.id ? ' selected' : '') + '>' + m.emoji + ' ' + esc(m.name) + ' · ' + esc(m.cuisine) + (Adm.isOpenNow(m) ? ' (açık)' : ' (kapalı)') + '</option>').join('') + '</select></div>' +
                (merchant ? '<div class="field"><label>Min. sepet</label><div class="chip big c-orange">' + money(Math.max(merchant.minOrder || 0, zSel ? zSel.minOrder : 0)) + '</div></div>' : '') +
              '</div>' + menuHtml +
            '</div>' +
          '</div>' +

          '<div class="col gap-14">' +
            '<div class="card pad cart-panel">' +
              '<div class="row between"><div class="card-title">' + icon('cart', 17) + '3 · Sepet</div><span class="chip c-orange">' + totals.count + ' ürün</span></div>' +
              '<div class="mt-8">' + cartHtml + '</div>' +
              '<div class="od-totals mt-12" style="border-top:1px dashed var(--line);padding-top:10px">' +
                '<div class="tr-row"><span>Ara toplam</span><span class="mono bold">' + money(totals.subtotal) + '</span></div>' +
                '<div class="tr-row"><span>Teslimat' + (zSel ? ' (' + esc(zSel.name.tr) + ')' : '') + '</span><span class="mono">' + (zSel ? (totals.fee === 0 && totals.subtotal > 0 ? '<span class="bg-green semibold">Ücretsiz</span>' : money(zSel.fee)) : '—') + '</span></div>' +
                '<div class="tr-row grand"><span>Toplam</span><span class="mono">' + money(totals.total) + '</span></div>' +
              '</div>' +
              (totals.missing > 0 && merchant ? '<div class="alert-item amber mt-8">' + icon('info', 16) + '<span>Minimum sepet için <b>' + money(totals.missing) + '</b> daha ekleyin.</span></div>' : '') +
              (customer && customer.blocked ? '<div class="alert-item red mt-8">' + icon('alert', 16) + '<span>Bu müşteri engellenmiş. Sipariş oluşturulamaz.</span></div>' : '') +

              '<div class="grid g2 mt-12" style="gap:10px">' +
                '<div class="field"><label>Teslimat köyü</label><select class="select" data-change="op-village">' + villageOpts + '</select></div>' +
                '<div class="field"><label>Ödeme</label><select class="select" data-change="op-pay"><option value="cash"' + (op.payment === 'cash' ? ' selected' : '') + '>Kapıda Nakit</option><option value="card"' + (op.payment === 'card' ? ' selected' : '') + '>Kart (ön ödeme)</option><option value="pos"' + (op.payment === 'pos' ? ' selected' : '') + '>Kapıda Kart</option></select></div>' +
              '</div>' +
              '<div class="field mt-8"><label>Adres tarifi</label><input class="input" data-input="op-address" value="' + esc(op.addressText) + '" placeholder="' + (customer && customer.addresses && customer.addresses[0] ? esc(customer.addresses[0].text) : 'Sokak, bina, ev tarifi…') + '"></div>' +
              '<div class="grid g2 mt-8" style="gap:10px">' +
                '<div class="field"><label>Para üstü (nakit)</label><input class="input" data-input="op-change" value="' + esc(op.changeFor) + '" placeholder="Örn. 20" inputmode="decimal"></div>' +
                '<div class="field"><label>Müşteri notu</label><input class="input" data-input="op-note" value="' + esc(op.note) + '" placeholder="Örn. acısız olsun"></div>' +
              '</div>' +
              '<button type="button" class="btn primary lg block mt-16" data-act="op-submit"' + (!op.cart.length || !merchant || (!customer && !(digits.length >= 6 && op.customerName)) ? ' disabled' : '') + '>' + icon('checkCircle', 18) + 'Siparişi Oluştur · ' + money(totals.total) + '</button>' +
              '<div class="hint mt-8" style="text-align:center">' + icon('info', 12) + ' Sipariş "Yeni" durumunda canlı panele düşer; işletme onayı beklenir.</div>' +
            '</div>' +
          '</div>' +
        '</div>';
    }
  };

  /* --- Eylemler --- */
  actions['op-find'] = () => {
    const op = opInit(); const digits = Adm.digits(op.phone);
    if (digits.length < 4) { S.toast('Lütfen en az 4 haneli telefon numarası girin', 'warn'); return; }
    const found = Adm.state.users.filter((u) => Adm.digits(u.phone).indexOf(digits) >= 0);
    if (found.length === 1) { pickCustomer(found[0].id); return; }
    if (!found.length) { op.notFound = true; op.customerId = null; }
    Adm.render();
    if (found.length > 1) S.toast(found.length + ' eşleşme bulundu, listeden seçin', 'info');
  };
  function pickCustomer(id) {
    const op = opInit(); const u = Adm.userById(id); if (!u) return;
    op.customerId = id; op.notFound = false; op.phone = u.phone; op.customerName = u.name;
    const def = (u.addresses || []).find((a) => a.isDefault) || (u.addresses || [])[0];
    if (def) { op.villageId = def.villageId; op.addressText = def.text || ''; }
    S.sound.pop();
    Adm.render();
  }
  actions['op-pick'] = (el) => pickCustomer(el.dataset.id);
  actions['op-clear-cust'] = () => { const op = opInit(); op.customerId = null; op.notFound = false; op.customerName = ''; op.matches = []; Adm.render(); };
  actions['op-source'] = (el) => { const op = opInit(); op.source = el.dataset.src; Adm.render(); };
  changes['op-merchant'] = (el) => { const op = opInit(); op.merchantId = el.value; op.cat = ''; Adm.render(); };
  changes['op-cat'] = (el) => { const op = opInit(); op.cat = el.value; Adm.render(); };
  actions['op-cat'] = (el) => { const op = opInit(); op.cat = el.dataset.cat; Adm.render(); };
  actions['op-add'] = (el) => {
    const op = opInit(); const it = Adm.itemById(el.dataset.item); if (!it) return;
    const choices = [];
    (it.options || []).forEach((g) => { if (g.required && g.choices.length) choices.push(g.choices[0].name); });
    const existing = op.cart.find((l) => l.itemId === it.id && JSON.stringify(l.choices) === JSON.stringify(choices) && !l.note);
    if (existing) existing.qty += 1; else op.cart.push({ itemId: it.id, qty: 1, choices: choices, note: '' });
    S.sound.pop();
    Adm.render();
  };
  actions['op-qty'] = (el) => {
    const op = opInit(); const i = Number(el.dataset.line); const line = op.cart[i]; if (!line) return;
    line.qty += Number(el.dataset.delta);
    if (line.qty <= 0) op.cart.splice(i, 1);
    Adm.render();
  };
  actions['op-remove'] = (el) => { const op = opInit(); op.cart.splice(Number(el.dataset.line), 1); Adm.render(); };
  changes['op-choice'] = (el) => {
    const op = opInit(); const line = op.cart[Number(el.dataset.line)]; if (!line) return;
    const it = Adm.itemById(line.itemId); if (!it) return;
    const g = (it.options || []).find((x) => x.name === el.dataset.group); if (!g) return;
    const oldNames = g.choices.map((c) => c.name);
    line.choices = line.choices.filter((c) => oldNames.indexOf(c) < 0).concat([el.value]);
    Adm.render();
  };
  changes['op-village'] = (el) => { const op = opInit(); op.villageId = el.value; Adm.render(); };
  changes['op-pay'] = (el) => { const op = opInit(); op.payment = el.value; Adm.render(); };
  inputs['op-phone'] = (el) => { const op = opInit(); op.phone = el.value; };
  inputs['op-name'] = (el) => { const op = opInit(); op.customerName = el.value; };
  inputs['op-address'] = (el) => { const op = opInit(); op.addressText = el.value; };
  inputs['op-note'] = (el) => { const op = opInit(); op.note = el.value; };
  inputs['op-change'] = (el) => { const op = opInit(); op.changeFor = el.value; };

  actions['op-reset'] = () => { Adm.op = null; opInit(); Adm.render(); };
  actions['op-new'] = () => { Adm.op = null; opInit(); Adm.render(); };
  actions['op-go-dispatch'] = (el) => { Adm.ui.selectedOrder = el.dataset.id; Adm.op = null; Adm.go('dispatch'); };

  actions['op-submit'] = async (el) => {
    const op = opInit(); const st = Adm.state;
    const digits = Adm.digits(op.phone);
    const merchant = op.merchantId ? Adm.merchant(op.merchantId) : null;
    const customer = op.customerId ? Adm.userById(op.customerId) : null;
    if (digits.length < 6) { S.toast('Geçerli bir telefon numarası girin', 'warn'); return; }
    if (!merchant) { S.toast('İşletme seçin', 'warn'); return; }
    if (!op.cart.length) { S.toast('Sepete ürün ekleyin', 'warn'); return; }
    if (!customer && !(op.customerName || '').trim()) { S.toast('Müşteri adını girin', 'warn'); return; }
    const v = Adm.village(op.villageId); const def = customer && customer.addresses && customer.addresses[0];
    const addressText = op.addressText || (def ? def.text : '');
    if (el.dataset.busy) return; el.dataset.busy = '1'; el.disabled = true;
    const old = el.innerHTML; el.innerHTML = '<span class="spinner"></span>Oluşturuluyor…';
    try {
      const r = await Adm.api('/api/operator/order', {
        customerPhone: op.phone, customerName: (customer ? customer.name : op.customerName), merchantId: merchant.id,
        items: op.cart.map((l) => ({ itemId: l.itemId, qty: l.qty, choices: l.choices, note: l.note })),
        villageId: op.villageId, addressText: addressText, note: [op.note, (!op.addressText && def && def.note) ? ('Ev tarifi: ' + def.note) : ''].filter(Boolean).join(' · '),
        paymentMethod: op.payment, changeFor: op.payment === 'cash' ? op.changeFor : '', source: op.source
      });
      if (!r.ok) { S.toast(Adm.errMsg(r) + (r.data && r.data.missing ? ' (' + money(r.data.missing) + ' eksik)' : ''), 'error', 3400); return; }
      if (r.data.order) Adm.mutate(st.orders, r.data.order);
      if (r.data.order && r.data.order.userId && !Adm.userById(r.data.order.userId)) { /* yeni müşteri bir sonraki durum yenilemesinde gelir */ }
      op.success = r.data.order; op.cart = [];
      S.sound.success();
      Adm.render();
    } finally {
      if (el.isConnected) { el.disabled = false; el.innerHTML = old; delete el.dataset.busy; }
    }
  };
})();
