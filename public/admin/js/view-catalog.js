/* SOFRA Yönetim - İşletmeler, Menü yönetimi, Ürünler, Kuryeler */
(function () {
  'use strict';
  const S = window.Sofra, Adm = window.Adm;
  const esc = S.esc, money = S.money, icon = S.icon;
  const Views = Adm.Views, actions = Adm.actions, forms = Adm.forms, changes = Adm.changes, inputs = Adm.inputs;

  /* ================================================================== */
  /* Genel onay modalı                                                   */
  /* ================================================================== */
  Adm.confirm = function (title, text, okLabel, cls, fn) {
    Adm._confirm = fn;
    Adm.openModal({
      title: title, focus: false,
      body: '<form data-form="confirm" class="col gap-14"><div style="font-size:14px;line-height:1.55">' + text + '</div>' +
        '<div class="row" style="justify-content:flex-end"><button type="button" class="btn" data-act="close-modal">Vazgeç</button><button type="submit" class="btn ' + (cls || 'primary') + '">' + (okLabel || 'Onayla') + '</button></div></form>'
    });
  };
  forms['confirm'] = async function () {
    const fn = Adm._confirm; Adm._confirm = null; Adm.closeModal(true);
    if (fn) await fn();
  };

  /* ================================================================== */
  /* Görsel seçici (işletme profili / kapağı ve ürün fotoğrafı)           */
  /* ================================================================== */
  // undefined = değiştirilmedi, null = kaldırılacak, string = yeni data URL
  let imgDraft = {};
  function openImgDraft(initial) { imgDraft = Object.assign({}, initial || {}); }
  /** key: logo | cover | item · wide: kapak için geniş önizleme */
  function imgFieldHtml(key, label, current, maxSize, wide, hint) {
    return '<div class="img-field"><div class="img-prev' + (wide ? ' wide' : '') + '" id="imgprev-' + key + '">' +
      (current ? '<img src="' + esc(current) + '" alt="">' : icon('camera', 24)) + '</div>' +
      '<div class="col gap-6 grow" style="min-width:0"><div class="small semibold">' + esc(label) + '</div>' +
      '<div class="row wrap gap-6"><label class="btn sm">' + icon('camera', 14) + 'Fotoğraf Seç<input type="file" accept="image/*" hidden data-file="img" data-key="' + key + '" data-size="' + (maxSize || 600) + '"></label>' +
      '<button type="button" class="btn ghost sm" data-act="img-clear" data-key="' + key + '">' + icon('trash', 14) + 'Kaldır</button></div>' +
      '<span class="hint">' + esc(hint || 'JPG / PNG / WebP · otomatik küçültülür ve sıkıştırılır') + '</span></div></div>';
  }
  document.addEventListener('change', function (ev) {
    const el = ev.target.closest && ev.target.closest('input[type=file][data-file="img"]');
    if (!el) return;
    const file = el.files && el.files[0]; el.value = '';
    if (!file) return;
    const key = el.dataset.key, size = Number(el.dataset.size) || 600;
    const prev = document.getElementById('imgprev-' + key);
    if (prev) prev.innerHTML = '<span class="spinner dark"></span>';
    Adm.fileToDataUrl(file, size).then(function (url) {
      imgDraft[key] = url;
      const p = document.getElementById('imgprev-' + key); if (p) p.innerHTML = '<img src="' + esc(url) + '" alt="">';
      S.sound.pop();
      S.toast('Görsel hazır (' + Math.round(url.length / 1024) + ' KB) — kaydetmeyi unutmayın', 'success', 1900);
    }).catch(function (e) {
      const p = document.getElementById('imgprev-' + key); if (p) p.innerHTML = icon('camera', 24);
      S.toast(e.message || 'Görsel yüklenemedi', 'error');
    });
  });
  actions['img-clear'] = function (el) {
    const key = el.dataset.key; imgDraft[key] = null;
    const p = document.getElementById('imgprev-' + key); if (p) p.innerHTML = icon('camera', 24);
  };

  /* ================================================================== */
  /* İŞLETMELER                                                          */
  /* ================================================================== */
  Views.merchants = {
    render() {
      const st = Adm.state, f = Adm.f.merchants;
      const list = st.merchants.filter((m) => f.status === 'all' || m.status === f.status || (f.status === 'closed' && m.status === 'active' && !Adm.isOpenNow(m)));
      const cnt = (s) => st.merchants.filter((m) => s === 'all' ? true : s === 'closed' ? (m.status === 'active' && !Adm.isOpenNow(m)) : m.status === s).length;
      const canManage = Adm.can('manage');
      const tabs = [['all', 'Tümü'], ['active', 'Aktif'], ['closed', 'Şu an kapalı'], ['pending', 'Onay bekleyen'], ['suspended', 'Askıda']];

      const cards = list.length ? '<div class="mer-grid">' + list.map((m) => {
        const g = m.gradient || ['#F97316', '#DC2626'];
        const open = Adm.isOpenNow(m);
        const coverStyle = m.cover ? "background-image:url('" + m.cover + "')" : 'background:linear-gradient(135deg,' + g[0] + ',' + g[1] + ')';
        return '<div class="mer-card">' +
          '<div class="mer-cover' + (m.cover ? ' has-img' : '') + '" style="' + coverStyle + '"><div class="pat">' + (m.emoji + ' ').repeat(9) + '</div><div class="mer-emoji' + (m.logo ? ' has-img' : '') + '">' + (m.logo ? '<img src="' + esc(m.logo) + '" alt="' + esc(m.name) + '">' : m.emoji) + '</div></div>' +
          '<div class="mer-body">' +
            '<div class="row between gap-8"><div class="mer-name grow ellipsis">' + esc(m.name) + '</div>' + Adm.stChip(m.status === 'active' ? (open ? 'online' : 'offline') : m.status) + '</div>' +
            '<div class="mer-meta"><span>' + icon('star', 13) + ' <b style="color:var(--ink)">' + m.rating + '</b> (' + m.ratingCount + ')</span><span>' + esc(m.cuisine) + '</span><span>' + icon('percent', 13) + ' Komisyon %' + m.commissionRate + '</span></div>' +
            '<div class="mer-meta"><span>' + icon('clock', 13) + ' ' + m.prepTime + ' dk hazırlık</span><span>' + icon('cart', 13) + ' Min. ' + money(m.minOrder) + '</span><span>' + (m.hours ? m.hours.open + '–' + m.hours.close : '') + '</span></div>' +
            '<div class="row wrap gap-6">' + (open ? '<span class="chip c-green"><span class="dot"></span>Açık</span>' : '<span class="chip c-gray"><span class="dot"></span>Kapalı</span>') +
              (m.featured ? '<span class="chip c-orange">' + icon('sparkles', 12) + 'Öne çıkan</span>' : '') +
              (m.todayMenu && m.todayMenu.length ? '<span class="chip c-amber">Günün menüsü: ' + esc(m.todayMenu.join(', ')) + '</span>' : '') +
              '<span class="chip c-gray">' + st.items.filter((i) => i.merchantId === m.id).length + ' ürün</span></div>' +
          '</div>' +
          '<div class="mer-foot">' +
            (m.status === 'pending' && canManage ? '<button class="btn green sm" data-act="mer-status" data-id="' + m.id + '" data-status="active">' + icon('check', 14) + 'Onayla</button><button class="btn danger-soft sm" data-act="mer-status" data-id="' + m.id + '" data-status="suspended">' + icon('x', 14) + 'Reddet</button>' : '') +
            '<button class="btn primary sm" data-act="mer-menu" data-id="' + m.id + '">' + icon('list', 14) + 'Menüyü Yönet</button>' +
            (canManage && m.status !== 'pending' ? '<button class="btn sm" data-act="mer-toggle-open" data-id="' + m.id + '">' + icon(open ? 'pause' : 'play', 14) + (open ? 'Kapat' : 'Aç') + '</button>' : '') +
            (canManage ? '<button class="btn sm" data-act="mer-edit" data-id="' + m.id + '">' + icon('edit', 14) + 'Düzenle</button>' : '') +
            (canManage && m.status === 'active' ? '<button class="btn ghost sm" data-act="mer-status" data-id="' + m.id + '" data-status="suspended" title="Askıya al">' + icon('pause', 14) + '</button>' : '') +
            (canManage && m.status === 'suspended' ? '<button class="btn green sm" data-act="mer-status" data-id="' + m.id + '" data-status="active">' + icon('play', 14) + 'Aktifleştir</button>' : '') +
          '</div>' +
        '</div>';
      }).join('') + '</div>' : Adm.empty('store', 'Bu filtrede işletme yok');

      return '<div class="page-head"><div><h2>' + list.length + ' işletme</h2><p>' + cnt('active') + ' aktif · ' + cnt('closed') + ' şu an kapalı · ' + cnt('pending') + ' başvuru onay bekliyor</p></div>' +
        '<div class="pills">' + tabs.map((t) => '<button type="button" class="pill' + (f.status === t[0] ? ' active' : '') + '" data-act="mer-filter" data-status="' + t[0] + '">' + t[1] + ' <span class="cnt">' + cnt(t[0]) + '</span></button>').join('') + '</div></div>' + cards;
    }
  };

  actions['mer-filter'] = (el) => { Adm.f.merchants.status = el.dataset.status; Adm.render(); };
  actions['mer-toggle-open'] = async (el) => {
    const m = Adm.merchant(el.dataset.id); const open = Adm.isOpenNow(m);
    const r = await Adm.post('/api/admin/merchants', { id: m.id, openOverride: open ? false : true }, m.name + (open ? ' geçici olarak kapatıldı' : ' açıldı'));
    if (!r) return; Adm.mutate(Adm.state.merchants, r.merchant); Adm._animKey = Adm.view; Adm.render();
  };
  actions['mer-status'] = async (el) => {
    const m = Adm.merchant(el.dataset.id); const status = el.dataset.status;
    const r = await Adm.post('/api/admin/merchants', { id: m.id, status: status, openOverride: status === 'active' ? null : false }, m.name + ' → ' + (status === 'active' ? 'aktif' : 'askıda'));
    if (!r) return; Adm.mutate(Adm.state.merchants, r.merchant); Adm.render();
  };
  actions['mer-edit'] = (el) => {
    const m = Adm.merchant(el.dataset.id);
    openImgDraft({ logo: undefined, cover: undefined });
    Adm.openModal({
      title: icon('edit', 18) + ' ' + esc(m.name), wide: true,
      body: '<form data-form="mer-save" data-id="' + m.id + '" class="col gap-14">' +
        '<div class="img-grid2">' + imgFieldHtml('logo', 'Profil resmi (logo)', m.logo, 512, false, 'Kare görsel önerilir · 512 px’e küçültülür') + imgFieldHtml('cover', 'Kapak fotoğrafı', m.cover, 1200, true, 'Geniş görsel önerilir · 1200 px’e küçültülür') + '</div>' +
        '<div class="grid g2" style="gap:12px">' +
          '<div class="field"><label>Komisyon oranı (%)</label><input class="input" type="number" step="0.5" min="0" max="40" name="commissionRate" value="' + m.commissionRate + '" required></div>' +
          '<div class="field"><label>Minimum sipariş (€)</label><input class="input" type="number" step="0.5" min="0" name="minOrder" value="' + m.minOrder + '" required></div>' +
          '<div class="field"><label>Hazırlık süresi (dk)</label><input class="input" type="number" min="5" max="120" name="prepTime" value="' + m.prepTime + '" required></div>' +
          '<div class="field"><label>Telefon</label><input class="input" name="phone" value="' + esc(m.phone || '') + '"></div>' +
          '<div class="field"><label>Açılış saati</label><input class="input" type="time" name="open" value="' + esc((m.hours || {}).open || '09:00') + '"></div>' +
          '<div class="field"><label>Kapanış saati</label><input class="input" type="time" name="close" value="' + esc((m.hours || {}).close || '22:00') + '"></div>' +
        '</div>' +
        '<div class="field"><label>Açıklama</label><textarea class="textarea" name="description" rows="2">' + esc(m.description || '') + '</textarea></div>' +
        '<div class="field"><label>Günün menüsü (virgülle ayırın)</label><input class="input" name="todayMenu" value="' + esc((m.todayMenu || []).join(', ')) + '"></div>' +
        '<div class="row wrap gap-18"><label class="sw"><input type="checkbox" name="featured"' + (m.featured ? ' checked' : '') + '><span class="sw-ui"></span><span class="sw-label">Öne çıkan işletme</span></label>' +
        '<span class="hint">' + icon('info', 13) + ' Fiyat ve menü değişiklikleri anında müşteri uygulamasına yansır.</span></div>' +
        '<div class="row" style="justify-content:flex-end"><button type="button" class="btn" data-act="close-modal">Vazgeç</button><button type="submit" class="btn primary">' + icon('check', 15) + 'Kaydet</button></div>' +
      '</form>'
    });
  };
  forms['mer-save'] = async function (d, form) {
    const body = { id: form.dataset.id, commissionRate: Number(d.commissionRate), minOrder: Number(d.minOrder), prepTime: Number(d.prepTime), phone: d.phone, description: d.description, todayMenu: (d.todayMenu || '').split(',').map((s) => s.trim()).filter(Boolean), hours: { open: d.open, close: d.close } };
    const cb = form.querySelector('[name=featured]'); if (cb) body.featured = cb.checked;
    if (imgDraft.logo !== undefined) body.logo = imgDraft.logo;
    if (imgDraft.cover !== undefined) body.cover = imgDraft.cover;
    const r = await Adm.post('/api/admin/merchants', body, 'İşletme güncellendi');
    if (!r) return;
    Adm.mutate(Adm.state.merchants, r.merchant); Adm.closeModal(true); Adm.render();
  };

  /* ---------- Menü yönetimi çekmecesi ---------- */
  Adm.menuDrawerHtml = function (m) {
    const items = Adm.state.items.filter((i) => i.merchantId === m.id);
    const cats = Array.from(new Set(items.map((i) => i.cat)));
    const canManage = Adm.can('manage');
    const groups = cats.map((c) => {
      const list = items.filter((i) => i.cat === c);
      return '<div class="menu-group"><h5>' + icon('list', 12) + esc(c) + ' <span class="chip c-gray">' + list.length + '</span></h5>' +
        list.map((it) => '<div class="mi-row' + (it.available ? '' : ' off') + '">' +
          '<span class="me' + (it.image ? ' has-img' : '') + '">' + (it.image ? '<img src="' + esc(it.image) + '" alt="">' : it.emoji) + '</span>' +
          '<div class="grow"><div class="mn">' + esc(it.name) + (it.popular ? ' <span class="chip c-orange">Popüler</span>' : '') + (!it.available ? ' <span class="chip c-red">Tükendi</span>' : '') + '</div><div class="md clamp2">' + esc(it.desc || '') + ((it.options || []).length ? ' · ' + (it.options || []).length + ' seçenek grubu' : '') + '</div></div>' +
          '<span class="mp">' + money(it.price) + '</span>' +
          '<label class="sw" title="Satışta / tükendi"><input type="checkbox" data-change="item-avail" data-id="' + it.id + '"' + (it.available ? ' checked' : '') + '><span class="sw-ui"></span></label>' +
          (canManage ? '<button type="button" class="btn ghost icon sm" data-act="item-edit" data-id="' + it.id + '" title="Düzenle">' + icon('edit', 15) + '</button>' +
            '<button type="button" class="btn ghost icon sm" data-act="item-del" data-id="' + it.id + '" title="Sil">' + icon('trash', 15) + '</button>' : '') +
        '</div>').join('') + '</div>';
    }).join('');
    return Adm.drawerHead(m.emoji + ' ' + esc(m.name), items.length + ' ürün · ' + cats.length + ' kategori · %' + m.commissionRate + ' komisyon') +
      '<div class="drawer-body">' +
        '<div class="row wrap between mb-12"><span class="hint">' + icon('info', 13) + ' Anahtar kapalıysa ürün müşteriye "tükendi" görünür.</span>' +
        (canManage ? '<button type="button" class="btn primary sm" data-act="item-new" data-merchant="' + m.id + '">' + icon('plus', 15) + 'Ürün Ekle</button>' : '') + '</div>' +
        (groups || Adm.empty('package', 'Bu işletmenin menüsü henüz boş', 'İlk ürünü ekleyin.')) +
      '</div>';
  };
  actions['mer-menu'] = (el) => { const m = Adm.merchant(el.dataset.id); Adm.openDrawer(Adm.menuDrawerHtml(m), { type: 'menu', id: m.id, wide: true }); };
  changes['item-avail'] = async (el) => {
    const r = await Adm.post('/api/admin/items/' + el.dataset.id, { available: el.checked }, el.checked ? 'Ürün satışa açıldı' : 'Ürün tükendi olarak işaretlendi');
    if (!r) { el.checked = !el.checked; return; }
    Adm.mutate(Adm.state.items, r.item);
    if (Adm.ui.drawer && Adm.ui.drawer.type === 'menu') Adm.refreshDrawer();
    Adm.scheduleRender();
  };

  /* ---------- Ürün ekle / düzenle ---------- */
  Adm.itemModal = function (merchantId, item) {
    const st = Adm.state;
    const cats = Array.from(new Set(st.items.filter((i) => i.merchantId === merchantId).map((i) => i.cat)));
    const isEdit = !!item;
    const mOpts = st.merchants.filter((m) => m.status !== 'pending').map((m) => '<option value="' + m.id + '"' + (merchantId === m.id ? ' selected' : '') + '>' + m.emoji + ' ' + esc(m.name) + '</option>').join('');
    openImgDraft({ item: undefined });
    Adm.openModal({
      title: icon(isEdit ? 'edit' : 'plus', 18) + (isEdit ? ' Ürünü Düzenle' : ' Yeni Ürün'),
      body: '<form data-form="item-save" data-id="' + (isEdit ? item.id : '') + '" class="col gap-12">' +
        imgFieldHtml('item', 'Ürün fotoğrafı', isEdit ? item.image : null, 640, false, 'JPG / PNG / WebP · kare görsel önerilir, 640 px’e küçültülür. Fotoğraf yoksa emoji kullanılır.') +
        (!isEdit ? '<div class="field"><label>İşletme</label><select class="select" name="merchantId" required>' + mOpts + '</select></div>' : '') +
        '<div class="grid g2" style="gap:12px">' +
          '<div class="field" style="grid-column:1/-1"><label>Ürün adı</label><input class="input" name="name" value="' + esc(isEdit ? item.name : '') + '" required maxlength="80" placeholder="Örn. Tavuk Şiş"></div>' +
          '<div class="field"><label>Kategori</label><input class="input" name="cat" list="catlist" value="' + esc(isEdit ? item.cat : (cats[0] || '')) + '" required placeholder="Örn. Kebaplar"><datalist id="catlist">' + cats.map((c) => '<option value="' + esc(c) + '">').join('') + '</datalist></div>' +
          '<div class="field"><label>Fiyat (€)</label><input class="input" name="price" type="number" step="0.01" min="0.1" value="' + (isEdit ? item.price : '') + '" required placeholder="0,00"></div>' +
          '<div class="field"><label>Emoji / ikon</label><input class="input" name="emoji" value="' + esc(isEdit ? item.emoji : '🍽️') + '" maxlength="4"></div>' +
          '<div class="field"><label>Durum</label><div class="row" style="height:40px"><label class="sw green"><input type="checkbox" name="available"' + (!isEdit || item.available ? ' checked' : '') + '><span class="sw-ui"></span><span class="sw-label">Satışta</span></label>' +
            '<label class="sw"><input type="checkbox" name="popular"' + (isEdit && item.popular ? ' checked' : '') + '><span class="sw-ui"></span><span class="sw-label">Popüler</span></label></div></div>' +
        '</div>' +
        '<div class="field"><label>Açıklama</label><textarea class="textarea" name="desc" rows="2" placeholder="Malzemeler, porsiyon bilgisi…">' + esc(isEdit ? (item.desc || '') : '') + '</textarea></div>' +
        '<div class="row" style="justify-content:flex-end"><button type="button" class="btn" data-act="close-modal">Vazgeç</button><button type="submit" class="btn primary">' + icon('check', 15) + (isEdit ? 'Kaydet' : 'Ürünü Ekle') + '</button></div>' +
      '</form>'
    });
  };
  actions['item-new'] = (el) => Adm.itemModal(el.dataset.merchant || '', null);
  actions['item-edit'] = (el) => { const it = Adm.itemById(el.dataset.id); if (it) Adm.itemModal(it.merchantId, it); };
  actions['item-del'] = (el) => {
    const it = Adm.itemById(el.dataset.id); if (!it) return;
    Adm.confirm('Ürünü Sil', '<b>' + esc(it.name) + '</b> menüden kalıcı olarak silinecek. Emin misiniz?', 'Sil', 'danger', async () => {
      const res = await fetch('/api/admin/items/' + it.id, { method: 'DELETE', headers: { Authorization: 'Bearer ' + Adm.token } });
      const r = { ok: res.ok, status: res.status, data: await res.json().catch(() => ({})) };
      if (!r.ok) { S.toast(Adm.errMsg(r), 'error'); return; }
      Adm.state.items = Adm.state.items.filter((x) => x.id !== it.id);
      S.toast(it.name + ' silindi', 'success');
      if (Adm.ui.drawer && Adm.ui.drawer.type === 'menu') Adm.refreshDrawer();
      Adm.render();
    });
  };
  forms['item-save'] = async function (d, form) {
    const body = { name: d.name, cat: d.cat.trim(), desc: d.desc, price: Number(d.price), emoji: d.emoji || '🍽️' };
    const av = form.querySelector('[name=available]'); if (av) body.available = av.checked;
    const pop = form.querySelector('[name=popular]'); if (pop) body.popular = pop.checked;
    if (imgDraft.item !== undefined) body.image = imgDraft.item;
    let r;
    if (form.dataset.id) r = await Adm.post('/api/admin/items/' + form.dataset.id, body, 'Ürün güncellendi');
    else { body.merchantId = d.merchantId || (Adm.ui.drawer && Adm.ui.drawer.id) || ''; r = await Adm.post('/api/admin/items', body, 'Ürün eklendi'); }
    if (!r) return;
    Adm.mutate(Adm.state.items, r.item);
    Adm.closeModal(true);
    if (Adm.ui.drawer && Adm.ui.drawer.type === 'menu') Adm.refreshDrawer();
    Adm._animKey = Adm.view; Adm.render();
  };

  /* ================================================================== */
  /* MENÜLER VE ÜRÜNLER                                                  */
  /* ================================================================== */
  Views.items = {
    render() {
      const st = Adm.state, f = Adm.f.items;
      let list = st.items.slice();
      if (f.merchantId) list = list.filter((i) => i.merchantId === f.merchantId);
      if (f.cat) list = list.filter((i) => i.cat === f.cat);
      if (f.onlyOff) list = list.filter((i) => !i.available);
      if (f.q) { const q = f.q.toLocaleLowerCase('tr'); list = list.filter((i) => (i.name + ' ' + i.cat + ' ' + (i.desc || '')).toLocaleLowerCase('tr').includes(q)); }
      list.sort((a, b) => a.merchantId.localeCompare(b.merchantId) || a.cat.localeCompare(b.cat, 'tr') || a.name.localeCompare(b.name, 'tr'));
      const canManage = Adm.can('manage');
      const cats = Array.from(new Set(st.items.filter((i) => !f.merchantId || i.merchantId === f.merchantId).map((i) => i.cat))).sort();
      const soldOut = st.items.filter((i) => !i.available).length;
      const allCats = new Set(st.items.map((i) => i.cat)).size;

      const table = '<div class="tbl-wrap" style="max-height:calc(100vh - 260px)"><table class="tbl"><thead><tr><th>Ürün</th><th>İşletme</th><th>Kategori</th><th class="num">Fiyat</th><th>Satışta</th><th>Popüler</th><th class="right">İşlem</th></tr></thead><tbody>' +
        (list.length ? list.map((it) => {
          const m = Adm.merchant(it.merchantId);
          return '<tr' + (it.available ? '' : ' style="opacity:.62"') + '><td><div class="row gap-8">' + (it.image ? '<img class="it-thumb" src="' + esc(it.image) + '" alt="">' : '<span class="it-emoji">' + it.emoji + '</span>') + '<div><div class="semibold">' + esc(it.name) + (it.available ? '' : ' <span class="chip c-red">Tükendi</span>') + '</div><div class="sub clamp2" style="max-width:340px">' + esc(it.desc || '') + '</div></div></div></td>' +
            '<td>' + m.emoji + ' ' + esc(m.name) + '</td><td><span class="chip c-gray">' + esc(it.cat) + '</span></td>' +
            '<td class="num bold">' + money(it.price) + '</td>' +
            '<td>' + (canManage ? '<label class="sw green"><input type="checkbox" data-change="item-avail" data-id="' + it.id + '"' + (it.available ? ' checked' : '') + '><span class="sw-ui"></span></label>' : (it.available ? 'Evet' : 'Hayır')) + '</td>' +
            '<td>' + (it.popular ? '<span class="chip c-orange">' + icon('flame', 12) + 'Popüler</span>' : '<span class="muted">—</span>') + '</td>' +
            '<td class="right nowrap">' + (canManage ? '<button class="btn ghost icon sm" data-act="item-edit" data-id="' + it.id + '" title="Düzenle">' + icon('edit', 15) + '</button><button class="btn ghost icon sm" data-act="item-del" data-id="' + it.id + '" title="Sil">' + icon('trash', 15) + '</button>' : '') + '</td></tr>';
        }).join('') : '<tr><td colspan="7">' + Adm.empty('package', 'Ürün bulunamadı', 'Filtreleri değiştirin veya yeni ürün ekleyin.') + '</td></tr>') + '</tbody></table></div>';

      return '<div class="page-head"><div><h2>' + list.length + ' ürün</h2><p>Toplam ' + st.items.length + ' ürün · ' + soldOut + ' tükendi · ' + allCats + ' kategori · ' + st.merchants.filter((m) => m.status === 'active').length + ' aktif işletme</p></div>' +
        (canManage ? '<button class="btn primary" data-act="item-new">' + icon('plus', 16) + 'Yeni Ürün</button>' : '') + '</div>' +
        '<div class="card pad mb-12 row wrap gap-8" style="align-items:flex-end">' +
          '<div class="search-box grow" style="min-width:220px;flex:1 1 240px">' + icon('search', 16) + '<input class="input" data-change="items-filter" data-key="q" value="' + esc(f.q) + '" placeholder="Ürün adı, kategori, açıklama ara…"></div>' +
          '<select class="select" style="width:auto" data-change="items-filter" data-key="merchantId"><option value="">Tüm işletmeler</option>' + st.merchants.map((m) => '<option value="' + m.id + '"' + (f.merchantId === m.id ? ' selected' : '') + '>' + m.emoji + ' ' + esc(m.name) + '</option>').join('') + '</select>' +
          '<select class="select" style="width:auto" data-change="items-filter" data-key="cat"><option value="">Tüm kategoriler</option>' + cats.map((c) => '<option' + (f.cat === c ? ' selected' : '') + '>' + esc(c) + '</option>').join('') + '</select>' +
          '<label class="sw"><input type="checkbox" data-change="items-filter-cb" data-key="onlyOff"' + (f.onlyOff ? ' checked' : '') + '><span class="sw-ui"></span><span class="sw-label">Sadece tükenenler</span></label>' +
        '</div>' + table;
    }
  };
  changes['items-filter'] = (el) => { Adm.f.items[el.dataset.key] = el.value; Adm.render(); };
  changes['items-filter-cb'] = (el) => { Adm.f.items[el.dataset.key] = el.checked; Adm.render(); };

  /* ================================================================== */
  /* KURYELER                                                            */
  /* ================================================================== */
  Views.couriers = {
    render() {
      const st = Adm.state;
      const canManage = Adm.can('couriers') || Adm.can('manage');
      const cs = st.couriers.slice().sort((a, b) => (a.status === 'offline') - (b.status === 'offline'));
      const onDuty = cs.filter((c) => c.status !== 'offline');
      const totalCash = cs.reduce((s, c) => s + (c.cashBalance || 0), 0);
      const totalEarn = cs.reduce((s, c) => s + (c.earningsToday || 0), 0);

      const cards = cs.map((c) => {
        const col = 'hsl(' + c.hue + ' 62% 46%)';
        const activeOrders = st.orders.filter((o) => o.courierId === c.id && ['ready', 'onway'].includes(o.status)).length;
        return '<div class="cour-card">' +
          '<div class="row top"><span class="c-ava" style="background:' + col + '">' + esc(Adm.initials(c.name)) + '</span><div class="grow">' +
            '<div class="row wrap gap-8"><b style="font-size:15.5px">' + esc(c.name) + '</b>' + Adm.stChip(c.status) + (c.shift ? '<span class="chip c-green">Vardiyada</span>' : '<span class="chip c-gray">Vardiya dışı</span>') + '</div>' +
            '<div class="small muted">' + esc(c.vehicle || '—') + ' · ' + esc(c.contract || '—') + ' · ' + esc(c.phone || '') + '</div>' +
            '<div class="small muted">' + (c.zoneIds || []).map((z) => esc((Adm.zone(z) || {}).name ? Adm.zone(z).name.tr : z)).join(', ') + '</div>' +
          '</div></div>' +
          '<div class="c-stats">' +
            '<div class="c-stat"><div class="k">Puan</div><div class="v">' + icon('star', 12) + ' ' + c.rating + '</div></div>' +
            '<div class="c-stat"><div class="k">Teslimat</div><div class="v">' + (c.deliveries || 0) + '</div></div>' +
            '<div class="c-stat"><div class="k">Bugün kazanç</div><div class="v">' + money(c.earningsToday || 0) + '</div></div>' +
            '<div class="c-stat"><div class="k">Üzerindeki nakit</div><div class="v" style="color:' + ((c.cashBalance || 0) > 0 ? 'var(--red)' : 'inherit') + '">' + money(c.cashBalance || 0) + '</div></div>' +
          '</div>' +
          '<div class="row between small muted"><span>' + icon('navigation', 12) + ' Konum: ' + Number(c.x).toFixed(0) + ', ' + Number(c.y).toFixed(0) + ' · zamanında %' + (c.onTimeRate || 0) + '</span>' + (activeOrders ? '<span class="chip c-teal">' + activeOrders + ' aktif görev</span>' : '') + '</div>' +
          '<div class="mini-map"><i data-cid="' + c.id + '" style="left:' + c.x + '%;top:' + c.y + '%;background:' + col + ';--c:' + col + '"></i></div>' +
          '<div class="row wrap gap-6">' +
            (canManage ? '<button type="button" class="btn sm ' + (c.shift ? '' : 'primary') + '" data-act="cour-shift" data-id="' + c.id + '">' + icon(c.shift ? 'pause' : 'play', 14) + (c.shift ? 'Vardiyayı Bitir' : 'Vardiya Başlat') + '</button>' +
              '<select class="select sm" style="width:auto" data-change="cour-status" data-id="' + c.id + '" title="Durum">' + ['online', 'busy', 'offline'].map((s) => '<option value="' + s + '"' + (c.status === s ? ' selected' : '') + '>' + Adm.STATUS[s].t + '</option>').join('') + '</select>' +
              '<button type="button" class="btn sm" data-act="cour-edit" data-id="' + c.id + '">' + icon('edit', 14) + 'Düzenle</button>' : '') +
          '</div>' +
        '</div>';
      }).join('');

      const cashRows = cs.map((c) => '<tr><td class="semibold">' + esc(c.name) + '</td><td class="sub">' + esc(c.vehicle) + '</td><td>' + Adm.stChip(c.status) + '</td><td class="num">' + money(c.earningsToday || 0) + '</td><td class="num bold" style="color:' + ((c.cashBalance || 0) > 0 ? 'var(--red)' : 'var(--muted)') + '">' + money(c.cashBalance || 0) + '</td>' +
        '<td class="right">' + (canManage && (c.cashBalance || 0) > 0 ? '<button class="btn green sm" data-act="cour-cash" data-id="' + c.id + '">' + icon('check', 14) + 'Nakit Teslim Alındı</button>' : '<span class="muted small">—</span>') + '</td></tr>').join('');

      return '<div class="page-head"><div><h2>' + cs.length + ' kurye</h2><p>' + onDuty.length + ' sahada · bugünkü kazanç ' + money(totalEarn) + ' · üzerlerindeki nakit ' + money(totalCash) + '</p></div>' +
        (canManage ? '<button class="btn primary" data-act="cour-new">' + icon('userPlus', 16) + 'Kurye Ekle</button>' : '') + '</div>' +
        '<div class="courier-grid">' + cards + '</div>' +
        '<div class="card mt-20"><div class="card-head"><div><div class="card-title">' + icon('banknote', 17) + 'Nakit mutabakatı</div><div class="card-sub">Kuryelerin üzerindeki kapıda nakit tahsilatları. Teslim alındığında bakiye sıfırlanır ve denetim kaydına yazılır.</div></div><span class="chip ' + (totalCash > 0 ? 'c-red' : 'c-green') + ' big">Toplam ' + money(totalCash) + '</span></div>' +
        '<div class="card-body"><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Kurye</th><th>Araç</th><th>Durum</th><th class="num">Bugünkü kazanç</th><th class="num">Üzerindeki nakit</th><th class="right">İşlem</th></tr></thead><tbody>' + cashRows + '</tbody></table></div></div></div>';
    }
  };

  actions['cour-shift'] = async (el) => {
    const c = Adm.courier(el.dataset.id); if (!c) return;
    const on = !c.shift;
    const r = await Adm.post('/api/admin/couriers/' + c.id, { shift: on, status: on ? 'online' : 'offline' }, c.name + (on ? ' vardiyayı başlattı' : ' vardiyayı bitirdi'));
    if (!r) return; Adm.mutate(Adm.state.couriers, r.courier); Adm.render();
  };
  changes['cour-status'] = async (el) => {
    const r = await Adm.post('/api/admin/couriers/' + el.dataset.id, { status: el.value });
    if (!r) { Adm.render(); return; }
    Adm.mutate(Adm.state.couriers, r.courier); Adm.render();
  };
  actions['cour-cash'] = (el) => {
    const c = Adm.courier(el.dataset.id); if (!c) return;
    Adm.confirm('Nakit Teslim Alındı', '<b>' + esc(c.name) + '</b> üzerindeki <b>' + money(c.cashBalance) + '</b> nakit teslim alınıyor. Bakiye sıfırlanacak.', 'Teslim Alındı', 'green', async () => {
      const r = await Adm.post('/api/courier/cash/settle', { courierId: c.id });
      if (!r) return;
      Adm.mutate(Adm.state.couriers, r.courier);
      Adm.state.cashLog = [r.entry].concat(Adm.state.cashLog || []);
      S.sound.cash(); S.toast(c.name + ': ' + money(r.entry.amount) + ' nakit teslim alındı', 'success');
      Adm.render();
    });
  };

  function courierModal(c) {
    const st = Adm.state; const isEdit = !!c;
    Adm.openModal({
      title: icon(isEdit ? 'edit' : 'userPlus', 18) + (isEdit ? ' Kuryeyi Düzenle' : ' Yeni Kurye'),
      body: '<form data-form="cour-save" data-id="' + (isEdit ? c.id : '') + '" class="col gap-12">' +
        '<div class="grid g2" style="gap:12px">' +
          '<div class="field"><label>Ad Soyad</label><input class="input" name="name" value="' + esc(isEdit ? c.name : '') + '" required placeholder="Örn. Ahmet Yılmaz"></div>' +
          '<div class="field"><label>Telefon</label><input class="input" name="phone" value="' + esc(isEdit ? c.phone : '+35988') + '" required></div>' +
          '<div class="field"><label>Araç</label><select class="select" name="vehicle">' + ['Motosiklet', 'Otomobil', 'Bisiklet', 'Yaya'].map((v) => '<option' + (isEdit && c.vehicle === v ? ' selected' : '') + '>' + v + '</option>').join('') + '</select></div>' +
          '<div class="field"><label>Sözleşme</label><select class="select" name="contract">' + ['Tam zamanlı', 'Yarı zamanlı', 'Serbest çalışan'].map((v) => '<option' + (isEdit && c.contract === v ? ' selected' : '') + '>' + v + '</option>').join('') + '</select></div>' +
        '</div>' +
        '<div class="field"><label>Çalışabileceği bölgeler</label><div class="row wrap gap-14">' + st.zones.map((z) => '<label class="sw"><input type="checkbox" name="zone_' + z.id + '"' + (!isEdit || (c.zoneIds || []).indexOf(z.id) >= 0 ? ' checked' : '') + '><span class="sw-ui"></span><span class="sw-label">' + esc(z.name.tr) + '</span></label>').join('') + '</div></div>' +
        (isEdit ? '<div class="field"><label>Not</label><input class="input" name="note" value="' + esc(c.note || '') + '" placeholder="Belge, izin vb. notlar"></div><label class="sw green"><input type="checkbox" name="docsOk"' + (c.docsOk ? ' checked' : '') + '><span class="sw-ui"></span><span class="sw-label">Belgeleri tam</span></label>' +
          '<div class="hint">' + icon('info', 13) + ' Yeni kurye girişi: telefon + şifre <b>sofra123</b> (kurye uygulaması)</div>' : '') +
        '<div class="row" style="justify-content:flex-end"><button type="button" class="btn" data-act="close-modal">Vazgeç</button><button type="submit" class="btn primary">' + icon('check', 15) + (isEdit ? 'Kaydet' : 'Kuryeyi Ekle') + '</button></div>' +
      '</form>'
    });
  }
  actions['cour-new'] = () => courierModal(null);
  actions['cour-edit'] = (el) => { const c = Adm.courier(el.dataset.id); if (c) courierModal(c); };
  forms['cour-save'] = async function (d, form) {
    const zoneIds = Adm.state.zones.filter((z) => form.querySelector('[name=zone_' + z.id + ']') && form.querySelector('[name=zone_' + z.id + ']').checked).map((z) => z.id);
    const body = { name: d.name, phone: d.phone, vehicle: d.vehicle, contract: d.contract, zoneIds: zoneIds };
    let r;
    if (form.dataset.id) {
      body.note = d.note || '';
      const docs = form.querySelector('[name=docsOk]'); if (docs) body.docsOk = docs.checked;
      r = await Adm.post('/api/admin/couriers/' + form.dataset.id, body, 'Kurye güncellendi');
    } else r = await Adm.post('/api/admin/couriers', body, 'Kurye eklendi — giriş şifresi: sofra123');
    if (!r) return;
    Adm.mutate(Adm.state.couriers, r.courier); Adm.closeModal(true); Adm.render();
  };
})();
