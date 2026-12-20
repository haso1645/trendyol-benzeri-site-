/* SOFRA gercek harita bileseni — karolaj tabanli (slippy map), harici kutuphane yok.
 * Kullanim:  const map = SofraMap.create(el, { center:{lat,lng}, zoom:13, tiles:'osm'|'sat'|'dark'|'light', interactive:true });
 *            map.addMarker({ id:'c1', lat, lng, type:'courier', color:'#E8590C', label:'Emre', icon:'<svg...>' });
 *            map.setRoutes([{ id:'r', points:[{lat,lng},…], color:'#E8590C', dashed:true }]);
 * Grid (0..100) koordinatlari (SOFRA veritabani) ile gercek enlem/boylam arasinda SofraMap.gridToLatLng / latLngToGrid.
 */
(function (global) {
  'use strict';
  const TILE = 256;
  // Dulovo (Silistra, Bulgaristan) merkezli yerel grid -> gercek cografi koordinat
  const GRID = { lat: 43.8225, lng: 27.1420, latPerY: 0.0030, lngPerX: 0.0042 };
  function gridToLatLng(x, y) { return { lat: GRID.lat - (Number(y) - 50) * GRID.latPerY, lng: GRID.lng + (Number(x) - 50) * GRID.lngPerX }; }
  function latLngToGrid(lat, lng) { return { x: 50 + (lng - GRID.lng) / GRID.lngPerX, y: 50 - (lat - GRID.lat) / GRID.latPerY }; }

  const TILES = {
    osm: { url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', attr: '© OpenStreetMap katkıcıları', max: 19 },
    sat: { url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', attr: 'Görüntü © Esri, Maxar, Earthstar Geographics', max: 18 },
    dark: { url: 'https://a.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png', attr: '© OpenStreetMap © CARTO', max: 19 },
    light: { url: 'https://a.basemaps.cartocdn.com/light_all/{z}/{x}/{y}.png', attr: '© OpenStreetMap © CARTO', max: 19 }
  };

  function project(lat, lng, z) { const size = TILE * Math.pow(2, z); const s = Math.sin(lat * Math.PI / 180); return { x: (lng + 180) / 360 * size, y: (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * size }; }
  function unproject(x, y, z) { const size = TILE * Math.pow(2, z); const lng = x / size * 360 - 180; const n = Math.PI - 2 * Math.PI * y / size; const lat = 180 / Math.PI * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n))); return { lat, lng }; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

  const BIKE_SVG = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="6" cy="17" r="3.2"/><circle cx="18" cy="17" r="3.2"/><path d="M6 17 9.5 9h4l2 8M9.5 9 8 6h2.5M13.5 9l4 8M14 6h3l1.5 3"/></svg>';

  function create(el, opts) {
    opts = opts || {};
    el.classList.add('sfmap');
    el.innerHTML = '<div class="sfmap-fallback"><span>Harita karoları yüklenemedi (internet bağlantısı?)</span></div>' +
      '<div class="sfmap-layer"></div>' +
      '<svg class="sfmap-svg"><g class="sfmap-routes"></g></svg>' +
      '<div class="sfmap-markers"></div>' +
      '<div class="sfmap-attr"></div>';
    const layer = el.querySelector('.sfmap-layer'), markersEl = el.querySelector('.sfmap-markers'), routeG = el.querySelector('.sfmap-routes'), attrEl = el.querySelector('.sfmap-attr'), svg = el.querySelector('.sfmap-svg'), fallback = el.querySelector('.sfmap-fallback');

    const state = {
      zoom: clampZoomInit(opts.zoom || 13), center: opts.center ? { lat: opts.center.lat, lng: opts.center.lng } : { lat: GRID.lat, lng: GRID.lng },
      tiles: TILES[opts.tiles] ? opts.tiles : 'osm', interactive: opts.interactive !== false,
      markers: new Map(), routes: [], tileEls: new Map(), tileErrors: 0, tileLoaded: 0, destroyed: false, minZoom: opts.minZoom || 10, listeners: {}
    };
    if (!state.interactive) el.classList.add('sfmap-static');
    el.dataset.tiles = state.tiles;
    attrEl.textContent = TILES[state.tiles].attr;

    function clampZoomInit(z) { return Math.max(opts.minZoom || 10, Math.min(18, z)); }
    function clampZoom(z, t) { const max = ((TILES[t || state.tiles] || TILES.osm).max || 18); return Math.max(state.minZoom, Math.min(max, z)); }
    function size() { const r = el.getBoundingClientRect(); return { w: Math.round(r.width) || el.clientWidth || 600, h: Math.round(r.height) || el.clientHeight || 400 }; }
    function origin() { const s = size(); const c = project(state.center.lat, state.center.lng, state.zoom); return { x: c.x - s.w / 2, y: c.y - s.h / 2, w: s.w, h: s.h }; }
    function emit(type) { (state.listeners[type] || []).forEach((fn) => { try { fn(map); } catch (e) { /* yok say */ } }); }

    /* ---------- Karolar ---------- */
    function clearTiles() { state.tileEls.forEach((t) => t.img.remove()); state.tileEls.clear(); state.tileErrors = 0; state.tileLoaded = 0; fallback.classList.remove('show'); }
    function renderTiles(ox, oy, w, h) {
      const z = state.zoom, n = Math.pow(2, z), tpl = (TILES[state.tiles] || TILES.osm).url;
      const x0 = Math.floor(ox / TILE), x1 = Math.floor((ox + w - 1) / TILE), y0 = Math.max(0, Math.floor(oy / TILE)), y1 = Math.min(n - 1, Math.floor((oy + h - 1) / TILE));
      const keep = new Set();
      for (let tx = x0; tx <= x1; tx++) {
        const wx = ((tx % n) + n) % n;
        for (let ty = y0; ty <= y1; ty++) {
          const key = z + ':' + wx + ':' + ty; keep.add(key);
          let t = state.tileEls.get(key);
          if (!t) {
            const img = document.createElement('img'); img.className = 'sfmap-tile'; img.alt = ''; img.draggable = false; img.decoding = 'async';
            img.onload = () => { if (state.destroyed) return; state.tileLoaded++; fallback.classList.remove('show'); };
            img.onerror = () => { img.classList.add('err'); state.tileErrors++; if (state.tileErrors >= 4 && state.tileLoaded === 0) fallback.classList.add('show'); };
            img.src = tpl.replace('{z}', z).replace('{x}', wx).replace('{y}', ty);
            layer.appendChild(img);
            t = { img, tx, ty }; state.tileEls.set(key, t);
          }
          t.img.style.transform = 'translate(' + Math.round(t.tx * TILE - ox) + 'px,' + Math.round(t.ty * TILE - oy) + 'px)';
        }
      }
      state.tileEls.forEach((t, key) => { if (!keep.has(key)) { t.img.remove(); state.tileEls.delete(key); } });
    }

    /* ---------- Isaretciler ---------- */
    function markerInner(m) {
      const col = m.color || '#E8590C';
      const label = m.label ? '<div class="sfm-pin-label">' + esc(m.label) + '</div>' : '';
      const icon = m.icon || '';
      const emoji = m.emoji ? esc(m.emoji) : '';
      if (m.type === 'pin') return '<div class="sfm sfm-pin"><div class="sfm-pin-body"><span>' + (icon || emoji || '📍') + '</span></div>' + label + '</div>';
      if (m.type === 'dot') return '<div class="sfm sfm-dot"><div class="sfm-dot-body" style="--pin:' + col + '"></div>' + label + '</div>';
      if (m.type === 'courier') return '<div class="sfm sfm-courier" style="--pin:' + col + '"><div class="sfm-courier-body">' + (icon || emoji || BIKE_SVG) + '</div>' + label + '</div>';
      if (m.type === 'order') return '<div class="sfm sfm-order' + (m.pulse ? ' pulse' : '') + '" style="--pin:' + col + '"><div class="sfm-order-body">' + (emoji || icon || '•') + '</div>' + label + '</div>';
      return '<div class="sfm sfm-html">' + (m.html || '') + '</div>';
    }
    function renderMarkers(ox, oy, animate) {
      if (!animate) { markersEl.classList.add('no-anim'); requestAnimationFrame(() => requestAnimationFrame(() => { if (!state.destroyed) markersEl.classList.remove('no-anim'); })); }
      state.markers.forEach((m) => {
        const p = project(m.lat, m.lng, state.zoom);
        m.el.style.transform = 'translate3d(' + (p.x - ox).toFixed(1) + 'px,' + (p.y - oy).toFixed(1) + 'px,0)';
        const sx = p.x - ox, sy = p.y - oy; // gorunur alanda mi?
        m.el.style.visibility = (sx < -80 || sy < -80 || sx > size().w + 80 || sy > size().h + 80) ? 'hidden' : 'visible';
      });
    }
    function placeMarker(m) {
      const o = origin(); const p = project(m.lat, m.lng, state.zoom);
      m.el.style.transform = 'translate3d(' + (p.x - o.x).toFixed(1) + 'px,' + (p.y - o.y).toFixed(1) + 'px,0)';
    }
    function addMarker(o) {
      if (!o || o.id == null) return null;
      removeMarker(o.id);
      const m = Object.assign({ type: 'pin', color: '#E8590C' }, o);
      const node = document.createElement('div'); node.className = 'sfmap-marker' + (m.z ? ' z' + m.z : '');
      node.dataset.mid = m.id;
      node.innerHTML = markerInner(m);
      if (m.click) { node.classList.add('clickable'); node.addEventListener('click', (e) => { e.stopPropagation(); m.click(m); }); node.addEventListener('pointerdown', (e) => e.stopPropagation()); }
      markersEl.appendChild(node);
      m.el = node;
      state.markers.set(String(m.id), m);
      placeMarker(m);
      return m.id;
    }
    function removeMarker(id) { const k = String(id); const m = state.markers.get(k); if (m) { m.el.remove(); state.markers.delete(k); } }
    function moveMarker(id, lat, lng) {
      const m = state.markers.get(String(id)); if (!m) return;
      m.lat = Number(lat); m.lng = Number(lng); placeMarker(m);
    }
    function clearMarkers() { state.markers.forEach((m) => m.el.remove()); state.markers.clear(); }

    /* ---------- Rotalar ---------- */
    function renderRoutes(ox, oy) {
      const NS = 'http://www.w3.org/2000/svg';
      state.routes.forEach((r) => {
        if (!r.el) {
          r.el = document.createElementNS(NS, 'polyline'); r.el.setAttribute('fill', 'none'); r.el.setAttribute('stroke-linecap', 'round'); r.el.setAttribute('stroke-linejoin', 'round');
          routeG.appendChild(r.el);
        }
        r.el.setAttribute('stroke', r.color || '#E8590C'); r.el.setAttribute('stroke-width', r.width || 4); r.el.setAttribute('opacity', r.opacity != null ? r.opacity : 0.9);
        if (r.dashed) r.el.setAttribute('stroke-dasharray', r.dashed === true ? '2 9' : r.dashed); else r.el.removeAttribute('stroke-dasharray');
        r.el.setAttribute('points', (r.points || []).map((p) => { const ll = Array.isArray(p) ? { lat: p[0], lng: p[1] } : p; const px = project(ll.lat, ll.lng, state.zoom); return (px.x - ox).toFixed(1) + ',' + (px.y - oy).toFixed(1); }).join(' '));
      });
      // kaldirilan rotalari temizle
      Array.from(routeG.children).forEach((ch) => { if (!state.routes.some((r) => r.el === ch)) ch.remove(); });
    }
    function setRoutes(list) { state.routes = (list || []).filter(Boolean); const o = origin(); renderRoutes(o.x, o.y); }
    function setRoute(points, o) { setRoutes(points && points.length ? [Object.assign({ id: 'r' }, o || {}, { points })] : []); }

    /* ---------- Cizim ---------- */
    function render(animate) {
      if (state.destroyed) return;
      const s = size(); const c = project(state.center.lat, state.center.lng, state.zoom);
      const ox = c.x - s.w / 2, oy = c.y - s.h / 2;
      el.querySelector('.sfmap-svg').setAttribute('viewBox', '0 0 ' + s.w + ' ' + s.h);
      renderTiles(ox, oy, s.w, s.h);
      renderMarkers(ox, oy, animate);
      renderRoutes(ox, oy);
    }

    /* ---------- Gorunum ---------- */
    function setView(lat, lng, zoom) {
      const z = zoom != null ? clampZoom(zoom) : state.zoom;
      if (z !== state.zoom) { state.zoom = z; clearTiles(); }
      state.center = { lat: Number(lat), lng: Number(lng) };
      render(false);
    }
    function zoomAt(z, mx, my) {
      z = clampZoom(z); if (z === state.zoom) return;
      const s = size(); const c = project(state.center.lat, state.center.lng, state.zoom);
      const ll = unproject(c.x - (s.w / 2 - mx), c.y - (s.h / 2 - my), state.zoom);
      state.zoom = z; clearTiles();
      const np = project(ll.lat, ll.lng, z);
      const nc = { x: np.x - mx + s.w / 2, y: np.y - my + s.h / 2 };
      const nll = unproject(nc.x, nc.y, z);
      state.center = { lat: Math.max(-85, Math.min(85, nll.lat)), lng: nll.lng };
      render(false); emit('zoom');
    }
    function zoomIn() { const s = size(); zoomAt(state.zoom + 1, s.w / 2, s.h / 2); }
    function zoomOut() { const s = size(); zoomAt(state.zoom - 1, s.w / 2, s.h / 2); }
    function fitBounds(points, pad) {
      const pts = (points || []).map((p) => Array.isArray(p) ? { lat: p[0], lng: p[1] } : p).filter((p) => p && isFinite(p.lat) && isFinite(p.lng));
      if (!pts.length) return;
      pad = pad == null ? 44 : pad;
      const s = size();
      let minLat = Infinity, maxLat = -Infinity, minLng = Infinity, maxLng = -Infinity;
      pts.forEach((p) => { minLat = Math.min(minLat, p.lat); maxLat = Math.max(maxLat, p.lat); minLng = Math.min(minLng, p.lng); maxLng = Math.max(maxLng, p.lng); });
      let z = (TILES[state.tiles] || TILES.osm).max || 18;
      for (; z >= state.minZoom; z--) {
        const a = project(maxLat, minLng, z), b = project(minLat, maxLng, z);
        if (Math.abs(b.x - a.x) <= Math.max(40, s.w - pad * 2) && Math.abs(b.y - a.y) <= Math.max(40, s.h - pad * 2)) break;
      }
      z = clampZoom(z);
      const a = project(maxLat, minLng, z), b = project(minLat, maxLng, z);
      const mid = unproject((a.x + b.x) / 2, (a.y + b.y) / 2, z);
      state.zoom = z; clearTiles(); state.center = mid; render(false);
    }
    function setTiles(name) {
      if (!TILES[name] || name === state.tiles) return;
      state.tiles = name; state.zoom = clampZoom(state.zoom, name);
      el.dataset.tiles = name; attrEl.textContent = TILES[name].attr; clearTiles(); render(false);
    }
    function invalidate() { render(false); }

    /* ---------- Etkilesim (surukleme, tekerlek, cift tik) ---------- */
    let drag = null;
    function onDown(e) {
      if (!state.interactive || (e.button != null && e.button !== 0)) return;
      drag = { x: e.clientX, y: e.clientY, c: project(state.center.lat, state.center.lng, state.zoom), moved: false, id: e.pointerId };
      el.classList.add('grabbing');
      try { el.setPointerCapture(e.pointerId); } catch (er) { /* yok say */ }
    }
    function onMove(e) {
      if (!drag) return;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (Math.abs(dx) + Math.abs(dy) > 3) drag.moved = true;
      const s = size();
      const nc = { x: drag.c.x - dx + s.w / 2, y: drag.c.y - dy + s.h / 2 };
      const ll = unproject(nc.x, nc.y, state.zoom);
      state.center = { lat: Math.max(-85, Math.min(85, ll.lat)), lng: ll.lng };
      render(false);
    }
    function onUp() { if (!drag) return; const moved = drag.moved; drag = null; el.classList.remove('grabbing'); if (moved) emit('move'); }
    function onWheel(e) {
      if (!state.interactive) return;
      e.preventDefault();
      const r = el.getBoundingClientRect();
      zoomAt(state.zoom + (e.deltaY < 0 ? 1 : -1), e.clientX - r.left, e.clientY - r.top);
    }
    function onDbl(e) { if (!state.interactive) return; const r = el.getBoundingClientRect(); zoomAt(state.zoom + 1, e.clientX - r.left, e.clientY - r.top); }
    if (state.interactive) {
      el.addEventListener('pointerdown', onDown);
      el.addEventListener('pointermove', onMove);
      el.addEventListener('pointerup', onUp);
      el.addEventListener('pointercancel', onUp);
      el.addEventListener('wheel', onWheel, { passive: false });
      el.addEventListener('dblclick', onDbl);
    }
    let ro = null;
    if (typeof ResizeObserver !== 'undefined') { ro = new ResizeObserver(() => { if (!state.destroyed) render(false); }); ro.observe(el); }
    const onWinResize = () => { if (!state.destroyed) render(false); };
    global.addEventListener('resize', onWinResize);

    const map = {
      el, state,
      render, invalidate, setView, zoomIn, zoomOut, zoomAt, fitBounds, setTiles,
      getView: () => ({ lat: state.center.lat, lng: state.center.lng, zoom: state.zoom }),
      getTiles: () => state.tiles,
      addMarker, removeMarker, moveMarker, clearMarkers,
      updateMarker(id, patch) { const m = state.markers.get(String(id)); if (!m) return; const o = Object.assign({}, m, patch || {}, { id: m.id, lat: patch && patch.lat != null ? patch.lat : m.lat, lng: patch && patch.lng != null ? patch.lng : m.lng }); addMarker(o); },
      hasMarker: (id) => state.markers.has(String(id)),
      setRoutes, setRoute,
      on(type, fn) { (state.listeners[type] = state.listeners[type] || []).push(fn); return map; },
      destroy() { state.destroyed = true; if (ro) ro.disconnect(); global.removeEventListener('resize', onWinResize); el.removeEventListener('pointerdown', onDown); el.removeEventListener('pointermove', onMove); el.removeEventListener('pointerup', onUp); el.removeEventListener('pointercancel', onUp); el.removeEventListener('wheel', onWheel); el.removeEventListener('dblclick', onDbl); state.markers.clear(); el.innerHTML = ''; }
    };
    render(false);
    return map;
  }

  global.SofraMap = { create, gridToLatLng, latLngToGrid, project, unproject, TILES, GRID, GRID_CENTER: { lat: GRID.lat, lng: GRID.lng } };
})(window);
