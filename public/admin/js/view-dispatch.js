/* SOFRA Yönetim - Canlı Operasyon (Dispatch): kanban + canlı harita + detay paneli */
(function () {
  'use strict';
  const S = window.Sofra, Adm = window.Adm;
  const esc = S.esc, money = S.money, icon = S.icon;
  const Views = Adm.Views, actions = Adm.actions;

  const COLS = [
    { id: 'new', label: 'Yeni', color: '#E8590C', status: 'new' },
    { id: 'accepted', label: 'Onaylandı', color: '#2F7FE8', status: 'accepted' },
    { id: 'preparing', label: 'Hazırlanıyor', color: '#D9900F', status: 'preparing' },
    { id: 'ready', label: 'Hazır', color: '#7C5CFC', status: 'ready' },
    { id: 'onway', label: 'Yolda', color: '#0E9BC4', status: 'onway' },
    { id: 'delivered', label: 'Teslim (bugün)', color: '#2B8A5C', status: 'delivered', limit: 4 },
    { id: 'issues', label: 'İptal / Sorunlu', color: '#DC3B3B', status: null, limit: 4 }
  ];
  const FLOW = { new: ['accepted', 'rejected', 'cancelled'], accepted: ['preparing', 'cancelled'], preparing: ['ready', 'cancelled'], ready: ['onway', 'cancelled'], onway: ['delivered', 'cancelled'] };
  const FLOW_LABEL = { new: 'Yeni', accepted: 'Onaylandı', preparing: 'Hazırlanıyor', ready: 'Hazır', onway: 'Yolda', delivered: 'Teslim edildi' };

  function colOrders(col, all) {
    let list;
    if (col.id === 'issues') list = all.filter((o) => o.unreachable || (o.issue && Adm.ACTIVE_STATUSES.indexOf(o.status) < 0 && o.status !== 'delivered'));
    else if (col.status === 'delivered') list = all.filter((o) => o.status === 'delivered' && Adm.isToday(o.deliveredAt || o.createdAt));
    else list = all.filter((o) => o.status === col.status);
    list.sort(Adm.byNewest);
    return col.limit ? list.slice(0, col.limit) : list;
  }

  function kbCard(o, color, selId) {
    const flash = Adm.ui.flash[o.id] && Date.now() - Adm.ui.flash[o.id] < 2500;
    const pay = Adm.PAY[o.paymentMethod] || { i: 'banknote' };
    const delayed = Adm.isDelayed(o);
    return '<div class="kb-card' + (selId === o.id ? ' selected' : '') + (flash ? ' flash' : '') + '" style="--c:' + color + '" draggable="true" data-act="select-order" data-id="' + o.id + '" data-drag-order="' + o.id + '" title="' + esc(o.no + ' · ' + o.merchantName) + '">' +
      '<span class="kb-badge"></span>' +
      '<div class="kb-no">' + esc(o.no) + (delayed ? ' <span class="chip c-red" style="padding:1px 6px;font-size:10px">Gecikme</span>' : '') + '</div>' +
      '<div class="kb-mer">' + (o.merchantEmoji || '🍽️') + ' <span class="ellipsis">' + esc(o.merchantName) + '</span></div>' +
      '<div class="kb-meta"><span class="ellipsis">' + esc(String(o.userName).split(' ')[0]) + ' · ' + esc(Adm.vName(o.villageId)) + '</span><span class="kb-total">' + money(o.total) + '</span></div>' +
      '<div class="kb-meta" style="margin-top:4px"><span class="kb-pay">' + icon(pay.i, 12) + (o.paymentMethod === 'cash' ? 'Nakit' : 'Kart') + '</span><span>' + S.timeAgo(o.createdAt, Adm.lang) + '</span></div>' +
      '</div>';
  }

  /* Harita durumu: görünüm penceresi (viewBox 0-100), görünüm modu */
  Adm.ui.map = Adm.ui.map || { x: 0, y: 0, w: 100, h: 100 };
  Adm.ui.mapView = Adm.ui.mapView || (function () { try { return localStorage.getItem('sofra_admin_mapview') || 'standard'; } catch (e) { return 'standard'; } })();
  Adm.ui.mapMovedAt = Adm.ui.mapMovedAt || 0;
  const MAP_VIEWS = [
    ['standard', 'Standart', 'map'], ['satellite', 'Uydu', 'globe'], ['night', 'Gece', 'moon'], ['heat', 'Isı', 'flame']
  ];
  const MIN_ZOOM_W = 22;
  function clampMap() {
    const m = Adm.ui.map;
    m.w = Math.max(MIN_ZOOM_W, Math.min(100, m.w)); m.h = m.w;
    m.x = Math.max(0, Math.min(100 - m.w, m.x)); m.y = Math.max(0, Math.min(100 - m.h, m.y));
  }
  function applyMapView(svg) {
    const m = Adm.ui.map;
    if (svg) svg.setAttribute('viewBox', m.x + ' ' + m.y + ' ' + m.w + ' ' + m.h);
    const z = document.querySelector('[data-map-zoom-label]');
    if (z) z.textContent = (100 / m.w).toFixed(1).replace('.', ',') + '×';
  }
  function zoomMapAt(factor, px, py) {
    const m = Adm.ui.map;
    if (px == null) px = m.x + m.w / 2; if (py == null) py = m.y + m.h / 2;
    const nw = Math.max(MIN_ZOOM_W, Math.min(100, m.w / factor)); const k = nw / m.w;
    m.x = px - (px - m.x) * k; m.y = py - (py - m.y) * k; m.w = nw; m.h = nw;
    clampMap(); applyMapView(document.querySelector('.map-wrap svg.map-svg'));
  }
  function heatData() {
    const cutoff = Date.now() - 7 * 86400000; const cnt = {};
    Adm.state.orders.forEach((o) => { if (o.status === 'cancelled' || o.status === 'rejected') return; if (new Date(o.createdAt).getTime() >= cutoff) cnt[o.villageId] = (cnt[o.villageId] || 0) + 1; });
    return cnt;
  }

  /* ---------- GERÇEK HARİTA (OpenStreetMap / Esri / CARTO karoları, SofraMap) ---------- */
  const MAP_TILE_FOR_VIEW = { standard: 'osm', satellite: 'sat', night: 'dark', heat: 'osm' };
  Adm.ui.mapMode = Adm.ui.mapMode || (function () { try { return localStorage.getItem('sofra_admin_mapmode') || 'real'; } catch (e) { return 'real'; } })();
  Adm.ui.dmap = Adm.ui.dmap || null; // { lat, lng, zoom } — yeniden çizimlerde korunur
  function courierLatLng(c) { return SofraMap.gridToLatLng(c.x != null ? c.x : 50, c.y != null ? c.y : 50); }
  function fitPoints() {
    const st = Adm.state; const pts = [];
    st.villages.filter((v) => v.active).forEach((v) => pts.push(SofraMap.gridToLatLng(v.x, v.y)));
    st.couriers.filter((c) => c.status !== 'offline').forEach((c) => pts.push(courierLatLng(c)));
    return pts;
  }
  function dispatchRoutes() {
    const map = Adm.dispatchMap; if (!map) return;
    const st = Adm.state; const routes = [];
    const sel = st.orders.find((o) => o.id === Adm.ui.selectedOrder);
    if (sel) {
      const m = Adm.merchant(sel.merchantId);
      if (m) {
        const a = SofraMap.gridToLatLng(m.x != null ? m.x : 50, m.y != null ? m.y : 50);
        const b = SofraMap.gridToLatLng(sel.address && sel.address.x != null ? sel.address.x : 50, sel.address && sel.address.y != null ? sel.address.y : 50);
        routes.push({ id: 'selected', points: [a, b], color: Adm.ST_COLORS[sel.status] || '#E8590C', width: 4 });
      }
    }
    st.orders.filter((o) => o.status === 'onway' && o.courierId).forEach((o) => {
      const c = Adm.courier(o.courierId); if (!c) return;
      routes.push({ id: 'r-' + o.id, points: [courierLatLng(c), SofraMap.gridToLatLng(o.address && o.address.x != null ? o.address.x : 50, o.address && o.address.y != null ? o.address.y : 50)], color: 'hsl(' + c.hue + ' 62% 46%)', width: 3, dashed: '2 8', opacity: 0.85 });
    });
    map.setRoutes(routes);
  }
  Adm.drawDispatchRoutes = dispatchRoutes;
  function courierClick(id) { actions['map-courier']({ dataset: { id: id } }); }
  Adm.dispatchCourierClick = courierClick;
  /** Harita işaretçilerini mevcut duruma göre eşitler (sipariş, kurye, köy, ısı) */
  function syncDispatchMap() {
    const map = Adm.dispatchMap; if (!map) return;
    const st = Adm.state, selId = Adm.ui.selectedOrder;
    const keep = new Set();
    const add = (m) => { keep.add(String(m.id)); map.addMarker(m); };
    st.villages.forEach((v) => {
      const z = v.zoneId ? Adm.zone(v.zoneId) : null; const col = v.active && z ? z.color : '#9A8F83';
      const ll = SofraMap.gridToLatLng(v.x, v.y);
      add({ id: 'v-' + v.id, lat: ll.lat, lng: ll.lng, type: 'dot', color: col, label: v.id === 'v0' ? 'Dulovo' : v.name.tr, z: 1 });
    });
    if (Adm.ui.mapView === 'heat') {
      const heat = heatData(); const maxH = Math.max(1, ...Object.keys(heat).map((k) => heat[k]));
      Object.keys(heat).forEach((vid) => {
        const v = Adm.village(vid); if (!v || !heat[vid]) return; const ll = SofraMap.gridToLatLng(v.x, v.y);
        const size = Math.round(46 + Math.sqrt(heat[vid] / maxH) * 96);
        add({ id: 'h-' + vid, lat: ll.lat, lng: ll.lng, type: 'html', z: 0, html: '<div title="' + esc(v.name.tr + ': ' + heat[vid] + ' sipariş (son 7 gün)') + '" style="width:' + size + 'px;height:' + size + 'px;border-radius:50%;background:radial-gradient(circle, rgba(255,194,51,.85) 0%, rgba(251,86,7,.5) 45%, rgba(208,0,0,0) 72%)"></div>' });
      });
    }
    st.orders.filter((o) => Adm.ACTIVE_STATUSES.indexOf(o.status) >= 0).forEach((o) => {
      const ll = SofraMap.gridToLatLng(o.address && o.address.x != null ? o.address.x : 50, o.address && o.address.y != null ? o.address.y : 50);
      const sel = o.id === selId;
      add({ id: 'o-' + o.id, lat: ll.lat, lng: ll.lng, type: 'order', color: Adm.ST_COLORS[o.status] || '#E8590C', emoji: (o.merchantEmoji || '🍽️'), pulse: o.status === 'new', label: sel ? (o.no + ' · ' + money(o.total)) : '', z: sel ? 12 : 4, click: () => { Adm.ui.selectedOrder = o.id; Adm._animKey = Adm.view; Adm.render(); } });
    });
    st.couriers.forEach((c) => {
      const ll = courierLatLng(c);
      add({ id: 'c-' + c.id, lat: ll.lat, lng: ll.lng, type: 'courier', color: 'hsl(' + c.hue + ' 62% 46%)', label: String(c.name).split(' ')[0] + (c.status === 'offline' ? ' (çevrimdışı)' : ''), z: 6, click: () => courierClick(c.id) });
    });
    Array.from(map.state.markers.keys()).forEach((k) => { if (!keep.has(k)) map.removeMarker(k); });
    dispatchRoutes();
  }
  function mountDispatchMap(el) {
    if (Adm.dispatchMap) { try { Adm.dispatchMap.destroy(); } catch (e) { /* yok say */ } Adm.dispatchMap = null; }
    const saved = Adm.ui.dmap;
    const map = SofraMap.create(el, { center: saved ? { lat: saved.lat, lng: saved.lng } : SofraMap.GRID_CENTER, zoom: saved ? saved.zoom : 11, tiles: MAP_TILE_FOR_VIEW[Adm.ui.mapView] || 'osm', interactive: true });
    Adm.dispatchMap = map;
    const save = () => {
      const vw = map.getView(); Adm.ui.dmap = { lat: vw.lat, lng: vw.lng, zoom: vw.zoom };
      const z = document.querySelector('[data-map-zoom-label]'); if (z) z.textContent = 'z' + vw.zoom;
    };
    map.on('move', save); map.on('zoom', save);
    if (!saved) { map.fitBounds(fitPoints(), 46); save(); }
    syncDispatchMap();
  }

  /* Canlı harita (0-100 koordinat uzayı; kaydırma, yakınlaştırma ve görünüm modları destekler) */
  function mapSvg(selId) {
    const st = Adm.state;
    const mv = Adm.ui.map;
    const active = st.orders.filter((o) => Adm.ACTIVE_STATUSES.indexOf(o.status) >= 0);
    let s = '<svg class="map-svg" viewBox="' + mv.x + ' ' + mv.y + ' ' + mv.w + ' ' + mv.h + '" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Dulovo bölgesi canlı haritası">' +
      '<defs><radialGradient id="heatGrad"><stop offset="0" stop-color="#ffc233" stop-opacity=".9"/><stop offset=".45" stop-color="#fb5607" stop-opacity=".55"/><stop offset="1" stop-color="#d00000" stop-opacity="0"/></radialGradient></defs>';
    // Isı katmanı (son 7 günün köy bazlı talebi) — yalnızca "Isı Haritası" görünümünde görünür
    const heat = heatData(); const maxHeat = Math.max(1, ...Object.keys(heat).map((k) => heat[k]));
    s += '<g class="map-heat">';
    st.villages.forEach((v) => {
      const c = heat[v.id] || 0; if (!c) return;
      const r = 4 + Math.sqrt(c / maxHeat) * 12;
      s += '<circle cx="' + v.x + '" cy="' + v.y + '" r="' + r.toFixed(1) + '" fill="url(#heatGrad)"><title>' + esc(v.name.tr + ': ' + c + ' sipariş (son 7 gün)') + '</title></circle>';
      if (c === maxHeat) s += '<text x="' + v.x + '" y="' + (v.y - 1.2) + '" text-anchor="middle" class="map-heat-val">' + c + ' sipariş</text>';
    });
    s += '</g>';
    // Köy kapsama alanları + yollar
    st.villages.forEach((v) => {
      const z = v.zoneId ? Adm.zone(v.zoneId) : null;
      const col = v.active && z ? z.color : '#9A8F83';
      s += '<circle cx="' + v.x + '" cy="' + v.y + '" r="6.4" fill="' + col + '" fill-opacity="' + (v.active ? '.075' : '.03') + '" stroke="' + col + '" stroke-opacity=".28" stroke-width=".28" stroke-dasharray="' + (v.active ? '1.1 1.1' : '.5 1.4') + '"/>';
    });
    st.villages.filter((v) => v.active && v.id !== 'v0').forEach((v) => {
      s += '<line class="map-road" x1="50" y1="50" x2="' + v.x + '" y2="' + v.y + '"/>';
    });
    // Köyler
    st.villages.forEach((v) => {
      const z = v.zoneId ? Adm.zone(v.zoneId) : null;
      s += '<circle class="map-village" cx="' + v.x + '" cy="' + v.y + '" r="' + (v.id === 'v0' ? 2 : 1.35) + '"' + (z ? ' stroke="' + z.color + '"' : '') + '/>';
      const labelY = v.y > 86 ? v.y - 3.2 : v.y + (v.id === 'v0' ? 5.4 : 4);
      s += '<text x="' + v.x + '" y="' + labelY + '" text-anchor="middle" class="map-label' + (v.id === 'v0' ? ' big' : '') + '"' + (v.active ? '' : ' opacity=".55"') + '>' + esc(v.id === 'v0' ? 'Dulovo' : v.name.tr) + '</text>';
    });
    // İşletmeler
    st.merchants.filter((m) => m.status === 'active').forEach((m) => {
      s += '<circle class="map-mer" cx="' + (m.x || 50) + '" cy="' + (m.y || 50) + '" r=".62" opacity=".55"><title>' + esc(m.name) + '</title></circle>';
    });
    // Aktif sipariş iğneleri — aynı köydeki iğneler altın açı spiraliyle dağıtılır (üst üste binmez)
    const ordered = active.slice().sort((a, b) => (a.id === selId) - (b.id === selId));
    const perVillage = {};
    ordered.forEach((o) => {
      const vid = o.villageId || 'v0'; const idx = perVillage[vid] || 0; perVillage[vid] = idx + 1;
      const baseX = (o.address && o.address.x != null ? o.address.x : 50), baseY = (o.address && o.address.y != null ? o.address.y : 50) - 2.4;
      let ox = baseX, oy = baseY;
      if (idx > 0) { const ang = idx * 2.39996; const rad = 2.3 + 1.15 * Math.sqrt(idx); ox += Math.cos(ang) * rad * 1.15; oy += Math.sin(ang) * rad * 0.8; }
      const col = Adm.ST_COLORS[o.status] || '#E8590C';
      s += '<g class="mk-pin' + (o.status === 'new' ? ' pulse' : '') + (selId === o.id ? ' selected' : '') + '" data-act="select-order" data-id="' + o.id + '" style="transform:translate(' + ox.toFixed(2) + 'px,' + oy.toFixed(2) + 'px)">' +
        (o.status === 'new' ? '<circle class="pin-ring" r="2.9" fill="' + col + '" opacity=".35"/>' : '') +
        '<circle r="3.8" fill="rgba(0,0,0,0)"/>' + // geniş tıklama alanı
        '<circle class="pin" r="2.15" fill="' + col + '"/>' +
        '<circle r=".65" fill="#fff"/>' +
        '<title>' + esc(o.no + ' · ' + o.merchantName + ' · ' + money(o.total) + ' · ' + (Adm.STATUS[o.status] || {}).t) + '</title></g>';
    });
    // Kuryeler
    st.couriers.forEach((c) => {
      const col = 'hsl(' + c.hue + ' 62% 46%)';
      s += '<g class="mk-courier' + (c.status === 'offline' ? ' offline' : '') + '" data-act="map-courier" data-id="' + c.id + '" style="transform:translate(' + c.x + 'px,' + c.y + 'px)">' +
        '<circle r="3.4" fill="rgba(0,0,0,0)"/>' +
        (c.status !== 'offline' ? '<circle class="halo" r="3.3" fill="' + col + '" opacity=".4"/>' : '') +
        '<circle class="body" r="2.25" fill="' + col + '"/>' +
        '<text class="cname" x="3.2" y=".8">' + esc(String(c.name).split(' ')[0]) + '</text>' +
        '<title>' + esc(c.name + ' · ' + Adm.STATUS[c.status].t + ' · ' + (c.vehicle || '')) + '</title></g>';
    });
    s += '</svg>';
    return s;
  }
  Adm.mapSvg = mapSvg;

  Views.dispatch = {
    render() {
      const st = Adm.state;
      const today = S.ymd();
      const runs = st.runs.filter((r) => r.date === today).sort((a, b) => (a.departTime + a.zoneId).localeCompare(b.departTime + b.zoneId));
      const activeAll = st.orders.filter((o) => Adm.ACTIVE_STATUSES.indexOf(o.status) >= 0);
      let sel = Adm.ui.selectedOrder ? st.orders.find((o) => o.id === Adm.ui.selectedOrder) : null;
      if (!sel) { sel = activeAll.slice().sort(Adm.byNewest)[0] || st.orders.slice().sort(Adm.byNewest)[0] || null; Adm.ui.selectedOrder = sel ? sel.id : null; }
      const canOp = Adm.canOpOrders();

      // Tur şeridi
      const runStrip = '<div class="run-strip">' + (runs.length ? runs.map((r) => {
        const cnt = st.orders.filter((o) => o.runId === r.id && o.status !== 'cancelled' && o.status !== 'rejected').length;
        const c = r.courierId ? Adm.courier(r.courierId) : null;
        const z = Adm.zone(r.zoneId);
        return '<div class="run-chip ' + r.status + '"><span class="rt">' + esc(r.departTime) + '</span><div><div class="semibold" style="font-size:12.5px">' + esc(z ? z.name.tr : r.zoneId) + ' turu ' + Adm.stChip(r.status) + '</div>' +
          '<div class="cnt">' + icon('package', 12) + ' ' + cnt + ' sipariş · ' + icon('bike', 12) + ' ' + (c ? esc(c.name) : '<span class="bg-red semibold">Kurye yok</span>') + ' · kesim ' + esc(r.cutoffTime) + ' (<span data-cd-date="' + r.date + '" data-cd-time="' + r.cutoffTime + '">' + Adm.cdText(r.date, r.cutoffTime) + '</span>)</div></div></div>';
      }).join('') : '<div class="run-chip">Bugün için tur tanımlı değil (merkez sürekli teslimat)</div>') + '</div>';

      // Kanban
      let kanban = '';
      COLS.forEach((col) => {
        const list = colOrders(col, st.orders);
        const total = col.limit ? st.orders.filter((o) => col.id === 'delivered' ? (o.status === 'delivered' && Adm.isToday(o.deliveredAt || o.createdAt)) : o.status === col.status).length : list.length;
        kanban += '<div class="kb-col" data-drop-status="' + (col.status || '') + '" style="--c:' + col.color + '">' +
          '<div class="kb-head"><span class="dot"></span>' + col.label + '<span class="kb-count">' + (col.limit && total > list.length ? list.length + '/' + total : list.length) + '</span></div>' +
          '<div class="kb-cards">' + (list.length ? list.map((o) => kbCard(o, col.color, sel ? sel.id : null)).join('') : '<div class="kb-empty">Sipariş yok</div>') + '</div></div>';
      });

      // Detay paneli
      const detail = sel ? '<div class="card pad dp-right">' + Adm.orderDetailHtml(sel) + '</div>' : '<div class="card pad dp-right">' + Adm.empty('receipt', 'Sipariş seçin', 'Detayları görmek için kartlardan veya haritadan bir sipariş seçin.') + '</div>';

      const legend = Adm.ui.mapView === 'heat'
        ? '<div class="map-legend"><span><i style="background:#ffc233"></i>Az talep</span><span><i style="background:#fb5607"></i>Yoğun</span><span><i style="background:#d00000"></i>Çok yoğun</span><span>' + icon('flame', 12) + ' Köy başına son 7 günün sipariş sayısı</span></div>'
        : '<div class="map-legend">' + st.zones.map((z) => '<span><i style="background:' + z.color + '"></i>' + esc(z.name.tr) + '</span>').join('') + '<span><i style="background:#2B8A5C"></i>Kurye</span><span><i style="background:#E8590C"></i>Yeni sipariş</span><span><i style="background:#0E9BC4"></i>Yolda</span></div>';

      const realMode = Adm.ui.mapMode !== 'schematic';
      const zoomLabel = realMode ? 'z' + ((Adm.ui.dmap && Adm.ui.dmap.zoom) || 11) : (100 / Adm.ui.map.w).toFixed(1).replace('.', ',') + '×';
      const mapCard = '<div class="map-card">' +
          '<div class="map-bar">' +
            '<div class="row wrap gap-8">' +
              '<div class="pills map-pills" role="tablist" aria-label="Harita türü">' + [['real', 'Harita', 'map'], ['schematic', 'Şematik', 'layers']].map((v) => '<button type="button" class="pill' + ((realMode ? 'real' : 'schematic') === v[0] ? ' active' : '') + '" data-act="map-mode" data-mode="' + v[0] + '" title="' + v[1] + ' görünüm">' + v[1] + '</button>').join('') + '</div>' +
              '<div class="pills map-pills" role="tablist" aria-label="Harita görünümü">' + MAP_VIEWS.map((v) => '<button type="button" class="pill' + (Adm.ui.mapView === v[0] ? ' active' : '') + '" data-act="map-view" data-view="' + v[0] + '" title="' + v[1] + ' görünümü">' + v[1] + '</button>').join('') + '</div>' +
            '</div>' +
            '<div class="map-zoom">' +
              '<button type="button" data-act="map-zoom" data-dir="out" title="Uzaklaştır" aria-label="Uzaklaştır">' + icon('minus', 15) + '</button>' +
              '<span data-map-zoom-label title="Yakınlaştırma oranı">' + zoomLabel + '</span>' +
              '<button type="button" data-act="map-zoom" data-dir="in" title="Yakınlaştır" aria-label="Yakınlaştır">' + icon('plus', 15) + '</button>' +
              '<button type="button" data-act="map-zoom" data-dir="reset" title="Haritayı sığdır" aria-label="Haritayı sığdır">' + icon('refresh', 14) + '</button>' +
            '</div>' +
          '</div>' +
          '<div class="map-wrap' + (realMode ? ' map-real' : '') + '" data-mapview="' + Adm.ui.mapView + '" data-mapmode="' + (realMode ? 'real' : 'schematic') + '">' + (realMode ? '<div class="real-map" id="dispatchMap" role="img" aria-label="Dulovo bölgesi gerçek haritası"></div>' : mapSvg(sel ? sel.id : null)) + legend + '</div>' +
        '</div>';

      return '<div class="dispatch">' +
        '<div class="dp-pane dp-left">' + kanban + '</div>' +
        '<div class="dp-pane dp-mid">' + runStrip + mapCard +
          '<div class="row wrap mt-12 gap-8">' +
            '<span class="chip c-orange"><span class="dot"></span>' + activeAll.length + ' aktif sipariş</span>' +
            '<span class="chip c-teal">' + st.couriers.filter((c) => c.status !== 'offline').length + ' kurye sahada</span>' +
            '<span class="chip c-violet">' + icon('navigation', 12) + 'Sürükle: gezin · Tekerlek / çift tık: yakınlaştır</span>' +
            '<span class="chip c-gray">' + icon('info', 12) + 'Kartları sürükleyip durum değiştirebilirsiniz</span>' +
            (canOp ? '<button class="btn sm" data-act="nav" data-view="orders">' + icon('list', 14) + 'Sipariş listesi</button>' : '') +
          '</div>' +
        '</div>' +
        '<div class="dp-pane">' + detail + '</div>' +
      '</div>';
    }
  };

  /* Harita: sürükle-gez, tekerlek/çift tık ile yakınlaştır, zoom düğmeleri, görünüm modları */
  Views.dispatch.mount = function (root) {
    const wrap = root.querySelector('.map-wrap'); if (!wrap) return;
    const realEl = root.querySelector('#dispatchMap');
    if (realEl) { mountDispatchMap(realEl); return; }
    const svg = wrap.querySelector('svg.map-svg'); if (!svg) return;
    const toUser = (ev) => {
      try {
        const pt = svg.createSVGPoint(); pt.x = ev.clientX; pt.y = ev.clientY;
        const ctm = svg.getScreenCTM(); if (!ctm) return { x: 50, y: 50 };
        const p = pt.matrixTransform(ctm.inverse()); return { x: p.x, y: p.y };
      } catch (e) { return { x: 50, y: 50 }; }
    };
    wrap.addEventListener('wheel', (ev) => { ev.preventDefault(); const p = toUser(ev); zoomMapAt(ev.deltaY < 0 ? 1.18 : 1 / 1.18, p.x, p.y); }, { passive: false });
    wrap.addEventListener('dblclick', (ev) => { const p = toUser(ev); zoomMapAt(1.6, p.x, p.y); });
    let drag = null, moved = false, captured = false;
    svg.addEventListener('pointerdown', (ev) => {
      if (ev.pointerType === 'mouse' && ev.button !== 0) return;
      const p = toUser(ev);
      drag = { sx: ev.clientX, sy: ev.clientY, ux: p.x, uy: p.y, x0: Adm.ui.map.x, y0: Adm.ui.map.y, id: ev.pointerId };
      moved = false; captured = false;
      // Yakalama (pointer capture) yalnızca gerçek sürükleme başlayınca alınır; böylece iğne/kurye tıklamaları hedefini kaybetmez.
    });
    svg.addEventListener('pointermove', (ev) => {
      if (!drag) return;
      const dx = ev.clientX - drag.sx, dy = ev.clientY - drag.sy;
      if (!moved && Math.sqrt(dx * dx + dy * dy) < 5) return;
      if (!captured) { captured = true; try { svg.setPointerCapture(drag.id); } catch (e) { /* yok say */ } }
      moved = true; wrap.classList.add('panning');
      const m = Adm.ui.map; const p = toUser(ev);
      m.x = drag.x0 + (drag.ux - p.x); m.y = drag.y0 + (drag.uy - p.y);
      clampMap(); applyMapView(svg);
    });
    let suppressClick = false, supTimer = null;
    const endDrag = () => {
      if (!drag) return;
      if (captured) { try { svg.releasePointerCapture(drag.id); } catch (e) { /* yok say */ } }
      drag = null; captured = false; wrap.classList.remove('panning');
      if (moved) { suppressClick = true; clearTimeout(supTimer); supTimer = setTimeout(() => { suppressClick = false; }, 80); }
      moved = false;
    };
    svg.addEventListener('pointerup', endDrag); svg.addEventListener('pointercancel', endDrag);
    // Sürükleme sonrasında oluşan tek click, işaretçi seçimini tetiklemesin (arayüz düğmelerini engellemesin)
    wrap.addEventListener('click', (ev) => { if (suppressClick) { suppressClick = false; ev.stopPropagation(); ev.preventDefault(); } }, true);
    applyMapView(svg);
  };

  actions['map-mode'] = function (el) {
    const mode = el.dataset.mode === 'schematic' ? 'schematic' : 'real';
    if (mode === Adm.ui.mapMode) return;
    Adm.ui.mapMode = mode;
    try { localStorage.setItem('sofra_admin_mapmode', mode); } catch (e) { /* yok say */ }
    if (Adm.dispatchMap) { try { Adm.dispatchMap.destroy(); } catch (e) { /* yok say */ } Adm.dispatchMap = null; }
    Adm._animKey = Adm.view; Adm.render();
  };
  actions['map-zoom'] = function (el) {
    const d = el.dataset.dir;
    const map = Adm.dispatchMap;
    if (map) {
      const lbl = () => { const z = document.querySelector('[data-map-zoom-label]'); if (z) z.textContent = 'z' + map.getView().zoom; };
      if (d === 'in') { map.zoomIn(); lbl(); }
      else if (d === 'out') { map.zoomOut(); lbl(); }
      else { map.setTiles(MAP_TILE_FOR_VIEW[Adm.ui.mapView] || 'osm'); map.fitBounds(fitPoints(), 46); lbl(); const vw = map.getView(); Adm.ui.dmap = { lat: vw.lat, lng: vw.lng, zoom: vw.zoom }; syncDispatchMap(); }
      return;
    }
    if (d === 'reset') { Adm.ui.map.x = 0; Adm.ui.map.y = 0; Adm.ui.map.w = 100; Adm.ui.map.h = 100; clampMap(); applyMapView(document.querySelector('.map-wrap svg.map-svg')); Adm.render(); return; }
    zoomMapAt(d === 'in' ? 1.4 : 1 / 1.4);
  };
  // Haritada kuryeye tıklanınca: kuryenin yoldaki siparişi varsa onu seç, yoksa bilgi ver
  actions['map-courier'] = function (el) {
    const c = Adm.courier(el.dataset.id); if (!c) return;
    const carrying = Adm.state.orders.filter((o) => o.courierId === c.id && o.status === 'onway').sort(Adm.byNewest);
    if (carrying.length) { Adm.ui.selectedOrder = carrying[0].id; Adm._animKey = Adm.view; Adm.render(); S.toast(c.name + ' → ' + carrying[0].no + ' (' + carrying[0].merchantName + ')', 'info', 2200); return; }
    const cnt = Adm.state.orders.filter((o) => o.courierId === c.id && Adm.ACTIVE_STATUSES.indexOf(o.status) >= 0).length;
    S.toast(c.name + ' · ' + Adm.STATUS[c.status].t + ' · ' + (cnt ? cnt + ' aktif görev' : 'aktif görev yok') + ' · ' + c.vehicle, 'info', 2400);
  };
  actions['map-view'] = function (el) {
    Adm.ui.mapView = el.dataset.view;
    try { localStorage.setItem('sofra_admin_mapview', Adm.ui.mapView); } catch (e) { /* yok say */ }
    Adm._animKey = Adm.view; Adm.render();
  };

  /* Sürükle-bırak */
  document.addEventListener('dragstart', function (ev) {
    const card = ev.target.closest && ev.target.closest('[data-drag-order]');
    if (!card) return;
    Adm.ui.dragOrder = card.dataset.dragOrder;
    card.classList.add('dragging');
    try { ev.dataTransfer.setData('text/plain', card.dataset.dragOrder); ev.dataTransfer.effectAllowed = 'move'; } catch (e) { /* yok say */ }
  });
  document.addEventListener('dragend', function (ev) {
    const card = ev.target.closest && ev.target.closest('[data-drag-order]');
    if (card) card.classList.remove('dragging');
    document.querySelectorAll('.kb-col.drag-over').forEach((c) => c.classList.remove('drag-over'));
  });
  document.addEventListener('dragover', function (ev) {
    const col = ev.target.closest && ev.target.closest('.kb-col[data-drop-status]');
    if (!col || !Adm.ui.dragOrder) return;
    if (col.dataset.dropStatus) { ev.preventDefault(); col.classList.add('drag-over'); try { ev.dataTransfer.dropEffect = 'move'; } catch (e) { /* yok say */ } }
  });
  document.addEventListener('dragleave', function (ev) {
    const col = ev.target.closest && ev.target.closest('.kb-col[data-drop-status]');
    if (col) col.classList.remove('drag-over');
  });
  document.addEventListener('drop', async function (ev) {
    const col = ev.target.closest && ev.target.closest('.kb-col[data-drop-status]');
    if (!col) return;
    ev.preventDefault();
    const id = Adm.ui.dragOrder; Adm.ui.dragOrder = null;
    const to = col.dataset.dropStatus;
    const o = Adm.state.orders.find((x) => x.id === id);
    if (!o || !to || o.status === to) return;
    const allowed = FLOW[o.status] || [];
    if (allowed.indexOf(to) < 0) {
      const need = (FLOW[o.status] || []).filter((s) => FLOW_LABEL[s]);
      S.toast(o.no + ' şu an "' + (Adm.STATUS[o.status] ? Adm.STATUS[o.status].t : o.status) + '" durumunda. Önce "' + (need.length ? FLOW_LABEL[need[need.length - 1]] || need[need.length - 1] : '—') + '" adımına alın.', 'warn', 3200);
      return;
    }
    const body = { status: to };
    const selEl = document.querySelector('.js-courier-sel[data-order="' + id + '"]');
    if (to === 'onway' && selEl && selEl.value) body.courierId = selEl.value;
    const r = await Adm.api('/api/admin/orders/' + id + '/status', body);
    if (!r.ok) { S.toast(Adm.errMsg(r), 'error'); return; }
    if (r.data.order) Adm.mutate(Adm.state.orders, r.data.order);
    S.sound.success();
    S.toast(r.data.order.no + ' → ' + Adm.STATUS[to].t, 'success', 1600);
    Adm.ui.selectedOrder = id;
    Adm._animKey = Adm.view; Adm.render();
  });
})();
