/* SOFRA İşletme Paneli - İşletme Profili + Kampanyalar görünümleri */
(function () {
  'use strict';
  const S = window.Sofra;
  const { icon, money, esc, toast } = S;
  const P = window.P;

  /* ================================================================== */
  /* İŞLETME PROFİLİ                                                     */
  /* ================================================================== */
  let draft = null, dirty = false, draftMerchantId = '';
  let rootEl = null;

  function makeDraft(m) {
    return {
      name: m.name || '', cuisine: m.cuisine || '', description: m.description || '', phone: m.phone || '', address: m.address || '',
      emoji: m.emoji || '🍽️', minOrder: m.minOrder != null ? m.minOrder : 0, prepTime: m.prepTime != null ? m.prepTime : 20,
      tags: (m.tags || []).join(', '), todayMenu: (m.todayMenu || []).join(', '),
      hours: { open: (m.hours && m.hours.open) || '09:00', close: (m.hours && m.hours.close) || '22:00' },
      openOverride: m.openOverride === true ? true : m.openOverride === false ? false : null,
      logo: m.logo || null, cover: m.cover || null
    };
  }
  function isOpenBy(d) {
    if (d.openOverride === true) return true;
    if (d.openOverride === false) return false;
    const now = new Date(); const t = S.pad2(now.getHours()) + ':' + S.pad2(now.getMinutes());
    const o = d.hours.open, c = d.hours.close;
    return c < o ? (t >= o || t <= c) : (t >= o && t <= c);
  }
  function gradOf(m) { return m.gradient || ['#F97316', '#D9480C']; }

  function mediaHtml(d, m) {
    const g = gradOf(m);
    const logo = d.logo
      ? '<img src="' + esc(d.logo) + '" alt="Logo">'
      : '<span class="logo-fallback" style="background:linear-gradient(135deg,' + g[0] + ',' + g[1] + ')">' + esc(d.emoji || '🍽️') + '</span>';
    const cover = d.cover
      ? '<img src="' + esc(d.cover) + '" alt="Kapak">'
      : '<div class="cover-fallback" style="background:linear-gradient(135deg,' + g[0] + ',' + g[1] + ')"><span class="cover-pat"></span><span class="cover-emoji">' + esc(d.emoji || '🍽️') + '</span><small>Kapak fotoğrafı yok — yükleyerek işletmenizi öne çıkarın</small></div>';
    return { logo, cover };
  }

  function previewHtml(d, m) {
    const g = gradOf(m);
    const open = isOpenBy(d);
    const rating = m.rating || 0;
    const cover = d.cover
      ? '<div class="pvc-cover"><img src="' + esc(d.cover) + '" alt=""></div>'
      : '<div class="pvc-cover pvc-grad" style="background:linear-gradient(135deg,' + g[0] + ',' + g[1] + ')"><span class="cover-emoji">' + esc(d.emoji || '🍽️') + '</span></div>';
    const logo = d.logo
      ? '<span class="pvc-logo"><img src="' + esc(d.logo) + '" alt=""></span>'
      : '<span class="pvc-logo" style="background:linear-gradient(135deg,' + g[0] + ',' + g[1] + ')">' + esc(d.emoji || '🍽️') + '</span>';
    return '<div class="custprev">' +
      cover +
      '<div class="pvc-body">' + logo +
        '<div class="pvc-name">' + esc(d.name || 'İşletme adı') + '</div>' +
        '<div class="pvc-cuisine">' + esc(d.cuisine || 'Mutfak türü') + ' · ' + (open ? 'Açık' : 'Kapalı') + '</div>' +
        '<div class="pvc-desc">' + esc(d.description || 'İşletme açıklaması burada görünür.') + '</div>' +
        '<div class="pvc-chips">' +
          '<span class="chip amber">' + icon('star', 12) + rating.toFixed(1) + ' (' + (m.ratingCount || 0) + ')</span>' +
          '<span class="chip">' + icon('clock', 12) + '~' + ((Number(d.prepTime) || 0) + 15) + ' dk</span>' +
          '<span class="chip">' + icon('cart', 12) + 'Min. ' + money(Number(d.minOrder) || 0) + '</span>' +
        '</div>' +
      '</div></div>';
  }

  function renderProfile(root) {
    rootEl = root;
    const m = P.state.merchant;
    if (!draft || draftMerchantId !== m.id) { draft = makeDraft(m); dirty = false; draftMerchantId = m.id; }
    const med = mediaHtml(draft, m);
    root.innerHTML =
      '<div class="prof-grid">' +
        '<div class="prof-left">' +
          '<div class="card pad">' +
            '<div class="card-title">' + icon('eye', 18) + ' Görseller</div>' +
            '<div class="card-sub mb-12">Logo ve kapak fotoğrafınız müşteri uygulamasında işletme kartınızda görünür.</div>' +
            '<div class="media-row">' +
              '<div class="logo-prev" id="logoPrev">' + med.logo + '</div>' +
              '<div class="grow"><b class="block">Logo</b><div class="hint mb-8">Kare görsel önerilir (en az 200×200). Otomatik sıkıştırılır.</div>' +
                '<div class="row wrap gap-6"><button type="button" class="btn sm primary" data-pf="logo-pick">' + icon('eye', 14) + (draft.logo ? 'Değiştir' : 'Logo Yükle') + '</button>' +
                (draft.logo ? '<button type="button" class="btn sm" data-pf="logo-clear">' + icon('trash', 14) + 'Kaldır</button>' : '') + '</div></div>' +
            '</div>' +
            '<div class="media-sep"></div>' +
            '<div class="cover-prev" id="coverPrev">' + med.cover + '</div>' +
            '<div class="row wrap gap-6 mt-12"><button type="button" class="btn sm primary" data-pf="cover-pick">' + icon('eye', 14) + (draft.cover ? 'Kapak Fotoğrafını Değiştir' : 'Kapak Fotoğrafı Yükle') + '</button>' +
              (draft.cover ? '<button type="button" class="btn sm" data-pf="cover-clear">' + icon('trash', 14) + 'Kaldır</button>' : '') + '</div>' +
          '</div>' +
          '<div class="card pad">' +
            '<div class="card-title">' + icon('sparkles', 18) + ' Müşteri gözüyle önizleme</div>' +
            '<div class="card-sub mb-12">Değişiklikler kaydettiğinizde müşteri uygulamasına anında yansır.</div>' +
            '<div id="custPrev">' + previewHtml(draft, m) + '</div>' +
          '</div>' +
        '</div>' +
        '<div class="prof-right">' +
          '<div class="card pad">' +
            '<div class="card-title">' + icon('store', 18) + ' İşletme bilgileri</div>' +
            '<div class="form-grid mt-12">' +
              '<div class="field"><label for="pfName">İşletme adı *</label><input class="input" id="pfName" data-pf="name" maxlength="60" value="' + esc(draft.name) + '"></div>' +
              '<div class="field"><label for="pfCuisine">Mutfak / tür</label><input class="input" id="pfCuisine" data-pf="cuisine" maxlength="40" value="' + esc(draft.cuisine) + '" placeholder="Örn. Kebap & Pide"></div>' +
              '<div class="field span2"><label for="pfDesc">Açıklama</label><textarea class="textarea" id="pfDesc" data-pf="description" maxlength="240" placeholder="Müşterilere işletmenizi ve öne çıkan lezzetlerinizi kısaca tanıtın.">' + esc(draft.description) + '</textarea></div>' +
              '<div class="field"><label for="pfPhone">Telefon</label><input class="input" id="pfPhone" data-pf="phone" maxlength="30" value="' + esc(draft.phone) + '"></div>' +
              '<div class="field"><label for="pfAddr">Adres</label><input class="input" id="pfAddr" data-pf="address" maxlength="100" value="' + esc(draft.address) + '"></div>' +
              '<div class="field"><label for="pfMin">Minimum sipariş (€)</label><input class="input" id="pfMin" data-pf="minOrder" type="number" min="0" step="0.5" value="' + esc(draft.minOrder) + '"></div>' +
              '<div class="field"><label for="pfPrep">Ortalama hazırlık süresi (dk)</label><input class="input" id="pfPrep" data-pf="prepTime" type="number" min="5" max="120" step="5" value="' + esc(draft.prepTime) + '"></div>' +
              '<div class="field"><label for="pfEmoji">Simge (emoji)</label><input class="input" id="pfEmoji" data-pf="emoji" maxlength="4" value="' + esc(draft.emoji) + '" placeholder="🍽️"></div>' +
              '<div class="field"><label for="pfTags">Etiketler <small class="muted">(virgülle ayırın)</small></label><input class="input" id="pfTags" data-pf="tags" value="' + esc(draft.tags) + '" placeholder="Kebap, Pide, Lahmacun"></div>' +
              '<div class="field span2"><label for="pfToday">Günün menüsü ürünleri <small class="muted">(virgülle ayırın)</small></label><input class="input" id="pfToday" data-pf="todayMenu" value="' + esc(draft.todayMenu) + '" placeholder="Adana Kebap, Karışık Pide"></div>' +
            '</div>' +
          '</div>' +
          '<div class="card pad">' +
            '<div class="card-title">' + icon('clock', 18) + ' Çalışma saatleri ve açık/kapalı durumu</div>' +
            '<div class="hours-row mt-12">' +
              '<div class="field"><label for="pfOpen">Açılış</label><input class="input" id="pfOpen" data-pf="hoursOpen" type="time" value="' + esc(draft.hours.open) + '"></div>' +
              '<div class="field"><label for="pfClose">Kapanış</label><input class="input" id="pfClose" data-pf="hoursClose" type="time" value="' + esc(draft.hours.close) + '"></div>' +
              '<div class="hours-info" id="hoursInfo"></div>' +
            '</div>' +
            '<div class="open-status mt-16" id="openStatus"></div>' +
            '<div class="seg mt-12" id="overrideSeg">' +
              '<button type="button" data-pf="override" data-val="auto">' + icon('settings', 15) + 'Otomatik (saatlerle)</button>' +
              '<button type="button" data-pf="override" data-val="open">' + icon('zap', 15) + 'Zorla Açık</button>' +
              '<button type="button" data-pf="override" data-val="closed">' + icon('pause', 15) + 'Zorla Kapalı</button>' +
            '</div>' +
            '<div class="hint mt-8">Yoğun anlarda veya tatilde “Zorla Kapalı” seçin; müşteriler işletmenizi kapalı görür ve sipariş veremez.</div>' +
          '</div>' +
          '<div class="save-bar card pad" id="saveBar">' +
            '<div class="save-state" id="saveState"></div>' +
            '<div class="row gap-8"><button type="button" class="btn" data-pf="reset">' + icon('refresh', 15) + 'Geri Al</button>' +
            '<button type="button" class="btn primary lg" data-pf="save">' + icon('check', 18) + 'Değişiklikleri Kaydet</button></div>' +
          '</div>' +
        '</div>' +
      '</div>';
    refreshDerived();
  }

  function refreshDerived() {
    if (!rootEl || !draft) return;
    const m = P.state.merchant;
    const open = isOpenBy(draft);
    const prev = rootEl.querySelector('#custPrev'); if (prev) prev.innerHTML = previewHtml(draft, m);
    const st = rootEl.querySelector('#openStatus');
    if (st) st.innerHTML = '<div class="open-box ' + (open ? 'on' : 'off') + '"><span class="open-dot"></span><div><b>' + (open ? 'Şu an AÇIK görünüyorsunuz' : 'Şu an KAPALI görünüyorsunuz') + '</b><small>' + (draft.openOverride === null ? 'Çalışma saatlerine göre otomatik: ' + esc(draft.hours.open) + ' – ' + esc(draft.hours.close) : draft.openOverride === true ? 'Elle “Zorla Açık” seçildi' : 'Elle “Zorla Kapalı” seçildi') + '</small></div></div>';
    const seg = rootEl.querySelectorAll('#overrideSeg [data-pf="override"]');
    seg.forEach(b => { const v = b.getAttribute('data-val'); b.classList.toggle('active', (v === 'auto' && draft.openOverride === null) || (v === 'open' && draft.openOverride === true) || (v === 'closed' && draft.openOverride === false)); });
    const info = rootEl.querySelector('#hoursInfo');
    if (info) info.innerHTML = '<b>' + esc(draft.hours.open) + ' – ' + esc(draft.hours.close) + '</b><small>Saatler dışında işletme otomatik kapalı görünür.</small>';
    const sv = rootEl.querySelector('#saveState');
    if (sv) sv.innerHTML = dirty ? '<span class="dirty-dot"></span> Kaydedilmemiş değişiklikler var' : icon('shieldCheck', 15) + ' Tüm değişiklikler kaydedildi';
    const bar = rootEl.querySelector('#saveBar'); if (bar) bar.classList.toggle('dirty', dirty);
  }

  async function pickLogo() {
    const url = await S.pickImage({ max: 400, quality: 0.88 });
    if (!url) return;
    draft.logo = url; dirty = true;
    const lp = rootEl.querySelector('#logoPrev'); if (lp) lp.innerHTML = mediaHtml(draft, P.state.merchant).logo;
    refreshDerived(); renderMediaButtons(); toast('Logo seçildi — kaydetmeyi unutmayın', 'info', 2000);
  }
  async function pickCover() {
    const url = await S.pickImage({ max: 1200, quality: 0.8 });
    if (!url) return;
    draft.cover = url; dirty = true;
    const cp = rootEl.querySelector('#coverPrev'); if (cp) cp.innerHTML = mediaHtml(draft, P.state.merchant).cover;
    refreshDerived(); renderMediaButtons(); toast('Kapak fotoğrafı seçildi — kaydetmeyi unutmayın', 'info', 2000);
  }
  function renderMediaButtons() {
    // medya butonlarını (Kaldır görünürlüğü) tazelemek için sadece ilgili kartı yeniden çiz
    const m = P.state.merchant;
    const lbtn = rootEl.querySelector('[data-pf="logo-pick"]'), cbtn = rootEl.querySelector('[data-pf="cover-pick"]');
    if (lbtn) lbtn.innerHTML = icon('eye', 14) + (draft.logo ? 'Değiştir' : 'Logo Yükle');
    if (cbtn) cbtn.innerHTML = icon('eye', 14) + (draft.cover ? 'Kapak Fotoğrafını Değiştir' : 'Kapak Fotoğrafı Yükle');
    // Kaldır butonları yoksa ekle
    [['logo', lbtn], ['cover', cbtn]].forEach(([k, btn]) => {
      if (!btn) return;
      const box = btn.closest('.row');
      const has = box.querySelector('[data-pf="' + k + '-clear"]');
      if (draft[k] && !has) { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn sm'; b.dataset.pf = k + '-clear'; b.innerHTML = icon('trash', 14) + 'Kaldır'; box.appendChild(b); }
      if (!draft[k] && has) has.remove();
    });
    void m;
  }

  async function saveProfile(btn) {
    if (!draft.name.trim()) { toast('İşletme adı gerekli', 'error'); const n = rootEl.querySelector('#pfName'); if (n) n.focus(); return; }
    const payload = {
      name: draft.name.trim(), cuisine: draft.cuisine.trim(), description: draft.description.trim(), phone: draft.phone.trim(), address: draft.address.trim(),
      emoji: draft.emoji.trim() || '🍽️', minOrder: Math.max(0, Number(draft.minOrder) || 0), prepTime: Math.max(5, Math.min(120, Number(draft.prepTime) || 20)),
      tags: draft.tags.split(',').map(s => s.trim()).filter(Boolean).slice(0, 8),
      todayMenu: draft.todayMenu.split(',').map(s => s.trim()).filter(Boolean).slice(0, 8),
      hours: { open: draft.hours.open || '09:00', close: draft.hours.close || '22:00' },
      openOverride: draft.openOverride, logo: draft.logo || null, cover: draft.cover || null
    };
    S.setBusy(btn, true, 'Kaydediliyor…');
    try {
      const res = await P.post('/api/partner/merchant', payload);
      P.state.merchant = Object.assign({}, P.state.merchant, res.merchant);
      draft = makeDraft(P.state.merchant); dirty = false; draftMerchantId = P.state.merchant.id;
      S.setBusy(btn, false);
      try { S.sound.success(); } catch (e) {}
      toast('İşletme profiliniz güncellendi', 'success');
      P.renderView(true);
    } catch (e) { S.setBusy(btn, false); toast(e.message, 'error'); }
  }

  function onProfileInput(e) {
    const t = e.target.closest('[data-pf]'); if (!t || !draft || P.modal) return;
    const k = t.getAttribute('data-pf');
    if (k === 'hoursOpen') draft.hours.open = t.value;
    else if (k === 'hoursClose') draft.hours.close = t.value;
    else if (k === 'minOrder' || k === 'prepTime') draft[k] = t.value;
    else if (['name', 'cuisine', 'description', 'phone', 'address', 'emoji', 'tags', 'todayMenu'].includes(k)) draft[k] = t.value;
    else return;
    dirty = true; refreshDerived();
  }

  function onProfileClick(e) {
    const t = e.target.closest('[data-pf]'); if (!t) return;
    const k = t.getAttribute('data-pf');
    if (k === 'logo-pick') pickLogo();
    else if (k === 'cover-pick') pickCover();
    else if (k === 'logo-clear') { draft.logo = null; dirty = true; rootEl.querySelector('#logoPrev').innerHTML = mediaHtml(draft, P.state.merchant).logo; renderMediaButtons(); refreshDerived(); }
    else if (k === 'cover-clear') { draft.cover = null; dirty = true; rootEl.querySelector('#coverPrev').innerHTML = mediaHtml(draft, P.state.merchant).cover; renderMediaButtons(); refreshDerived(); }
    else if (k === 'override') { const v = t.getAttribute('data-val'); draft.openOverride = v === 'auto' ? null : v === 'open'; dirty = true; refreshDerived(); }
    else if (k === 'reset') { draft = makeDraft(P.state.merchant); dirty = false; P.renderView(true); toast('Değişiklikler geri alındı', 'info', 1600); }
    else if (k === 'save') saveProfile(t);
  }

  P.views.profile = {
    title: 'İşletme Profili',
    sub: 'Logo, kapak fotoğrafı, bilgiler, çalışma saatleri ve açık/kapalı durumu',
    render(root) { renderProfile(root); root.addEventListener('input', onProfileInput); root.addEventListener('change', onProfileInput); root.addEventListener('click', onProfileClick); },
    onLogout() { draft = null; dirty = false; draftMerchantId = ''; }
  };

  /* ================================================================== */
  /* KAMPANYALAR                                                         */
  /* ================================================================== */
  function couponState(c) {
    const expired = c.expiresAt && new Date(c.expiresAt).getTime() <= Date.now();
    const full = c.used >= c.usageLimit;
    if (!c.active) return ['Pasif', 'gray'];
    if (expired) return ['Süresi doldu', 'red'];
    if (full) return ['Limit doldu', 'gray'];
    return ['Aktif', 'green'];
  }
  function valueBlock(c) {
    if (c.type === 'percent') return ['%' + c.value, 'indirim'];
    if (c.type === 'fixed') return [money(c.value).replace(' €', '€'), 'indirim'];
    return ['🚚', 'ücretsiz teslimat'];
  }
  function couponCard(c) {
    const [st, col] = couponState(c);
    const [val, lab] = valueBlock(c);
    const pct = Math.min(100, Math.round((c.used || 0) / Math.max(1, c.usageLimit || 1) * 100));
    const title = (c.title && (c.title.tr || c.title.en)) || c.code;
    const desc = (c.desc && (c.desc.tr || c.desc.en)) || '';
    return '<article class="cpn' + (st !== 'Aktif' ? ' expired' : '') + '">' +
      '<div class="cpn-left"><b>' + esc(val) + '</b><span>' + esc(lab) + '</span></div>' +
      '<div class="cpn-main">' +
        '<div class="cpn-head"><div class="cpn-title">' + esc(title) + '</div><span class="chip ' + col + '"><span class="dot"></span>' + st + '</span></div>' +
        '<div class="cpn-desc">' + esc(desc) + '</div>' +
        '<div class="cpn-meta">' +
          '<span class="cpn-code" title="Kupon kodu">' + icon('tag', 13) + esc(c.code) + '</span>' +
          '<span class="chip gray">Min. sepet ' + money(c.minOrder || 0) + '</span>' +
          (c.type === 'percent' && c.maxDiscount ? '<span class="chip gray">En fazla ' + money(c.maxDiscount) + '</span>' : '') +
          '<span class="chip gray">Kişi başı ' + (c.perUser || 1) + ' kez</span>' +
          '<span class="chip ' + (c.funding === 'merchant' ? 'brand' : 'blue') + '">' + (c.funding === 'merchant' ? 'İşletme finansmanlı' : 'Platform destekli') + '</span>' +
        '</div>' +
        '<div class="cpn-prog"><div class="bar"><i style="width:' + pct + '%"></i></div><span>' + (c.used || 0) + ' / ' + (c.usageLimit || 0) + ' kullanım</span></div>' +
        '<div class="cpn-time">' + icon('clock', 13) + (st === 'Aktif' ? ' <span data-until="' + esc(c.expiresAt) + '" data-until-prefix="Kalan süre: "></span>' : (c.expiresAt ? ' Bitiş: ' + S.fmtDateTime(c.expiresAt) : '')) + '</div>' +
      '</div>' +
    '</article>';
  }

  function openCampaignModal() {
    const d = { title: '', desc: '', type: 'percent', value: 10, maxDiscount: 3, minOrder: 10, hours: 24, usageLimit: 100, perUser: 1, code: '' };
    const DURS = [['3 saat', 3], ['24 saat', 24], ['3 gün', 72], ['7 gün', 168]];

    function prevHtml() {
      const c = { type: d.type, value: Number(d.value) || 0, maxDiscount: Number(d.maxDiscount) || 0, minOrder: Number(d.minOrder) || 0, perUser: Number(d.perUser) || 1, expiresAt: new Date(Date.now() + d.hours * 3600000).toISOString(), title: { tr: d.title || 'Kampanya başlığınız' }, desc: { tr: d.desc || ('Sadece ' + P.state.merchant.name + ' için geçerli') }, code: (d.code || 'KOD').toUpperCase(), usageLimit: Number(d.usageLimit) || 100, used: 0, active: true, funding: 'merchant' };
      return couponCard(c);
    }
    function refreshPreview(el) {
      const box = el.querySelector('#cmpPrev'); if (box) box.innerHTML = prevHtml();
      const valWrap = el.querySelector('#cmpValWrap'); if (valWrap) valWrap.style.display = d.type === 'freeDelivery' ? 'none' : '';
      const maxWrap = el.querySelector('#cmpMaxWrap'); if (maxWrap) maxWrap.style.display = d.type === 'percent' ? '' : 'none';
      const valLab = el.querySelector('#cmpValLab'); if (valLab) valLab.textContent = d.type === 'fixed' ? 'İndirim tutarı (€) *' : 'İndirim oranı (%) *';
      const unit = el.querySelector('#cmpValUnit'); if (unit) unit.textContent = d.type === 'fixed' ? '€' : '%';
    }

    P.openModal({
      title: 'Yeni Kampanya Oluştur', sub: 'Müşterilere özel, işletmenize ait bir fırsat tanımlayın', icon: icon('tag', 20), size: 'wide',
      body:
        '<div class="cmp-form">' +
          '<div class="cmp-fields">' +
            '<div class="field"><label for="cmpTitle">Kampanya başlığı *</label><input class="input" id="cmpTitle" maxlength="70" placeholder="Örn. Hafta sonu pidelere %15 indirim"></div>' +
            '<div class="field"><label for="cmpDesc">Kısa açıklama</label><input class="input" id="cmpDesc" maxlength="120" placeholder="Müşteriye gösterilecek kısa açıklama (isteğe bağlı)"></div>' +
            '<div class="field"><label>İndirim türü</label><div class="seg" id="cmpType">' +
              '<button type="button" data-type="percent" class="active">% Yüzde</button>' +
              '<button type="button" data-type="fixed">€ Sabit tutar</button>' +
              '<button type="button" data-type="freeDelivery">🚚 Ücretsiz teslimat</button>' +
            '</div></div>' +
            '<div class="grid-3">' +
              '<div class="field" id="cmpValWrap"><label for="cmpVal" id="cmpValLab">İndirim oranı (%) *</label><div class="input-unit"><input class="input" id="cmpVal" type="number" min="0" step="1" value="10"><span id="cmpValUnit">%</span></div></div>' +
              '<div class="field" id="cmpMaxWrap"><label for="cmpMax">En fazla indirim (€)</label><input class="input" id="cmpMax" type="number" min="0" step="0.5" value="3"></div>' +
              '<div class="field"><label for="cmpMin">Min. sepet (€)</label><input class="input" id="cmpMin" type="number" min="0" step="0.5" value="10"></div>' +
            '</div>' +
            '<div class="field"><label>Kampanya süresi</label><div class="seg wrap" id="cmpDur">' + DURS.map(([l, h]) => '<button type="button" data-hours="' + h + '"' + (h === 24 ? ' class="active"' : '') + '>' + l + '</button>').join('') + '</div></div>' +
            '<div class="grid-3">' +
              '<div class="field"><label for="cmpLimit">Toplam kullanım limiti</label><input class="input" id="cmpLimit" type="number" min="1" step="1" value="100"></div>' +
              '<div class="field"><label for="cmpPer">Kişi başı limit</label><input class="input" id="cmpPer" type="number" min="1" step="1" value="1"></div>' +
              '<div class="field"><label for="cmpCode">Özel kod <small class="muted">(isteğe bağlı)</small></label><input class="input mono" id="cmpCode" maxlength="16" placeholder="Otomatik" style="text-transform:uppercase"></div>' +
            '</div>' +
            '<div class="cmp-err" id="cmpErr" hidden></div>' +
          '</div>' +
          '<div class="cmp-side">' +
            '<div class="hint mb-8"><b>Müşteri böyle görecek:</b></div>' +
            '<div id="cmpPrev">' + prevHtml() + '</div>' +
            '<div class="cmp-note">' + icon('info', 15) + '<span>İndirim maliyeti <b>işletmeye aittir</b>. Platform kampanyanızı ana sayfada ve “Kuponlarım” ekranında ek görünürlükle gösterir.</span></div>' +
          '</div>' +
        '</div>',
      foot: '<button type="button" class="btn" data-p="modal-close">Vazgeç</button><button type="button" class="btn primary lg" id="cmpSave">' + icon('check', 17) + 'Kampanyayı Yayınla</button>',
      onMount: (el) => {
        const q = (s) => el.querySelector(s);
        const bind = (sel, key, isNum) => { const n = q(sel); n.addEventListener('input', () => { d[key] = isNum ? n.value : n.value; refreshPreview(el); }); };
        bind('#cmpTitle', 'title'); bind('#cmpDesc', 'desc'); bind('#cmpVal', 'value'); bind('#cmpMax', 'maxDiscount'); bind('#cmpMin', 'minOrder'); bind('#cmpLimit', 'usageLimit'); bind('#cmpPer', 'perUser'); bind('#cmpCode', 'code');
        q('#cmpType').addEventListener('click', (e) => { const b = e.target.closest('[data-type]'); if (!b) return; d.type = b.getAttribute('data-type'); q('#cmpType').querySelectorAll('button').forEach(x => x.classList.toggle('active', x === b)); refreshPreview(el); });
        q('#cmpDur').addEventListener('click', (e) => { const b = e.target.closest('[data-hours]'); if (!b) return; d.hours = Number(b.getAttribute('data-hours')); q('#cmpDur').querySelectorAll('button').forEach(x => x.classList.toggle('active', x === b)); refreshPreview(el); });
        refreshPreview(el);
        const save = q('#cmpSave'); const err = q('#cmpErr');
        save.addEventListener('click', async () => {
          err.hidden = true;
          const title = String(d.title || '').trim();
          if (!title) { err.hidden = false; err.textContent = 'Kampanya başlığı gerekli.'; q('#cmpTitle').focus(); return; }
          const value = Number(d.value) || 0;
          if (d.type === 'percent' && (value <= 0 || value > 90)) { err.hidden = false; err.textContent = 'Yüzde indirim 1 ile 90 arasında olmalı.'; q('#cmpVal').focus(); return; }
          if (d.type === 'fixed' && value <= 0) { err.hidden = false; err.textContent = 'İndirim tutarı 0’dan büyük olmalı.'; q('#cmpVal').focus(); return; }
          const body = {
            title, desc: String(d.desc || '').trim() || undefined, type: d.type, value: d.type === 'freeDelivery' ? 0 : value,
            maxDiscount: d.type === 'percent' ? Math.max(0, Number(d.maxDiscount) || 0) || null : null,
            minOrder: Math.max(0, Number(d.minOrder) || 0), expiresInHours: d.hours,
            usageLimit: Math.max(1, Math.round(Number(d.usageLimit) || 100)), perUser: Math.max(1, Math.round(Number(d.perUser) || 1)),
            code: String(d.code || '').trim().toUpperCase() || undefined
          };
          S.setBusy(save, true, 'Yayınlanıyor…');
          try {
            const res = await P.post('/api/partner/coupons', body);
            P.state.coupons = P.state.coupons || [];
            if (!P.state.coupons.some(c => c.code === res.coupon.code)) P.state.coupons.unshift(res.coupon);
            P.closeModal();
            try { S.sound.success(); } catch (e2) {}
            toast('Kampanya yayınlandı! Kod: ' + res.coupon.code, 'success', 4000);
            P.scheduleRender();
          } catch (e2) { S.setBusy(save, false); err.hidden = false; err.textContent = e2.message; }
        });
        setTimeout(() => q('#cmpTitle').focus(), 120);
      }
    });
  }

  P.views.campaigns = {
    title: 'Kampanyalar',
    sub: 'Kendi indirim ve fırsatlarınızı oluşturun — müşteriler kuponlar ekranında görsün',
    render(root) {
      const list = (P.state.coupons || []).slice().sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
      const activeCount = list.filter(c => couponState(c)[0] === 'Aktif').length;
      root.innerHTML =
        '<div class="card pad cmp-top">' +
          '<div class="cmp-info">' +
            '<div class="card-title">' + icon('tag', 18) + ' İşletme kampanyaları <span class="cnt">' + list.length + '</span></div>' +
            '<div class="card-sub">Aktif kampanya: <b>' + activeCount + '</b> · İndirim maliyeti işletmeye aittir; platform ek görünürlük sağlar.</div>' +
          '</div>' +
          '<button type="button" class="btn primary lg" id="newCampaign">' + icon('plus', 18) + 'Yeni Kampanya</button>' +
        '</div>' +
        '<div class="cpn-list mt-16">' + (list.length ? list.map(couponCard).join('') : '<div class="card pad"><div class="empty big"><div class="empty-ic">' + icon('tag', 34) + '</div><strong>Henüz kampanyanız yok</strong><span>“Yeni Kampanya” ile ilk fırsatınızı oluşturun. Örn. sakin saatlerde %15 indirim.</span><button type="button" class="btn primary" id="newCampaignEmpty">' + icon('plus', 17) + 'Yeni Kampanya Oluştur</button></div></div>') + '</div>';
      root.querySelector('#newCampaign').addEventListener('click', openCampaignModal);
      const e2 = root.querySelector('#newCampaignEmpty'); if (e2) e2.addEventListener('click', openCampaignModal);
    }
  };
})();
