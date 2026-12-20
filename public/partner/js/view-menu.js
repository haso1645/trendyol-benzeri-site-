/* SOFRA İşletme Paneli - Menü Yönetimi görünümü */
(function () {
  'use strict';
  const S = window.Sofra;
  const { icon, money, esc, toast } = S;
  const P = window.P;

  const state = { cat: 'all', q: '' };
  let rootEl = null;

  const EMOJIS = ['🍽️', '🍕', '🍔', '🍟', '🌯', '🥙', '🍢', '🍗', '🥩', '🍲', '🍛', '🍜', '🥗', '🍝', '🍚', '🥖', '🍞', '🥐', '🥨', '🥯', '🍰', '🍮', '🍩', '🍪', '🍫', '🍦', '🍯', '☕', '🥤', '🧃', '🥛', '🍅', '🥬', '🍎', '🍓', '🍌', '🥚', '🧀', '🛒', '💊', '🧴', '🩹', '🐟', '🥔', '🧅', '🌶️', '🥒', '🍋'];
  const GRADS = [['#F97316', '#DC2626'], ['#2B6B4F', '#0F766E'], ['#EF4444', '#991B1B'], ['#F59E0B', '#B45309'], ['#D97706', '#92400E'], ['#0EA5E9', '#0369A1'], ['#65A30D', '#3F6212'], ['#10B981', '#047857'], ['#EC4899', '#9D174D'], ['#7C5CFC', '#4C1D95'], ['#14B8A6', '#0F766E'], ['#F43F5E', '#881337']];

  const items = () => P.state.items || [];
  const cats = () => Array.from(new Set(items().map(i => i.cat))).filter(Boolean);
  const gradOf = (cat) => GRADS[Math.max(0, cats().indexOf(cat)) % GRADS.length];
  const tl = (s) => String(s || '').toLocaleLowerCase('tr');

  function filtered() {
    const q = tl(state.q).trim();
    return items().filter(i => (state.cat === 'all' || i.cat === state.cat) && (!q || tl(i.name).includes(q) || tl(i.desc).includes(q) || tl(i.cat).includes(q)));
  }

  /* ---------------- Parçalar ---------------- */
  function cardHtml(it) {
    const g = gradOf(it.cat);
    const avail = it.available !== false;
    const badges = [];
    if (it.popular) badges.push('<span class="pbadge amber">' + icon('flame', 11) + 'Popüler</span>');
    if (!avail) badges.push('<span class="pbadge red">' + icon('x', 11) + 'Tükendi</span>');
    if (it.image) badges.push('<span class="pbadge blue">' + icon('eye', 11) + 'Görselli</span>');
    return '<article class="pcard' + (avail ? '' : ' off') + '" data-id="' + it.id + '">' +
      '<div class="pcard-thumb" style="background:linear-gradient(135deg,' + g[0] + ',' + g[1] + ')">' +
        (it.image ? '<img src="' + esc(it.image) + '" alt="' + esc(it.name) + '" loading="lazy">' : '<span class="pcard-emoji">' + esc(it.emoji || '🍽️') + '</span>') +
        '<div class="pcard-badges">' + badges.join('') + '</div>' +
      '</div>' +
      '<div class="pcard-body">' +
        '<div class="pcard-top"><div class="pcard-name">' + esc(it.name) + '</div><b class="pcard-price">' + money(it.price) + '</b></div>' +
        '<div class="pcard-desc clamp2">' + (it.desc ? esc(it.desc) : '<i>Henüz açıklama eklenmemiş</i>') + '</div>' +
        '<div class="pcard-meta"><span class="chip gray">' + icon('tag', 11) + esc(it.cat) + '</span>' + ((it.options || []).length ? '<span class="chip violet">' + (it.options || []).length + ' seçenek grubu</span>' : '') + '</div>' +
        '<div class="pcard-ctrl">' +
          '<label class="switch" title="Satışta / Tükendi"><input type="checkbox" data-mact="avail"' + (avail ? ' checked' : '') + '><span class="slider"></span></label>' +
          '<span class="avail-txt ' + (avail ? 'on' : 'off') + '">' + (avail ? 'Satışta' : (it.soldOutUntil ? 'Yarına kadar tükendi' : 'Bugün tükendi')) + '</span>' +
          '<span class="grow"></span>' +
          '<button type="button" class="btn sm" data-mact="edit">' + icon('edit', 14) + 'Düzenle</button>' +
          '<button type="button" class="btn icon sm danger-ghost" data-mact="del" title="Ürünü sil" aria-label="Sil">' + icon('trash', 15) + '</button>' +
        '</div>' +
      '</div>' +
    '</article>';
  }

  function renderCats() {
    const box = rootEl && rootEl.querySelector('#menuCats'); if (!box) return;
    const all = items().length;
    const counts = {};
    items().forEach(i => { counts[i.cat] = (counts[i.cat] || 0) + 1; });
    box.innerHTML = '<button type="button" class="pill' + (state.cat === 'all' ? ' active' : '') + '" data-mcat="all">Tümü<span class="cnt">' + all + '</span></button>' +
      cats().map(c => '<button type="button" class="pill' + (state.cat === c ? ' active' : '') + '" data-mcat="' + esc(c) + '">' + esc(c) + '<span class="cnt">' + (counts[c] || 0) + '</span></button>').join('');
  }

  function renderStats() {
    const box = rootEl && rootEl.querySelector('#menuStats'); if (!box) return;
    const its = items();
    const out = its.filter(i => i.available === false).length;
    const withImg = its.filter(i => i.image).length;
    box.innerHTML =
      '<div class="mstat"><span class="mstat-ic brand">' + icon('store', 18) + '</span><div><b>' + its.length + '</b><small>Toplam ürün</small></div></div>' +
      '<div class="mstat"><span class="mstat-ic green">' + icon('checkCircle', 18) + '</span><div><b>' + (its.length - out) + '</b><small>Satışta</small></div></div>' +
      '<div class="mstat"><span class="mstat-ic red">' + icon('x', 18) + '</span><div><b>' + out + '</b><small>Tükendi</small></div></div>' +
      '<div class="mstat"><span class="mstat-ic violet">' + icon('tag', 18) + '</span><div><b>' + cats().length + '</b><small>Kategori</small></div></div>' +
      '<div class="mstat"><span class="mstat-ic blue">' + icon('eye', 18) + '</span><div><b>' + withImg + '</b><small>Görselli ürün</small></div></div>';
  }

  function renderList() {
    const box = rootEl && rootEl.querySelector('#menuList'); if (!box) return;
    const list = filtered();
    if (!list.length) {
      box.innerHTML = '<div class="card pad"><div class="empty big"><div class="empty-ic">' + icon('store', 34) + '</div><strong>' + (items().length ? 'Aramanıza uygun ürün bulunamadı' : 'Menünüzde henüz ürün yok') + '</strong><span>' + (items().length ? 'Farklı bir kategori veya arama deneyin.' : '“Yeni Ürün” ile ilk ürününüzü ekleyin; fotoğraf yükleyerek müşterilerin dikkatini çekin.') + '</span>' + (items().length ? '' : '<button type="button" class="btn primary" data-mact="add">' + icon('plus', 17) + 'Yeni Ürün Ekle</button>') + '</div></div>';
      return;
    }
    const groups = [];
    const orderCats = state.cat === 'all' ? cats() : [state.cat];
    orderCats.forEach(c => { const arr = list.filter(i => i.cat === c); if (arr.length) groups.push([c, arr]); });
    box.innerHTML = groups.map(([c, arr]) =>
      '<section class="menu-group">' +
        '<div class="sec-title">' + icon('tag', 17) + ' ' + esc(c) + ' <span class="cnt">' + arr.length + '</span></div>' +
        '<div class="pgrid">' + arr.map(cardHtml).join('') + '</div>' +
      '</section>').join('');
  }

  /* ---------------- Tükendi modalı ---------------- */
  function tomorrowAt10() { const d = new Date(); d.setDate(d.getDate() + 1); d.setHours(10, 0, 0, 0); return d.toISOString(); }

  function openSoldOut(it) {
    P.openModal({
      title: 'Ürünü tükendi yap', sub: esc(it.name), icon: icon('x', 20),
      body: '<div class="hint mb-12">Ürün müşterilere “Tükendi” olarak görünür ve sipariş edilemez. İstediğiniz zaman tekrar satışa açabilirsiniz.</div>' +
        '<div class="choice-list">' +
          '<button type="button" class="choice-btn" data-sold="today"><span class="choice-ic amber">' + icon('clock', 19) + '</span><span><b>Bugün tükendi</b><small>Ellerinizle tekrar açana kadar kapalı kalır.</small></span></button>' +
          '<button type="button" class="choice-btn" data-sold="tomorrow"><span class="choice-ic blue">' + icon('sun', 19) + '</span><span><b>Yarına kadar tükendi</b><small>Yarın 10:00’da otomatik olarak tekrar satışa açılır.</small></span></button>' +
        '</div>',
      foot: '<button type="button" class="btn" data-p="modal-close">Vazgeç</button>',
      onMount: (el) => {
        el.querySelectorAll('[data-sold]').forEach(b => b.addEventListener('click', async () => {
          const mode = b.getAttribute('data-sold');
          S.setBusy(b, true, 'Kaydediliyor…');
          try {
            const res = await P.post('/api/partner/items/' + it.id, { available: false, soldOutUntil: mode === 'tomorrow' ? tomorrowAt10() : null });
            upsertItem(res.item); P.closeModal();
            toast(res.item.name + ' tükendi olarak işaretlendi' + (mode === 'tomorrow' ? ' (yarın 10:00’a kadar)' : ''), 'success');
            P.scheduleRender();
          } catch (er) { S.setBusy(b, false); toast(er.message, 'error'); }
        }));
      }
    });
  }

  function upsertItem(item) {
    const arr = P.state.items; const i = arr.findIndex(x => x.id === item.id);
    if (i >= 0) arr[i] = item; else arr.push(item);
  }

  async function toggleAvail(cb, card) {
    const id = card.getAttribute('data-id'); const it = items().find(x => x.id === id); if (!it) return;
    if (!cb.checked) { cb.checked = true; openSoldOut(it); return; }
    cb.disabled = true;
    try {
      const res = await P.post('/api/partner/items/' + id, { available: true, soldOutUntil: null });
      upsertItem(res.item); toast(res.item.name + ' tekrar satışta', 'success'); P.scheduleRender();
    } catch (e) { cb.disabled = false; cb.checked = false; toast(e.message, 'error'); }
  }

  function delItem(it) {
    P.confirmModal({
      title: 'Ürünü sil', danger: true, okLabel: 'Ürünü Sil',
      text: '<b>' + esc(it.name) + '</b> menünüzden kalıcı olarak kaldırılacak. Devam etmek istiyor musunuz?',
      onOk: async () => {
        await P.api('/api/partner/items/' + it.id, { method: 'DELETE' });
        P.state.items = P.state.items.filter(x => x.id !== it.id);
        toast(it.name + ' menüden kaldırıldı', 'success');
        P.scheduleRender();
      }
    });
  }

  /* ---------------- Ürün ekle / düzenle ---------------- */
  function openItemModal(item) {
    const isEdit = !!item;
    const catList = cats();
    const draft = {
      cat: item ? item.cat : (state.cat !== 'all' ? state.cat : (catList[0] || 'Ana Yemekler')),
      name: item ? item.name : '', desc: item ? (item.desc || '') : '', price: item ? item.price : '',
      emoji: item ? (item.emoji || '🍽️') : '🍽️', image: item ? (item.image || null) : null,
      available: item ? item.available !== false : true, popular: item ? !!item.popular : false,
      options: item && item.options ? JSON.parse(JSON.stringify(item.options)) : []
    };

    function imgHtml() {
      return draft.image
        ? '<img src="' + esc(draft.image) + '" alt="Ürün görseli">'
        : '<div class="img-empty">' + icon('eye', 26) + '<span>Henüz görsel yok</span><small>Emoji: ' + esc(draft.emoji) + '</small></div>';
    }
    function optsHtml() {
      if (!draft.options.length) return '<div class="hint">Seçenek grubu yok. Örn. “Boyut” (zorunlu, tek seçim) veya “Ekstralar” (isteğe bağlı, çoklu seçim).</div>';
      return draft.options.map((g, gi) =>
        '<div class="opt-group" data-g="' + gi + '">' +
          '<div class="opt-g-head">' +
            '<input class="input sm grow" data-og="name" value="' + esc(g.name || '') + '" placeholder="Grup adı (ör. Boyut)">' +
            '<label class="chk"><input type="checkbox" data-og="required"' + (g.required ? ' checked' : '') + '> Zorunlu</label>' +
            '<label class="chk"><input type="checkbox" data-og="multi"' + (g.multi ? ' checked' : '') + '> Çoklu</label>' +
            '<button type="button" class="btn icon sm danger-ghost" data-oact="del-group" data-g="' + gi + '" title="Grubu kaldır">' + icon('trash', 14) + '</button>' +
          '</div>' +
          '<div class="opt-choices">' +
            (g.choices || []).map((c, ci) =>
              '<div class="opt-choice">' +
                '<input class="input sm grow" data-oc="name" data-g="' + gi + '" data-c="' + ci + '" value="' + esc(c.name || '') + '" placeholder="Seçenek adı (ör. Büyük)">' +
                '<span class="price-wrap"><input class="input sm" type="number" step="0.1" min="0" data-oc="price" data-g="' + gi + '" data-c="' + ci + '" value="' + (Number(c.price) || 0) + '"><span>€</span></span>' +
                '<button type="button" class="btn icon sm ghost" data-oact="del-choice" data-g="' + gi + '" data-c="' + ci + '" title="Seçeneği kaldır">' + icon('x', 14) + '</button>' +
              '</div>').join('') +
          '</div>' +
          '<button type="button" class="btn ghost sm" data-oact="add-choice" data-g="' + gi + '">' + icon('plus', 14) + 'Seçenek ekle</button>' +
        '</div>').join('');
    }

    P.openModal({
      title: isEdit ? 'Ürünü Düzenle' : 'Yeni Ürün Ekle', sub: isEdit ? esc(item.name) : 'Menünüze yeni bir ürün ekleyin',
      icon: icon(isEdit ? 'edit' : 'plus', 20), size: 'wide',
      body:
        '<div class="item-form">' +
          '<div class="item-form-media">' +
            '<div class="img-drop" id="imgDrop">' + imgHtml() + '</div>' +
            '<div class="img-btns"><button type="button" class="btn sm primary" id="imgPick">' + icon('eye', 15) + (draft.image ? 'Görseli Değiştir' : 'Görsel Yükle') + '</button><button type="button" class="btn sm" id="imgClear"' + (draft.image ? '' : ' disabled') + '>' + icon('trash', 14) + 'Kaldır</button></div>' +
            '<div class="hint">JPG / PNG / WEBP · otomatik sıkıştırılır (en fazla 900 px). Görselli ürünler müşterilerin daha çok dikkatini çeker.</div>' +
            '<div class="field mt-8"><label>Simge (emoji)</label><div class="emoji-row" id="emojiRow">' + EMOJIS.map(e => '<button type="button" class="emoji-btn' + (e === draft.emoji ? ' active' : '') + '" data-emoji="' + e + '">' + e + '</button>').join('') + '</div><input class="input sm mt-8" id="emojiInput" maxlength="4" value="' + esc(draft.emoji) + '" placeholder="veya emoji yazın"></div>' +
          '</div>' +
          '<div class="item-form-fields">' +
            '<div class="field"><label for="itName">Ürün adı *</label><input class="input" id="itName" maxlength="70" value="' + esc(draft.name) + '" placeholder="Örn. Karışık Pide"></div>' +
            '<div class="grid-2">' +
              '<div class="field"><label for="itCat">Kategori *</label><input class="input" id="itCat" list="catDatalist" maxlength="40" value="' + esc(draft.cat) + '" placeholder="Örn. Pideler"><datalist id="catDatalist">' + catList.map(c => '<option value="' + esc(c) + '"></option>').join('') + '</datalist></div>' +
              '<div class="field"><label for="itPrice">Fiyat (€) *</label><input class="input" id="itPrice" type="number" step="0.05" min="0" inputmode="decimal" value="' + esc(draft.price) + '" placeholder="0,00"></div>' +
            '</div>' +
            '<div class="field"><label for="itDesc">Açıklama</label><textarea class="textarea" id="itDesc" maxlength="200" placeholder="Malzemeler, porsiyon bilgisi, alerjen notu…">' + esc(draft.desc) + '</textarea></div>' +
            '<div class="two-tgl">' +
              '<label class="tgl-card"><span class="switch"><input type="checkbox" id="itAvail"' + (draft.available ? ' checked' : '') + '><span class="slider"></span></span><span><b>Şu an satışta</b><small>Kapatırsanız ürün “Tükendi” görünür.</small></span></label>' +
              '<label class="tgl-card"><span class="switch"><input type="checkbox" id="itPop"' + (draft.popular ? ' checked' : '') + '><span class="slider"></span></span><span><b>Popüler ürün</b><small>Menüde “Popüler” rozetiyle öne çıkar.</small></span></label>' +
            '</div>' +
            '<div class="opt-head"><b>' + icon('sliders', 16) + ' Seçenekler ve ekstralar</b><button type="button" class="btn sm soft" id="addGroup">' + icon('plus', 14) + 'Seçenek grubu ekle</button></div>' +
            '<div id="optWrap">' + optsHtml() + '</div>' +
          '</div>' +
        '</div>',
      foot: '<button type="button" class="btn" data-p="modal-close">Vazgeç</button><button type="button" class="btn primary lg" id="itSave">' + icon('check', 17) + (isEdit ? 'Değişiklikleri Kaydet' : 'Ürünü Ekle') + '</button>',
      onMount: (el) => {
        const drop = el.querySelector('#imgDrop');
        const pickBtn = el.querySelector('#imgPick'), clearBtn = el.querySelector('#imgClear');
        function refreshImg() { drop.innerHTML = imgHtml(); clearBtn.disabled = !draft.image; pickBtn.innerHTML = icon('eye', 15) + (draft.image ? 'Görseli Değiştir' : 'Görsel Yükle'); }
        pickBtn.addEventListener('click', async () => {
          S.setBusy(pickBtn, true, 'Seçiliyor…');
          const dataUrl = await S.pickImage({ max: 900, quality: 0.82 });
          S.setBusy(pickBtn, false); pickBtn.innerHTML = icon('eye', 15) + (draft.image ? 'Görseli Değiştir' : 'Görsel Yükle');
          if (dataUrl) { draft.image = dataUrl; refreshImg(); toast('Görsel hazır — kaydetmeyi unutmayın', 'info', 2000); }
        });
        clearBtn.addEventListener('click', () => { draft.image = null; refreshImg(); });

        // emoji seçimi
        const emojiRow = el.querySelector('#emojiRow'), emojiInput = el.querySelector('#emojiInput');
        emojiRow.addEventListener('click', (e) => {
          const b = e.target.closest('[data-emoji]'); if (!b) return;
          draft.emoji = b.getAttribute('data-emoji'); emojiInput.value = draft.emoji;
          emojiRow.querySelectorAll('.emoji-btn').forEach(x => x.classList.toggle('active', x === b));
        });
        emojiInput.addEventListener('input', () => { draft.emoji = emojiInput.value.trim() || '🍽️'; emojiRow.querySelectorAll('.emoji-btn').forEach(x => x.classList.toggle('active', x.getAttribute('data-emoji') === draft.emoji)); });

        // seçenekler
        const optWrap = el.querySelector('#optWrap');
        function rerenderOpts() { optWrap.innerHTML = optsHtml(); }
        optWrap.addEventListener('input', (e) => {
          const t = e.target;
          if (t.dataset.og === 'name') { draft.options[+t.dataset.g].name = t.value; }
          else if (t.dataset.oc === 'name') { draft.options[+t.dataset.g].choices[+t.dataset.c].name = t.value; }
          else if (t.dataset.oc === 'price') { draft.options[+t.dataset.g].choices[+t.dataset.c].price = Number(t.value) || 0; }
        });
        optWrap.addEventListener('change', (e) => {
          const t = e.target;
          if (t.dataset.og === 'required') draft.options[+t.dataset.g].required = t.checked;
          if (t.dataset.og === 'multi') draft.options[+t.dataset.g].multi = t.checked;
        });
        optWrap.addEventListener('click', (e) => {
          const b = e.target.closest('[data-oact]'); if (!b) return;
          const a = b.getAttribute('data-oact'), g = +b.dataset.g, c = +b.dataset.c;
          if (a === 'add-choice') { draft.options[g].choices.push({ name: '', price: 0 }); rerenderOpts(); const inputs = optWrap.querySelectorAll('.opt-group[data-g="' + g + '"] [data-oc="name"]'); if (inputs.length) inputs[inputs.length - 1].focus(); }
          else if (a === 'del-choice') { draft.options[g].choices.splice(c, 1); rerenderOpts(); }
          else if (a === 'del-group') { draft.options.splice(g, 1); rerenderOpts(); }
        });
        el.querySelector('#addGroup').addEventListener('click', () => { draft.options.push({ name: '', required: false, multi: false, choices: [{ name: '', price: 0 }] }); rerenderOpts(); const gs = optWrap.querySelectorAll('.opt-group'); const last = gs[gs.length - 1]; if (last) { const inp = last.querySelector('[data-og="name"]'); if (inp) inp.focus(); } });

        // kaydet
        const save = el.querySelector('#itSave');
        save.addEventListener('click', async () => {
          const name = el.querySelector('#itName').value.trim();
          const cat = el.querySelector('#itCat').value.trim() || 'Diğer';
          const priceRaw = el.querySelector('#itPrice').value;
          const price = Number(String(priceRaw).replace(',', '.'));
          const desc = el.querySelector('#itDesc').value.trim();
          if (!name) { toast('Ürün adı gerekli', 'error'); el.querySelector('#itName').focus(); return; }
          if (!isFinite(price) || price <= 0) { toast('Geçerli bir fiyat girin (0’dan büyük)', 'error'); el.querySelector('#itPrice').focus(); return; }
          const options = draft.options.map(g => ({
            name: String(g.name || '').trim(), required: !!g.required, multi: !!g.multi,
            choices: (g.choices || []).filter(c => String(c.name || '').trim()).map(c => ({ name: String(c.name).trim(), price: Math.max(0, Number(c.price) || 0) }))
          })).filter(g => g.name);
          const payload = {
            name, cat, desc, price: Math.round(price * 100) / 100, emoji: draft.emoji || '🍽️', image: draft.image || null,
            available: el.querySelector('#itAvail').checked, popular: el.querySelector('#itPop').checked, options
          };
          S.setBusy(save, true, 'Kaydediliyor…');
          try {
            const res = isEdit ? await P.post('/api/partner/items/' + item.id, payload) : await P.post('/api/partner/items', payload);
            upsertItem(res.item);
            P.closeModal();
            try { S.sound.success(); } catch (e) {}
            toast(isEdit ? res.item.name + ' güncellendi' : res.item.name + ' menüye eklendi', 'success');
            if (state.cat !== 'all' && state.cat !== res.item.cat) state.cat = 'all';
            S.sound.pop();
            P.scheduleRender();
          } catch (e) { S.setBusy(save, false); toast(e.message, 'error'); }
        });
        setTimeout(() => { const n = el.querySelector('#itName'); if (n && !isEdit) n.focus(); }, 120);
      }
    });
  }

  /* ---------------- Görünüm ---------------- */
  function onClick(e) {
    const catBtn = e.target.closest('[data-mcat]');
    if (catBtn) { state.cat = catBtn.getAttribute('data-mcat'); renderCats(); renderList(); return; }
    const act = e.target.closest('[data-mact]');
    if (act) {
      const a = act.getAttribute('data-mact');
      if (a === 'add') { openItemModal(null); return; }
      const card = act.closest('.pcard'); if (!card) return;
      const it = items().find(x => x.id === card.getAttribute('data-id')); if (!it) return;
      if (a === 'edit') openItemModal(it);
      else if (a === 'del') delItem(it);
      return;
    }
    const tb = e.target.closest('[data-mtab]');
    if (tb) { state.cat = tb.getAttribute('data-mtab'); renderCats(); renderList(); }
  }
  function onChange(e) {
    if (e.target && e.target.matches('input[data-mact="avail"]')) {
      const card = e.target.closest('.pcard'); if (card) toggleAvail(e.target, card);
    }
  }

  P.views.menu = {
    title: 'Menü Yönetimi',
    sub: 'Ürünlerinizi ekleyin, fiyatlandırın, fotoğraf yükleyin ve tükendi işaretleyin',
    render(root) {
      rootEl = root;
      root.innerHTML =
        '<div class="card pad">' +
          '<div class="menu-top">' +
            '<div class="mstats" id="menuStats"></div>' +
            '<button type="button" class="btn primary lg" data-mact="add">' + icon('plus', 18) + 'Yeni Ürün</button>' +
          '</div>' +
          '<div class="menu-tools">' +
            '<div class="pills" id="menuCats"></div>' +
            '<div class="search-box menu-search">' + icon('search', 17) + '<input class="input" id="menuSearch" type="search" placeholder="Ürün adı, açıklama veya kategori ara…" value="' + esc(state.q) + '"></div>' +
          '</div>' +
        '</div>' +
        '<div id="menuList" class="mt-16"></div>';
      renderStats(); renderCats(); renderList();
      const search = root.querySelector('#menuSearch');
      search.addEventListener('input', S.debounce(() => { state.q = search.value; renderList(); }, 140));
      root.addEventListener('click', onClick);
      root.addEventListener('change', onChange);
    }
  };
})();
