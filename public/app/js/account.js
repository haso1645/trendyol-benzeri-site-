/* SOFRA Musteri Uygulamasi - Profil, Giris, Adresler, Kuponlar, Puan, Ayarlar, Destek */
(function () {
  'use strict';
  const A = window.A, S = A.S, t = A.t, L3 = A.L3, ic = A.ic, esc = A.esc, money = A.money, r2 = A.r2, $ = A.$, $$ = A.$$;
  const Sf = window.Sofra, toast = Sf.toast, sound = Sf.sound;

  function head(title, right) { return '<div class="topbar"><h2 style="text-align:left;padding-left:4px;font-size:21px">' + esc(title) + '</h2>' + (right || '') + '</div>'; }
  function topbar(title, right) { return '<div class="topbar"><button class="icon-btn" onclick="A.back()" aria-label="' + esc(t('back')) + '">' + ic('chevronLeft', 20) + '</button><h2>' + esc(title) + '</h2>' + (right || '<span class="tb-spacer"></span>') + '</div>'; }
  const initials = (name) => String(name || '?').trim().split(/\s+/).map(x => x[0]).slice(0, 2).join('').toLocaleUpperCase('tr');
  const avatarHtml = (u, cls) => u && u.avatar ? '<div class="' + cls + '"><img src="' + esc(u.avatar) + '" alt=""></div>' : '<div class="' + cls + '">' + esc(initials(u ? u.name : '?')) + '</div>';

  /* ================= PROFIL SEKMESI ================= */
  A.screens.profile = {
    render(el) {
      const u = S.data.user; const nf = (S.data.notifications || []).length;
      if (!u) {
        el.innerHTML =
          '<div class="profile-hero" style="background:linear-gradient(140deg,#E8590C,#B93F06 70%,#8A2E04)">' +
            '<div class="row" style="gap:12px;position:relative;z-index:1"><div class="profile-ava" style="background:rgba(255,255,255,.2)">' + ic('user', 26) + '</div>' +
            '<div><b style="font-size:19px;font-weight:800;display:block">' + esc(t('pf.guest')) + '</b><small style="opacity:.85">' + esc(t('pf.guestSub')) + '</small></div></div>' +
            '<p style="margin:14px 0 12px;font-size:13.5px;opacity:.92;position:relative;z-index:1;line-height:1.5">' + esc(t('pf.loginSub')) + '</p>' +
            '<button class="btn block" style="background:#fff;color:#B93F06;border:0;position:relative;z-index:1" onclick="A.openLogin(\'profile\')">' + ic('user', 18) + ' ' + esc(t('pf.login')) + '</button>' +
          '</div>' +
          '<div class="menu-list">' +
            row('tag', 'brand', t('pf.coupons'), "A.go('coupons')", '', (S.data.coupons || []).length || '') +
            row('globe', 'blue', t('st.language'), 'A.openLangSheet()', "A.L3({tr:'Türkçe',bg:'Български',en:'English'})") +
            row('headphones', 'green', t('pf.support'), "A.go('support')") +
            row('settings', 'violet', t('pf.settings'), "A.go('settings')") +
          '</div>' + footer();
        return;
      }
      const myOrders = S.data.orders || [];
      const activeN = myOrders.filter(o => A.ACTIVE.includes(o.status)).length;
      const favN = (u.favorites || []).length;
      const couponN = (u.coupons || []).length;
      el.innerHTML =
        '<div class="profile-hero">' +
          '<div class="row" style="gap:12px;position:relative;z-index:1">' + avatarHtml(u, 'profile-ava') +
            '<div class="grow"><b style="font-size:19px;font-weight:800;display:block;line-height:1.2">' + esc(u.name) + '</b><small style="opacity:.85">' + esc(u.phone) + '</small></div>' +
            '<button class="icon-btn glass" onclick="A.go(\'editProfile\')" aria-label="' + esc(t('pf.editProfile')) + '">' + ic('edit', 18) + '</button>' +
          '</div>' +
          '<div class="profile-stats">' +
            '<div><b>' + myOrders.length + '</b><span>' + esc(t('pf.orders')) + '</span></div>' +
            '<div><b>' + (u.points || 0) + '</b><span>' + esc(t('pf.points')) + '</span></div>' +
            '<div><b>' + favN + '</b><span>' + esc(t('pf.favorites')) + '</span></div>' +
          '</div>' +
        '</div>' +
        '<div class="menu-list">' +
          row('mapPin', 'brand', t('pf.addresses'), "A.go('addresses')", '', (u.addresses || []).length || '') +
          row('heart', 'red', t('pf.favorites'), "A.go('favorites')", '', favN || '') +
          row('tag', 'green', t('pf.coupons'), "A.go('coupons')", '', couponN || '') +
          row('sparkles', 'amber', t('pf.points'), "A.go('points')", (u.points || 0) + ' ' + t('common.points')) +
          row('bell', 'blue', t('pf.notifications'), "A.go('notifications')", '', nf || '') +
        '</div>' +
        '<div class="menu-list">' +
          row('headphones', 'green', t('pf.support'), "A.go('support')") +
          row('settings', 'violet', t('pf.settings'), "A.go('settings')") +
        '</div>' +
        '<div class="menu-list">' +
          row('edit', 'brand', t('pf.editProfile'), "A.go('editProfile')") +
          row('logout', 'red', t('pf.logout'), 'A.logout()', '', '', 'danger') +
          row('trash', 'red', t('pf.deleteAccount'), 'A.deleteAccount()', '', '', 'danger') +
        '</div>' + footer();

      function row(icon, color, label, onclick, right, count, cls) {
        return '<button class="menu-row ' + (cls || '') + '" onclick="' + onclick + '">' +
          '<span class="mr-ic ' + color + '">' + ic(icon, 18) + '</span><span>' + esc(label) + '</span>' +
          (count ? '<span class="mr-count">' + esc(count) + '</span>' : '') +
          (right ? '<span class="small muted bold" style="margin-left:auto;font-weight:700">' + esc(right) + '</span>' : '') +
          ic('chevronRight', 17, 'mr-arrow') + '</button>';
      }
      function footer() { return '<div style="text-align:center;padding:14px 20px 26px" class="muted small"><div class="row" style="justify-content:center;gap:6px;margin-bottom:4px">' + Sf.logo(22) + '<b style="color:var(--ink)">SOFRA</b></div>' + esc(t('pf.slogan')) + '<br>' + esc(t('pf.version')) + '</div>'; }
    }
  };

  A.logout = function () {
    A.confirmSheet({ title: t('pf.logout'), text: t('pf.logoutConfirm'), okText: t('pf.logout'), danger: true, icon: 'logout', onOk: async () => {
      A.LS.del('sofra_uid'); A.LS.del('sofra_addr'); S.userId = null; S.addrId = null;
      await A.refreshData(true); A.showTab('profile', { silent: true }); toast(t('pf.logout'));
    } });
  };
  A.deleteAccount = function () {
    if (!S.userId) return;
    A.confirmSheet({ title: t('pf.deleteAccount'), text: t('pf.deleteConfirm'), okText: t('pf.deleteAccount'), danger: true, icon: 'trash', onOk: async () => {
      await A.api('/api/app/profile', { method: 'POST', body: { userId: S.userId, deleteAccount: true } });
      A.LS.del('sofra_uid'); A.LS.del('sofra_addr'); S.userId = null; S.addrId = null;
      await A.refreshData(true); A.showTab('home', { silent: true }); toast(t('pf.deleted'));
    } });
  };

  /* ================= PROFILI DUZENLE ================= */
  A.openEditProfile = function () {
    const u = S.data.user; if (!u) { A.openLogin('profile'); return; }
    S.editProfile = { name: u.name || '', email: u.email || '', avatar: u.avatar || null };
    A.go('editProfile');
  };
  A.screens.editProfile = {
    render(el) {
      const u = S.data.user; if (!u || !S.editProfile) { A.openEditProfile(); return; }
      const ep = S.editProfile;
      el.innerHTML = topbar(t('ep.title'), '<span class="tb-spacer"></span>') +
        '<div class="pad" style="padding-bottom:30px">' +
          '<div style="display:flex;flex-direction:column;align-items:center;gap:8px;margin:6px 0 18px">' +
            (ep.avatar ? '<div class="profile-ava lg"><img src="' + esc(ep.avatar) + '" alt=""></div>' : '<div class="profile-ava lg">' + esc(initials(ep.name || u.name)) + '</div>') +
            '<div class="row" style="gap:8px">' +
              '<button class="btn soft sm" onclick="A.pickAvatar()">' + ic('edit', 15) + ' ' + esc(t('ep.avatarAdd')) + '</button>' +
              (ep.avatar ? '<button class="btn sm" onclick="A.removeAvatar()">' + ic('trash', 15) + '</button>' : '') +
            '</div>' +
            '<small class="muted">' + esc(t('ep.avatar')) + '</small>' +
          '</div>' +
          '<div class="card" style="margin:0 0 12px">' +
            '<div class="field"><label>' + esc(t('ep.name')) + '</label><input class="input" id="epName" maxlength="60" value="' + esc(ep.name) + '" oninput="A.epField(\'name\',this.value)" placeholder="' + esc(t('lg.namePh')) + '"></div>' +
            '<div class="field"><label>' + esc(t('ep.email')) + '</label><input class="input" id="epEmail" type="email" maxlength="80" value="' + esc(ep.email) + '" oninput="A.epField(\'email\',this.value)" placeholder="ornek@eposta.com"></div>' +
            '<div class="field" style="margin-bottom:4px"><label>' + esc(t('ep.phone')) + '</label><input class="input" value="' + esc(u.phone) + '" disabled style="opacity:.6"><small class="muted" style="font-size:11.5px">' + esc(t('ep.phoneNote')) + '</small></div>' +
          '</div>' +
          '<div class="card" style="margin:0 0 12px"><h4>' + ic('globe', 17) + esc(t('ep.lang')) + '</h4><div class="seg">' +
            ['tr', 'bg', 'en'].map(l => '<button class="' + (A.lang() === l ? 'on' : '') + '" onclick="A.setLang(\'' + l + '\')">' + esc(t('lang.' + l)) + '</button>').join('') + '</div></div>' +
          '<div class="card" style="margin:0 0 14px"><h4>' + ic('phone', 17) + esc(t('co.address')) + '</h4><button class="btn soft sm block" onclick="A.go(\'addresses\')">' + ic('mapPin', 15) + ' ' + esc(t('pf.addresses')) + ' <span class="muted">(' + ((u.addresses || []).length) + ')</span></button></div>' +
          '<div class="small muted" style="text-align:center;margin-bottom:12px">' + esc(t('ep.member', { date: Sf.fmtDate(u.createdAt, true) })) + '</div>' +
          '<button class="btn primary block" id="epSave" onclick="A.saveProfile(this)">' + ic('check', 18) + ' ' + esc(t('save')) + '</button>' +
        '</div>';
    }
  };
  A.epField = function (k, v) { if (S.editProfile) S.editProfile[k] = v; };
  A.pickAvatar = async function () {
    const data = await Sf.pickImage({ max: 320, quality: 0.82 });
    if (!data || !S.editProfile) return;
    S.editProfile.avatar = data; sound.pop(); A.refreshTop();
  };
  A.removeAvatar = function () { if (S.editProfile) { S.editProfile.avatar = null; A.refreshTop(); } };
  A.saveProfile = async function (btn) {
    const ep = S.editProfile; if (!ep) return;
    const name = (ep.name || '').trim();
    if (!name) { toast(t('ep.nameReq'), 'warn'); return; }
    Sf.setBusy(btn, true);
    const r = await A.api('/api/app/profile', { method: 'POST', body: { userId: S.userId, name, email: (ep.email || '').trim(), avatar: ep.avatar || null } });
    Sf.setBusy(btn, false);
    if (r.ok && r.data.user) { S.data.user = Object.assign({}, S.data.user, r.data.user); S.editProfile = null; sound.success(); toast(t('ep.saved'), 'success'); A.back(); }
    else toast(t('toast.error'), 'error');
  };

  /* ================= FAVORILER ================= */
  A.screens.favorites = {
    render(el) {
      const u = S.data.user;
      const favs = u ? (u.favorites || []).map(id => A.merchantById(id)).filter(Boolean) : [];
      el.innerHTML = topbar(t('pf.favorites')) +
        (favs.length ? '<div style="height:6px"></div>' + favs.map((m, i) => A.merchantCard(m, i)).join('')
          : '<div class="empty" style="padding-top:70px"><div class="empty-ic">' + ic('heart', 36) + '</div><h4>' + esc(t('ad.empty')) + '</h4><p>' + esc(t('home.favLogin')) + '</p><button class="btn primary" onclick="A.tab(\'home\')">' + esc(t('cart.browse')) + '</button></div>') +
        '<div style="height:16px"></div>';
    }
  };

  /* ================= KUPONLAR ================= */
  A.screens.coupons = {
    render(el) {
      const u = S.data.user; const owned = (u && u.coupons) || [];
      const all = (S.data.coupons || []).slice().sort((a, b) => (owned.includes(b.code) ? 1 : 0) - (owned.includes(a.code) ? 1 : 0));
      const mine = all.filter(c => owned.includes(c.code));
      const tab = S.couponTab || 'all';
      const list = tab === 'mine' ? mine : all;
      const j = S.data.settings.joker;
      const jokerOn = j && j.active && new Date(j.endsAt).getTime() > Date.now();
      const now = Date.now();
      el.innerHTML = topbar(t('cp.title')) +
        '<div class="row" style="gap:8px;padding:0 16px 12px">' +
          (u ? '<button class="chip' + (tab === 'mine' ? ' on' : '') + '" style="flex:1;justify-content:center" onclick="A.setCouponTab(\'mine\')">' + esc(t('cp.mine')) + ' (' + mine.length + ')</button>' : '') +
          '<button class="chip' + (tab === 'all' ? ' on' : '') + '" style="flex:1;justify-content:center" onclick="A.setCouponTab(\'all\')">' + esc(t('cp.all')) + ' (' + all.length + ')</button>' +
        '</div>' +
        (jokerOn ? '<div class="joker-card" onclick="A.applyJoker()"><div class="joker-ic">🃏</div><div class="grow"><b>' + esc(L3(j.title)) + '</b><small>' + esc(t('cp.jokerSub')) + ' · ' + esc(t('cp.minOrder', { amount: money(j.minOrder) })) + '</small>' +
          '<div class="joker-cd">' + ic('clock', 12) + ' <span data-cd="' + j.endsAt + '" data-cd-done="⏰">' + esc(A.fmtDur(new Date(j.endsAt).getTime() - now)) + '</span></div></div>' +
          '<button class="joker-go" onclick="event.stopPropagation();A.applyJoker()">' + esc(t('cp.take')) + '</button></div>' : '') +
        (list.length ? list.map((c, i) => {
          const v = A.couponValueLabel(c);
          const expired = (c.expiresAt && new Date(c.expiresAt).getTime() < now) || c.used >= c.usageLimit;
          const scope = c.merchantIds && c.merchantIds.length ? t('cp.onlyStore', { name: (A.merchantById(c.merchantIds[0]) || {}).name || '' }) : t('cp.allStores');
          const applied = S.coupon === c.code && S.cart.items.length;
          return '<div class="ticket' + (expired ? ' used' : '') + '" style="animation-delay:' + (i * 45) + 'ms">' +
            '<div class="t-left" style="background:linear-gradient(150deg,' + v.grad[0] + ',' + v.grad[1] + ')"><b>' + esc(v.big) + '</b><span>' + esc(v.small) + '</span></div>' +
            '<div class="t-body">' +
              '<div class="row" style="gap:5px;margin-bottom:4px;flex-wrap:wrap"><span class="pill brand">' + esc(L3(c.badge) || t('cp.title')) + '</span>' + (owned.includes(c.code) ? '<span class="pill green">' + ic('check', 11) + ' ' + esc(t('cp.mine')) + '</span>' : '') + '</div>' +
              '<h5>' + esc(L3(c.title)) + '</h5><p>' + esc(L3(c.desc)) + '</p>' +
              '<div class="row" style="gap:5px;flex-wrap:wrap;margin-bottom:8px"><span class="pill">' + esc(t('cp.minOrder', { amount: money(c.minOrder || 0) })) + '</span><span class="pill">' + esc(scope) + '</span>' + (c.expiresAt ? '<span class="pill">' + esc(t('cp.validUntil', { date: Sf.fmtDate(c.expiresAt) })) + '</span>' : '') + '</div>' +
              '<div class="row" style="gap:8px"><span class="t-code">' + esc(c.code) + '</span>' +
                '<button class="btn sm ' + (applied ? 'green' : 'primary') + ' t-apply" style="margin-left:auto" onclick="A.applyCouponCode(\'' + c.code + '\',true)"' + (expired ? ' disabled' : '') + '>' + esc(expired ? t('cp.expired') : applied ? t('cp.applied') : t('cp.use')) + '</button></div>' +
            '</div></div>';
        }).join('')
          : '<div class="empty" style="padding-top:46px"><div class="empty-ic">' + ic('tag', 36) + '</div><h4>' + esc(t('cp.noCoupons')) + '</h4><p>' + esc(t('cp.noCouponsSub')) + '</p>' + (!u ? '<button class="btn primary" onclick="A.openLogin(\'coupons\')">' + esc(t('pf.login')) + '</button>' : '') + '</div>') +
        '<div style="height:18px"></div>';
    }
  };
  A.setCouponTab = function (x) { S.couponTab = x; sound.tap(); A.refreshTop(); };

  /* ================= SOFRA PUAN ================= */
  A.screens.points = {
    render(el) {
      const u = S.data.user;
      if (!u) { el.innerHTML = topbar(t('pt.title')) + '<div class="empty" style="padding-top:70px"><div class="empty-ic">' + ic('sparkles', 36) + '</div><h4>' + esc(t('pf.login')) + '</h4><p>' + esc(t('pf.loginSub')) + '</p><button class="btn primary" onclick="A.openLogin(\'points\')">' + esc(t('pf.login')) + '</button></div>'; return; }
      const pts = u.points || 0;
      const nextPts = 100 - (pts % 100);
      const hist = (S.data.orders || []).filter(o => o.status === 'delivered').slice().sort((a, b) => (b.deliveredAt || b.createdAt).localeCompare(a.deliveredAt || a.createdAt));
      const perEuro = S.data.settings.pointsPerEuro || 2;
      el.innerHTML = topbar(t('pt.title')) +
        '<div class="points-hero">' +
          '<div style="position:relative;z-index:1"><span>' + esc(t('pf.points')) + '</span><b>' + pts + '</b><span>' + esc(t('pt.balance')) + ' · ' + esc(t('pt.value', { amount: money(pts / 100) })) + '</span>' +
          '<div class="progress" style="margin-top:14px;background:rgba(255,255,255,.28)"><i style="width:' + (pts % 100) + '%;background:#fff"></i></div>' +
          '<div class="small" style="margin-top:6px;opacity:.9;font-weight:700">' + esc(t('pt.next', { points: nextPts })) + '</div></div>' +
        '</div>' +
        '<div class="card"><h4>' + ic('info', 17) + esc(t('pt.how')) + '</h4>' +
          '<div class="row" style="gap:10px;align-items:flex-start;margin-bottom:8px"><span class="mr-ic amber">' + ic('zap', 16) + '</span><span class="small" style="font-weight:600">' + esc(t('pt.rule1').replace('2 puan', perEuro + ' ' + t('common.points')).replace('2 точки', perEuro + ' точки')) + '</span></div>' +
          '<div class="row" style="gap:10px;align-items:flex-start;margin-bottom:8px"><span class="mr-ic green">' + ic('shieldCheck', 16) + '</span><span class="small" style="font-weight:600">' + esc(t('pt.rule2')) + '</span></div>' +
          '<div class="row" style="gap:10px;align-items:flex-start"><span class="mr-ic brand">' + ic('gift', 16) + '</span><span class="small" style="font-weight:600">' + esc(t('pt.rule3')) + '</span></div>' +
        '</div>' +
        '<div class="section-head"><h3>' + esc(t('pt.history')) + '</h3></div>' +
        (hist.length ? '<div class="card">' + hist.slice(0, 15).map(o => {
          const pe = o.pointsEarned || Math.floor((o.total || 0) * perEuro);
          return '<div class="pts-row"><span class="mr-ic brand">' + (o.merchantEmoji || '🍽️') + '</span><div class="grow"><b style="font-size:13.5px;font-weight:800;display:block">' + esc(o.merchantName) + '</b><small class="muted">' + esc(o.no + ' · ' + Sf.fmtDate(o.deliveredAt || o.createdAt)) + '</small></div><b style="color:var(--green);font-weight:800">+' + pe + '</b></div>';
        }).join('') + '</div>'
          : '<div class="empty"><div class="empty-ic">' + ic('sparkles', 32) + '</div><h4>' + esc(t('pt.empty')) + '</h4><p>' + esc(t('pt.emptySub')) + '</p><button class="btn primary" onclick="A.tab(\'home\')">' + esc(t('cart.browse')) + '</button></div>') +
        '<div style="height:18px"></div>';
    }
  };

  /* ================= ADRESLER ================= */
  A.screens.addresses = {
    render(el) {
      const u = S.data.user;
      if (!u) { el.innerHTML = topbar(t('ad.title')) + '<div class="empty" style="padding-top:70px"><div class="empty-ic">' + ic('mapPin', 36) + '</div><h4>' + esc(t('pf.login')) + '</h4><p>' + esc(t('ad.loginReq')) + '</p><button class="btn primary" onclick="A.openLogin(\'addresses\')">' + esc(t('pf.login')) + '</button></div>'; return; }
      const list = u.addresses || []; const cur = A.currentAddress();
      el.innerHTML = topbar(t('ad.title'), '<button class="icon-btn" style="background:var(--brand);color:#fff;border:0" onclick="A.newAddr()">' + ic('plus', 20) + '</button>') +
        '<div class="pad" style="padding-bottom:24px">' +
        (list.length ? list.map(a => {
          const v = A.villageById(a.villageId); const z = A.zoneById(a.zoneId);
          return '<div class="card" style="margin:0 0 10px;' + (a.id === cur.id ? 'border-color:var(--brand)' : '') + '">' +
            '<div class="row" style="align-items:flex-start;gap:10px"><span class="addr-ic">' + ic(a.label === 'İş' ? 'store' : 'home', 18) + '</span>' +
            '<div class="grow"><b style="font-size:14.5px;font-weight:800">' + esc(a.label) + '</b> ' + (a.isDefault ? '<span class="pill green" style="font-size:10px">' + esc(t('ad.default')) + '</span>' : '') + (a.id === cur.id ? ' <span class="pill brand" style="font-size:10px">' + ic('check', 10) + ' ' + esc(t('ad.select')) + '</span>' : '') + '</div>' +
            '<button class="icon-btn" style="width:34px;height:34px;box-shadow:none;border:1px solid var(--line)" onclick="A.editAddr(\'' + a.id + '\')">' + ic('edit', 15) + '</button></div>' +
            '<div class="small" style="margin-top:8px;font-weight:700">' + esc(L3(v ? v.name : { tr: '' })) + ' · ' + esc(z ? L3(z.name) : '') + '</div>' +
            '<div class="small muted">' + esc(a.text || '') + '</div>' +
            (a.note ? '<div class="small" style="color:var(--brand-700);margin-top:3px">' + ic('info', 12) + ' ' + esc(a.note) + '</div>' : '') +
            (a.id !== cur.id ? '<button class="btn sm soft block" style="margin-top:10px" onclick="A.useAddr(\'' + a.id + '\')">' + ic('mapPin', 14) + ' ' + esc(t('ad.select')) + '</button>' : '') +
          '</div>';
        }).join('') + '<button class="btn primary block" onclick="A.newAddr()">' + ic('plus', 18) + ' ' + esc(t('ad.new')) + '</button>'
          : '<div class="empty" style="padding-top:40px"><div class="empty-ic">' + ic('mapPin', 36) + '</div><h4>' + esc(t('ad.empty')) + '</h4><p>' + esc(t('ad.emptySub')) + '</p><button class="btn primary" onclick="A.newAddr()">' + ic('plus', 18) + ' ' + esc(t('ad.new')) + '</button></div>') +
        '</div>';
    }
  };
  A.useAddr = function (id) { S.addrId = id; A.LS.set('sofra_addr', id); S.deliveryMode = 'home'; toast(t('ad.selected'), 'success', 1400); A.refreshTop(); };
  A.newAddr = function () {
    if (!S.userId) { A.openLogin('addr'); return; }
    const u = S.data.user; const cv = A.currentVillage();
    S.addrForm = { id: null, label: t('ad.labelHome'), villageId: cv && cv.zoneId ? cv.id : 'v0', text: '', note: '', isDefault: !(u.addresses || []).length };
    A.go('addressForm');
  };
  A.editAddr = function (id) {
    const u = S.data.user; const a = (u.addresses || []).find(x => x.id === id); if (!a) return;
    S.addrForm = { id: a.id, label: a.label || 'Ev', villageId: a.villageId, text: a.text || '', note: a.note || '', isDefault: !!a.isDefault };
    A.go('addressForm');
  };
  function zoneInfoHtml(v) {
    const z = v && v.zoneId ? A.zoneById(v.zoneId) : null;
    const af = S.addrForm;
    const wrongZone = !!(af && af.forOrder && v && z && z.active && v.active !== false && v.zoneId !== af.forZone);
    const wrongNote = wrongZone ? '<div class="coupon-msg err" style="margin-top:6px">' + ic('alert', 15) + '<span>' + esc(L3({ tr: 'Bu adres farklı bir teslimat bölgesinde (' + L3(z.name) + '). Sipariş ' + (af.forZoneName || '') + ' bölgesine ait — yalnızca aynı bölgedeki adresler seçilebilir.', bg: 'Адресът е в друга зона. Избери адрес в зоната на поръчката.', en: 'This address is in a different zone from the order. Only addresses in the order zone can be selected.' })) + '</span></div>' : '';
    if (v && z && v.active !== false && z.active) {
      return '<div class="coupon-msg ok" style="margin-top:0;display:block">' +
        '<div style="font-weight:800">' + ic('checkCircle', 14) + ' ' + esc(t('ad.zoneInfo', { zone: L3(z.name), amount: money(z.minOrder), fee: money(z.fee) })) + '</div>' +
        '<div class="small" style="margin-top:4px;font-weight:600">' + (z.mode === 'runs' ? esc(t('ad.zoneRuns', { times: (z.departures || []).join(', ') })) + ' · ' + esc(t('ad.zoneDays', { days: (z.serviceDays || []).map(A.dayShort).join(', ') })) : esc(t('ad.zoneContinuous'))) + '</div></div>' + wrongNote;
    }
    return '<div class="card" style="margin:10px 0 0;background:var(--violet-soft);border-color:transparent">' +
      '<b style="font-size:14.5px;font-weight:800;display:block;margin-bottom:4px">' + ic('info', 15) + ' ' + esc(t('ad.outTitle', { village: v ? L3(v.name) : '' })) + '</b>' +
      '<p class="small" style="margin:0 0 10px;color:var(--ink-2);line-height:1.5">' + esc(t('ad.outSub')) + '</p>' +
      '<button class="btn sm dark" onclick="A.openWaitlist()">' + ic('bell', 15) + ' ' + esc(t('ad.outNotify')) + '</button></div>';
  }
  A.afVillage = function (vid) { if (!S.addrForm) return; S.addrForm.villageId = vid; const v = A.villageById(vid); const box = $('#afZoneBox'); if (box) box.innerHTML = zoneInfoHtml(v); sound.tap(); };
  A.afLabel = function (v) { if (S.addrForm) S.addrForm.label = v; };
  A.afTextField = function (v) { if (S.addrForm) S.addrForm.text = v; };
  A.afNote = function (v) { if (S.addrForm) S.addrForm.note = v; };
  A.afDefault = function (v) { if (S.addrForm) S.addrForm.isDefault = !!v; };
  A.screens.addressForm = {
    render(el) {
      const af = S.addrForm; if (!af) return;
      const zones = S.data.zones || []; const villages = S.data.villages || [];
      const inZone = (vid) => { const v = A.villageById(vid); const z = v && v.zoneId ? A.zoneById(v.zoneId) : null; return !!(v && z && v.active !== false && z.active); };
      const labels = [t('ad.labelHome'), t('ad.labelWork'), t('ad.labelOther')];
      const curV = A.villageById(af.villageId);
      let opts = '';
      zones.forEach(z => { const vs = villages.filter(v => v.zoneId === z.id && v.active && z.active); if (vs.length) opts += '<optgroup label="' + esc(L3(z.name)) + '">' + vs.map(v => '<option value="' + v.id + '"' + (v.id === af.villageId ? ' selected' : '') + '>' + esc(L3(v.name)) + (v.pickupPoint ? ' · ' + esc(v.pickupPoint) : '') + '</option>').join('') + '</optgroup>'; });
      const outs = villages.filter(v => !inZone(v.id));
      if (outs.length) opts += '<optgroup label="' + esc(t('ad.outTitle', { village: '' }).trim()) + '">' + outs.map(v => '<option value="' + v.id + '"' + (v.id === af.villageId ? ' selected' : '') + '>' + esc(L3(v.name)) + ' (' + esc(L3({ tr: 'hizmet dışı', bg: 'извън обхвата', en: 'not served yet' })) + ')</option>').join('') + '</optgroup>';
      el.innerHTML = topbar(af.id ? t('ad.formEdit') : t('ad.formTitle'), '<span class="tb-spacer"></span>') +
        '<div class="pad" style="padding-bottom:30px">' +
          '<div class="field"><label>' + esc(t('ad.label')) + '</label><div class="row" style="gap:8px;flex-wrap:wrap">' +
            labels.map(l => '<button class="chip' + (af.label === l ? ' on' : '') + '" onclick="A.afLabel(\'' + esc(l) + '\');A.refreshTop()">' + esc(l) + '</button>').join('') +
          '</div><input class="input" style="margin-top:6px" maxlength="30" value="' + esc(af.label) + '" oninput="A.afLabel(this.value)" placeholder="' + esc(t('ad.label')) + '"></div>' +
          '<div class="field"><label>' + esc(t('ad.village')) + '</label><select class="input" onchange="A.afVillage(this.value)">' + opts + '</select><div id="afZoneBox">' + zoneInfoHtml(curV) + '</div></div>' +
          '<div class="field" style="margin-top:12px"><label>' + esc(t('ad.text')) + '</label><input class="input" id="afText" maxlength="200" value="' + esc(af.text) + '" oninput="A.afTextField(this.value)" placeholder="' + esc(t('ad.textPh')) + '"></div>' +
          '<div class="field"><label>' + esc(t('ad.note')) + '</label><textarea class="input" id="afNote" rows="2" maxlength="200" oninput="A.afNote(this.value)" placeholder="' + esc(t('ad.notePh')) + '">' + esc(af.note) + '</textarea><small class="muted" style="font-size:11.5px">' + esc(t('ad.noteHelp')) + '</small></div>' +
          '<div class="card" style="margin:0 0 14px"><div class="between"><div><b style="font-size:14px;font-weight:800">' + esc(t('ad.makeDefault')) + '</b></div><button class="switch' + (af.isDefault ? ' on' : '') + '" onclick="A.afDefault(' + (!af.isDefault) + ');A.refreshTop()" aria-label="varsayilan"></button></div></div>' +
          '<button class="btn primary block" id="afSave" onclick="A.saveAddr(this)">' + ic('check', 18) + ' ' + esc(t('ad.save')) + '</button>' +
          (af.id ? '<button class="btn ghost block" style="color:var(--red);margin-top:8px" onclick="A.deleteAddr(\'' + af.id + '\')">' + ic('trash', 16) + ' ' + esc(t('delete')) + '</button>' : '') +
        '</div>';
    }
  };
  A.saveAddr = async function (btn) {
    const af = S.addrForm; if (!af) return;
    if (!af.villageId) { toast(t('ad.villageReq'), 'warn'); return; }
    if (!(af.text || '').trim()) { toast(t('ad.textReq'), 'warn'); A.$('#afText').focus(); return; }
    const v = A.villageById(af.villageId);
    const z = v && v.zoneId ? A.zoneById(v.zoneId) : null;
    if (!v || !z || v.active === false || !z.active) { toast(t('ad.outSub'), 'warn', 3400); return; }
    Sf.setBusy(btn, true);
    const r = await A.api('/api/app/address', { method: 'POST', body: { userId: S.userId, address: { id: af.id || undefined, label: af.label || 'Ev', villageId: af.villageId, text: af.text.trim(), note: (af.note || '').trim(), isDefault: af.isDefault } } });
    Sf.setBusy(btn, false);
    if (r.ok && r.data.address) {
      S.data.user = Object.assign({}, S.data.user, r.data.user);
      if (af.isDefault || !S.addrId) { S.addrId = r.data.address.id; A.LS.set('sofra_addr', r.data.address.id); }
      const forOrder = af.forOrder, forZoneName = af.forZoneName || '';
      S.addrForm = null; S.deliveryMode = 'home';
      if (forOrder) {
        // Takip ekranindan gelindiyse: adres kaydedildi, simdi aktif siparisin adresini guncelle
        const rr = await A.api('/api/orders/' + forOrder + '/address', { method: 'POST', body: { userId: S.userId, addressId: r.data.address.id } });
        if (rr.ok && rr.data.order) {
          const i = (S.data.orders || []).findIndex(x => x.id === forOrder);
          if (i >= 0) S.data.orders[i] = rr.data.order;
          sound.success(); toast(t('ad.saved') + ' · ' + L3({ tr: 'sipariş adresi güncellendi', bg: 'адресът на поръчката е обновен', en: 'order address updated' }), 'success', 3000);
          A.back(); return;
        }
        const er = (rr.data || {}).error;
        if (er === 'different_zone') toast(L3({ tr: 'Adres kaydedildi ancak bu sipariş ' + forZoneName + ' bölgesine ait — farklı bölgedeki adres seçilemedi.', bg: 'Адресът е запазен, но е в друга зона от поръчката — не бе избран.', en: 'Address saved, but it is in a different zone from the order.' }), 'error', 4400);
        else toast(t('ad.saved'), 'success');
        A.back(); return;
      }
      sound.success(); toast(t('ad.saved'), 'success'); A.back();
    } else toast(t('toast.error'), 'error');
  };
  A.deleteAddr = function (id) {
    A.confirmSheet({ title: t('delete'), text: t('ad.deleteConfirm'), okText: t('delete'), danger: true, icon: 'trash', onOk: async () => {
      const r = await A.api('/api/app/address/delete', { method: 'POST', body: { userId: S.userId, addressId: id } });
      if (r.ok && r.data.user) { S.data.user = Object.assign({}, S.data.user, r.data.user); if (S.addrId === id) { S.addrId = null; A.LS.del('sofra_addr'); } S.addrForm = null; toast(t('ad.deleted'), 'success'); A.back(); }
    } });
  };
  A.openWaitlist = function () {
    const v = S.addrForm ? A.villageById(S.addrForm.villageId) : null;
    S.waitVillage = { villageId: v ? v.id : '', villageName: v ? L3(v.name) : '' };
    A.openSheet(
      '<div class="sheet-grip"></div><div class="sheet-head"><h3>' + esc(t('wl.title')) + '</h3><button class="close" onclick="A.closeSheet()">' + ic('x', 18) + '</button></div>' +
      '<div class="sheet-body">' +
        '<p class="small muted" style="margin:0 0 12px">' + esc(t('wl.sub')) + ' — <b>' + esc(S.waitVillage.villageName) + '</b></p>' +
        '<div class="field"><label>' + esc(t('wl.name')) + '</label><input class="input" id="wlName" maxlength="60" placeholder="' + esc(t('lg.namePh')) + '"></div>' +
        '<div class="field"><label>' + esc(t('wl.phone')) + '</label><input class="input" id="wlPhone" type="tel" inputmode="tel" maxlength="20" placeholder="0888 555 000"></div>' +
        '<div class="field"><label>' + esc(t('wl.note')) + '</label><input class="input" id="wlNote" maxlength="200" placeholder="' + esc(t('wl.note')) + '"></div>' +
      '</div><div class="sheet-foot"><button class="btn primary block" id="wlBtn" onclick="A.waitlistSubmit(this)">' + ic('send', 17) + ' ' + esc(t('wl.submit')) + '</button></div>'
    );
  };
  A.waitlistSubmit = async function (btn) {
    const name = (($('#wlName') || {}).value || '').trim(); const phone = (($('#wlPhone') || {}).value || '').trim(); const note = (($('#wlNote') || {}).value || '').trim();
    if (!name || phone.replace(/\D/g, '').length < 6) { toast(t('wl.err'), 'warn'); return; }
    Sf.setBusy(btn, true);
    const r = await A.api('/api/waitlist', { method: 'POST', body: { villageName: S.waitVillage ? S.waitVillage.villageName : '', name, phone, note } });
    Sf.setBusy(btn, false);
    if (r.ok) {
      sound.success();
      const body = $('.sheet-body'); if (body) body.innerHTML = '<div style="text-align:center;padding:14px 0 8px"><div class="success-ring" style="margin:0 auto 12px;width:88px;height:88px"><svg viewBox="0 0 60 60" style="width:54px;height:54px"><circle class="bg" cx="30" cy="30" r="27"/><path class="tick" d="M18 31l8 8 16-18"/></svg></div><b style="font-size:15.5px;font-weight:800;display:block;line-height:1.4">' + esc(t('wl.done')) + '</b></div>';
      const foot = $('.sheet-foot'); if (foot) foot.innerHTML = '<button class="btn primary block" onclick="A.closeSheet()">' + esc(t('ok')) + '</button>';
    } else toast(t('toast.error'), 'error');
  };

  /* ================= AYARLAR ================= */
  A.screens.settings = {
    render(el) {
      const theme = document.documentElement.getAttribute('data-theme') === 'dark';
      const large = document.body.classList.contains('large-text');
      const promo = A.LS.get('sofra_notif_promo', '1') === '1';
      el.innerHTML = topbar(t('st.title')) +
        '<div class="pad" style="padding-bottom:28px">' +
          '<div class="card" style="margin:0 0 12px"><h4>' + ic('sun', 17) + esc(t('st.appearance')) + '</h4>' +
            '<div class="between" style="padding:6px 0"><div><b style="font-size:14px;font-weight:800;display:block">' + esc(t('st.theme')) + '</b><small class="muted">' + esc(t('st.themeSub')) + '</small></div><button class="switch' + (theme ? ' on' : '') + '" onclick="A.toggleTheme()"></button></div>' +
            '<div class="between" style="padding:6px 0;border-top:1px dashed var(--line-2)"><div><b style="font-size:14px;font-weight:800;display:block">' + esc(t('st.largeText')) + '</b><small class="muted">' + esc(t('st.largeTextSub')) + '</small></div><button class="switch' + (large ? ' on' : '') + '" onclick="A.toggleLarge()"></button></div>' +
          '</div>' +
          '<div class="card" style="margin:0 0 12px"><h4>' + ic('globe', 17) + esc(t('st.language')) + '</h4><div class="seg">' +
            ['tr', 'bg', 'en'].map(l => '<button class="' + (A.lang() === l ? 'on' : '') + '" onclick="A.setLang(\'' + l + '\')">' + esc(t('lang.' + l)) + '</button>').join('') + '</div></div>' +
          '<div class="card" style="margin:0 0 12px"><h4>' + ic('bell', 17) + esc(t('st.notif')) + '</h4>' +
            '<div class="between" style="padding:6px 0"><div><b style="font-size:14px;font-weight:800;display:block">' + esc(t('st.notifOrder')) + '</b><small class="muted">' + esc(t('st.notifOrderSub')) + '</small></div><button class="switch on" disabled style="opacity:.7"></button></div>' +
            '<div class="between" style="padding:6px 0;border-top:1px dashed var(--line-2)"><div><b style="font-size:14px;font-weight:800;display:block">' + esc(t('st.notifPromo')) + '</b><small class="muted">' + esc(t('st.notifPromoSub')) + '</small></div><button class="switch' + (promo ? ' on' : '') + '" onclick="A.togglePromo()"></button></div>' +
          '</div>' +
          '<div class="card" style="margin:0 0 12px"><h4>' + ic('shield', 17) + esc(t('st.cache')) + '</h4><p class="small muted" style="margin:0 0 10px">' + esc(t('st.cacheSub')) + '</p><button class="btn sm" onclick="A.clearLocal()">' + ic('trash', 15) + ' ' + esc(t('st.cache')) + '</button></div>' +
          '<div class="card" style="margin:0 0 12px"><h4>' + ic('info', 17) + 'SOFRA</h4><div class="small muted" style="line-height:1.6">' + esc(t('pf.version')) + '<br>' + esc(t('pf.slogan')) + '<br>' + esc(S.data.settings.company || '') + '</div></div>' +
        '</div>';
    }
  };
  A.toggleTheme = function () {
    const dark = document.documentElement.getAttribute('data-theme') === 'dark';
    if (dark) document.documentElement.removeAttribute('data-theme'); else document.documentElement.setAttribute('data-theme', 'dark');
    A.LS.set('sofra_theme', dark ? 'light' : 'dark'); sound.tap();
    const meta = document.querySelector('meta[name="theme-color"]'); if (meta) meta.setAttribute('content', dark ? '#E8590C' : '#1E1A16');
    A.refreshTop();
  };
  A.toggleLarge = function () { const on = document.body.classList.toggle('large-text'); A.LS.set('sofra_large', on ? '1' : '0'); sound.tap(); A.refreshTop(); };
  A.togglePromo = function () { const cur = A.LS.get('sofra_notif_promo', '1') === '1'; A.LS.set('sofra_notif_promo', cur ? '0' : '1'); sound.tap(); A.refreshTop(); };
  A.clearLocal = function () {
    A.confirmSheet({ title: t('st.cache'), text: t('st.cacheConfirm'), okText: t('clear'), cancelText: t('cancel'), danger: true, icon: 'trash', onOk: () => {
      S.cart = { merchantId: null, items: [] }; S.coupon = null; S.recent = []; S.deliveryMode = 'home';
      A.LS.del('sofra_cart'); A.LS.del('sofra_coupon'); A.LS.del('sofra_recent'); A.LS.del('sofra_last_order');
      A.refreshTop(); toast(t('st.cacheCleared'), 'success');
    } });
  };

  /* ================= BILDIRIMLER ================= */
  A.screens.notifications = {
    render(el) {
      const list = S.data.notifications || [];
      el.innerHTML = topbar(t('nt.title')) +
        (list.length ? '<div class="pad" style="display:flex;flex-direction:column;gap:10px;padding-bottom:24px">' + list.map((n, i) =>
          '<div class="card" style="margin:0;display:flex;gap:11px;align-items:flex-start;animation:sfFadeUp .3s ' + (i * 40) + 'ms both">' +
            '<span class="mr-ic ' + (n.type === 'promo' ? 'brand' : n.type === 'alert' ? 'red' : 'blue') + '" style="width:40px;height:40px;border-radius:13px">' + ic(n.type === 'promo' ? 'gift' : n.type === 'alert' ? 'alert' : 'megaphone', 19) + '</span>' +
            '<div class="grow"><b style="font-size:14px;font-weight:800;display:block;line-height:1.35">' + esc(L3(n.title)) + '</b><div class="small muted" style="margin-top:2px;line-height:1.45">' + esc(L3(n.body)) + '</div>' +
            '<small class="muted" style="font-size:11px;display:block;margin-top:4px">' + esc(Sf.timeAgo(n.at, A.lang())) + '</small></div></div>').join('') + '</div>'
          : '<div class="empty" style="padding-top:70px"><div class="empty-ic">' + ic('bell', 36) + '</div><h4>' + esc(t('nt.empty')) + '</h4><p>' + esc(t('nt.emptySub')) + '</p></div>');
    }
  };

  /* ================= DESTEK & SSS ================= */
  const FAQS = [1, 2, 3, 4, 5, 6];
  A.faqToggle = function (i) { const it = document.querySelector('.faq-item[data-faq="' + i + '"]'); if (it) it.classList.toggle('open'); };
  A.screens.support = {
    render(el, params) {
      const u = S.data.user; const tickets = u ? (S.data.tickets || []) : [];
      const oid = params && params.orderId ? params.orderId : '';
      const related = u ? (S.data.orders || []).filter(o => o.status !== 'cancelled').slice(0, 8) : [];
      el.innerHTML = topbar(t('sp.title')) +
        '<div class="pad" style="padding-bottom:30px">' +
          '<div class="card" style="margin:0 0 12px;background:linear-gradient(135deg,var(--green),#1F4E3A);color:#FFF8F0;border:0"><div class="row" style="gap:11px">' +
            '<span class="mr-ic" style="background:rgba(255,255,255,.16);color:#fff;width:42px;height:42px;border-radius:14px">' + ic('headphones', 21) + '</span>' +
            '<div class="grow"><b style="font-size:15px;font-weight:800;display:block">' + esc(t('sp.call')) + '</b><small style="opacity:.85">' + esc(t('sp.callSub', { hours: S.data.settings.supportHours })) + '</small></div>' +
            '<a class="icon-btn" style="background:#fff;color:var(--green)" href="tel:' + esc(S.data.settings.supportPhone) + '">' + ic('phone', 18) + '</a></div>' +
            '<div class="small" style="opacity:.9;margin-top:8px;font-weight:600">' + esc(S.data.settings.supportPhone) + '</div></div>' +

          '<div class="card" style="margin:0 0 12px"><h4>' + ic('message', 17) + esc(t('sp.newTicket')) + '</h4>' +
            (u ? '<div class="field"><label>' + esc(t('sp.subject')) + '</label><input class="input" id="spSubject" maxlength="100" placeholder="' + esc(t('sp.subjectPh')) + '" value="' + esc(oid ? t('rv.issue.other') + ' · ' + ((A.orderById(oid) || {}).no || '') : '') + '"></div>' +
              '<div class="field"><label>' + esc(t('sp.relatedOrder')) + '</label><select class="input" id="spOrder"><option value="">' + esc(t('sp.none')) + '</option>' + related.map(o => '<option value="' + o.id + '"' + (o.id === oid ? ' selected' : '') + '>' + esc(o.no + ' · ' + o.merchantName + ' · ' + Sf.fmtDate(o.createdAt)) + '</option>').join('') + '</select></div>' +
              '<div class="field"><label>' + esc(t('sp.message')) + '</label><textarea class="input" id="spText" rows="3" maxlength="900" placeholder="' + esc(t('sp.messagePh')) + '"></textarea></div>' +
              '<button class="btn primary block" id="spSend" onclick="A.supportSend(this)">' + ic('send', 17) + ' ' + esc(t('sp.send')) + '</button>'
              : '<p class="small muted" style="margin:0 0 10px">' + esc(t('pf.loginSub')) + '</p><button class="btn primary block" onclick="A.openLogin(\'support\')">' + esc(t('pf.login')) + '</button>') +
          '</div>' +

          (u ? '<div class="section-head" style="padding:4px 2px 8px"><h3 style="font-size:16px">' + esc(t('sp.tickets')) + '</h3></div>' +
            (tickets.length ? '<div class="menu-list" style="margin:0 0 12px">' + tickets.map(tk => '<button class="menu-row" onclick="A.go(\'ticket\',{id:\'' + tk.id + '\'})"><span class="mr-ic ' + (tk.status === 'open' ? 'amber' : 'green') + '">' + ic(tk.status === 'open' ? 'message' : 'checkCircle', 17) + '</span><span class="grow" style="min-width:0"><b style="display:block;font-size:13.5px;font-weight:800;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + esc(tk.subject) + '</b><small class="muted" style="font-weight:500">' + esc(Sf.fmtDateTime(tk.updatedAt || tk.createdAt)) + '</small></span><span class="pill ' + (tk.status === 'open' ? 'amber' : 'green') + '">' + esc(t('sp.status.' + tk.status)) + '</span>' + ic('chevronRight', 16, 'mr-arrow') + '</button>').join('') + '</div>'
              : '<div class="small muted" style="text-align:center;padding:6px 0 14px">' + esc(t('sp.noTickets')) + '</div>') : '') +

          '<div class="card" style="margin:0"><h4>' + ic('info', 17) + esc(t('sp.faq')) + '</h4>' +
            FAQS.map(i => '<div class="faq-item' + (i === 1 ? ' open' : '') + '" data-faq="' + i + '"><button class="faq-q" onclick="A.faqToggle(' + i + ')"><span>' + esc(t('sp.faq' + i + 'q')) + '</span>' + ic('chevronDown', 17) + '</button><div class="faq-a">' + esc(t('sp.faq' + i + 'a')) + '</div></div>').join('') +
          '</div>' +
        '</div>';
    }
  };
  A.supportSend = async function (btn) {
    if (!S.userId) { A.openLogin('support'); return; }
    const subject = (($('#spSubject') || {}).value || '').trim(); const text = (($('#spText') || {}).value || '').trim(); const orderId = (($('#spOrder') || {}).value || '') || null;
    if (!text) { toast(t('sp.messagePh'), 'warn'); return; }
    Sf.setBusy(btn, true);
    const r = await A.api('/api/support', { method: 'POST', body: { userId: S.userId, orderId, subject: subject || t('sp.subjectPh'), text } });
    Sf.setBusy(btn, false);
    if (r.ok && r.data.ticket) {
      S.data.tickets = S.data.tickets || []; S.data.tickets.unshift(r.data.ticket);
      sound.success(); toast(t('sp.sent'), 'success', 3600); A.refreshTop();
    } else toast(t('toast.error'), 'error');
  };
  A.sendReply = async function (ticketId) {
    const inp = $('#replyInput'); const text = inp ? inp.value.trim() : ''; if (!text) return;
    inp.value = '';
    const r = await A.api('/api/support/' + ticketId + '/message', { method: 'POST', body: { from: 'customer', text } });
    if (r.ok && r.data.ticket) { const i = (S.data.tickets || []).findIndex(x => x.id === ticketId); if (i >= 0) S.data.tickets[i] = r.data.ticket; A.refreshTop(); }
    else toast(t('toast.error'), 'error');
  };
  A.screens.ticket = {
    render(el, params) {
      const tk = (S.data.tickets || []).find(x => x.id === params.id);
      if (!tk) { el.innerHTML = topbar(t('sp.title')) + '<div class="empty"><div class="empty-ic">' + ic('message', 34) + '</div><h4>' + esc(t('sp.noTickets')) + '</h4></div>'; return; }
      el.innerHTML = '<div style="min-height:100%;display:flex;flex-direction:column">' +
        topbar(tk.subject.length > 26 ? tk.subject.slice(0, 25) + '…' : tk.subject, '<span class="pill ' + (tk.status === 'open' ? 'amber' : 'green') + '">' + esc(t('sp.status.' + tk.status)) + '</span>') +
        '<div class="pad grow" style="padding-top:6px;padding-bottom:14px">' +
          (tk.orderId ? '<div class="small muted" style="text-align:center;margin-bottom:10px">' + ic('receipt', 13) + ' ' + esc(((A.orderById(tk.orderId) || {}).no) || '') + '</div>' : '') +
          tk.messages.map(m => '<div class="msg ' + (m.from === 'customer' ? 'me' : 'them') + '">' + esc(m.text) + '<small>' + (m.from === 'support' ? (m.by || 'SOFRA Destek') + ' · ' : '') + esc(Sf.fmtTime(m.at)) + '</small></div>').join('') +
          (tk.status === 'closed' ? '<div class="small muted" style="text-align:center;margin-top:14px">' + ic('checkCircle', 14) + ' ' + esc(t('sp.status.closed')) + '</div>' : '') +
        '</div>' +
        (tk.status === 'open' ? '<div class="chat-bar"><input class="input" id="replyInput" maxlength="900" placeholder="' + esc(t('sp.replyPh')) + '" onkeydown="if(event.key===\'Enter\')A.sendReply(\'' + tk.id + '\')"><button class="icon-btn" onclick="A.sendReply(\'' + tk.id + '\')">' + ic('send', 19) + '</button></div>' : '') +
      '</div>';
    },
    after(el) { el.style.display = 'flex'; }
  };

  /* ================= GIRIS (SMS OTP demosu) ================= */
  const DEMO_USERS = [{ name: 'Ayşe Demir', phone: '+359885550101' }, { name: 'Mehmet Ali', phone: '+359885550102' }, { name: 'Elena Petrova', phone: '+359885550103' }];
  function normalizePhone(raw) {
    let d = String(raw || '').replace(/\D/g, '');
    if (d.startsWith('359')) d = d.slice(3);
    if (d.startsWith('0')) d = d.slice(1);
    if (d.length < 9) return null;
    return '+359' + d.slice(-9);
  }
  A.openLogin = function (returnTo) { S.login = { step: 1, phone: '', name: '', code: ['', '', '', ''], demo: '' }; A.go('login', { returnTo: returnTo || '' }); };
  function loginHtml() {
    const lg = S.login;
    if (lg.step === 1) {
      return '<div class="login-hero"><div class="logo-wrap">' + Sf.logo(78) + '</div><h1>' + esc(t('lg.title')) + '</h1><p>' + esc(t('lg.subPhone')) + '</p></div>' +
        '<div class="pad" style="padding:10px 22px 24px">' +
          '<div class="field"><label>' + esc(t('ep.phone')) + '</label><div class="phone-input" id="lgPhoneWrap"><span>+359</span><input id="lgPhone" type="tel" inputmode="tel" autocomplete="tel" maxlength="14" placeholder="88 555 0101" value="' + esc(lg.phone ? lg.phone.replace('+359', '') : '') + '" onkeydown="if(event.key===\'Enter\')A.sendOtp()"></div></div>' +
          '<button class="btn primary block" id="lgSend" onclick="A.sendOtp(this)">' + ic('message', 18) + ' ' + esc(t('lg.sendCode')) + '</button>' +
          '<div class="row" style="gap:8px;align-items:center;margin:18px 0 10px"><span style="flex:1;height:1px;background:var(--line)"></span><small class="muted bold">' + esc(t('lg.demoUsers')) + '</small><span style="flex:1;height:1px;background:var(--line)"></span></div>' +
          '<div class="demo-row">' + DEMO_USERS.map(d => '<button class="demo-user" onclick="A.demoLogin(\'' + d.phone + '\')"><i>' + esc(initials(d.name)) + '</i>' + esc(d.name) + '</button>').join('') + '</div>' +
          '<div class="small muted" style="margin-top:14px;line-height:1.5">' + ic('info', 13) + ' ' + esc(L3({ tr: 'Demo: SMS gönderilmez, doğrulama kodu her zaman 1234’tür.', bg: 'Демо: SMS не се изпраща, кодът винаги е 1234.', en: 'Demo: no SMS is sent; the code is always 1234.' })) + '</div>' +
          '<button class="btn ghost block" style="color:var(--muted);margin-top:8px" onclick="A.back()">' + esc(t('lg.skip')) + '</button>' +
        '</div>';
    }
    return '<div class="login-hero"><div class="logo-wrap">' + Sf.logo(64) + '</div><h1>' + esc(t('lg.codeTitle')) + '</h1><p>' + esc(t('lg.codeSub', { phone: S.login.phone })) + '</p></div>' +
      '<div class="pad" style="padding:8px 22px 24px">' +
        '<div class="coupon-msg ok" style="justify-content:center;margin:0 0 12px;flex-wrap:wrap">' + ic('message', 15) + '<span>' + esc(t('lg.demoHint', { code: S.login.demo || '1234' })) + '</span>' +
        '<button class="btn xs dark" style="margin-left:auto" onclick="A.autofillOtp()">' + esc(t('lg.autofill')) + '</button></div>' +
        '<div class="otp-boxes">' + [0, 1, 2, 3].map(i => '<input id="otp' + i + '" type="tel" inputmode="numeric" maxlength="1" autocomplete="one-time-code" value="' + esc(S.login.code[i] || '') + '" oninput="A.otpInput(' + i + ',this)" onkeydown="A.otpKey(' + i + ',event)">').join('') + '</div>' +
        '<div class="field"><label>' + esc(t('lg.name')) + ' <span class="muted" style="font-weight:500">(' + esc(t('lg.nameNew')) + ')</span></label><input class="input" id="lgName" maxlength="60" placeholder="' + esc(t('lg.namePh')) + '" value="' + esc(S.login.name) + '" oninput="A.lgName(this.value)"></div>' +
        '<button class="btn primary block" id="lgVerify" onclick="A.verifyOtp(this)">' + ic('checkCircle', 18) + ' ' + esc(t('lg.verify')) + '</button>' +
        '<div class="row" style="justify-content:center;gap:16px;margin-top:14px">' +
          '<button class="link" style="background:none;border:0;font-weight:700;font-size:13px;color:var(--brand-700)" onclick="A.resendOtp()">' + esc(t('lg.resend')) + '</button>' +
          '<button class="link" style="background:none;border:0;font-weight:700;font-size:13px;color:var(--muted)" onclick="A.lgChangePhone()">' + esc(t('lg.changePhone')) + '</button>' +
        '</div>' +
      '</div>';
  }
  A.screens.login = {
    render(el) { el.innerHTML = '<div class="topbar"><button class="icon-btn" onclick="A.back()">' + ic('chevronLeft', 20) + '</button><h2>' + esc(S.login.step === 1 ? t('pf.login') : t('lg.codeTitle')) + '</h2><span class="tb-spacer"></span></div>' + loginHtml(); },
    after(el) { const f = S.login.step === 2 ? $('#otp0') : null; if (f) setTimeout(() => { try { f.focus(); } catch (e) { /* yok say */ } }, 380); }
  };
  A.lgName = function (v) { S.login.name = v; };
  A.lgChangePhone = function () { S.login.step = 1; S.login.code = ['', '', '', '']; A.refreshTop(); };
  A.resendOtp = async function () { const r = await A.api('/api/app/otp', { method: 'POST', body: { phone: S.login.phone } }); if (r.ok) { S.login.demo = r.data.demoCode || '1234'; toast(t('lg.demoHint', { code: S.login.demo }), 'info'); } };
  A.sendOtp = async function (btn) {
    const raw = ($('#lgPhone') || {}).value || S.login.phone;
    const phone = normalizePhone(raw);
    if (!phone) { toast(t('lg.wrongPhone'), 'warn'); const w = $('#lgPhoneWrap'); if (w) { w.classList.add('shake'); setTimeout(() => w.classList.remove('shake'), 400); } return; }
    if (btn) Sf.setBusy(btn, true, t('lg.sending'));
    const r = await A.api('/api/app/otp', { method: 'POST', body: { phone } });
    if (btn) Sf.setBusy(btn, false);
    if (!r.ok) { toast(t('lg.wrongPhone'), 'warn'); return; }
    S.login.phone = phone; S.login.step = 2; S.login.code = ['', '', '', '']; S.login.demo = (r.data && r.data.demoCode) || '1234';
    sound.pop(); A.refreshTop();
  };
  A.otpInput = function (i, el) {
    const v = String(el.value || '').replace(/\D/g, '').slice(-1);
    el.value = v; S.login.code[i] = v;
    if (v && i < 3) { const nx = $('#otp' + (i + 1)); if (nx) nx.focus(); }
    if (S.login.code.join('').length === 4 && i === 3) setTimeout(() => A.verifyOtp($('#lgVerify')), 120);
  };
  A.otpKey = function (i, e) {
    if (e.key === 'Backspace' && !S.login.code[i] && i > 0) { const pv = $('#otp' + (i - 1)); if (pv) { pv.focus(); pv.value = ''; S.login.code[i - 1] = ''; } }
    if (e.key === 'Enter') A.verifyOtp($('#lgVerify'));
  };
  A.autofillOtp = function () {
    const code = String(S.login.demo || '1234').split('');
    S.login.code = code.slice(0, 4);
    code.slice(0, 4).forEach((c, i) => { const el = $('#otp' + i); if (el) el.value = c; });
    sound.pop();
  };
  function finishLogin(resp) {
    S.userId = resp.user.id; A.LS.set('sofra_uid', S.userId);
    A.LS.del('sofra_addr'); S.addrId = null;
    A.applyBootstrap(resp.data || S.data);
    S.login = { step: 1, phone: '', name: '', code: ['', '', '', ''], demo: '' };
    sound.success();
    const nm = (resp.user.name || '').split(' ')[0];
    toast(resp.isNew ? t('lg.welcomeNew', { name: nm }) : t('lg.welcomeBack', { name: nm }), 'success', 3200);
    A.back();
  }
  A.verifyOtp = async function (btn) {
    const code = S.login.code.join('');
    if (code.length < 4) { toast(t('lg.wrongCode'), 'warn'); return; }
    const nameEl = $('#lgName'); if (nameEl) S.login.name = nameEl.value;
    if (btn && btn.dataset.busy) return; if (btn) btn.dataset.busy = '1';
    if (btn) Sf.setBusy(btn, true);
    const r = await A.api('/api/app/auth', { method: 'POST', body: { phone: S.login.phone, code, name: (S.login.name || '').trim(), lang: A.lang() } });
    if (btn) { delete btn.dataset.busy; Sf.setBusy(btn, false); }
    if (!r.ok) {
      const err = r.data && r.data.error;
      if (err === 'wrong_code') { toast(t('lg.wrongCode'), 'error'); const ob = $('.otp-boxes'); if (ob) { ob.classList.add('shake'); setTimeout(() => ob.classList.remove('shake'), 400); } S.login.code = ['', '', '', '']; [0, 1, 2, 3].forEach(i => { const el = $('#otp' + i); if (el) el.value = ''; }); const f = $('#otp0'); if (f) f.focus(); }
      else if (err === 'user_blocked') toast(t('lg.blocked'), 'error', 3600);
      else toast(t('toast.error'), 'error');
      return;
    }
    finishLogin(r.data);
  };
  A.demoLogin = async function (phone) {
    S.login.phone = phone; S.login.step = 2; S.login.demo = '1234'; S.login.code = ['1', '2', '3', '4'];
    const r = await A.api('/api/app/auth', { method: 'POST', body: { phone, code: '1234', lang: A.lang() } });
    if (r.ok) finishLogin(r.data); else { S.login.step = 1; toast(t('toast.error'), 'error'); A.refreshTop(); }
  };
})();
