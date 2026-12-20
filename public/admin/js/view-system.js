/* SOFRA Yönetim - Destek Merkezi, Ayarlar, Denetim Kaydı, Roller ve Yetkiler */
(function () {
  'use strict';
  const S = window.Sofra, Adm = window.Adm;
  const esc = S.esc, money = S.money, icon = S.icon;
  const Views = Adm.Views, actions = Adm.actions, forms = Adm.forms, changes = Adm.changes, inputs = Adm.inputs;

  /* ================================================================== */
  /* DESTEK MERKEZİ                                                      */
  /* ================================================================== */
  const CANNED = [
    'Merhaba, yaşadığınız durum için çok üzgünüz. İşletmeyle hemen iletişime geçiyoruz, en kısa sürede dönüş yapacağız.',
    'Talebiniz için teşekkürler. Kontrol ettik; eksik/sorunlu ürün için hesabınıza 3 € tazminat kuponu tanımlandı.',
    'Bilgilendirmeniz için teşekkür ederiz. Talebiniz ilgili ekibe iletildi, çözüm sürecini buradan takip edebilirsiniz.'
  ];
  const PRIO = { high: { t: 'Yüksek', c: 'c-red' }, normal: { t: 'Normal', c: 'c-amber' }, low: { t: 'Düşük', c: 'c-gray' } };

  Views.support = {
    render() {
      const st = Adm.state;
      const tickets = st.tickets.slice().sort((a, b) => ((a.status === 'open') - (b.status === 'open')) * -1 || new Date(b.updatedAt || b.createdAt) - new Date(a.updatedAt || a.createdAt));
      let sel = tickets.find((t) => t.id === Adm.ui.ticketId) || tickets.find((t) => t.status === 'open') || tickets[0] || null;
      Adm.ui.ticketId = sel ? sel.id : null;
      const openCnt = tickets.filter((t) => t.status === 'open').length;

      const list = tickets.length ? '<div class="tk-list">' + tickets.map((t) => {
        const last = t.messages && t.messages.length ? t.messages[t.messages.length - 1] : null;
        const p = PRIO[t.priority] || PRIO.normal;
        return '<button type="button" class="tk-item' + (sel && sel.id === t.id ? ' active' : '') + '" data-act="ticket-select" data-id="' + t.id + '">' +
          '<div class="row between gap-6"><span class="row gap-6"><span class="chip ' + p.c + '" style="padding:2px 7px;font-size:10.5px">' + p.t + '</span>' + Adm.stChip(t.status) + '</span><span class="tiny muted">' + S.timeAgo(t.updatedAt || t.createdAt, Adm.lang) + '</span></div>' +
          '<div class="tk-sub">' + esc(t.subject) + '</div><div class="tiny muted">' + esc(t.userName) + ' · ' + esc(t.category || 'Genel') + (t.orderId ? ' · ' + esc((st.orders.find((o) => o.id === t.orderId) || {}).no || '') : '') + '</div>' +
          '<div class="tk-snip clamp2">' + esc(last ? last.text : '') + '</div></button>';
      }).join('') + '</div>' : Adm.empty('message', 'Destek talebi yok', 'Müşteri uygulamasından gelen sorun bildirimleri burada listelenir.');

      let thread = '<div class="card pad">' + Adm.empty('headphones', 'Bilet seçin') + '</div>';
      if (sel) {
        const o = sel.orderId ? st.orders.find((x) => x.id === sel.orderId) : null;
        thread = '<div class="card tk-thread" style="overflow:hidden">' +
          '<div class="card-head" style="padding:14px 18px;border-bottom:1px solid var(--line-2);flex-wrap:wrap">' +
            '<div class="grow"><div class="card-title">' + esc(sel.subject) + '</div><div class="card-sub">' + esc(sel.userName) + ' · ' + esc(sel.category || 'Genel') + ' · açılış ' + S.fmtDateTime(sel.createdAt) + (o ? ' · sipariş ' + esc(o.no) + ' (' + money(o.total) + ')' : '') + '</div></div>' +
            '<div class="row gap-6">' + Adm.stChip(sel.status, true) + (o ? '<button type="button" class="btn sm" data-act="open-order" data-id="' + o.id + '">' + icon('receipt', 14) + 'Sipariş</button>' : '') +
              (sel.status === 'open' ? '<button type="button" class="btn green sm" data-act="ticket-status" data-id="' + sel.id + '" data-status="closed">' + icon('check', 14) + 'Çözüldü & Kapat</button>' : '<button type="button" class="btn sm" data-act="ticket-status" data-id="' + sel.id + '" data-status="open">' + icon('refresh', 14) + 'Yeniden Aç</button>') +
            '</div></div>' +
          '<div class="tk-msgs" id="tk-msgs">' + (sel.messages || []).map((m) => '<div class="bubble' + (m.from === 'support' ? ' me' : '') + '"><div>' + esc(m.text) + '</div><div class="b-meta">' + (m.from === 'support' ? esc(m.by || 'Destek') : esc(sel.userName)) + ' · ' + S.fmtDateTime(m.at) + '</div></div>').join('') + '</div>' +
          (Adm.can('support') ?
          '<div class="canned">' + CANNED.map((c, i) => '<button type="button" data-act="canned" data-text="' + esc(c) + '">Hazır yanıt ' + (i + 1) + '</button>').join('') + '</div>' +
          '<form class="tk-reply" data-form="ticket-reply" data-id="' + sel.id + '"><textarea class="textarea" name="text" id="tk-reply-text" rows="2" placeholder="Müşteriye yanıt yazın…" required></textarea>' +
            '<div class="row between"><span class="hint">' + icon('info', 12) + ' İlk yanıt hedefi: 15 dk (çalışma saatlerinde)</span><button type="submit" class="btn primary">' + icon('send', 15) + 'Gönder</button></div></form>'
          : '<div class="hint" style="padding:12px 16px">' + icon('lock', 13) + ' Yanıt yazmak için destek yetkisi gerekir.</div>') +
        '</div>';
      }
      return '<div class="page-head"><div><h2>Destek merkezi</h2><p>' + openCnt + ' açık bilet · ' + tickets.length + ' toplam · ' + tickets.filter((t) => t.priority === 'high' && t.status === 'open').length + ' yüksek öncelikli</p></div></div>' +
        '<div class="ticket-grid"><div>' + list + '</div><div>' + thread + '</div></div>';
    },
    mount() {
      const box = document.getElementById('tk-msgs'); if (box) box.scrollTop = box.scrollHeight;
    }
  };

  actions['ticket-select'] = (el) => { Adm.ui.ticketId = el.dataset.id; Adm.render(); };
  actions['canned'] = (el) => { const ta = document.getElementById('tk-reply-text'); if (ta) { ta.value = el.dataset.text; ta.focus(); } };
  actions['ticket-status'] = async (el) => {
    const r = await Adm.post('/api/admin/tickets/' + el.dataset.id + '/reply', { status: el.dataset.status }, el.dataset.status === 'closed' ? 'Bilet kapatıldı' : 'Bilet yeniden açıldı');
    if (!r) return; Adm.mutate(Adm.state.tickets, r.ticket); Adm._animKey = Adm.view; Adm.render();
  };
  forms['ticket-reply'] = async function (d, form) {
    if (!d.text) return;
    const r = await Adm.post('/api/admin/tickets/' + form.dataset.id + '/reply', { text: d.text });
    if (!r) return; Adm.mutate(Adm.state.tickets, r.ticket); Adm._animKey = Adm.view; Adm.render();
  };

  /* ================================================================== */
  /* AYARLAR                                                             */
  /* ================================================================== */
  const FLAGS = [
    ['loyalty', 'Sofra Puan', 'Her siparişte puan kazandırır; puana ücretsiz teslimat / indirim'],
    ['joker', 'Sofra Joker', 'İşletmenin boş saatlerinde süreli sürpriz indirim'],
    ['cardPayment', 'Kartla ödeme', 'Uygulama içi online kart ödemesi (token bazlı)'],
    ['mixedCart', 'Karma sepet', 'Aynı turda yemek + market + fırın tek siparişte'],
    ['tip', 'Bahşiş', 'Kuryeye sipariş sırasında bahşiş verme'],
    ['review', 'Puan & yorum', 'Teslim sonrası restoran ve kurye değerlendirmesi'],
    ['waitlist', 'Bekleme listesi', 'Hizmet dışı köylerden talep toplama (genişleme sinyali)']
  ];
  Views.settings = {
    render() {
      const st = Adm.state, s = st.settings, f = s.features || {}, cr = s.crisis || { active: false, zoneIds: [], message: '' }, jk = s.joker || {};
      const canEdit = Adm.can('settings') || Adm.user.role === 'superadmin';

      const flags = '<div class="col gap-8">' + FLAGS.map((fl) => '<div class="row between gap-12" style="padding:9px 0;border-bottom:1px dashed var(--line-2)"><div class="grow"><div class="semibold" style="font-size:14px">' + fl[1] + '</div><div class="tiny muted">' + fl[2] + '</div></div>' +
        '<label class="sw green"><input type="checkbox" data-change="feature-flag" data-key="' + fl[0] + '"' + (f[fl[0]] ? ' checked' : '') + (canEdit ? '' : ' disabled') + '><span class="sw-ui"></span></label></div>').join('') + '</div>';

      return '<div class="page-head"><div><h2>Platform ayarları</h2><p>Özellik anahtarları, kriz modu ve ekip — değişiklikler anında tüm uygulamalara yayınlanır</p></div></div>' +
        '<div class="grid g2">' +
          '<div class="card pad"><div class="card-title">' + icon('sliders', 17) + 'Özellik anahtarları (feature flags)</div><div class="card-sub mb-12">Tek tıkla aç / kapat. Kapatılan özellik müşteri uygulamasında gizlenir.</div>' + flags + '</div>' +
          '<div class="col gap-16">' +
            '<div class="card pad"><div class="card-title">' + icon('snow', 17) + 'Kriz & kış modu</div><div class="card-sub mb-12">Kar, buzlanma veya yol kapanmasında bölgeyi geçici olarak hizmet dışı bırakın. Müşteri uygulamasında otomatik banner çıkar.</div>' +
              '<form data-form="settings-crisis" class="col gap-12">' +
                '<label class="sw"><input type="checkbox" name="active"' + (cr.active ? ' checked' : '') + '><span class="sw-ui"></span><span class="sw-label">Kriz modu aktif</span></label>' +
                '<div class="field"><label>Etkilenen bölgeler</label><div class="row wrap gap-14">' + st.zones.map((z) => '<label class="sw"><input type="checkbox" name="z_' + z.id + '" data-multi="zoneIds" value="' + z.id + '"' + ((cr.zoneIds || []).indexOf(z.id) >= 0 ? ' checked' : '') + '><span class="sw-ui"></span><span class="sw-label">' + esc(z.name.tr) + '</span></label>').join('') + '</div></div>' +
                '<div class="field"><label>Müşteriye gösterilecek mesaj</label><textarea class="textarea" name="message" rows="2" placeholder="Örn. Yoğun kar yağışı nedeniyle köy turları 1 saat gecikebilir.">' + esc(cr.message || '') + '</textarea></div>' +
                (canEdit ? '<div class="row" style="justify-content:flex-end"><button type="submit" class="btn primary">' + icon('check', 15) + 'Kriz ayarlarını kaydet</button></div>' : '') +
              '</form></div>' +
            '<div class="card pad"><div class="card-title">' + icon('zap', 17) + 'Joker kampanyası</div><div class="card-sub mb-12">Müşteri uygulamasının ana sayfasında geri sayımlı olarak gösterilir.</div>' +
              '<form data-form="settings-joker" class="col gap-12">' +
                '<label class="sw"><input type="checkbox" name="active"' + (jk.active ? ' checked' : '') + '><span class="sw-ui"></span><span class="sw-label">Joker yayında</span></label>' +
                '<div class="grid g3" style="gap:10px">' +
                  '<div class="field"><label>İndirim %</label><input class="input" type="number" name="percent" min="1" max="60" value="' + (jk.percent || 15) + '"></div>' +
                  '<div class="field"><label>Azami (€)</label><input class="input" type="number" step="0.5" name="maxDiscount" min="0" value="' + (jk.maxDiscount || 3) + '"></div>' +
                  '<div class="field"><label>Min. sepet (€)</label><input class="input" type="number" step="0.5" name="minOrder" min="0" value="' + (jk.minOrder || 10) + '"></div>' +
                '</div>' +
                (canEdit ? '<div class="row" style="justify-content:flex-end"><button type="submit" class="btn primary">' + icon('check', 15) + 'Joker’i kaydet</button></div>' : '') +
              '</form></div>' +
            '<div class="card pad"><div class="card-title">' + icon('truck', 17) + 'Genel kurallar</div><div class="card-sub mb-12">Ücretsiz teslimat eşiği ve puan kuralları</div>' +
              '<form data-form="settings-general" class="col gap-12">' +
                '<div class="grid g3" style="gap:10px">' +
                  '<div class="field"><label>Ücretsiz teslimat eşiği (€)</label><input class="input" type="number" name="freeDeliveryThreshold" min="0" value="' + (s.freeDeliveryThreshold || 0) + '"></div>' +
                  '<div class="field"><label>€ başına puan</label><input class="input" type="number" name="pointsPerEuro" min="0" max="20" value="' + (s.pointsPerEuro || 2) + '"></div>' +
                  '<div class="field"><label>Destek telefonu</label><input class="input" name="supportPhone" value="' + esc(s.supportPhone || '') + '"></div>' +
                '</div>' +
                (canEdit ? '<div class="row" style="justify-content:flex-end"><button type="submit" class="btn primary">' + icon('check', 15) + 'Kaydet</button></div>' : '') +
              '</form></div>' +
          '</div>' +
        '</div>' +

        '<div class="grid g-2-1 mt-16">' +
          '<div class="card"><div class="card-head"><div><div class="card-title">' + icon('users', 17) + 'Ekip & yönetici hesapları</div><div class="card-sub">Rol atamaları "Roller ve Yetkiler" bölümündeki matrise göre yapılır</div></div></div>' +
            '<div class="card-body"><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Ad</th><th>E-posta</th><th>Rol</th><th>2FA</th><th>Son giriş</th></tr></thead><tbody>' +
              st.adminUsers.map((u) => '<tr><td><div class="row gap-8">' + Adm.avatar(u.name, 'sm') + '<b>' + esc(u.name) + '</b></div></td><td>' + esc(u.email) + '</td><td><span class="chip ' + (u.role === 'superadmin' ? 'c-orange' : 'c-blue') + '">' + esc(u.title) + '</span></td><td>' + (u.twoFA ? '<span class="chip c-green">' + icon('shieldCheck', 12) + 'Açık</span>' : '<span class="chip c-gray">Kapalı</span>') + '</td><td class="sub">' + (u.lastLogin ? S.timeAgo(u.lastLogin, Adm.lang) : '—') + '</td></tr>').join('') +
            '</tbody></table></div></div></div>' +
          '<div class="card pad" style="border-color:color-mix(in srgb, var(--red) 30%, var(--line))"><div class="card-title">' + icon('alert', 17) + 'Demo verisi</div><div class="card-sub mb-12">Tüm sipariş, işletme, kupon ve kullanıcı verileri örnek tohum verisiyle sıfırlanır. Bu işlem geri alınamaz.</div>' +
            (Adm.user.role === 'superadmin' ? '<button type="button" class="btn danger-soft" data-act="reset-demo">' + icon('refresh', 15) + 'Demo verisini sıfırla</button>' : '<div class="hint">' + icon('lock', 13) + ' Yalnızca süper admin yapabilir.</div>') +
          '</div>' +
        '</div>';
    }
  };
  changes['feature-flag'] = async (el) => {
    const r = await Adm.post('/api/admin/settings', { features: { [el.dataset.key]: el.checked } }, (el.checked ? 'Açıldı: ' : 'Kapatıldı: ') + el.dataset.key);
    if (!r) { el.checked = !el.checked; return; }
    Adm.state.settings = Object.assign({}, Adm.state.settings, r.settings || {});
    Adm._animKey = Adm.view; Adm.render();
  };
  forms['settings-crisis'] = async function (d, form) {
    const zoneIds = (d.zoneIds || []);
    const active = !!(form.querySelector('[name=active]') && form.querySelector('[name=active]').checked);
    const r = await Adm.post('/api/admin/settings', { crisis: { active: active, zoneIds: zoneIds, message: d.message || '' } }, active ? 'Kriz modu güncellendi ve yayınlandı' : 'Kriz modu kapatıldı');
    if (!r) return; Adm.state.settings = Object.assign({}, Adm.state.settings, r.settings || {}); Adm.render();
  };
  forms['settings-joker'] = async function (d, form) {
    const active = !!(form.querySelector('[name=active]') && form.querySelector('[name=active]').checked);
    const body = { joker: { active: active, percent: Number(d.percent) || 15, maxDiscount: Number(d.maxDiscount) || 0, minOrder: Number(d.minOrder) || 0 } };
    const r = await Adm.post('/api/admin/settings', body, 'Joker kampanyası güncellendi');
    if (!r) return; Adm.state.settings = Object.assign({}, Adm.state.settings, r.settings || {}); Adm.render();
  };
  forms['settings-general'] = async function (d) {
    const r = await Adm.post('/api/admin/settings', { freeDeliveryThreshold: Number(d.freeDeliveryThreshold) || 0, pointsPerEuro: Number(d.pointsPerEuro) || 0, supportPhone: d.supportPhone }, 'Ayarlar kaydedildi');
    if (!r) return; Adm.state.settings = Object.assign({}, Adm.state.settings, r.settings || {}); Adm.render();
  };
  actions['reset-demo'] = () => {
    Adm.confirm('Demo verisini sıfırla', 'Tüm siparişler, işletmeler, kuponlar, kullanıcılar ve ayarlar örnek veriyle yeniden oluşturulacak. <b>Bu işlem geri alınamaz.</b>', 'Evet, sıfırla', 'danger', async () => {
      const r = await Adm.post('/api/admin/reset-demo', {}, 'Demo verisi sıfırlandı');
      if (!r) return;
      Adm.ui.alerts = []; Adm.ui.alertsRead = 0; Adm.ui.selectedOrder = null; Adm.f.zones.date = '';
      await Adm.reload();
    });
  };

  /* ================================================================== */
  /* DENETİM KAYDI                                                       */
  /* ================================================================== */
  Views.audit = {
    render() {
      const f = Adm.f.audit; const all = Adm.state.auditLog || [];
      const q = (f.q || '').toLocaleLowerCase('tr');
      const list = q ? all.filter((a) => (a.user + ' ' + a.role + ' ' + a.action + ' ' + (a.entity || '') + ' ' + (a.detail || '')).toLocaleLowerCase('tr').includes(q)) : all;
      const table = '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Zaman</th><th>Kullanıcı</th><th>Rol</th><th>İşlem</th><th>Kayıt</th><th>Detay</th><th>IP</th></tr></thead><tbody>' +
        (list.length ? list.slice(0, 200).map((a) => '<tr><td class="nowrap"><b>' + S.fmtDateTime(a.at) + '</b><div class="sub" data-ago="' + a.at + '">' + S.timeAgo(a.at, Adm.lang) + '</div></td>' +
          '<td><div class="row gap-6">' + Adm.avatar(a.user, 'sm') + '<span class="semibold">' + esc(a.user) + '</span></div></td><td><span class="chip c-gray">' + esc(a.role || '—') + '</span></td>' +
          '<td class="semibold">' + esc(a.action) + '</td><td><span class="chip c-orange">' + esc(a.entity || '—') + '</span></td><td class="sub" style="max-width:340px">' + esc(a.detail || '') + '</td><td class="sub mono">' + esc(a.ip || '—') + '</td></tr>').join('') : '<tr><td colspan="7">' + Adm.empty('fileText', 'Kayıt bulunamadı') + '</td></tr>') + '</tbody></table></div>';
      return '<div class="page-head"><div><h2>Denetim kaydı</h2><p>' + all.length + ' kayıt · tüm kritik işlemler silinemeden saklanır (kim, ne zaman, eski → yeni değer)</p></div>' +
        '<div class="search-box" style="width:280px;max-width:100%">' + icon('search', 16) + '<input class="input" data-change="audit-q" value="' + esc(f.q) + '" placeholder="Kullanıcı, işlem, kayıt ara…"></div></div>' + table;
    }
  };
  changes['audit-q'] = (el) => { Adm.f.audit.q = el.value; Adm.render(); };

  /* ================================================================== */
  /* ROLLER VE YETKİLER                                                  */
  /* ================================================================== */
  const PERM_LABEL = {
    '*': 'Tüm yetkiler (sınırsız)', dashboard: 'Pano', dispatch: 'Canlı operasyon & kurye atama', orders: 'Sipariş yönetimi', 'orders.view': 'Siparişleri görüntüleme',
    operator: 'Operatör sipariş girişi', customers: 'Müşteri yönetimi (CRM)', 'customers.view': 'Müşterileri görüntüleme', support: 'Destek merkezi', finance: 'Finans & hakediş',
    reports: 'Raporlar & analiz', campaigns: 'Kampanya & kupon yönetimi', 'campaigns.view': 'Kampanyaları görüntüleme', content: 'İçerik yönetimi', notifications: 'Bildirim gönderme',
    settings: 'Platform ayarları', manage: 'İşletme, menü, bölge & tur yönetimi', couriers: 'Kurye yönetimi & nakit mutabakatı', 'couriers.view': 'Kuryeleri görüntüleme',
    'merchants.view': 'İşletmeleri görüntüleme', audit: 'Denetim kaydı', roles: 'Rol & yetki yönetimi'
  };
  const ROLE_DESC = {
    superadmin: 'Şirket sahibi / teknik yönetici. Her modüle, ayarlara, rol atamalarına ve demo sıfırlamaya tam erişim.',
    operator: 'Günlük operasyon: canlı pano, siparişler, telefon siparişi girişi, işletme/menü/bölge/tur yönetimi, kuryeler, müşteri desteği.',
    finance: 'Mali işler: finans, hakediş, raporlar, sipariş ve işletme verilerini görüntüleme, denetim kaydı. Operasyon düzenlemesi yapamaz.',
    marketing: 'Kampanya ve kuponlar, bildirimler, içerik/bannerlar, raporlar, müşterileri görüntüleme ve denetim kaydı. Finans erişimi yok.'
  };
  const ROLE_COLOR = { superadmin: '#E8590C', operator: '#2F7FE8', finance: '#2B8A5C', marketing: '#7C5CFC' };
  Views.roles = {
    render() {
      const defs = Adm.state.roleDefs || {};
      const cards = Object.keys(defs).map((k) => {
        const r = defs[k]; const perms = r.perms || []; const col = ROLE_COLOR[k] || '#8A7F73';
        const count = (Adm.state.adminUsers || []).filter((u) => u.role === k).length;
        return '<div class="role-card" style="border-top:4px solid ' + col + '">' +
          '<div class="row between"><div class="row gap-10"><span class="c-ava" style="background:' + col + '">' + icon(k === 'superadmin' ? 'shield' : k === 'operator' ? 'headphones' : k === 'finance' ? 'wallet' : 'megaphone', 20) + '</span><div><b style="font-size:16px">' + esc(r.label) + '</b><div class="tiny muted">' + count + ' kullanıcı · ' + perms.length + ' yetki</div></div></div></div>' +
          '<div class="small muted" style="line-height:1.55">' + esc(ROLE_DESC[k] || '') + '</div>' +
          '<div class="row wrap gap-6">' + perms.map((p) => '<span class="perm-chip' + (p === '*' ? ' all' : '') + '">' + esc(PERM_LABEL[p] || p) + '</span>').join('') + '</div>' +
          '<div class="od-sec"><h5>' + icon('users', 13) + 'Bu roldeki kullanıcılar</h5>' + ((Adm.state.adminUsers || []).filter((u) => u.role === k).map((u) => '<div class="row gap-8" style="padding:3px 0"><span class="avatar sm" style="background:' + col + '20;color:' + col + '">' + esc(Adm.initials(u.name)) + '</span><div class="grow"><div class="semibold" style="font-size:13px">' + esc(u.name) + '</div><div class="tiny muted">' + esc(u.email) + '</div></div>' + (u.twoFA ? '<span class="chip c-green">2FA</span>' : '') + '</div>').join('') || '<div class="hint">Henüz kullanıcı yok.</div>') + '</div>' +
        '</div>';
      }).join('');
      const matrix = Object.keys(PERM_LABEL).filter((p) => p !== '*').map((p) => '<tr><td class="semibold">' + esc(PERM_LABEL[p]) + '</td>' + Object.keys(defs).map((k) => { const ok = (defs[k].perms || []).includes('*') || (defs[k].perms || []).includes(p); return '<td class="center">' + (ok ? '<span class="bg-green">' + icon('check', 16) + '</span>' : '<span class="muted">—</span>') + '</td>'; }).join('') + '</tr>').join('');
      return '<div class="page-head"><div><h2>Roller ve yetkiler</h2><p>Rol tabanlı erişim: arayüzde gizlenen her işlem sunucuda da ayrıca doğrulanır</p></div></div>' +
        '<div class="role-grid">' + cards + '</div>' +
        '<div class="card mt-20"><div class="card-head"><div><div class="card-title">' + icon('shieldCheck', 17) + 'Yetki matrisi</div><div class="card-sub">Modül bazında rol karşılaştırması</div></div></div><div class="card-body"><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Yetki</th>' + Object.keys(defs).map((k) => '<th class="center">' + esc(defs[k].label) + '</th>').join('') + '</tr></thead><tbody>' + matrix + '</tbody></table></div>' +
        '<div class="hint mt-12">' + icon('info', 13) + ' Veri kapsamı: operatör ve pazarlama yalnızca kendi modülleriyle sınırlıdır. Tüm kritik işlemler (fiyat, komisyon, iptal, iade, ayar) denetim kaydına yazılır.</div></div></div>';
    }
  };
})();
