/* SOFRA Yönetim - Kampanya ve Kuponlar, Bildirim Merkezi, İçerik Yönetimi */
(function () {
  'use strict';
  const S = window.Sofra, Adm = window.Adm;
  const esc = S.esc, money = S.money, icon = S.icon;
  const Views = Adm.Views, actions = Adm.actions, forms = Adm.forms, changes = Adm.changes, inputs = Adm.inputs;

  /* ================================================================== */
  /* KAMPANYA VE KUPONLAR                                                */
  /* ================================================================== */
  const TYPE_LABEL = { percent: 'Yüzde', fixed: 'Sabit tutar', freeDelivery: 'Ücretsiz teslimat' };
  const TYPE_SHORT = { percent: 'İNDİRİM', fixed: 'SABİT', freeDelivery: 'TESLİMAT' };
  function couponValText(c) {
    if (c.type === 'percent') return '%' + c.value;
    if (c.type === 'fixed') return money(c.value);
    return '🚚';
  }
  Adm.couponCalc = function (c, subtotal, fee) {
    subtotal = Math.max(0, Number(subtotal) || 0); fee = Math.max(0, Number(fee) || 0);
    let discount = 0, deliveryDiscount = 0;
    if (c.type === 'percent') discount = Math.min(Math.round(subtotal * (Number(c.value) || 0)) / 100, Number(c.maxDiscount) || Infinity);
    else if (c.type === 'fixed') discount = Math.min(Number(c.value) || 0, subtotal);
    else deliveryDiscount = fee;
    discount = Math.round(Math.min(discount, subtotal) * 100) / 100;
    deliveryDiscount = Math.round(Math.min(deliveryDiscount, fee) * 100) / 100;
    return { discount: discount, deliveryDiscount: deliveryDiscount, saving: Math.round((discount + deliveryDiscount) * 100) / 100, total: Math.round((subtotal - discount + fee - deliveryDiscount) * 100) / 100 };
  };
  function couponConditions(c) {
    const out = [];
    if (c.minOrder) out.push('Min. sepet ' + money(c.minOrder));
    if (c.type === 'percent' && c.maxDiscount) out.push('Azami ' + money(c.maxDiscount));
    if (c.newOnly) out.push('Yalnızca yeni müşteri');
    if (c.perUser) out.push('Kişi başı ' + c.perUser + ' kez');
    if (c.merchantIds && c.merchantIds.length) out.push('İşletme: ' + c.merchantIds.map((id) => Adm.merchant(id).name).join(', '));
    if (c.zoneIds && c.zoneIds.length) out.push('Bölge: ' + c.zoneIds.map((id) => Adm.zName(id)).join(', '));
    if (c.villageIds && c.villageIds.length) out.push('Köy: ' + c.villageIds.map((id) => Adm.vName(id)).join(', '));
    if (c.days && c.days.length) out.push('Günler: ' + c.days.map((d) => Adm.DAYS[d]).join(', '));
    return out;
  }

  Views.coupons = {
    render() {
      const st = Adm.state; const canManage = Adm.can('campaigns'); const list = st.coupons.slice().sort((a, b) => (b.active - a.active) || b.used - a.used);
      const totalUsed = list.reduce((s, c) => s + c.used, 0);
      const activeCnt = list.filter((c) => c.active).length;

      const cards = list.length ? '<div class="grid g2">' + list.map((c) => {
        const expired = c.expiresAt && new Date(c.expiresAt) < new Date();
        const pct = Math.min(100, Math.round((c.used / Math.max(1, c.usageLimit)) * 100));
        const conds = couponConditions(c);
        const tr = c.title || {};
        return '<div class="coupon-card' + (c.active && !expired ? '' : ' inactive') + '">' +
          '<div class="coupon-top"><div class="coupon-val"><b>' + couponValText(c) + '</b><small>' + (TYPE_SHORT[c.type] || c.type) + '</small></div>' +
            '<div class="coupon-info"><div class="row wrap gap-6" style="margin-bottom:6px"><span class="coupon-code" style="cursor:pointer" data-act="copy" data-copy="' + esc(c.code) + '" title="Kopyala">' + esc(c.code) + '</span>' +
              (expired ? '<span class="chip c-red">Süresi doldu</span>' : c.active ? '<span class="chip c-green"><span class="dot"></span>Aktif</span>' : '<span class="chip c-gray">Pasif</span>') +
              '<span class="chip ' + (c.funding === 'merchant' ? 'c-violet' : 'c-blue') + '">' + (c.funding === 'merchant' ? 'İşletme finanse eder' : 'Platform finanse eder') + '</span></div>' +
              '<div class="semibold" style="font-size:14.5px;line-height:1.3">' + esc(tr.tr || c.code) + '</div><div class="tiny muted">' + esc((c.desc || {}).tr || '') + '</div></div></div>' +
          '<div class="coupon-body">' +
            '<div class="row wrap gap-6">' + (conds.length ? conds.map((x) => '<span class="chip c-gray">' + esc(x) + '</span>').join('') : '<span class="chip c-gray">Koşulsuz</span>') +
              (c.expiresAt ? '<span class="chip ' + (expired ? 'c-red' : 'c-amber') + '">' + icon('clock', 12) + ' Bitiş ' + S.fmtDate(c.expiresAt) + ' ' + S.fmtTime(c.expiresAt) + '</span>' : '') + '</div>' +
            '<div><div class="row between small"><span class="muted semibold">Kullanım</span><span><b>' + c.used + '</b> / ' + c.usageLimit + ' · %' + pct + '</span></div><div class="progress mt-8" style="margin-top:5px"><i style="width:' + pct + '%"></i></div></div>' +
            '<div class="row between"><label class="sw green"><input type="checkbox" data-change="coupon-toggle" data-code="' + esc(c.code) + '"' + (c.active ? ' checked' : '') + '><span class="sw-ui"></span><span class="sw-label">' + (c.active ? 'Yayında' : 'Duraklatıldı') + '</span></label>' +
              (canManage ? '<div class="row gap-6"><button type="button" class="btn sm" data-act="coupon-edit" data-code="' + esc(c.code) + '">' + icon('edit', 14) + 'Düzenle</button><button type="button" class="btn ghost icon sm" data-act="coupon-del" data-code="' + esc(c.code) + '" title="Sil">' + icon('trash', 15) + '</button></div>' : '') + '</div>' +
          '</div></div>';
      }).join('') + '</div>' : Adm.empty('tag', 'Henüz kupon yok', 'İlk kampanyanızı oluşturun.');

      return '<div class="page-head"><div><h2>' + list.length + ' kupon</h2><p>' + activeCnt + ' aktif · toplam ' + totalUsed + ' kullanım · kupon motoru sunucuda doğrulanır ve siparişte kilitlenir</p></div>' +
        (canManage ? '<button class="btn primary" data-act="coupon-new">' + icon('plus', 16) + 'Yeni Kupon</button>' : '') + '</div>' + cards;
    }
  };

  function couponFormHtml(c) {
    const st = Adm.state; const isEdit = !!c;
    const t = (c && c.title) || {}; const dsc = (c && c.desc) || {}; const bd = (c && c.badge) || {};
    const exp = c && c.expiresAt ? new Date(c.expiresAt) : null;
    const expVal = exp ? S.ymd(exp) + 'T' + S.pad2(exp.getHours()) + ':' + S.pad2(exp.getMinutes()) : '';
    const selMer = c && c.merchantIds && c.merchantIds.length ? c.merchantIds[0] : '';
    return '<form data-form="coupon-save" data-code="' + (isEdit ? esc(c.code) : '') + '" class="col gap-12" id="coupon-form">' +
      (isEdit ? '' : '<div class="field"><label>Hazır şablonlardan başla</label><div class="tpl-list">' + st.coupons.map((x) => '<button type="button" class="pill" style="border:1px solid var(--line)" data-act="coupon-tpl" data-code="' + esc(x.code) + '">' + esc(x.code) + ' · ' + esc((x.title || {}).tr || '') + '</button>').join('') + '</div></div>') +
      '<div class="grid g2" style="gap:12px">' +
        '<div class="field"><label>Kupon kodu</label><input class="input" name="code" value="' + esc(isEdit ? c.code : '') + '" required placeholder="Örn. YAZ2026" style="text-transform:uppercase"' + (isEdit ? ' readonly' : '') + ' maxlength="20"></div>' +
        '<div class="field"><label>İndirim türü</label><select class="select" name="type"><option value="percent"' + (c && c.type === 'percent' ? ' selected' : '') + '>Yüzde indirim (%)</option><option value="fixed"' + (c && c.type === 'fixed' ? ' selected' : '') + '>Sabit tutar (€)</option><option value="freeDelivery"' + (c && c.type === 'freeDelivery' ? ' selected' : '') + '>Ücretsiz teslimat</option></select></div>' +
        '<div class="field"><label>Değer (% veya €)</label><input class="input" name="value" type="number" step="0.5" min="0" value="' + (c ? c.value : 10) + '"></div>' +
        '<div class="field"><label>Azami indirim (€) — yüzde için tavan</label><input class="input" name="maxDiscount" type="number" step="0.5" min="0" value="' + (c && c.maxDiscount ? c.maxDiscount : '') + '" placeholder="Sınırsız"></div>' +
        '<div class="field"><label>Minimum sepet (€)</label><input class="input" name="minOrder" type="number" step="0.5" min="0" value="' + (c ? c.minOrder : 10) + '"></div>' +
        '<div class="field"><label>Bitiş tarihi-saati</label><input class="input" name="expiresAt" type="datetime-local" value="' + expVal + '"></div>' +
        '<div class="field"><label>Toplam kullanım limiti</label><input class="input" name="usageLimit" type="number" min="1" value="' + (c ? c.usageLimit : 200) + '"></div>' +
        '<div class="field"><label>Kişi başı limit</label><input class="input" name="perUser" type="number" min="1" value="' + (c ? (c.perUser || 1) : 1) + '"></div>' +
        '<div class="field"><label>Finansman</label><select class="select" name="funding"><option value="platform"' + (!c || c.funding === 'platform' ? ' selected' : '') + '>Platform karşılar</option><option value="merchant"' + (c && c.funding === 'merchant' ? ' selected' : '') + '>İşletme karşılar</option></select></div>' +
        '<div class="field"><label>Geçerli işletme</label><select class="select" name="merchantId"><option value="">Tüm işletmeler</option>' + st.merchants.map((m) => '<option value="' + m.id + '"' + (selMer === m.id ? ' selected' : '') + '>' + m.emoji + ' ' + esc(m.name) + '</option>').join('') + '</select></div>' +
      '</div>' +
      '<div class="field"><label>Başlık (TR)</label><input class="input" name="title_tr" value="' + esc(t.tr || '') + '" required placeholder="Örn. 20 € üzeri siparişe 2 € indirim"></div>' +
      '<div class="grid g2" style="gap:12px">' +
        '<div class="field"><label>Başlık (BG)</label><input class="input" name="title_bg" value="' + esc(t.bg || '') + '"></div>' +
        '<div class="field"><label>Başlık (EN)</label><input class="input" name="title_en" value="' + esc(t.en || '') + '"></div>' +
      '</div>' +
      '<div class="grid g2" style="gap:12px">' +
        '<div class="field"><label>Açıklama (TR)</label><input class="input" name="desc_tr" value="' + esc(dsc.tr || '') + '" placeholder="Koşullar müşteriye kupon kartında hemen görünür"></div>' +
        '<div class="field"><label>Rozet</label><input class="input" name="badge_tr" value="' + esc(bd.tr || '') + '" placeholder="Örn. Popüler"></div>' +
      '</div>' +
      '<div class="row wrap gap-18"><label class="sw"><input type="checkbox" name="newOnly"' + (c && c.newOnly ? ' checked' : '') + '><span class="sw-ui"></span><span class="sw-label">Yalnızca yeni müşteriler</span></label>' +
        '<label class="sw green"><input type="checkbox" name="active"' + (!c || c.active ? ' checked' : '') + '><span class="sw-ui"></span><span class="sw-label">Yayında (aktif)</span></label></div>' +
      '<div class="card pad" style="background:var(--card-2)"><div class="row between mb-12"><b style="font-size:13.5px">' + icon('eye', 15) + ' Müşteri önizlemesi</b>' +
        '<div class="row gap-6"><span class="tiny muted">Örnek sepet €</span><input class="input sm" style="width:70px" name="exSubtotal" type="number" step="1" min="0" value="20"><span class="tiny muted">teslimat €</span><input class="input sm" style="width:70px" name="exFee" type="number" step="0.1" min="0" value="2.49"></div></div>' +
        '<div id="cp-preview"></div></div>' +
      '<div class="row" style="justify-content:flex-end"><button type="button" class="btn" data-act="close-modal">Vazgeç</button><button type="submit" class="btn primary">' + icon('check', 15) + (isEdit ? 'Kaydet' : 'Kuponu Yayınla') + '</button></div>' +
    '</form>';
  }
  function readCouponForm(form) {
    const fd = new FormData(form); const g = (k) => String(fd.get(k) || '').trim();
    return {
      code: g('code').toUpperCase().replace(/\s+/g, ''), type: g('type'), value: Number(g('value')) || 0, maxDiscount: g('maxDiscount') ? Number(g('maxDiscount')) : null,
      minOrder: Number(g('minOrder')) || 0, expiresAt: g('expiresAt') ? new Date(g('expiresAt')).toISOString() : null, usageLimit: Number(g('usageLimit')) || 100,
      perUser: Number(g('perUser')) || 1, funding: g('funding'), merchantIds: g('merchantId') ? [g('merchantId')] : null,
      title: { tr: g('title_tr') || g('code'), bg: g('title_bg') || g('title_tr') || g('code'), en: g('title_en') || g('title_tr') || g('code') },
      desc: { tr: g('desc_tr') }, badge: { tr: g('badge_tr') || 'Kampanya', bg: g('badge_tr') || 'Кампания', en: g('badge_tr') || 'Promo' },
      newOnly: !!(form.querySelector('[name=newOnly]') && form.querySelector('[name=newOnly]').checked),
      active: !!(form.querySelector('[name=active]') && form.querySelector('[name=active]').checked)
    };
  }
  Adm.updateCouponPreview = function (form) {
    if (!form) form = document.getElementById('coupon-form'); if (!form) return;
    const box = document.getElementById('cp-preview'); if (!box) return;
    const c = readCouponForm(form);
    const sub = Number((new FormData(form)).get('exSubtotal')) || 0, fee = Number((new FormData(form)).get('exFee')) || 0;
    const r = Adm.couponCalc(c, sub, fee);
    const conds = [];
    if (c.type === 'percent' && c.maxDiscount) conds.push('En fazla ' + money(c.maxDiscount) + ' indirim');
    if (c.minOrder) conds.push('Min. sepet ' + money(c.minOrder));
    if (c.expiresAt) conds.push(S.fmtDate(c.expiresAt) + ' tarihine kadar');
    const err = (c.type !== 'freeDelivery' && sub < c.minOrder) ? 'Bu sepette geçerli değil: ' + money(c.minOrder - sub) + ' daha ekleyin' : null;
    box.innerHTML = '<div class="coupon-preview"><span class="cp-badge">' + esc(c.badge.tr || 'Kampanya') + '</span><h4>' + esc(c.title.tr || 'Kupon başlığı') + '</h4><p>' + esc([conds.join(' · '), c.desc.tr].filter(Boolean).join(' — ') || 'Koşullar burada görünür') + '</p></div>' +
      '<div class="row wrap gap-8 mt-12 small">' +
        (err ? '<span class="chip c-red">' + icon('alert', 12) + esc(err) + '</span>' : '<span class="chip c-green">' + icon('checkCircle', 12) + 'Örnek sepette geçerli</span>') +
        '<span class="chip c-gray">İndirim: ' + money(r.discount) + '</span>' + (r.deliveryDiscount ? '<span class="chip c-green">Teslimat: −' + money(r.deliveryDiscount) + '</span>' : '') +
        '<span class="chip c-orange">Müşteri öder: ' + money(r.total) + '</span></div>';
  };
  function couponModal(c) {
    Adm.openModal({
      title: icon(c ? 'edit' : 'plus', 18) + (c ? ' Kuponu Düzenle · ' + esc(c.code) : ' Yeni Kupon'), wide: true, body: couponFormHtml(c),
      onMount: (root) => {
        const form = root.querySelector('#coupon-form');
        Adm.updateCouponPreview(form);
        form.addEventListener('input', () => Adm.updateCouponPreview(form));
        form.addEventListener('change', () => Adm.updateCouponPreview(form));
      }
    });
  }
  actions['coupon-new'] = () => couponModal(null);
  actions['coupon-edit'] = (el) => { const c = Adm.state.coupons.find((x) => x.code === el.dataset.code); if (c) couponModal(c); };
  actions['coupon-tpl'] = (el) => {
    const src = Adm.state.coupons.find((x) => x.code === el.dataset.code); const form = document.getElementById('coupon-form'); if (!src || !form) return;
    const set = (name, val) => { const f = form.querySelector('[name="' + name + '"]'); if (f) f.value = val; };
    set('code', src.code + '2'); set('type', src.type); set('value', src.value); set('maxDiscount', src.maxDiscount || ''); set('minOrder', src.minOrder || 0);
    const exp = src.expiresAt ? new Date(src.expiresAt) : new Date(Date.now() + 30 * 86400000);
    set('expiresAt', S.ymd(exp) + 'T' + S.pad2(exp.getHours()) + ':' + S.pad2(exp.getMinutes()));
    set('usageLimit', src.usageLimit); set('perUser', src.perUser || 1); set('funding', src.funding || 'platform'); set('merchantId', src.merchantIds && src.merchantIds.length ? src.merchantIds[0] : '');
    set('title_tr', ((src.title || {}).tr || '') ); set('title_bg', ((src.title || {}).bg || '')); set('title_en', ((src.title || {}).en || '')); set('desc_tr', ((src.desc || {}).tr || '')); set('badge_tr', ((src.badge || {}).tr || ''));
    const n = form.querySelector('[name=newOnly]'); if (n) n.checked = !!src.newOnly;
    Adm.updateCouponPreview(form); S.toast('Şablon kopyalandı, düzenleyip yayınlayın', 'info', 2000);
  };
  forms['coupon-save'] = async function (d, form) {
    const body = readCouponForm(form);
    const r = await Adm.post('/api/admin/coupons', body, 'Kupon kaydedildi: ' + body.code);
    if (!r) return;
    Adm.mutate(Adm.state.coupons, r.coupon);
    Adm.closeModal(true); Adm._animKey = Adm.view; Adm.render();
  };
  changes['coupon-toggle'] = async (el) => {
    const c = Adm.state.coupons.find((x) => x.code === el.dataset.code); if (!c) return;
    // Sunucu kupon kaydında "type" alanını zorunlu tutuyor; mevcut türü koruyarak yalnızca active değiştiriyoruz
    const r = await Adm.post('/api/admin/coupons', { code: c.code, type: c.type, active: el.checked }, c.code + (el.checked ? ' yayına alındı' : ' duraklatıldı'));
    if (!r) { el.checked = !el.checked; return; }
    Adm.mutate(Adm.state.coupons, r.coupon); Adm._animKey = Adm.view; Adm.render();
  };
  actions['coupon-del'] = (el) => {
    const c = Adm.state.coupons.find((x) => x.code === el.dataset.code); if (!c) return;
    Adm.confirm('Kuponu Sil', '<b>' + esc(c.code) + '</b> kalıcı olarak silinecek. Kullanılan sipariş kayıtları etkilenmez.', 'Sil', 'danger', async () => {
      const res = await fetch('/api/admin/coupons/' + encodeURIComponent(c.code), { method: 'DELETE', headers: { Authorization: 'Bearer ' + Adm.token } });
      if (!res.ok) { S.toast('Kupon silinemedi', 'error'); return; }
      Adm.state.coupons = Adm.state.coupons.filter((x) => x.code !== c.code);
      S.toast(c.code + ' silindi', 'success'); Adm.render();
    });
  };

  /* ================================================================== */
  /* BİLDİRİM MERKEZİ                                                    */
  /* ================================================================== */
  const CHANNEL_LABEL = { push: 'Push', sms: 'SMS', email: 'E-posta', app: 'Uygulama içi' };
  const AUDIENCE_LABEL = { all: 'Tüm müşteriler', courier: 'Kuryeler', merchant: 'İşletmeler', zone: 'Bölge müşterileri', admin: 'Yöneticiler', user: 'Tek kullanıcı' };
  Views.notifications = {
    render() {
      const st = Adm.state, canSend = Adm.can('notifications');
      const zoneOpts = st.zones.map((z) => '<option value="' + z.id + '">' + esc(z.name.tr) + '</option>').join('');
      const compose = '<div class="card pad">' +
        '<div class="card-title">' + icon('megaphone', 17) + 'Yeni bildirim / duyuru</div>' +
        (canSend ?
        '<form data-form="notify-send" class="col gap-12 mt-12">' +
          '<div class="field"><label>Başlık (TR)</label><input class="input" name="title" required maxlength="90" placeholder="Örn. 🎉 Hafta sonu fırsatı: 35 € üzeri 5 € indirim"></div>' +
          '<div class="field"><label>Mesaj (TR)</label><textarea class="textarea" name="body" rows="3" required maxlength="300" placeholder="Müşteriye gidecek kısa ve samimi mesaj…"></textarea></div>' +
          '<div class="grid g3" style="gap:10px">' +
            '<div class="field"><label>Hedef kitle</label><select class="select" name="audience"><option value="all">Tüm müşteriler</option><option value="courier">Kuryeler</option><option value="merchant">İşletmeler</option><option value="zone">Bölge müşterileri</option></select></div>' +
            '<div class="field"><label>Bölge (hedef = bölge ise)</label><select class="select" name="zoneId"><option value="">—</option>' + zoneOpts + '</select></div>' +
            '<div class="field"><label>Kanal</label><select class="select" name="channel"><option value="push">Push</option><option value="sms">SMS</option><option value="email">E-posta</option><option value="app">Uygulama içi</option></select></div>' +
            '<div class="field"><label>Tür</label><select class="select" name="type"><option value="promo">Kampanya</option><option value="info">Bilgilendirme</option><option value="order">Sipariş / tur</option></select></div>' +
          '</div>' +
          '<div class="row between"><span class="hint">' + icon('info', 13) + ' Pazarlama izni olmayanlara gönderilmez. Sessiz saatler (23:00–08:00) otomatik atlanır.</span><button type="submit" class="btn primary">' + icon('send', 15) + 'Gönder</button></div>' +
        '</form>' : '<div class="hint mt-12">' + icon('lock', 13) + ' Bildirim göndermek için pazarlama yetkisi gerekir.</div>') +
      '</div>';
      const history = '<div class="card pad"><div class="card-title">' + icon('clock', 17) + 'Gönderim geçmişi <span class="chip c-gray">' + st.notifications.length + '</span></div><div class="mt-8">' +
        (st.notifications.length ? st.notifications.slice(0, 25).map((n) => {
          const t = typeof n.title === 'object' ? (n.title.tr || '') : n.title; const b = typeof n.body === 'object' ? (n.body.tr || '') : n.body;
          const ic = n.type === 'alert' ? 'alert' : n.type === 'order' ? 'receipt' : n.type === 'promo' ? 'gift' : 'info';
          const open = n.sent ? Math.round((n.opened / n.sent) * 100) : 0; const click = n.sent ? Math.round((n.clicked / n.sent) * 100) : 0;
          return '<div class="notif-row"><span class="notif-ico" style="' + (n.type === 'alert' ? 'background:var(--red-soft);color:var(--red)' : n.type === 'promo' ? '' : 'background:var(--blue-soft);color:var(--blue)') + '">' + icon(ic, 18) + '</span><div class="grow">' +
            '<div class="row wrap gap-6"><b style="font-size:14px">' + esc(t) + '</b><span class="chip c-gray">' + esc(AUDIENCE_LABEL[n.audience] || n.audience) + '</span><span class="chip c-blue">' + esc(CHANNEL_LABEL[n.channel] || n.channel) + '</span></div>' +
            '<div class="small muted" style="margin-top:2px">' + esc(b) + '</div>' +
            '<div class="notif-stats"><span>' + icon('clock', 12) + ' ' + S.fmtDateTime(n.at) + '</span><span>Gönderilen <b>' + (n.sent || 0) + '</b></span><span>Açılma <b>' + (n.opened || 0) + '</b> (%' + open + ')</span><span>Tıklama <b>' + (n.clicked || 0) + '</b> (%' + click + ')</span></div>' +
          '</div></div>';
        }).join('') : Adm.empty('megaphone', 'Henüz bildirim gönderilmedi')) + '</div></div>';

      return '<div class="page-head"><div><h2>Bildirim merkezi</h2><p>Push, SMS, e-posta ve uygulama içi duyuruları yönetin</p></div></div><div class="grid g-1-2">' + compose + history + '</div>';
    }
  };
  forms['notify-send'] = async function (d, form) {
    const body = { title: d.title, body: d.body, audience: d.audience, zoneId: d.audience === 'zone' ? (d.zoneId || null) : null, channel: d.channel, type: d.type };
    if (d.audience === 'zone' && !body.zoneId) { S.toast('Bölge seçin', 'warn'); return; }
    const r = await Adm.post('/api/admin/broadcast', body, 'Bildirim gönderildi');
    if (!r) return;
    if (r.notification && !Adm.state.notifications.some((n) => n.id === r.notification.id)) Adm.state.notifications.unshift(r.notification);
    S.sound.pop(); form.reset(); Adm.render();
  };

  /* ================================================================== */
  /* İÇERİK YÖNETİMİ                                                     */
  /* ================================================================== */
  const TYPE_BG = { promo: 'tag', info: 'info', order: 'receipt', alert: 'alert' };
  Views.content = {
    render() {
      const st = Adm.state, canEdit = Adm.can('content');
      const banners = '<div class="col gap-12">' + (st.banners.length ? st.banners.map((b) => {
        const t = typeof b.title === 'object' ? (b.title.tr || '') : b.title; const sub = typeof b.subtitle === 'object' ? (b.subtitle.tr || '') : b.subtitle;
        const g = b.color || ['#E8590C', '#F59E0B'];
        return '<div class="banner-card" style="' + (b.active ? '' : 'opacity:.6') + '"><div class="banner-prev" style="background:linear-gradient(135deg,' + g[0] + ',' + g[1] + ')"><span class="be">' + b.emoji + '</span><b>' + esc(t) + '</b></div>' +
          '<div class="grow"><div class="row wrap gap-6"><b>' + esc(t) + '</b>' + (b.active ? '<span class="chip c-green">Yayında</span>' : '<span class="chip c-gray">Kapalı</span>') + (b.code ? '<span class="chip c-orange">' + icon('tag', 12) + esc(b.code) + '</span>' : '') + '</div>' +
            '<div class="small muted" style="margin-top:3px">' + esc(sub || '') + '</div></div>' +
          '<div class="row gap-8">' + (canEdit ? '<label class="sw green"><input type="checkbox" data-change="banner-toggle" data-id="' + b.id + '"' + (b.active ? ' checked' : '') + '><span class="sw-ui"></span></label><button type="button" class="btn sm" data-act="banner-edit" data-id="' + b.id + '">' + icon('edit', 14) + 'Düzenle</button>' : '') + '</div></div>';
      }).join('') : Adm.empty('layers', 'Banner yok')) + '</div>';

      const wl = st.waitlist || [];
      const grouped = {};
      wl.forEach((w) => { grouped[w.villageName] = (grouped[w.villageName] || 0) + 1; });
      const sig = Object.keys(grouped).sort((a, b) => grouped[b] - grouped[a]);
      const signal = '<div class="col gap-8">' + (sig.length ? sig.map((v, i) => {
        const max = Math.max.apply(null, sig.map((x) => grouped[x]));
        const cnt = grouped[v]; const activeV = st.villages.find((x) => x.name.tr === v && x.active);
        return '<div class="row gap-8"><span class="semibold" style="width:92px">' + esc(v) + '</span><div class="progress grow"><i style="width:' + Math.round((cnt / max) * 100) + '%;background:' + (activeV ? 'var(--green)' : 'linear-gradient(90deg,#7C5CFC,#EC4899)') + '"></i></div><span class="chip ' + (activeV ? 'c-green' : 'c-violet') + '">' + cnt + ' talep' + (activeV ? ' · hizmette' : '') + '</span></div>';
      }).join('') : '<div class="hint">Henüz bekleme listesi talebi yok.</div>') + '<div class="hint mt-8">' + icon('info', 13) + ' Hizmet dışı bir köyden gelen talepler burada birikir; 3+ talep olan köyler için genişleme değerlendirilebilir.</div></div>';

      const wlTable = '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Köy</th><th>Ad</th><th>Telefon</th><th>Not</th><th>Tarih</th></tr></thead><tbody>' +
        (wl.length ? wl.map((w) => '<tr><td><span class="chip c-violet">' + esc(w.villageName) + '</span></td><td class="semibold">' + esc(w.name) + '</td><td>' + esc(w.phone) + '</td><td class="sub">' + esc(w.note || '—') + '</td><td class="sub nowrap">' + S.fmtDateTime(w.at) + '</td></tr>').join('') : '<tr><td colspan="5">' + Adm.empty('mapPin', 'Bekleme listesi boş') + '</td></tr>') + '</tbody></table></div>';

      return '<div class="page-head"><div><h2>İçerik yönetimi</h2><p>' + st.banners.filter((b) => b.active).length + ' aktif banner · ' + wl.length + ' bekleme listesi talebi</p></div></div>' +
        '<div class="grid g-1-2"><div class="card pad"><div class="card-title">' + icon('layers', 17) + 'Müşteri uygulaması bannerları</div><div class="card-sub mb-12">Ana sayfadaki kampanya kartları</div>' + banners + '</div>' +
        '<div class="card pad"><div class="card-title">' + icon('flame', 17) + 'Genişleme sinyali — bekleme listesi</div><div class="card-sub mb-12">Hizmet verilmeyen köylerden gelen taleplerin yoğunluğu</div>' + signal + '</div></div>' +
        '<div class="card mt-16"><div class="card-head"><div class="card-title">' + icon('users', 17) + 'Bekleme listesi talepleri</div></div><div class="card-body">' + wlTable + '</div></div>';
    }
  };
  changes['banner-toggle'] = async (el) => {
    const r = await Adm.post('/api/admin/banners/' + el.dataset.id, { active: el.checked }, el.checked ? 'Banner yayına alındı' : 'Banner kapatıldı');
    if (!r) { el.checked = !el.checked; return; }
    Adm.mutate(Adm.state.banners, r.banner); Adm._animKey = Adm.view; Adm.render();
  };
  actions['banner-edit'] = (el) => {
    const b = Adm.state.banners.find((x) => x.id === el.dataset.id); if (!b) return;
    const t = b.title || {}, sub = b.subtitle || {};
    Adm.openModal({
      title: icon('edit', 18) + ' Bannerı Düzenle',
      body: '<form data-form="banner-save" data-id="' + b.id + '" class="col gap-12">' +
        '<div class="grid g2" style="gap:12px"><div class="field"><label>Emoji</label><input class="input" name="emoji" value="' + esc(b.emoji || '🎁') + '" maxlength="4"></div><div class="field"><label>Renk 1</label><input class="input" type="color" name="c1" value="' + (b.color ? b.color[0] : '#E8590C') + '" style="padding:3px;height:40px"></div><div class="field"><label>Renk 2</label><input class="input" type="color" name="c2" value="' + (b.color ? b.color[1] : '#F59E0B') + '" style="padding:3px;height:40px"></div></div>' +
        '<div class="field"><label>Başlık (TR)</label><input class="input" name="title_tr" value="' + esc(t.tr || '') + '" required></div>' +
        '<div class="field"><label>Alt başlık (TR)</label><input class="input" name="sub_tr" value="' + esc(sub.tr || '') + '"></div>' +
        '<div class="field"><label>Başlık (EN)</label><input class="input" name="title_en" value="' + esc(t.en || '') + '"></div>' +
        '<div class="field"><label>Bağlı kupon kodu (opsiyonel)</label><input class="input" name="code" value="' + esc(b.code || '') + '"></div>' +
        '<div class="row" style="justify-content:flex-end"><button type="button" class="btn" data-act="close-modal">Vazgeç</button><button type="submit" class="btn primary">' + icon('check', 15) + 'Kaydet</button></div></form>'
    });
  };
  forms['banner-save'] = async function (d, form) {
    const b = Adm.state.banners.find((x) => x.id === form.dataset.id); if (!b) return;
    const body = { emoji: d.emoji || '🎁', color: [d.c1, d.c2], code: d.code || null, title: { tr: d.title_tr, bg: (b.title || {}).bg || d.title_tr, en: d.title_en || d.title_tr }, subtitle: { tr: d.sub_tr, bg: (b.subtitle || {}).bg || d.sub_tr, en: (b.subtitle || {}).en || d.sub_tr } };
    const r = await Adm.post('/api/admin/banners/' + b.id, body, 'Banner güncellendi');
    if (!r) return; Adm.mutate(Adm.state.banners, r.banner); Adm.closeModal(true); Adm.render();
  };
})();
