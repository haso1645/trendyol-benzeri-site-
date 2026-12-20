/* SOFRA Musteri Uygulamasi - Ana sayfa, Arama, Isletme sayfasi, Urun sheet */
(function () {
  'use strict';
  const A = window.A, S = A.S, t = A.t, L3 = A.L3, ic = A.ic, esc = A.esc, money = A.money, r2 = A.r2, $ = A.$, $$ = A.$$;
  const Sf = window.Sofra, toast = Sf.toast, sound = Sf.sound;

  const CATS = [
    { id: 'all', emoji: '🍽️', key: 'cat.all' },
    { id: 'food', emoji: '🍛', key: 'cat.food', match: m => m.type === 'restaurant' && m.cuisine !== 'Tatlı' },
    { id: 'market', emoji: '🛒', key: 'cat.market', match: m => m.type === 'market' },
    { id: 'bakery', emoji: '🥖', key: 'cat.bakery', match: m => m.type === 'bakery' },
    { id: 'greengrocer', emoji: '🥬', key: 'cat.greengrocer', match: m => m.type === 'greengrocer' },
    { id: 'pharmacy', emoji: '💊', key: 'cat.pharmacy', match: m => m.type === 'pharmacy' },
    { id: 'dessert', emoji: '🍰', key: 'cat.dessert', match: m => m.cuisine === 'Tatlı' },
    { id: 'pickup', emoji: '🛍️', key: 'cat.pickup', match: m => m.isOpen }
  ];
  const SORTS = ['recommended', 'rating', 'fee', 'time'];
  A.CATS = CATS;

  function etaOf(m, zone) { if (!zone) return m.prepTime + 15; return zone.mode === 'continuous' ? (m.prepTime || 20) + 15 : zone.etaMin; }
  A.etaOf = etaOf;

  function jokerApplies(m) {
    const j = S.data.settings.joker;
    return !!(j && j.active && j.merchantId === m.id && new Date(j.endsAt).getTime() > Date.now());
  }

  /* ================= Isletme karti ================= */
  function merchantCard(m, idx) {
    const zone = A.currentZone(); const user = S.data.user;
    const fav = !!(user && (user.favorites || []).includes(m.id));
    const joker = jokerApplies(m);
    const fee = zone ? zone.fee : 0;
    const eta = etaOf(m, zone);
    const run = zone && zone.mode === 'runs' ? A.nextRun(zone) : null;
    const etaTxt = zone && zone.mode === 'continuous' ? t('home.eta', { min: eta }) : (run ? t('merchant.run', { time: run.r.departTime }) : zone ? t('home.eta', { min: zone.etaMin }) : '');
    const cover = m.cover
      ? A.tile(m.emoji, m.id, m.cover, 'm-cover')
      : '<div class="m-cover" style="background:linear-gradient(135deg,' + (m.gradient ? m.gradient[0] : '#F97316') + ',' + (m.gradient ? m.gradient[1] : '#DC2626') + ')">' + (m.emoji || '🍽️') + '</div>';
    const logoChip = m.logo ? '<div class="m-logo-chip"><img src="' + esc(m.logo) + '" alt=""></div>' : '';
    const closedTxt = m.isOpen ? '' : '<span class="pill red">' + esc(t('home.closed')) + '</span>';
    return '<div class="mcard' + (m.isOpen ? '' : ' closed') + '" style="animation-delay:' + Math.min(idx * 45, 300) + 'ms" onclick="A.openMerchant(\'' + m.id + '\')">' +
      (joker ? '<span class="promo-badge">🃏 ' + esc(t('merchant.jokerBadge', { value: S.data.settings.joker.percent })) + '</span>' : '') +
      (m.isOpen ? '' : '<span class="closed-ribbon">' + esc(t('home.closed')) + '</span>') +
      '<button class="m-fav' + (fav ? ' on' : '') + '" onclick="event.stopPropagation();A.toggleFav(\'' + m.id + '\',this)" aria-label="favori">' + ic(fav ? 'heartFilled' : 'heart', 18) + '</button>' +
      cover + logoChip +
      '<div class="m-info">' +
        '<div class="m-name">' + esc(m.name) + '</div>' +
        '<div class="m-sub">' + esc(m.cuisine) + ' · ' + esc(m.isOpen ? (m.hours ? m.hours.open + '–' + m.hours.close : '') : t('home.closedOpens', { time: m.hours ? m.hours.open : '' })) + '</div>' +
        '<div class="m-meta">' +
          '<span class="rating-pill">' + ic('star', 12) + ' ' + Number(m.rating).toFixed(1) + ' <span class="muted" style="font-weight:600">(' + m.ratingCount + ')</span></span>' +
          '<span class="pill">' + ic('clock', 12) + ' ' + esc(etaTxt) + '</span>' +
          (fee > 0 ? '<span class="pill' + (zone && zone.fee === 0 ? ' green' : '') + '">' + ic('bike', 12) + ' ' + esc(t('home.fee', { amount: money(zone.mode === 'runs' ? fee : fee) })) + '</span>' : '') +
          '<span class="pill">' + esc(t('home.minOrder', { amount: money(m.minOrder) })) + '</span>' +
          closedTxt +
        '</div>' +
      '</div></div>';
  }
  A.merchantCard = merchantCard;

  function filteredMerchants() {
    const zone = A.currentZone();
    let list = S.data.merchants.filter(m => m.status === 'active');
    if (S.cat !== 'all') { const c = CATS.find(x => x.id === S.cat); if (c && c.match) list = list.filter(c.match); }
    if (S.onlyOpen) list = list.filter(m => m.isOpen);
    const sorters = {
      recommended: (a, b) => (Number(b.featured) - Number(a.featured)) || (b.rating - a.rating),
      rating: (a, b) => b.rating - a.rating,
      fee: (a, b) => etaOf(a, zone) - etaOf(b, zone),
      time: (a, b) => etaOf(a, zone) - etaOf(b, zone)
    };
    list.sort(sorters[S.sort] || sorters.recommended);
    list.sort((a, b) => (a.isOpen === b.isOpen ? 0 : a.isOpen ? -1 : 1));
    return list;
  }

  function runStripHtml() {
    const zone = A.currentZone(); const village = A.currentVillage();
    if (!zone) return '';
    if (zone.mode === 'continuous') {
      return '<div class="run-strip">' + ic('zap', 17) + '<span>' + esc(t('home.nowDelivery', { min: zone.etaMin })) + '</span></div>';
    }
    const nr = A.nextRun(zone);
    if (!nr) return '<div class="run-strip" style="background:var(--amber-soft);color:#8A5A10">' + ic('clock', 17) + '<span>' + esc(t('home.noRun')) + '</span></div>';
    const d = nr.dep, today = new Date(); today.setHours(0, 0, 0, 0);
    const isToday = d.toDateString() === new Date().toDateString();
    const txt = isToday ? t('home.runInfo', { time: nr.r.departTime, cutoff: nr.r.cutoffTime }) : t('home.runInfoTomorrow', { day: A.dayShort(A.dow(d)), time: nr.r.departTime, cutoff: nr.r.cutoffTime });
    return '<div class="run-strip">' + ic('truck', 17) + '<span>' + esc(txt) + (village ? ' · ' + esc(L3(village.name)) : '') + '</span>' +
      '<span class="cd" data-cd="' + nr.cut.toISOString() + '" data-cd-done="' + esc(t('co.cutoffPassed')) + '">' + esc(A.fmtDur(nr.cut.getTime() - Date.now())) + '</span></div>';
  }

  /* ================= ANA SAYFA ================= */
  A.screens.home = {
    render(el) {
      const d = S.data, u = d.user, zone = A.currentZone(), addr = A.currentAddress();
      const h = new Date().getHours();
      const greet = h < 12 ? t('greet.morning') : h < 18 ? t('greet.afternoon') : t('greet.evening');
      const j = d.settings.joker;
      const jokerOn = j && j.active && new Date(j.endsAt).getTime() > Date.now();
      const banners = d.banners || [];
      const crisis = d.settings.crisis && d.settings.crisis.active && ((d.settings.crisis.zoneIds || []).length === 0 || (d.settings.crisis.zoneIds || []).includes(zone && zone.id));
      const merchants = filteredMerchants();

      // Tekrar siparis ver
      const pastM = [];
      if (u) {
        (d.orders || []).slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt)).forEach(o => {
          if (o.status === 'delivered' && !pastM.find(x => x.merchantId === o.merchantId) && A.merchantById(o.merchantId)) pastM.push({ merchantId: o.merchantId, orderId: o.id, items: o.items });
        });
      }

      el.innerHTML =
        '<div class="home-top">' +
          '<div class="loc-row">' +
            '<button class="loc-pill" onclick="A.openAddrSheet()">' +
              '<span class="loc-ic">' + ic('mapPin', 17) + '</span>' +
              '<span class="loc-txt"><b>' + esc(addr.label || t('home.guestAddr')) + (addr.guest ? '' : ' · ' + esc(L3((A.villageById(addr.villageId) || {}).name || ''))) + '</b>' +
              '<small>' + esc(addr.guest ? t('greet.guestSub') : (addr.text || addr.note || '')) + '</small></span>' +
              ic('chevronDown', 16) +
            '</button>' +
            '<button class="icon-btn" onclick="A.go(\'notifications\')" aria-label="' + esc(t('pf.notifications')) + '">' + ic('bell', 20) + ((d.notifications || []).length ? '<span class="ndot"></span>' : '') + '</button>' +
          '</div>' +
          '<div class="greet">' + esc(greet) + (u ? ', ' + esc(u.name.split(' ')[0]) + ' 👋' : ' 👋') + '</div>' +
          '<div class="greet-sub">' + esc(u ? t('greet.guestSub') : t('greet.guestSub')) + '</div>' +
          '<button class="searchbar" onclick="A.tab(\'search\')">' + ic('search', 19) + '<span>' + esc(t('home.searchPh')) + '</span></button>' +
          runStripHtml() +
          (crisis ? '<div class="crisis-banner">' + ic('snow', 17) + '<span><b>' + esc(t('home.crisis')) + ':</b> ' + esc(d.settings.crisis.message || '') + '</span></div>' : '') +
          (S.offline ? '<div class="crisis-banner">' + ic('info', 17) + '<span>' + esc(t('home.offline')) + '</span></div>' : '') +
        '</div>' +

        '<div class="cats" role="tablist">' + CATS.map(c =>
          '<button class="cat' + (S.cat === c.id ? ' on' : '') + '" onclick="A.setCat(\'' + c.id + '\')"><span class="cat-ic">' + c.emoji + '</span><span>' + esc(t(c.key)) + '</span></button>').join('') + '</div>' +

        (banners.length ? '<div class="hero-scroll" id="heroScroll" onscroll="A.heroScroll(this)">' + banners.map((b, i) =>
          '<button class="hero-card" style="background:linear-gradient(135deg,' + b.color[0] + ',' + b.color[1] + ')" onclick="A.bannerTap(' + i + ')">' +
            '<span class="hero-emoji">' + (b.emoji || '🎁') + '</span>' +
            '<span><h4>' + esc(L3(b.title)) + '</h4><p>' + esc(L3(b.subtitle)) + '</p></span>' +
            (b.code ? '<span class="hero-code">' + ic('tag', 13) + ' ' + esc(b.code) + '</span>' : '<span></span>') +
          '</button>').join('') + '</div><div class="dots" id="heroDots">' + banners.map((b, i) => '<i class="' + (i === 0 ? 'on' : '') + '"></i>').join('') + '</div>' : '') +

        (jokerOn ? '<div class="joker-card" onclick="A.applyJoker()">' +
            '<div class="joker-ic">🃏</div>' +
            '<div class="grow"><b>' + esc(L3(j.title)) + '</b><small>' + esc(t('cp.minOrder', { amount: money(j.minOrder) })) + ' · ' + esc(t('merchant.jokerBadge', { value: j.percent })) + '</small>' +
            '<div class="joker-cd">' + ic('clock', 12) + ' ' + esc(t('home.jokerEnds', { time: '' })) + ' <span data-cd="' + j.endsAt + '" data-cd-done="⏰">' + esc(A.fmtDur(new Date(j.endsAt).getTime() - Date.now())) + '</span></div></div>' +
            '<button class="joker-go" onclick="event.stopPropagation();A.applyJoker()">' + esc(t('home.jokerUse')) + '</button>' +
          '</div>' : '') +

        (pastM.length ? '<div class="section-head"><h3>' + esc(t('home.reorder')) + '</h3></div>' +
          '<div class="hero-scroll" style="padding-top:2px;padding-bottom:8px">' + pastM.slice(0, 6).map(p => {
            const m = A.merchantById(p.merchantId);
            return '<button class="card" style="margin:0;flex:none;width:210px;display:flex;gap:10px;align-items:center;padding:10px;text-align:left" onclick="A.reorder(\'' + p.orderId + '\')">' +
              A.tile(m.emoji, m.id, m.logo, 'm-cover', 'width:46px;height:46px;border-radius:14px;font-size:21px;flex:none') +
              '<span class="grow"><b style="font-size:13.5px;display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + esc(m.name) + '</b>' +
              '<small class="muted" style="font-size:11.5px;display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + esc(p.items.map(i => i.name).join(', ')) + '</small>' +
              '<small style="color:var(--brand-700);font-weight:800;font-size:11.5px">' + ic('refresh', 11) + ' ' + esc(t('ord.reorder')) + '</small></span></button>';
          }).join('') + '</div>' : '') +

        '<div class="section-head"><h3>' + esc(t('home.nearby')) + '</h3>' +
          '<button class="chip' + (S.onlyOpen ? ' on' : '') + '" style="padding:6px 11px;font-size:12px" onclick="A.toggleOnlyOpen()">' + ic('check', 13) + ' ' + esc(t('home.openNow')) + '</button></div>' +
        '<div class="chips sort-chips">' + SORTS.map(s => '<button class="chip' + (S.sort === s ? ' on' : '') + '" onclick="A.setSort(\'' + s + '\')">' + esc(t('home.sort.' + s)) + '</button>').join('') + '</div>' +
        '<div id="merchantList">' +
        (merchants.length ? merchants.map((m, i) => merchantCard(m, i)).join('')
          : '<div class="empty"><div class="empty-ic">' + ic('search', 34) + '</div><h4>' + esc(t('home.empty')) + '</h4><p>' + esc(t('home.emptySub')) + '</p><button class="btn soft" onclick="A.setCat(\'all\')">' + esc(t('cat.all')) + '</button></div>') +
        '</div>' +
        '<div style="height:10px"></div>';
    },
    after(el) {
      clearInterval(S.timers.hero);
      S.timers.hero = setInterval(() => {
        const hs = $('#heroScroll'); if (!hs || !hs.isConnected) { clearInterval(S.timers.hero); return; }
        if (document.body.classList.contains('stack-open')) return;
        if (hs.scrollLeft + hs.clientWidth + 24 >= hs.scrollWidth) hs.scrollTo({ left: 0, behavior: 'smooth' });
        else hs.scrollBy({ left: (hs.firstElementChild ? hs.firstElementChild.offsetWidth + 12 : 300), behavior: 'smooth' });
      }, 4200);
    }
  };

  A.heroScroll = function (hs) {
    const dots = $('#heroDots'); if (!dots) return;
    const w = (hs.firstElementChild ? hs.firstElementChild.offsetWidth + 12 : 300);
    const idx = Math.round(hs.scrollLeft / w);
    Array.from(dots.children).forEach((d, i) => d.classList.toggle('on', i === idx));
  };
  A.setCat = function (c) { S.cat = c; A.refreshTop(); sound.tap(); };
  A.setSort = function (s) { S.sort = s; A.refreshTop(); };
  A.toggleOnlyOpen = function () { S.onlyOpen = !S.onlyOpen; A.refreshTop(); };
  A.openMerchant = function (id) { if (S.query) A.rememberSearch(S.query); A.go('merchant', { id }); };

  A.bannerTap = function (i) {
    const b = (S.data.banners || [])[i]; if (!b) return;
    if (!b.code) { toast(L3(b.title), 'info'); return; }
    A.applyCouponCode(b.code, true);
  };

  A.toggleFav = function (id, btn) {
    if (!S.userId) { toast(t('home.favLogin'), 'warn'); A.openLogin('fav'); return; }
    const u = S.data.user; if (!u) return;
    u.favorites = u.favorites || [];
    const has = u.favorites.includes(id);
    u.favorites = has ? u.favorites.filter(x => x !== id) : u.favorites.concat([id]);
    if (btn) { btn.classList.toggle('on', !has); btn.innerHTML = ic(!has ? 'heartFilled' : 'heart', 18); }
    sound.pop();
    toast(!has ? t('home.addedFav') : t('home.removedFav'), 'success', 1300);
    A.api('/api/app/favorite', { method: 'POST', body: { userId: S.userId, merchantId: id } });
  };

  /* ================= ARAMA ================= */
  const norm = (s) => String(s || '').toLocaleLowerCase('tr').replace(/ı/g, 'i').replace(/İ/g, 'i');
  let searchTimer = null;
  A.rememberSearch = function (q) {
    q = String(q || '').trim(); if (q.length < 2) return;
    S.recent = [q].concat(S.recent.filter(x => norm(x) !== norm(q))).slice(0, 6);
    A.LS.setJSON('sofra_recent', S.recent);
  };
  function searchResultsHtml() {
    const q = norm(S.query).trim();
    if (!q) {
      const tags = [];
      (S.data.merchants || []).forEach(m => (m.tags || []).forEach(tg => { if (!tags.includes(tg)) tags.push(tg); }));
      return (S.recent.length ? '<div class="section-head"><h3>' + esc(t('search.recent')) + '</h3><button class="link" onclick="A.clearRecent()">' + esc(t('search.clear')) + '</button></div>' +
        '<div class="chips">' + S.recent.map(r => '<button class="chip" onclick="A.setSearch(\'' + esc(r).replace(/'/g, '') + '\')">' + ic('clock', 13) + ' ' + esc(r) + '</button>').join('') + '</div>' : '') +
        '<div class="section-head"><h3>' + esc(t('search.popular')) + '</h3></div>' +
        '<div class="chips" style="flex-wrap:wrap;overflow:visible;padding-bottom:16px">' + tags.map(tg => '<button class="chip" onclick="A.setSearch(\'' + esc(tg).replace(/'/g, '') + '\')">' + esc(tg) + '</button>').join('') + '</div>' +
        '<div class="empty"><div class="empty-ic">' + ic('search', 34) + '</div><h4>' + esc(t('home.searchPh')) + '</h4><p>' + esc(t('search.noResultSub')) + '</p></div>';
    }
    const ms = (S.data.merchants || []).filter(m => m.status === 'active' && [m.name, m.cuisine, m.description, (m.tags || []).join(' ')].some(x => norm(x).includes(q)));
    const its = (S.data.items || []).filter(it => {
      const m = A.merchantById(it.merchantId); return m && m.status === 'active' && (norm(it.name).includes(q) || norm(it.desc).includes(q) || norm(it.cat).includes(q));
    }).slice(0, 16);
    if (!ms.length && !its.length) {
      return '<div class="empty"><div class="empty-ic">🔍</div><h4>' + esc(t('search.noResult', { q: S.query })) + '</h4><p>' + esc(t('search.noResultSub')) + '</p>' +
        '<div class="chips" style="justify-content:center;flex-wrap:wrap;overflow:visible;padding:4px 0 0">' + ['Kebap', 'Pizza', 'Baklava', 'Market', 'Simit'].map(s => '<button class="chip" onclick="A.setSearch(\'' + s + '\')">' + s + '</button>').join('') + '</div></div>';
    }
    let html = '';
    if (ms.length) {
      html += '<div class="section-head"><h3>' + esc(t('search.merchants')) + '</h3><span class="muted small">' + ms.length + '</span></div>' +
        ms.map((m, i) => '<div class="mcard" style="animation-delay:' + (i * 40) + 'ms" onclick="A.openMerchant(\'' + m.id + '\')">' +
          A.tile(m.emoji, m.id, m.logo || m.cover, 'm-cover', 'width:62px;height:62px;border-radius:16px;font-size:28px') +
          '<div class="m-info"><div class="m-name" style="padding-right:0">' + esc(m.name) + '</div><div class="m-sub">' + esc(m.cuisine) + ' · ' + esc(L3(A.villageById(m.villageId) ? A.villageById(m.villageId).name : { tr: '' })) + '</div>' +
          '<div class="m-meta"><span class="rating-pill">' + ic('star', 12) + ' ' + Number(m.rating).toFixed(1) + '</span>' + (m.isOpen ? '' : '<span class="pill red">' + esc(t('home.closed')) + '</span>') + '</div></div></div>').join('');
    }
    if (its.length) {
      html += '<div class="section-head"><h3>' + esc(t('search.products')) + '</h3><span class="muted small">' + its.length + '</span></div>' +
        '<div class="card" style="padding:4px 0;overflow:hidden">' + its.map(it => {
          const m = A.merchantById(it.merchantId);
          return '<button class="result-item" onclick="A.openProduct(\'' + it.id + '\')">' +
            A.tile(it.emoji, it.id, it.image, 'ri-thumb') +
            '<span class="grow"><b style="font-size:14.5px;font-weight:800;display:block">' + esc(it.name) + '</b>' +
            '<small class="muted" style="font-size:12px;display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + esc(m.name) + ' · ' + esc(it.cat) + '</small></span>' +
            '<span class="bold" style="color:var(--brand-700)">' + money(it.price) + '</span>' +
            '<span class="item-add" style="position:static;width:34px;height:34px">' + ic('plus', 18) + '</span></button>';
        }).join('') + '</div>';
    }
    return html + '<div style="height:12px"></div>';
  }
  A.screens.search = {
    render(el) {
      el.innerHTML =
        '<div class="search-top">' +
          '<div class="search-input-wrap">' + ic('search', 18) +
            '<input class="input" id="searchInput" type="search" autocomplete="off" placeholder="' + esc(t('search.ph')) + '" value="' + esc(S.query) + '" oninput="A.searchInput(this.value)" onkeydown="if(event.key===\'Enter\'){this.blur();A.rememberSearch(this.value)}">' +
            (S.query ? '<button class="clr" onclick="A.setSearch(\'\')">' + ic('x', 16) + '</button>' : '') +
          '</div>' +
        '</div>' +
        '<div id="searchResults">' + searchResultsHtml() + '</div>';
    }
  };
  A.searchInput = function (v) {
    S.query = v;
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => { const box = $('#searchResults'); if (box) box.innerHTML = searchResultsHtml(); }, 140);
  };
  A.setSearch = function (q) { S.query = q; sound.tap(); A.refreshTop(); const inp = $('#searchInput'); if (inp) { inp.focus(); inp.setSelectionRange(q.length, q.length); } };
  A.clearRecent = function () { S.recent = []; A.LS.setJSON('sofra_recent', []); A.refreshTop(); };

  /* ================= ISLETME SAYFASI ================= */
  function merchantMenuHtml(m, zone) {
    const items = (S.data.items || []).filter(i => i.merchantId === m.id);
    if (!items.length) return '<div class="empty"><div class="empty-ic">🍽️</div><h4>' + esc(t('home.empty')) + '</h4></div>';
    const cats = [];
    items.forEach(i => { if (!cats.includes(i.cat)) cats.push(i.cat); });
    let html = '<div class="cat-tabs" id="catTabs">' + cats.map((c, i) => '<button class="cat-tab' + (i === 0 ? ' on' : '') + '" data-cat="' + esc(c) + '" onclick="A.jumpCat(\'' + esc(c).replace(/'/g, '') + '\')">' + esc(c) + '</button>').join('') + '</div>';
    cats.forEach(c => {
      html += '<div class="menu-cat-title" data-catsec="' + esc(c) + '">' + esc(c) + '</div>';
      html += items.filter(i => i.cat === c).map((it, i) => {
        const sold = it.available === false;
        return '<div class="item-card' + (sold ? ' soldout' : '') + '" style="animation-delay:' + Math.min(i * 35, 240) + 'ms" onclick="A.openProduct(\'' + it.id + '\')">' +
          (it.popular && !sold ? '<span class="pill brand pop-badge">' + ic('flame', 11) + ' ' + esc(t('merchant.popular')) + '</span>' : '') +
          (sold ? '<span class="soldout-tag">' + esc(t('merchant.soldOut')) + '</span>' : '') +
          A.tile(it.emoji, it.id, it.image, 'item-thumb') +
          '<div class="item-info"><h5>' + esc(it.name) + '</h5><p>' + esc(it.desc) + '</p><span class="item-price">' + money(it.price) + '</span></div>' +
          (!sold && m.isOpen ? '<button class="item-add" onclick="event.stopPropagation();A.quickAdd(\'' + it.id + '\',this)" aria-label="' + esc(t('merchant.add')) + '">' + ic('plus', 20) + '</button>' : '') +
        '</div>';
      }).join('');
    });
    return html;
  }

  A.screens.merchant = {
    render(el, params) {
      const m = A.merchantById(params.id);
      if (!m) { el.innerHTML = '<div class="topbar"><button class="icon-btn" onclick="A.back()">' + ic('chevronLeft', 20) + '</button><h2></h2><span class="tb-spacer"></span></div><div class="empty"><div class="empty-ic">🏪</div><h4>' + esc(t('toast.error')) + '</h4></div>'; return; }
      const zone = A.currentZone(), user = S.data.user;
      const fav = !!(user && (user.favorites || []).includes(m.id));
      const eta = etaOf(m, zone);
      const nr = zone && zone.mode === 'runs' ? A.nextRun(zone) : null;
      const fee = zone ? zone.fee : 0;
      const cov = m.gradient || ['#F97316', '#DC2626'];
      const hero = m.cover
        ? '<img class="cover-img" src="' + esc(m.cover) + '" alt="">'
        : '<div class="mh-emoji">' + (m.emoji || '🍽️') + '</div>';
      const logoHtml = m.logo ? '<div class="merchant-logo"><img src="' + esc(m.logo) + '" alt=""></div>' : '<div class="merchant-logo" style="background:linear-gradient(135deg,' + cov[0] + ',' + cov[1] + ');color:#fff">' + (m.emoji || '🍽️') + '</div>';
      const inCart = S.cart.merchantId === m.id && S.cart.items.length > 0;
      const p = A.pricing();
      const reviews = (S.data.orders || []).filter(o => o.merchantId === m.id && o.rating).slice().sort((a, b) => (b.deliveredAt || b.createdAt).localeCompare(a.deliveredAt || a.createdAt)).slice(0, 5);
      const joker = jokerApplies(m);

      el.innerHTML =
        '<div class="merchant-hero" style="background:linear-gradient(135deg,' + cov[0] + ',' + cov[1] + ')">' +
          hero + '<div class="hero-shade"></div>' +
          '<button class="icon-btn glass mh-btn mh-left" onclick="A.back()" aria-label="' + esc(t('back')) + '">' + ic('chevronLeft', 20) + '</button>' +
          '<div class="mh-btn mh-right">' +
            '<button class="icon-btn glass' + (fav ? ' on' : '') + '" onclick="A.toggleFav(\'' + m.id + '\',this)" aria-label="favori">' + ic(fav ? 'heartFilled' : 'heart', 19) + '</button>' +
            '<a class="icon-btn glass" href="tel:' + esc(m.phone) + '" aria-label="' + esc(t('merchant.call')) + '">' + ic('phone', 18) + '</a>' +
          '</div>' +
        '</div>' +
        '<div class="merchant-head">' +
          logoHtml +
          '<div class="merchant-title-row"><div><h1>' + esc(m.name) + '</h1><div class="muted small" style="font-weight:600;margin-top:2px">' + esc(m.cuisine) + ' · ' + esc(m.hours ? m.hours.open + '–' + m.hours.close : '') + '</div></div>' +
          '<span class="rating-pill" style="font-size:13.5px;padding:6px 10px">' + ic('star', 14) + ' ' + Number(m.rating).toFixed(1) + ' <span class="muted" style="font-weight:600">(' + m.ratingCount + ')</span></span></div>' +
          '<div class="m-chips">' +
            (m.isOpen ? '<span class="pill green">' + ic('checkCircle', 12) + ' ' + esc(L3({ tr: 'Açık', bg: 'Отворено', en: 'Open' })) + '</span>' : '<span class="pill red">' + esc(t('merchant.closed')) + '</span>') +
            '<span class="pill">' + ic('clock', 12) + ' ' + esc(zone && zone.mode === 'runs' && nr ? t('merchant.run', { time: nr.r.departTime }) : t('merchant.eta', { min: eta })) + '</span>' +
            '<span class="pill">' + ic('bike', 12) + ' ' + esc(fee > 0 ? t('merchant.delivery', { amount: money(fee) }) : t('common.free')) + '</span>' +
            '<span class="pill">' + esc(t('merchant.minOrder', { amount: money(m.minOrder) })) + '</span>' +
            (m.featured ? '<span class="pill brand">' + ic('sparkles', 12) + ' ' + esc(t('home.featured')) + '</span>' : '') +
            (joker ? '<span class="pill dark">🃏 ' + esc(t('merchant.jokerBadge', { value: S.data.settings.joker.percent })) + '</span>' : '') +
          '</div>' +
          '<p class="m-desc">' + esc(m.description || '') + '</p>' +
          '<div class="row muted small" style="gap:6px;margin-bottom:4px">' + ic('mapPin', 14) + '<span>' + esc(m.address || '') + '</span></div>' +
        '</div>' +
        (!m.isOpen ? '<div class="closed-note">' + ic('clock', 17) + '<span>' + esc(t('merchant.closed')) + ' — ' + esc(t('merchant.closedSub', { open: m.hours ? m.hours.open : '' })) + '</span></div>' : '') +
        '<div style="height:8px"></div>' +
        merchantMenuHtml(m, zone) +
        (S.data.settings.features.review ? '<div class="section-head"><h3>' + esc(t('merchant.reviews', { count: m.ratingCount })) + '</h3></div>' +
          '<div class="card">' +
            (reviews.length ? reviews.map(o => '<div class="review-card"><div class="between"><div class="row" style="gap:8px"><b style="font-size:13.5px">' + esc(o.userName || '') + '</b>' + A.stars(o.rating, 13) + '</div><small class="muted">' + Sf.fmtDate(o.deliveredAt || o.createdAt) + '</small></div>' + (o.review ? '<p style="margin:6px 0 0;font-size:13px;line-height:1.5">' + esc(o.review) + '</p>' : '') + '</div>').join('')
              : '<div class="muted small" style="text-align:center;padding:8px 0">' + esc(t('merchant.noReviews')) + '</div>') +
          '</div>' : '') +
        (inCart ? '<div class="floating-cart"><button onclick="A.tab(\'cart\')"><span class="row" style="gap:8px">' + ic('cart', 19) + esc(t('merchant.viewCart')) + '</span><span class="fc-count">' + esc(t('merchant.itemsN', { count: A.cartCount() })) + ' · ' + money(p.total) + '</span></button></div>' : '<div style="height:24px"></div>');

      el.dataset.merchant = m.id;
      el.onscroll = () => A.merchantScroll(el);
    },
    after(el) { A.merchantScroll(el); }
  };

  A.merchantScroll = function (el) {
    const tabs = $('#catTabs', el); if (!tabs) return;
    const secs = $$('[data-catsec]', el);
    if (!secs.length) return;
    const top = el.scrollTop + 120;
    let cur = secs[0].dataset.catsec;
    secs.forEach(s => { if (s.offsetTop - 60 <= el.scrollTop + 100) cur = s.dataset.catsec; });
    if (el.scrollTop + el.clientHeight >= el.scrollHeight - 8) cur = secs[secs.length - 1].dataset.catsec;
    $$('.cat-tab', tabs).forEach(b => b.classList.toggle('on', b.dataset.cat === cur));
  };
  A.jumpCat = function (cat) {
    const scr = document.querySelector('.screen[data-screen="merchant"]'); if (!scr) return;
    const sec = $$('[data-catsec]', scr).find(s => s.dataset.catsec === cat);
    if (sec) scr.scrollTo({ top: sec.offsetTop - 58, behavior: 'smooth' });
  };

  /* ================= URUN SHEET ================= */
  function selectedChoices(sh) {
    const it = A.itemById(sh.itemId); if (!it) return [];
    let out = [];
    (it.options || []).forEach((g, gi) => { out = out.concat(sh.selected[gi] || []); });
    return out;
  }
  function missingGroup(sh) {
    const it = A.itemById(sh.itemId); if (!it) return null;
    for (let gi = 0; gi < (it.options || []).length; gi++) { const g = it.options[gi]; if (g.required && !(sh.selected[gi] || []).length) return g.name; }
    return null;
  }
  function sheetHtml(sh) {
    const it = A.itemById(sh.itemId); const m = A.merchantById(it.merchantId);
    const opts = it.options || [];
    return '<div class="sheet-grip"></div>' +
      '<div class="sheet-body" style="padding-top:6px">' +
        '<div class="ps-head">' + A.tile(it.emoji, it.id, it.image, 'ps-thumb') +
          '<div class="grow"><h3 style="margin:0 0 4px;font-size:19px;font-weight:800;line-height:1.2">' + esc(it.name) + '</h3>' +
          '<p class="muted" style="margin:0 0 8px;font-size:13px;line-height:1.45">' + esc(it.desc) + '</p>' +
          '<span class="item-price" style="font-size:17px">' + money(it.price) + '</span></div>' +
        '</div>' +
        (sh.closed ? '<div class="closed-note" style="margin:0 0 12px">' + ic('clock', 16) + '<span>' + esc(t('merchant.closed')) + '</span></div>' : '') +
        opts.map((g, gi) => {
          const sel = sh.selected[gi] || [];
          return '<div class="opt-group"><h6>' + esc(g.name) + ' <span class="pill ' + (g.required ? 'brand' : '') + '" style="font-size:10px;padding:2px 7px">' + esc(g.required ? t('merchant.required') : t('merchant.optional')) + '</span>' +
            '<span class="muted" style="font-weight:600;font-size:11px;margin-left:auto">' + esc(g.multi ? t('merchant.chooseMany') : t('merchant.chooseOne')) + '</span></h6>' +
            g.choices.map((c, ci) => '<div class="opt-row' + (sel.includes(c.name) ? ' on' : '') + '" data-g="' + gi + '" data-c="' + ci + '" onclick="A.optPick(' + gi + ',' + ci + ')"><span class="opt-check' + (g.multi ? ' sq' : '') + '">' + ic('check', 13) + '</span><span class="opt-name">' + esc(c.name) + '</span>' +
              (c.price ? '<span class="opt-price">' + (c.price > 0 ? '+' : '') + money(c.price) + '</span>' : '') + '</div>').join('') +
          '</div>';
        }).join('') +
        '<div class="field" style="margin-top:4px"><label>' + esc(t('merchant.note')) + '</label><input class="input" id="psNote" maxlength="140" placeholder="' + esc(t('merchant.notePh')) + '" value="' + esc(sh.note) + '" oninput="A.sheetNote(this.value)"></div>' +
      '</div>' +
      '<div class="sheet-foot">' +
        '<div class="stepper"><button onclick="A.sheetQty(-1)" aria-label="-">' + ic('minus', 17) + '</button><b id="psQty">' + sh.qty + '</b><button onclick="A.sheetQty(1)" aria-label="+">' + ic('plus', 17) + '</button></div>' +
        '<button class="btn primary grow" id="psAddBtn" onclick="A.addFromSheet()"></button>' +
      '</div>';
  }
  function updateSheetUI() {
    const sh = S.sheet; if (!sh) return;
    const it = A.itemById(sh.itemId); if (!it) return;
    $$('.opt-group').forEach((grp, gi) => { const sel = sh.selected[gi] || []; $$('.opt-row', grp).forEach((row, ci) => row.classList.toggle('on', sel.includes(it.options[gi].choices[ci].name))); });
    const q = $('#psQty'); if (q) q.textContent = sh.qty;
    const btn = $('#psAddBtn'); if (!btn) return;
    const miss = missingGroup(sh);
    if (sh.closed) { btn.disabled = true; btn.innerHTML = esc(t('merchant.closed')); }
    else if (miss) { btn.disabled = true; btn.innerHTML = esc(t('merchant.missingOpt', { group: miss })); }
    else {
      btn.disabled = false;
      const total = r2(it.price + selectedChoices(sh).reduce((s, ch) => { for (const g of it.options || []) for (const c of g.choices) if (c.name === ch) return s + c.price; return s; }, 0)) * sh.qty;
      btn.innerHTML = esc(sh.editKey ? t('merchant.update') + ' · ' + money(total) : t('merchant.addPrice', { amount: money(total) }));
    }
  }
  A.openProduct = function (itemId, editKey) {
    const it = A.itemById(itemId); if (!it) return;
    const m = A.merchantById(it.merchantId);
    let initChoices = [], initNote = '', initQty = 1;
    if (editKey) { const l = S.cart.items.find(x => x.key === editKey); if (l) { initChoices = l.choices.slice(); initNote = l.note || ''; initQty = l.qty; } }
    S.sheet = { itemId, editKey: editKey || null, qty: initQty, selected: {}, note: initNote, closed: !!(m && !m.isOpen) || it.available === false };
    (it.options || []).forEach((g, gi) => { const sel = g.choices.filter(c => initChoices.includes(c.name)).map(c => c.name); S.sheet.selected[gi] = g.multi ? sel : sel.slice(0, 1); });
    A.openSheet(sheetHtml(S.sheet));
    updateSheetUI();
  };
  A.optPick = function (gi, ci) {
    const sh = S.sheet; if (!sh) return;
    const it = A.itemById(sh.itemId); const g = it.options[gi]; const c = g.choices[ci]; if (!c) return;
    const sel = (sh.selected[gi] || []).slice();
    if (g.multi) { const i = sel.indexOf(c.name); if (i >= 0) sel.splice(i, 1); else sel.push(c.name); }
    else sh.selected[gi] = [c.name];
    if (g.multi) sh.selected[gi] = sel;
    A.sound && window.Sofra.sound.tap();
    updateSheetUI();
  };
  A.sheetQty = function (d) { const sh = S.sheet; if (!sh) return; sh.qty = Math.max(1, Math.min(30, sh.qty + d)); updateSheetUI(); };
  A.sheetNote = function (v) { if (S.sheet) S.sheet.note = v; };
  A.addFromSheet = function () {
    const sh = S.sheet; if (!sh) return;
    const it = A.itemById(sh.itemId); if (!it || sh.closed) return;
    if (missingGroup(sh)) { toast(t('merchant.missingOpt', { group: missingGroup(sh) }), 'warn'); return; }
    const choices = selectedChoices(sh);
    const editKey = sh.editKey, qty = sh.qty, note = sh.note;
    if (!A.ensureMerchant(it.merchantId, () => {})) { if (A.S.cart.merchantId && A.S.cart.merchantId !== it.merchantId) return; }
    A.cartAdd(it, choices, note, qty, editKey);
    A.closeSheet();
    sound.pop();
    toast(editKey ? t('merchant.updated') : t('merchant.added'), 'success', 1400);
    A.refreshTop();
  };
  A.quickAdd = function (itemId, btn) {
    const it = A.itemById(itemId); if (!it) return;
    const m = A.merchantById(it.merchantId);
    if (m && !m.isOpen) { toast(t('merchant.closed'), 'warn'); return; }
    if (it.available === false) { toast(t('merchant.soldOut'), 'warn'); return; }
    if (it.options && it.options.length) { A.openProduct(itemId); return; }
    if (S.cart.merchantId && S.cart.merchantId !== it.merchantId && S.cart.items.length) {
      A.ensureMerchant(it.merchantId, () => { A.cartAdd(it, [], '', 1); sound.pop(); toast(t('merchant.added'), 'success', 1300); A.refreshTop(); });
      return;
    }
    A.cartAdd(it, [], '', 1);
    sound.pop();
    if (btn) { btn.style.transform = 'scale(1.25)'; setTimeout(() => { btn.style.transform = ''; }, 180); }
    toast(t('merchant.added'), 'success', 1300);
    A.refreshTop();
  };
})();
