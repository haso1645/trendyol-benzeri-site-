'use strict';
/**
 * SOFRA - Dulovo yemek & market siparis platformu
 * Tek dosya, sifir bagimlilikli HTTP sunucusu (Node 18+).
 *
 *   /admin/    -> Yonetici web sitesi (kontrol kulesi)
 *   /app/      -> Musteri mobil uygulamasi (PWA)
 *   /courier/  -> Kurye mobil uygulamasi (PWA)
 *   /api/*     -> REST + Server-Sent Events (canli akis)
 *
 * Calistirma:  node server.js   (varsayilan port 3000, PORT ile degisir)
 */
const http = require('http');
const https = require('https');
const os = require('os');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const store = require('./lib/store');

const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || '0.0.0.0'; // tum ag arayuzlerini dinle: telefondan (ayni Wi-Fi) erisim icin
const HTTPS_PORT = Number(process.env.HTTPS_PORT || 3443);
const PUBLIC_DIR = path.join(__dirname, 'public');
const db = store.get();

/* ------------------------------------------------------------------ */
/* Yardimcilar                                                         */
/* ------------------------------------------------------------------ */
const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
const nowIso = () => new Date().toISOString();
const ymd = (d = new Date()) => { const x = new Date(d); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
const isToday = (isoStr) => !!isoStr && ymd(new Date(isoStr)) === ymd();
const dowOf = (d = new Date()) => ((new Date(d).getDay() + 6) % 7) + 1; // 1=Pzt ... 7=Paz
const pad2 = (n) => String(n).padStart(2, '0');
const hhmm = (d = new Date()) => pad2(d.getHours()) + ':' + pad2(d.getMinutes());
const normPhone = (p) => String(p || '').replace(/[^\d+]/g, '');

function nextId(key, prefix) {
  db.meta[key] = (db.meta[key] || 100) + 1;
  return prefix + db.meta[key];
}

function hash(s) { return crypto.createHash('sha256').update(String(s)).digest('hex'); }

/** Gorsel alani dogrulama: yalnizca data:image (base64), /uploads veya /shared yollari; en fazla ~1.5 MB */
function cleanImage(v) {
  if (v == null || v === '') return null;
  if (typeof v !== 'string') return null;
  if (/^data:image\/(png|jpe?g|webp|gif|svg\+xml);base64,/i.test(v) && v.length < 2200000) return v;
  if (/^\/uploads\/[A-Za-z0-9_\-.]+$/.test(v) || /^\/shared\/[A-Za-z0-9_\-./]+$/.test(v)) return v;
  return null;
}

/* ------------------------------------------------------------------ */
/* SSE (Server-Sent Events) - canli yayin                              */
/* ------------------------------------------------------------------ */
const sseClients = new Set();

function sseSend(res, payload) {
  try { res.write('data: ' + JSON.stringify(Object.assign({ _t: Date.now() }, payload)) + '\n\n'); } catch (e) { /* yok say */ }
}

function broadcast(type, payload) {
  const msg = Object.assign({ type }, payload || {});
  for (const c of sseClients) sseSend(c.res, msg);
}

setInterval(() => {
  for (const c of sseClients) { try { c.res.write(': ping\n\n'); } catch (e) { /* yok say */ } }
}, 20000).unref();

/* ------------------------------------------------------------------ */
/* Yetki (RBAC)                                                        */
/* ------------------------------------------------------------------ */
const PERMS = {
  superadmin: ['*'],
  operator: ['dashboard', 'dispatch', 'orders', 'operator', 'customers', 'support', 'couriers', 'manage'],
  finance: ['dashboard', 'finance', 'reports', 'orders.view', 'merchants.view', 'campaigns.view', 'audit'],
  marketing: ['dashboard', 'campaigns', 'content', 'notifications', 'reports', 'customers.view', 'audit']
};
function can(user, perm) {
  if (!user) return false;
  const p = PERMS[user.role] || [];
  return p.includes('*') || p.includes(perm);
}

function audit(actor, action, entity, detail) {
  db.auditLog.unshift({
    id: nextId('auditSeq', 'au'), at: nowIso(),
    user: actor ? actor.name : 'Sistem', role: actor ? (actor.title || actor.role) : 'Sistem',
    action, entity: entity || '-', detail: detail || '', ip: '127.0.0.1'
  });
  if (db.auditLog.length > 500) db.auditLog.length = 500;
  broadcast('audit:new', { entry: db.auditLog[0] });
}

function getSession(req, urlObj) {
  const auth = req.headers['authorization'] || '';
  let token = auth.startsWith('Bearer ') ? auth.slice(7) : '';
  if (!token && urlObj) token = urlObj.searchParams.get('token') || '';
  if (!token) return null;
  const s = db.sessions[token];
  if (!s) return null;
  if (Date.now() - s.at > 12 * 3600 * 1000) { delete db.sessions[token]; return null; }
  const user = db.adminUsers.find(u => u.id === s.userId);
  return user ? { token, user } : null;
}

/* ------------------------------------------------------------------ */
/* Turlar (runs) otomatik olusturma                                    */
/* ------------------------------------------------------------------ */
function ensureRuns() {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  for (let off = 0; off <= 3; off++) {
    const day = new Date(today.getTime() + off * 86400000);
    const dateStr = ymd(day);
    const dow = dowOf(day);
    for (const z of db.zones) {
      if (z.mode !== 'runs' || !z.active || !(z.serviceDays || []).includes(dow)) continue;
      for (const dep of z.departures || []) {
        const exists = db.runs.find(r => r.date === dateStr && r.zoneId === z.id && r.departTime === dep);
        if (exists) continue;
        const [h, m] = dep.split(':').map(Number);
        const depart = new Date(day.getTime() + h * 3600000 + m * 60000);
        const cutoff = new Date(depart.getTime() - 90 * 60000);
        db.runs.push({
          id: nextId('runSeq', 'r'), date: dateStr, zoneId: z.id, departTime: dep,
          cutoffTime: hhmm(cutoff), status: 'planned', courierId: null, orderIds: [],
          capacity: z.capacity || 15, note: ''
        });
      }
    }
  }
  // Gecmis planli turlari otomatik kapat
  const now = Date.now();
  for (const r of db.runs) {
    if (r.status !== 'planned') continue;
    const [h, m] = r.departTime.split(':').map(Number);
    const [y, mo, d] = r.date.split('-').map(Number);
    const dep = new Date(y, mo - 1, d, h, m).getTime();
    if (dep + 3 * 3600000 < now) r.status = 'done';
  }
}
function nextRunFor(zone, fromDate = new Date()) {
  const cands = db.runs
    .filter(r => r.zoneId === zone.id && (r.status === 'planned' || r.status === 'active' || r.status === 'delayed'))
    .sort((a, b) => (a.date + a.departTime).localeCompare(b.date + b.departTime));
  for (const r of cands) {
    const [h, m] = r.departTime.split(':').map(Number);
    const [y, mo, d] = r.date.split('-').map(Number);
    const dep = new Date(y, mo - 1, d, h, m);
    const [ch, cm] = (r.cutoffTime || '').split(':').map(Number);
    const cut = new Date(y, mo - 1, d, ch || 0, cm || 0);
    if (dep.getTime() > fromDate.getTime() && cut.getTime() > fromDate.getTime()) return r;
  }
  return null;
}

/* ------------------------------------------------------------------ */
/* Kupon motoru                                                        */
/* ------------------------------------------------------------------ */
function validateCoupon(rawCode, ctx) {
  const code = String(rawCode || '').trim().toUpperCase();
  if (!code) return { ok: false, reason: 'not_found' };
  const c = db.coupons.find(x => x.code === code);
  if (!c) return { ok: false, reason: 'not_found' };
  if (!c.active) return { ok: false, reason: 'inactive' };
  const now = ctx.now || new Date();
  if (c.expiresAt && new Date(c.expiresAt) < now) return { ok: false, reason: 'expired' };
  if (c.startsAt && new Date(c.startsAt) > now) return { ok: false, reason: 'not_started' };
  if (c.used >= c.usageLimit) return { ok: false, reason: 'limit' };
  const subtotal = r2(ctx.subtotal || 0);
  if (c.minOrder && subtotal < c.minOrder) return { ok: false, reason: 'min_order', missing: r2(c.minOrder - subtotal), minOrder: c.minOrder };
  if (c.zoneIds && c.zoneIds.length && !c.zoneIds.includes(ctx.zoneId)) return { ok: false, reason: 'zone' };
  if (c.villageIds && c.villageIds.length && !c.villageIds.includes(ctx.villageId)) return { ok: false, reason: 'village' };
  if (c.merchantIds && c.merchantIds.length && !c.merchantIds.includes(ctx.merchantId)) return { ok: false, reason: 'merchant' };
  if (c.days && c.days.length && !c.days.includes(dowOf(now))) return { ok: false, reason: 'day' };
  if (ctx.paymentMethod && c.paymentMethods && c.paymentMethods.length && !c.paymentMethods.includes(ctx.paymentMethod)) return { ok: false, reason: 'payment' };

  const userId = ctx.userId;
  if (c.newOnly) {
    if (!userId) return { ok: false, reason: 'login' };
    const cnt = db.orders.filter(o => o.userId === userId && o.status !== 'cancelled' && o.status !== 'rejected').length;
    if (cnt > 0) return { ok: false, reason: 'new_only' };
  }
  if (userId && c.perUser) {
    const mine = db.orders.filter(o => o.userId === userId && o.couponCode === c.code && o.status !== 'cancelled' && o.status !== 'rejected').length;
    if (mine >= c.perUser) return { ok: false, reason: 'user_limit' };
  }

  const fee = r2(ctx.deliveryFee || 0);
  let discount = 0, deliveryDiscount = 0;
  if (c.type === 'percent') discount = Math.min(r2(subtotal * c.value / 100), c.maxDiscount || Infinity);
  else if (c.type === 'fixed') discount = Math.min(c.value, subtotal);
  else if (c.type === 'freeDelivery') deliveryDiscount = fee;
  discount = r2(Math.min(discount, subtotal));
  deliveryDiscount = r2(Math.min(deliveryDiscount, fee));
  return {
    ok: true, code: c.code, type: c.type, value: c.value, maxDiscount: c.maxDiscount || null,
    title: c.title, badge: c.badge, discount, deliveryDiscount
  };
}

/* ------------------------------------------------------------------ */
/* Siparis yardimcilari                                                */
/* ------------------------------------------------------------------ */
const ACTIVE_STATUSES = ['new', 'accepted', 'preparing', 'ready', 'onway'];
const STATUS_FLOW = {
  new: ['accepted', 'rejected', 'cancelled'],
  accepted: ['preparing', 'cancelled'],
  preparing: ['ready', 'cancelled'],
  ready: ['onway', 'cancelled'],
  onway: ['delivered', 'cancelled'],
  delivered: [], cancelled: [], rejected: []
};

function buildLines(merchantId, items) {
  if (!Array.isArray(items) || !items.length) return { error: 'empty' };
  const lines = [];
  for (const s of items) {
    const it = db.items.find(i => i.id === s.itemId && i.merchantId === merchantId);
    if (!it) return { error: 'item_not_found', itemId: s.itemId };
    if (!it.available) return { error: 'item_unavailable', name: it.name };
    const qty = Math.max(1, Math.min(30, parseInt(s.qty, 10) || 1));
    const choices = Array.isArray(s.choices) ? s.choices : [];
    let unit = it.price;
    const opts = [];
    for (const g of it.options || []) {
      const picked = g.choices.filter(c => choices.includes(c.name));
      if (g.required && !picked.length) return { error: 'missing_option', name: it.name, group: g.name };
      picked.forEach(c => { unit += c.price; opts.push({ group: g.name, name: c.name, price: c.price }); });
    }
    lines.push({ itemId: it.id, name: it.name, emoji: it.emoji, qty, unitPrice: r2(unit), price: r2(unit * qty), options: opts, note: String(s.note || '').slice(0, 140) });
  }
  return { lines };
}

function merchantIsOpen(m) {
  if (m.status !== 'active') return false;
  if (m.openOverride === false) return false;
  if (m.openOverride === true) return true;
  const now = new Date(); const t = pad2(now.getHours()) + ':' + pad2(now.getMinutes());
  const { open, close } = m.hours || { open: '00:00', close: '23:59' };
  return close < open ? (t >= open || t <= close) : (t >= open && t <= close);
}

function latestRunForOrder(o) {
  if (!o.runId) return null;
  return db.runs.find(r => r.id === o.runId) || null;
}

/**
 * Siparis olusturma (musteri uygulamasi ve operator ekrani ortak kullanir).
 * Tutarlar daima sunucuda hesaplanir.
 */
function createOrder(payload, opts = {}) {
  const source = payload.source || opts.source || 'app';
  const merchant = db.merchants.find(m => m.id === payload.merchantId);
  if (!merchant) return { status: 404, error: 'merchant_not_found' };
  if (merchant.status !== 'active') return { status: 400, error: 'merchant_inactive' };

  let user = null;
  if (payload.userId) user = db.users.find(u => u.id === payload.userId) || null;
  if (opts.operator) {
    // Operator telefon/mesaj siparislerinde musteriyi telefonla bulur veya olusturur
    const phone = normPhone(payload.customerPhone);
    if (phone) {
      user = db.users.find(u => normPhone(u.phone) === phone) || null;
      if (!user) {
        user = {
          id: nextId('userSeq', 'u'), name: (payload.customerName || 'Telefon Müşterisi').slice(0, 60), phone,
          email: '', lang: 'tr', points: 0, createdAt: nowIso(), blocked: false, totalSpent: 0,
          addresses: [], favorites: [], coupons: [], notes: 'Operatör kaydı', lastOrderAt: null
        };
        db.users.push(user);
      }
    }
  }
  if (source === 'app' && !user) return { status: 401, error: 'login_required' };
  if (user && user.blocked) return { status: 403, error: 'user_blocked' };

  const built = buildLines(merchant.id, payload.items);
  if (built.error) return { status: 400, error: built.error, detail: built };
  const lines = built.lines;
  const subtotal = r2(lines.reduce((s, l) => s + l.price, 0));

  // Adres / koy / bolge
  let address = null, village = null;
  if (user && payload.addressId) address = (user.addresses || []).find(a => a.id === payload.addressId) || null;
  if (!address && payload.address && typeof payload.address === 'object') address = payload.address;
  if (address && address.villageId) village = db.villages.find(v => v.id === address.villageId) || null;
  if (!village && payload.villageId) village = db.villages.find(v => v.id === payload.villageId) || null;
  if (!village && opts.operator) village = db.villages.find(v => v.id === 'v0');
  if (!village) return { status: 400, error: 'address_required' };
  const zone = db.zones.find(z => z.id === village.zoneId);
  if (!zone) return { status: 400, error: 'out_of_zone' };
  if (!zone.active) return { status: 400, error: 'zone_closed' };
  if (db.settings.crisis && db.settings.crisis.active && (db.settings.crisis.zoneIds || []).includes(zone.id)) return { status: 400, error: 'zone_closed' };

  // Minimum sepet: isletme + bolge
  const minRequired = Math.max(merchant.minOrder || 0, zone.minOrder || 0);
  if (subtotal < minRequired) return { status: 400, error: 'min_order', minOrder: minRequired, missing: r2(minRequired - subtotal) };

  // Teslimat ucreti
  const deliveryMode = payload.deliveryMode === 'pickup' ? 'pickup' : (payload.deliveryMode === 'point' && village.pickupPoint) ? 'point' : 'home';
  let deliveryFee = zone.fee;
  if (deliveryMode === 'pickup') deliveryFee = 0;
  if (deliveryMode === 'point') deliveryFee = r2(zone.fee * 0.5);
  let deliveryDiscount = 0;
  const freeThreshold = db.settings.freeDeliveryThreshold || 0;
  if (freeThreshold && subtotal >= freeThreshold && deliveryFee > 0) deliveryDiscount = deliveryFee;

  // Tur secimi
  let run = null;
  if (zone.mode === 'runs') {
    if (payload.runId) run = db.runs.find(r => r.id === payload.runId && r.zoneId === zone.id) || null;
    if (!run) run = nextRunFor(zone);
    if (!run) return { status: 400, error: 'no_run' };
  }

  // Kupon (sunucuda dogrulanir ve siparise kilitlenir)
  let coupon = null, discount = 0;
  if (payload.couponCode) {
    const v = validateCoupon(payload.couponCode, { subtotal, deliveryFee, zoneId: zone.id, villageId: village.id, merchantId: merchant.id, userId: user ? user.id : null, paymentMethod: payload.paymentMethod });
    if (!v.ok) return { status: 400, error: 'coupon_invalid', reason: v.reason, detail: v };
    coupon = db.coupons.find(c => c.code === v.code);
    if (v.type === 'freeDelivery') deliveryDiscount = Math.max(deliveryDiscount, Math.min(v.deliveryDiscount, deliveryFee));
    else discount = v.discount;
  }

  const paymentMethod = ['cash', 'card', 'pos'].includes(payload.paymentMethod) ? payload.paymentMethod : 'cash';
  const tip = db.settings.features.tip ? r2(Math.max(0, Math.min(20, Number(payload.tip) || 0))) : 0;
  const total = r2(Math.max(0, subtotal - discount) + Math.max(0, deliveryFee - deliveryDiscount) + tip);

  const seq = (db.meta.orderSeq = (db.meta.orderSeq || 1100) + 1);
  const id = 'o' + seq;
  const created = nowIso();
  const actor = opts.operator ? (opts.actor ? opts.actor.name : 'Operatör') : 'Müşteri';
  const order = {
    id, no: 'SF-' + seq, userId: user ? user.id : null,
    userName: user ? user.name : (payload.customerName || 'Misafir'),
    userPhone: user ? user.phone : normPhone(payload.customerPhone),
    merchantId: merchant.id, merchantName: merchant.name, merchantEmoji: merchant.emoji,
    items: lines,
    subtotal, deliveryFee, deliveryDiscount, discount, tip, total,
    couponCode: coupon ? coupon.code : null, paymentMethod,
    paymentStatus: paymentMethod === 'card' ? 'paid' : 'pending',
    changeFor: paymentMethod === 'cash' ? String(payload.changeFor || '').slice(0, 20) : '',
    status: 'new',
    villageId: village.id, zoneId: zone.id,
    address: {
      villageId: village.id,
      text: address && address.text ? String(address.text).slice(0, 200) : (payload.addressText || 'Adres belirtilmedi'),
      note: address && address.note ? String(address.note).slice(0, 200) : '',
      label: address && address.label ? address.label : 'Adres',
      x: address && address.x != null ? address.x : village.x, y: address && address.y != null ? address.y : village.y
    },
    note: String(payload.note || '').slice(0, 300),
    deliveryPref: ['ring', 'door', 'call'].includes(payload.deliveryPref) ? payload.deliveryPref : 'ring',
    deliveryMode,
    source, runId: run ? run.id : null, departTime: run ? run.departTime : null,
    courierId: run && run.courierId ? run.courierId : null,
    deliveryCode: String(1000 + crypto.randomInt(0, 9000)),
    etaMin: zone.etaMin || 30,
    createdAt: created, updatedAt: created,
    timeline: [{ status: 'new', at: created, by: actor + (opts.operator ? ' (' + source + ')' : '') }],
    rating: null, review: null, courierRating: null, issue: null, cancelReason: null, compensation: 0
  };
  db.orders.push(order);
  if (coupon) coupon.used += 1;
  if (run) { run.orderIds = run.orderIds || []; run.orderIds.push(order.id); }
  if (user) user.lastOrderAt = created;

  broadcast('order:new', { order });
  broadcast('coupon:update', { code: coupon ? coupon.code : null });
  return { status: 201, order };
}

function setOrderStatus(order, newStatus, by, extra = {}) {
  const prev = order.status;
  if (prev === newStatus) return { ok: true, order };
  const allowed = STATUS_FLOW[prev] || [];
  if (!allowed.includes(newStatus) && !extra.force) return { ok: false, error: 'invalid_transition', from: prev, to: newStatus };

  const at = nowIso();
  order.status = newStatus; order.updatedAt = at;
  order.timeline = order.timeline || [];
  order.timeline.push({ status: newStatus, at, by });

  const courier = order.courierId ? db.couriers.find(c => c.id === order.courierId) : null;
  const user = order.userId ? db.users.find(u => u.id === order.userId) : null;

  if (newStatus === 'accepted') { order.acceptedAt = at; if (extra.prepTime) order.prepTime = extra.prepTime; }
  if (newStatus === 'preparing') order.preparingAt = at;
  if (newStatus === 'ready') {
    order.readyAt = at;
    if (order.runId) { const run = db.runs.find(r => r.id === order.runId); if (run && run.status === 'planned') { run.status = 'active'; broadcast('run:update', { run }); } }
  }
  if (newStatus === 'onway') {
    order.onwayAt = at;
    if (extra.courierId) { order.courierId = extra.courierId; order.courierName = extra.courierName || null; }
    const c2 = order.courierId ? db.couriers.find(c => c.id === order.courierId) : null;
    if (c2) { c2.status = 'busy'; c2.shift = true; broadcast('courier:update', { courier: c2 }); }
  }
  if (newStatus === 'delivered') {
    order.deliveredAt = at;
    order.paymentStatus = 'paid';
    if (courier) {
      courier.deliveries = (courier.deliveries || 0) + 1;
      courier.earningsToday = r2((courier.earningsToday || 0) + 2.2 + (order.tip || 0));
      if (order.paymentMethod === 'cash') courier.cashBalance = r2((courier.cashBalance || 0) + order.total);
      const stillActive = db.orders.some(o => o.courierId === courier.id && o.id !== order.id && ['ready', 'onway'].includes(o.status));
      if (!stillActive) courier.status = 'online';
      order.cashCollected = order.paymentMethod === 'cash';
      broadcast('courier:update', { courier });
    }
    if (user) {
      const pts = Math.floor(order.total * (db.settings.pointsPerEuro || 2));
      user.points = (user.points || 0) + pts;
      user.totalSpent = r2((user.totalSpent || 0) + order.total);
      user.lastOrderAt = at;
      order.pointsEarned = pts;
    }
  }
  if (newStatus === 'cancelled' || newStatus === 'rejected') {
    order.cancelReason = extra.reason || (newStatus === 'rejected' ? 'İşletme reddetti' : 'İptal edildi');
    if (order.couponCode) {
      const c = db.coupons.find(x => x.code === order.couponCode);
      if (c && c.used > 0) { c.used -= 1; broadcast('coupon:update', { code: c.code }); }
    }
    if (order.runId) { const run = db.runs.find(r => r.id === order.runId); if (run) run.orderIds = (run.orderIds || []).filter(x => x !== order.id); }
    if (courier) {
      const stillActive = db.orders.some(o => o.courierId === courier.id && o.id !== order.id && ['ready', 'onway'].includes(o.status));
      if (!stillActive && courier.status === 'busy') { courier.status = 'online'; broadcast('courier:update', { courier }); }
    }
  }
  broadcast('order:update', { order, prev });
  return { ok: true, order };
}

/* ------------------------------------------------------------------ */
/* HTTP yardimcilari                                                   */
/* ------------------------------------------------------------------ */
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8',
  '.woff2': 'font/woff2', '.map': 'application/json'
};

function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve) => {
    let raw = '';
    req.on('data', (c) => { raw += c; if (raw.length > 6 * 1024 * 1024) { req.destroy(); } });
    req.on('end', () => {
      if (!raw) return resolve({});
      try { resolve(JSON.parse(raw)); } catch (e) { resolve({}); }
    });
    req.on('error', () => resolve({}));
  });
}

function serveStatic(req, res, pathname) {
  let rel = decodeURIComponent(pathname);
  if (rel.endsWith('/')) rel += 'index.html';
  const filePath = path.normalize(path.join(PUBLIC_DIR, rel));
  if (!filePath.startsWith(PUBLIC_DIR)) { res.writeHead(403); return res.end('Forbidden'); }
  fs.stat(filePath, (err, st) => {
    if (err || !st.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('Bulunamadi: ' + rel);
    }
    const ext = path.extname(filePath).toLowerCase();
    const headers = { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Cache-Control': ext === '.html' || ext === '.js' || ext === '.css' ? 'no-cache' : 'public, max-age=3600' };
    if (rel.endsWith('sw.js')) headers['Service-Worker-Allowed'] = '/';
    res.writeHead(200, headers);
    fs.createReadStream(filePath).pipe(res);
  });
}

/* ------------------------------------------------------------------ */
/* Sunucu                                                              */
/* ------------------------------------------------------------------ */
function publicSettings() {
  const s = db.settings;
  return {
    company: s.company, currency: s.currency, serviceFee: s.serviceFee, freeDeliveryThreshold: s.freeDeliveryThreshold,
    pointsPerEuro: s.pointsPerEuro, supportPhone: s.supportPhone, supportHours: s.supportHours,
    crisis: s.crisis, features: s.features, joker: s.joker
  };
}

function appBootstrap(userId) {
  const today = ymd();
  const user = userId ? db.users.find(u => u.id === userId) || null : null;
  return {
    serverTime: nowIso(),
    settings: publicSettings(),
    zones: db.zones, villages: db.villages,
    merchants: db.merchants.filter(m => m.status === 'active').map(m => Object.assign({}, m, { isOpen: merchantIsOpen(m) })),
    items: db.items,
    coupons: db.coupons.filter(c => c.active),
    couriers: db.couriers.map(c => ({ id: c.id, name: c.name, vehicle: c.vehicle, hue: c.hue, rating: c.rating, x: c.x, y: c.y, status: c.status })),
    banners: db.banners.filter(b => b.active),
    runs: db.runs.filter(r => r.date === today || r.date === ymd(new Date(Date.now() + 86400000))),
    orders: user ? db.orders.filter(o => o.userId === user.id) : [],
    user: user ? Object.assign({}, user, { ordersCount: db.orders.filter(o => o.userId === user.id && !['cancelled', 'rejected'].includes(o.status)).length }) : null,
    tickets: user ? db.tickets.filter(t => t.userId === user.id) : [],
    notifications: db.notifications.filter(n => !n.audience || n.audience === 'all' || (user && n.audience === 'user' && n.userId === user.id)).slice(0, 30)
  };
}

function courierBootstrap(courierId) {
  const courier = db.couriers.find(c => c.id === courierId);
  if (!courier) return null;
  const today = ymd();
  const runs = db.runs.filter(r => r.date === today).map(r => Object.assign({}, r, { orderIds: (r.orderIds || []).filter(id => { const o = db.orders.find(x => x.id === id); return o && !['cancelled', 'rejected'].includes(o.status); }) }));
  const myRuns = runs.filter(r => r.courierId === courier.id);
  const orders = db.orders.filter(o => ['accepted', 'preparing', 'ready', 'onway'].includes(o.status) && (
    o.courierId === courier.id ||
    (o.runId && myRuns.some(r => r.id === o.runId)) ||
    (!o.courierId && o.status === 'ready')
  ));
  const recent = db.orders.filter(o => o.courierId === courier.id && o.status === 'delivered' && isToday(o.deliveredAt)).slice(-20);
  return {
    serverTime: nowIso(), courier, runs, myRuns, orders, recent,
    zones: db.zones, villages: db.villages,
    merchants: db.merchants.map(m => ({ id: m.id, name: m.name, emoji: m.emoji, x: m.x, y: m.y, address: m.address, phone: m.phone, villageId: m.villageId })),
    notifications: db.notifications.filter(n => n.audience === 'courier' || n.audience === 'all').slice(0, 20),
    settings: publicSettings()
  };
}

function adminState() {
  return {
    serverTime: nowIso(),
    zones: db.zones, villages: db.villages, merchants: db.merchants, items: db.items, users: db.users, couriers: db.couriers,
    coupons: db.coupons, runs: db.runs, orders: db.orders, tickets: db.tickets, notifications: db.notifications,
    waitlist: db.waitlist, banners: db.banners, adminUsers: db.adminUsers.map(u => ({ id: u.id, name: u.name, email: u.email, role: u.role, title: u.title, twoFA: u.twoFA, lastLogin: u.lastLogin })),
    roleDefs: db.roleDefs, auditLog: db.auditLog, settings: db.settings,
    handovers: db.handovers || [], cashLog: db.cashLog || [], accountTx: db.accountTx || []
  };
}

/* ------------------------------------------------------------------ */
/* Isletme (partner) oturumu + nakit teslimi hesaplari                  */
/* ------------------------------------------------------------------ */
function getPartnerSession(req, urlObj) {
  const auth = req.headers['authorization'] || '';
  let token = auth.startsWith('Bearer ') ? auth.slice(7) : '';
  if (!token && urlObj) token = urlObj.searchParams.get('token') || '';
  if (!token) return null;
  const s = (db.partnerSessions || {})[token];
  if (!s) return null;
  if (Date.now() - s.at > 24 * 3600 * 1000) { delete db.partnerSessions[token]; return null; }
  const merchant = db.merchants.find(m => m.id === s.merchantId);
  return merchant ? { token, merchant } : null;
}

function handoverAmounts(merchant, ords) {
  const cashCollected = r2(ords.reduce((s, o) => s + o.total, 0));
  const sales = r2(ords.reduce((s, o) => s + (o.subtotal - (o.discount || 0)), 0));
  const commission = r2(sales * (merchant.commissionRate || 0) / 100);
  return { cashCollected, sales, commission, amount: r2(sales - commission), ordersCount: ords.length };
}

function partnerState(merchantId) {
  const m = db.merchants.find(x => x.id === merchantId);
  if (!m) return null;
  const today = ymd();
  const orders = db.orders.filter(o => o.merchantId === merchantId).slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return {
    serverTime: nowIso(),
    merchant: Object.assign({}, m, { isOpen: merchantIsOpen(m) }),
    items: db.items.filter(i => i.merchantId === merchantId),
    orders,
    handovers: (db.handovers || []).filter(h => h.merchantId === merchantId).slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    coupons: db.coupons.filter(c => c.merchantIds && c.merchantIds.includes(merchantId)),
    accountTx: (db.accountTx || []).filter(x => x.merchantId === merchantId).slice(0, 50),
    couriers: db.couriers.map(c => ({ id: c.id, name: c.name, vehicle: c.vehicle, status: c.status, rating: c.rating, hue: c.hue })),
    zones: db.zones, villages: db.villages,
    settings: publicSettings(),
    today: today
  };
}

/**
 * Isletmeye odeme / hakedis gonderir.
 *  - method 'cash': teslim edilmis NAKIT siparisler -> kurye/admin elden nakdi teslim eder, isletme uygulamada imzalar
 *  - method 'card': teslim edilmis KART (uygulamada odenen) siparisler -> net tutar isletmenin UYGULAMA HESABINA aktarilir, isletme imzayla onaylar
 *  - amount verilirse: tutar otomatik hesaplanmaz, admin'in girdigi tutar gonderilir (custom)
 */
function newHandoverFor(merchantId, actorName, opts = {}) {
  const m = db.merchants.find(x => x.id === merchantId);
  if (!m) return { status: 404, error: 'merchant_not_found' };
  const method = opts.method === 'card' ? 'card' : 'cash';
  db.handovers = db.handovers || [];
  const used = new Set();
  db.handovers.forEach(h => (h.orderIds || []).forEach(id => used.add(id)));
  const eligible = db.orders.filter(o => o.merchantId === merchantId && o.status === 'delivered' && !used.has(o.id) && o.paymentMethod === method);
  const now = nowIso();
  const note = String(opts.note || '').slice(0, 240);
  let a, orderIds, custom = false;

  if (opts.amount !== undefined && opts.amount !== null && opts.amount !== '') {
    const amt = r2(Number(opts.amount));
    if (!(amt > 0) || amt > 100000) return { status: 400, error: 'invalid_amount' };
    custom = true;
    // Elle girilen tutar: admin net gonderilecek tutari belirler; siparis eslestirmesi yapilmaz
    a = { cashCollected: method === 'cash' ? amt : 0, sales: amt, commission: 0, amount: amt, ordersCount: 0 };
    orderIds = [];
  } else {
    if (!eligible.length) return { status: 400, error: 'no_eligible_orders' };
    a = handoverAmounts(m, eligible);
    orderIds = eligible.map(o => o.id);
  }

  const seq = (db.meta.handoverSeq = (db.meta.handoverSeq || 1000) + 1);
  const h = Object.assign({
    id: 'h' + seq, no: 'NT-' + seq, merchantId, merchantName: m.name, merchantEmoji: m.emoji,
    orderIds, commissionRate: m.commissionRate, method, custom,
    status: 'offered', createdAt: now, offeredAt: now, confirmedAt: null, disputedAt: null,
    signerName: null, signature: null, note, disputeNote: '', createdBy: actorName || 'Sistem'
  }, a);
  db.handovers.unshift(h);

  if (method === 'card') {
    // Kart hakedisi: tutar isletmenin uygulama hesabina aktarilir
    m.accountBalance = r2((m.accountBalance || 0) + a.amount);
    db.accountTx = db.accountTx || [];
    const tx = { id: nextId('txSeq', 'tx'), merchantId: m.id, merchantName: m.name, amount: a.amount, type: 'card_payout', handoverId: h.id, handoverNo: h.no, at: now, note: note || 'Kart hakedişi uygulama hesabına aktarıldı' };
    db.accountTx.unshift(tx);
    broadcast('merchant:update', { merchant: m });
    broadcast('account:tx', { tx });
  }
  broadcast('handover:new', { handover: h });
  return { status: 201, handover: h };
}

function csvEscape(v) { const s = String(v == null ? '' : v); return /[",;\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }

/* ------------------------------------------------------------------ */
/* Yonlendirici                                                        */
/* ------------------------------------------------------------------ */
const routes = [];
function route(method, pattern, handler) {
  const keys = [];
  const rx = new RegExp('^' + pattern.replace(/:[A-Za-z]+/g, (m) => { keys.push(m.slice(1)); return '([^/]+)'; }) + '$');
  routes.push({ method, rx, keys, handler });
}

/* ---------- Genel ---------- */
route('GET', '/api/health', async () => ({ status: 200, body: { ok: true, time: nowIso(), clients: sseClients.size } }));

route('GET', '/api/stream', async (ctx) => {
  const { req, res, url } = ctx;
  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache, no-transform',
    'Connection': 'keep-alive', 'X-Accel-Buffering': 'no', 'Access-Control-Allow-Origin': '*'
  });
  res.write('retry: 2500\n\n');
  const client = { res, client: url.searchParams.get('client') || 'unknown', id: url.searchParams.get('id') || '' };
  sseClients.add(client);
  sseSend(res, { type: 'hello', time: nowIso() });
  req.on('close', () => sseClients.delete(client));
  return null; // yanit elle yazildi
});

/* ---------- Admin giris ---------- */
route('POST', '/api/admin/login', async (ctx) => {
  const b = ctx.body;
  const user = db.adminUsers.find(u => u.email.toLowerCase() === String(b.email || '').toLowerCase().trim() && u.password === b.password);
  if (!user) return { status: 401, body: { error: 'invalid_credentials' } };
  if (b.totp && b.totp !== '123456') return { status: 401, body: { error: 'invalid_totp' } };
  const token = crypto.randomBytes(24).toString('hex');
  db.sessions[token] = { userId: user.id, at: Date.now() };
  user.lastLogin = nowIso();
  audit(user, 'Yönetici girişi', user.email, (b.totp ? '2FA doğrulandı - ' : '') + 'Yeni oturum açıldı');
  return { status: 200, body: { token, user: { id: user.id, name: user.name, email: user.email, role: user.role, title: user.title } } };
});

route('POST', '/api/admin/logout', async (ctx) => {
  if (ctx.session) delete db.sessions[ctx.session.token];
  return { status: 200, body: { ok: true } };
});

route('GET', '/api/admin/state', async (ctx) => {
  if (!ctx.session) return { status: 401, body: { error: 'unauthorized' } };
  return { status: 200, body: adminState() };
});

route('POST', '/api/admin/reset-demo', async (ctx) => {
  if (!ctx.session || ctx.session.user.role !== 'superadmin') return { status: 403, body: { error: 'forbidden' } };
  const fresh = store.reset();
  // Sunucunun tuttugu db referansi ayni kalsin diye yerinde guncelle
  for (const k of Object.keys(db)) delete db[k];
  Object.assign(db, fresh);
  ensureRuns();
  broadcast('reset', {});
  return { status: 200, body: { ok: true, orders: fresh.orders.length } };
});

/* ---------- Admin: isletme & menu ---------- */
route('POST', '/api/admin/merchants', async (ctx) => {
  if (!can(ctx.session.user, 'manage')) return { status: 403, body: { error: 'forbidden' } };
  const b = ctx.body;
  const m = db.merchants.find(x => x.id === b.id);
  if (!m) return { status: 404, body: { error: 'not_found' } };
  const fields = ['name', 'type', 'cuisine', 'emoji', 'gradient', 'minOrder', 'prepTime', 'commissionRate', 'status', 'openOverride', 'phone', 'address', 'hours', 'description', 'tags', 'featured', 'todayMenu', 'logo', 'cover', 'owner', 'loginPhone'];
  const before = {};
  for (const f of fields) if (f in b) {
    before[f] = f === 'logo' || f === 'cover' ? (m[f] ? 'görsel' : null) : m[f];
    m[f] = f === 'logo' || f === 'cover' ? cleanImage(b[f]) : b[f];
  }
  broadcast('merchant:update', { merchant: m });
  audit(ctx.session.user, 'İşletme güncellendi', m.name, Object.keys(before).map(k => k + ': ' + JSON.stringify(before[k]) + ' → ' + JSON.stringify(m[k])).join(', ').slice(0, 200));
  return { status: 200, body: { ok: true, merchant: m } };
});

/* ---------- Admin: urunler ---------- */
route('POST', '/api/admin/items', async (ctx) => {
  if (!can(ctx.session.user, 'manage')) return { status: 403, body: { error: 'forbidden' } };
  const b = ctx.body || {};
  if (!b.merchantId || !b.name) return { status: 400, body: { error: 'bad_request' } };
  const it = {
    id: nextId('itemSeq', 'i'), merchantId: b.merchantId, cat: b.cat || 'Diğer', name: String(b.name).slice(0, 80),
    desc: String(b.desc || '').slice(0, 200), price: r2(b.price), emoji: b.emoji || '🍽️', image: cleanImage(b.image), available: b.available !== false,
    popular: !!b.popular, allergens: Array.isArray(b.allergens) ? b.allergens : [], options: Array.isArray(b.options) ? b.options : [], soldOutUntil: null
  };
  db.items.push(it);
  broadcast('item:update', { item: it });
  audit(ctx.session.user, 'Ürün eklendi', it.name, db.merchants.find(m => m.id === it.merchantId).name + ' - ' + it.price + ' €');
  return { status: 201, body: { ok: true, item: it } };
});

route('POST', '/api/admin/items/:id', async (ctx) => {
  if (!can(ctx.session.user, 'manage')) return { status: 403, body: { error: 'forbidden' } };
  const it = db.items.find(x => x.id === ctx.params.id);
  if (!it) return { status: 404, body: { error: 'not_found' } };
  const b = ctx.body || {};
  const fields = ['cat', 'name', 'desc', 'price', 'emoji', 'image', 'available', 'popular', 'allergens', 'options', 'soldOutUntil'];
  const changes = [];
  for (const f of fields) if (f in b) {
    if (f === 'price') b[f] = r2(b[f]);
    if (f === 'image') b[f] = cleanImage(b[f]);
    changes.push(f + ': ' + (f === 'image' ? 'görsel' : JSON.stringify(it[f])) + ' → ' + (f === 'image' ? 'görsel' : JSON.stringify(b[f])));
    it[f] = b[f];
  }
  broadcast('item:update', { item: it });
  audit(ctx.session.user, 'Ürün güncellendi', it.name, changes.join(', ').slice(0, 200));
  return { status: 200, body: { ok: true, item: it } };
});

route('DELETE', '/api/admin/items/:id', async (ctx) => {
  if (!can(ctx.session.user, 'manage')) return { status: 403, body: { error: 'forbidden' } };
  const idx = db.items.findIndex(x => x.id === ctx.params.id);
  if (idx < 0) return { status: 404, body: { error: 'not_found' } };
  const [it] = db.items.splice(idx, 1);
  broadcast('item:delete', { id: it.id, merchantId: it.merchantId });
  audit(ctx.session.user, 'Ürün silindi', it.name, 'Menüden kaldırıldı');
  return { status: 200, body: { ok: true } };
});

/* ---------- Admin: siparis islemleri ---------- */
route('POST', '/api/admin/orders/:id/status', async (ctx) => {
  if (!can(ctx.session.user, 'orders') && !can(ctx.session.user, 'dispatch')) return { status: 403, body: { error: 'forbidden' } };
  const o = db.orders.find(x => x.id === ctx.params.id);
  if (!o) return { status: 404, body: { error: 'not_found' } };
  const to = ctx.body.status;
  const extra = { reason: ctx.body.reason };
  if (to === 'onway' && ctx.body.courierId) {
    const c = db.couriers.find(x => x.id === ctx.body.courierId);
    if (c) { extra.courierId = c.id; extra.courierName = c.name; }
  }
  if (to === 'cancelled' && ctx.body.refund) o.refundAmount = r2(ctx.body.refund);
  const res = setOrderStatus(o, to, ctx.session.user.name + ' (Yönetici)', extra);
  if (!res.ok) return { status: 400, body: res };
  audit(ctx.session.user, 'Sipariş durumu değişti', o.no, '→ ' + to + (ctx.body.reason ? ' (' + ctx.body.reason + ')' : ''));
  return { status: 200, body: { ok: true, order: o } };
});

route('POST', '/api/admin/orders/:id/assign', async (ctx) => {
  if (!can(ctx.session.user, 'dispatch')) return { status: 403, body: { error: 'forbidden' } };
  const o = db.orders.find(x => x.id === ctx.params.id);
  if (!o) return { status: 404, body: { error: 'not_found' } };
  const c = db.couriers.find(x => x.id === ctx.body.courierId);
  if (!c) return { status: 400, body: { error: 'courier_not_found' } };
  o.courierId = c.id; o.courierName = c.name; o.updatedAt = nowIso();
  o.timeline.push({ status: 'assign', at: nowIso(), by: ctx.session.user.name + ' → ' + c.name });
  broadcast('order:update', { order: o });
  audit(ctx.session.user, 'Kurye atandı', o.no, c.name);
  return { status: 200, body: { ok: true, order: o } };
});

route('POST', '/api/admin/orders/:id/compensate', async (ctx) => {
  if (!can(ctx.session.user, 'support') && !can(ctx.session.user, 'dispatch')) return { status: 403, body: { error: 'forbidden' } };
  const o = db.orders.find(x => x.id === ctx.params.id);
  if (!o) return { status: 404, body: { error: 'not_found' } };
  const amount = r2(Math.max(0, Math.min(20, Number(ctx.body.amount) || 0)));
  o.compensation = r2((o.compensation || 0) + amount);
  o.timeline.push({ status: 'compensation', at: nowIso(), by: ctx.session.user.name + ' - tazminat ' + amount + ' €' });
  broadcast('order:update', { order: o });
  audit(ctx.session.user, 'Tazminat kuponu', o.no, amount + ' €');
  return { status: 200, body: { ok: true, order: o } };
});

/* Operator (telefon / WhatsApp / Viber) siparisi */
route('POST', '/api/operator/order', async (ctx) => {
  if (!can(ctx.session.user, 'operator')) return { status: 403, body: { error: 'forbidden' } };
  const b = ctx.body || {};
  const res = createOrder(Object.assign({}, b, { source: ['phone', 'whatsapp', 'viber', 'facebook'].includes(b.source) ? b.source : 'phone' }), { operator: true, actor: ctx.session.user });
  if (res.error) return { status: res.status, body: res };
  audit(ctx.session.user, 'Telefon siparişi oluşturuldu', res.order.no, 'Kaynak: ' + res.order.source + ' - ' + res.order.userName + ' - ' + res.order.total + ' €');
  return { status: 201, body: { ok: true, order: res.order } };
});

/* ---------- Admin: turlar ---------- */
route('POST', '/api/admin/runs', async (ctx) => {
  if (!can(ctx.session.user, 'dispatch') && !can(ctx.session.user, 'manage')) return { status: 403, body: { error: 'forbidden' } };
  const b = ctx.body || {};
  const zone = db.zones.find(z => z.id === b.zoneId);
  if (!zone || !b.date || !b.departTime) return { status: 400, body: { error: 'bad_request' } };
  const [h, m] = b.departTime.split(':').map(Number);
  const [y, mo, d] = b.date.split('-').map(Number);
  const cut = new Date(new Date(y, mo - 1, d, h, m).getTime() - 90 * 60000);
  const run = { id: nextId('runSeq', 'r'), date: b.date, zoneId: zone.id, departTime: b.departTime, cutoffTime: hhmm(cut), status: 'planned', courierId: b.courierId || null, orderIds: [], capacity: Number(b.capacity) || zone.capacity || 15, note: b.note || '' };
  db.runs.push(run);
  broadcast('run:update', { run, isNew: true });
  audit(ctx.session.user, 'Tur oluşturuldu', run.id, zone.name.tr + ' ' + run.date + ' ' + run.departTime);
  return { status: 201, body: { ok: true, run } };
});

route('POST', '/api/admin/runs/:id', async (ctx) => {
  if (!can(ctx.session.user, 'dispatch') && !can(ctx.session.user, 'manage')) return { status: 403, body: { error: 'forbidden' } };
  const run = db.runs.find(r => r.id === ctx.params.id);
  if (!run) return { status: 404, body: { error: 'not_found' } };
  const b = ctx.body || {};
  const fields = ['courierId', 'status', 'departTime', 'cutoffTime', 'capacity', 'note'];
  const changes = [];
  for (const f of fields) if (f in b) { changes.push(f + ': ' + run[f] + ' → ' + b[f]); run[f] = b[f]; }
  broadcast('run:update', { run });
  if (b.status === 'delayed' || b.status === 'cancelled') {
    const notif = { id: nextId('notifSeq', 'n'), title: { tr: b.status === 'delayed' ? '⏱️ Tur ertelendi' : '⚠️ Tur iptal edildi', bg: '⏱️ Турът е отложен', en: '⏱️ Run delayed' }, body: { tr: (b.note || 'Hava koşulları nedeniyle tur saatinde gecikme bekleniyor.'), bg: 'Очаква се закъснение на тура.', en: 'The run is expected to be delayed.' }, audience: 'zone', zoneId: run.zoneId, channel: 'push', type: 'order', at: nowIso(), sent: 0, opened: 0, clicked: 0 };
    db.notifications.unshift(notif);
    broadcast('notify', { notification: notif });
  }
  audit(ctx.session.user, 'Tur güncellendi', run.id, changes.join(', '));
  return { status: 200, body: { ok: true, run } };
});

/* ---------- Admin: bolgeler & koyler ---------- */
route('POST', '/api/admin/zones/:id', async (ctx) => {
  if (!can(ctx.session.user, 'manage')) return { status: 403, body: { error: 'forbidden' } };
  const z = db.zones.find(x => x.id === ctx.params.id);
  if (!z) return { status: 404, body: { error: 'not_found' } };
  const b = ctx.body || {};
  const fields = ['fee', 'minOrder', 'etaMin', 'active', 'serviceDays', 'departures', 'capacity', 'mode', 'description'];
  for (const f of fields) if (f in b) z[f] = b[f];
  broadcast('zone:update', { zone: z });
  audit(ctx.session.user, 'Bölge güncellendi', z.name.tr, Object.keys(b).join(', '));
  return { status: 200, body: { ok: true, zone: z } };
});

route('POST', '/api/admin/villages/:id', async (ctx) => {
  if (!can(ctx.session.user, 'manage')) return { status: 403, body: { error: 'forbidden' } };
  const v = db.villages.find(x => x.id === ctx.params.id);
  if (!v) return { status: 404, body: { error: 'not_found' } };
  const b = ctx.body || {};
  const fields = ['zoneId', 'active', 'pickupPoint', 'x', 'y'];
  for (const f of fields) if (f in b) v[f] = b[f];
  broadcast('village:update', { village: v });
  audit(ctx.session.user, 'Köy güncellendi', v.name.tr, Object.keys(b).join(', '));
  return { status: 200, body: { ok: true, village: v } };
});

/* ---------- Admin: kampanyalar / kuponlar ---------- */
route('POST', '/api/admin/coupons', async (ctx) => {
  if (!can(ctx.session.user, 'campaigns')) return { status: 403, body: { error: 'forbidden' } };
  const b = ctx.body || {};
  const code = String(b.code || '').trim().toUpperCase().replace(/\s+/g, '');
  if (!code || !b.type) return { status: 400, body: { error: 'bad_request' } };
  let c = db.coupons.find(x => x.code === code);
  const isNew = !c;
  if (isNew) {
    c = { code, used: 0, createdAt: nowIso(), active: true, perUser: 1, usageLimit: 100, funding: 'platform', zoneIds: null, merchantIds: null };
    db.coupons.push(c);
  }
  const fields = ['type', 'value', 'maxDiscount', 'minOrder', 'title', 'desc', 'badge', 'newOnly', 'active', 'expiresAt', 'startsAt', 'usageLimit', 'perUser', 'funding', 'zoneIds', 'villageIds', 'merchantIds', 'days', 'paymentMethods'];
  for (const f of fields) if (f in b) c[f] = b[f];
  if (!c.title) c.title = { tr: code, bg: code, en: code };
  c.value = Number(c.value) || 0; c.minOrder = Number(c.minOrder) || 0;
  broadcast('coupon:update', { code: c.code, coupon: c, isNew });
  audit(ctx.session.user, isNew ? 'Kupon oluşturuldu' : 'Kupon güncellendi', c.code, c.type + ' ' + c.value + ' - min ' + c.minOrder + ' €');
  return { status: isNew ? 201 : 200, body: { ok: true, coupon: c } };
});

route('DELETE', '/api/admin/coupons/:code', async (ctx) => {
  if (!can(ctx.session.user, 'campaigns')) return { status: 403, body: { error: 'forbidden' } };
  const idx = db.coupons.findIndex(x => x.code === ctx.params.code);
  if (idx < 0) return { status: 404, body: { error: 'not_found' } };
  const [c] = db.coupons.splice(idx, 1);
  broadcast('coupon:update', { code: c.code, deleted: true });
  audit(ctx.session.user, 'Kupon silindi', c.code, '');
  return { status: 200, body: { ok: true } };
});

/* ---------- Admin: kuryeler ---------- */
route('POST', '/api/admin/couriers', async (ctx) => {
  if (!can(ctx.session.user, 'couriers') && !can(ctx.session.user, 'manage')) return { status: 403, body: { error: 'forbidden' } };
  const b = ctx.body || {};
  if (!b.name) return { status: 400, body: { error: 'bad_request' } };
  const c = { id: nextId('courierSeq', 'c'), name: b.name, phone: normPhone(b.phone) || '+35988' + crypto.randomInt(1000000, 9999999), password: b.password || 'sofra123', vehicle: b.vehicle || 'Motosiklet', status: 'offline', shift: false, rating: 5, deliveries: 0, cashBalance: 0, earningsToday: 0, x: 50, y: 50, hue: crypto.randomInt(0, 360), zoneIds: b.zoneIds || ['zA', 'zB'], contract: b.contract || 'Serbest çalışan', docsOk: false, onTimeRate: 100, avgMinutes: 25, note: '' };
  db.couriers.push(c);
  broadcast('courier:update', { courier: c, isNew: true });
  audit(ctx.session.user, 'Kurye eklendi', c.name, c.vehicle);
  return { status: 201, body: { ok: true, courier: c } };
});

route('POST', '/api/admin/couriers/:id', async (ctx) => {
  if (!can(ctx.session.user, 'couriers') && !can(ctx.session.user, 'manage')) return { status: 403, body: { error: 'forbidden' } };
  const c = db.couriers.find(x => x.id === ctx.params.id);
  if (!c) return { status: 404, body: { error: 'not_found' } };
  const b = ctx.body || {};
  const fields = ['name', 'phone', 'vehicle', 'status', 'shift', 'zoneIds', 'contract', 'docsOk', 'note'];
  for (const f of fields) if (f in b) c[f] = b[f];
  if (b.settleCash) {
    // Admin nakit mutabakati: kuryenin elindeki nakit teslim alindi
    db.cashLog = db.cashLog || [];
    db.cashLog.unshift({ id: 'cs' + Date.now(), courierId: c.id, courierName: c.name, amount: c.cashBalance, at: nowIso(), status: 'teslim edildi' });
    audit(ctx.session.user, 'Nakit teslim alındı', c.name, c.cashBalance + ' €');
    c.cashBalance = 0;
    broadcast('cash:new', { entry: db.cashLog[0] });
  }
  broadcast('courier:update', { courier: c });
  audit(ctx.session.user, 'Kurye güncellendi', c.name, Object.keys(b).join(', '));
  return { status: 200, body: { ok: true, courier: c } };
});

/* ---------- Admin: musteriler ---------- */
route('POST', '/api/admin/users/:id', async (ctx) => {
  if (!can(ctx.session.user, 'customers')) return { status: 403, body: { error: 'forbidden' } };
  const u = db.users.find(x => x.id === ctx.params.id);
  if (!u) return { status: 404, body: { error: 'not_found' } };
  const b = ctx.body || {};
  if ('blocked' in b) u.blocked = !!b.blocked;
  if ('points' in b) u.points = Math.max(0, Math.round(Number(b.points) || 0));
  if ('pointsDelta' in b) u.points = Math.max(0, (u.points || 0) + Math.round(Number(b.pointsDelta) || 0));
  if ('note' in b) u.adminNote = String(b.note || '').slice(0, 300);
  if ('coupon' in b && b.coupon) { u.coupons = Array.from(new Set([...(u.coupons || []), String(b.coupon).toUpperCase()])); }
  broadcast('user:update', { user: u });
  audit(ctx.session.user, b.blocked ? 'Müşteri engellendi' : 'Müşteri güncellendi', u.name, Object.keys(b).join(', '));
  return { status: 200, body: { ok: true, user: u } };
});

/* ---------- Admin: bildirim / duyuru ---------- */
route('POST', '/api/admin/broadcast', async (ctx) => {
  if (!can(ctx.session.user, 'notifications')) return { status: 403, body: { error: 'forbidden' } };
  const b = ctx.body || {};
  if (!b.title) return { status: 400, body: { error: 'bad_request' } };
  const audienceSize = b.audience === 'courier' ? db.couriers.length : b.audience === 'merchant' ? db.merchants.length : db.users.length;
  const n = {
    id: nextId('notifSeq', 'n'),
    title: typeof b.title === 'object' ? b.title : { tr: b.title, bg: b.titleEn || b.title, en: b.titleEn || b.title },
    body: typeof b.body === 'object' ? b.body : { tr: b.body || '', bg: b.bodyEn || b.body || '', en: b.bodyEn || b.body || '' },
    audience: b.audience || 'all', zoneId: b.zoneId || null, channel: b.channel || 'push', type: b.type || 'promo',
    at: nowIso(), sent: audienceSize, opened: 0, clicked: 0
  };
  db.notifications.unshift(n);
  broadcast('notify', { notification: n });
  audit(ctx.session.user, 'Bildirim gönderildi', n.audience, n.title.tr);
  return { status: 201, body: { ok: true, notification: n } };
});

/* ---------- Admin: destek ---------- */
route('POST', '/api/admin/tickets/:id/reply', async (ctx) => {
  if (!can(ctx.session.user, 'support')) return { status: 403, body: { error: 'forbidden' } };
  const t = db.tickets.find(x => x.id === ctx.params.id);
  if (!t) return { status: 404, body: { error: 'not_found' } };
  const b = ctx.body || {};
  if (b.text) t.messages.push({ from: 'support', text: String(b.text).slice(0, 1000), at: nowIso(), by: ctx.session.user.name });
  if (b.status) t.status = b.status;
  t.updatedAt = nowIso();
  broadcast('ticket:update', { ticket: t });
  audit(ctx.session.user, 'Destek bileti yanıtlandı', t.subject, b.status ? 'Durum: ' + b.status : '');
  return { status: 200, body: { ok: true, ticket: t } };
});

/* ---------- Admin: icerik / bannerlar ---------- */
route('POST', '/api/admin/banners/:id', async (ctx) => {
  if (!can(ctx.session.user, 'content')) return { status: 403, body: { error: 'forbidden' } };
  const bn = db.banners.find(x => x.id === ctx.params.id);
  if (!bn) return { status: 404, body: { error: 'not_found' } };
  const b = ctx.body || {};
  for (const f of ['title', 'subtitle', 'emoji', 'color', 'active', 'code']) if (f in b) bn[f] = b[f];
  broadcast('banners:update', { banners: db.banners });
  audit(ctx.session.user, 'Banner güncellendi', bn.id, '');
  return { status: 200, body: { ok: true, banner: bn } };
});

/* ---------- Admin: ayarlar ---------- */
route('POST', '/api/admin/settings', async (ctx) => {
  if (!can(ctx.session.user, 'settings') && ctx.session.user.role !== 'superadmin') return { status: 403, body: { error: 'forbidden' } };
  const b = ctx.body || {};
  if (b.features) db.settings.features = Object.assign({}, db.settings.features, b.features);
  if (b.crisis) db.settings.crisis = Object.assign({}, db.settings.crisis, b.crisis);
  if (b.joker) db.settings.joker = Object.assign({}, db.settings.joker, b.joker);
  for (const f of ['freeDeliveryThreshold', 'pointsPerEuro', 'serviceFee', 'supportPhone', 'supportHours']) if (f in b) db.settings[f] = b[f];
  broadcast('settings:update', { settings: publicSettings() });
  audit(ctx.session.user, 'Ayarlar güncellendi', 'settings', Object.keys(b).join(', '));
  return { status: 200, body: { ok: true, settings: db.settings } };
});

/* ---------- Admin: disa aktarma ---------- */
route('GET', '/api/admin/export/orders.csv', async (ctx) => {
  if (!ctx.session) return { status: 401, body: { error: 'unauthorized' } };
  const header = ['Siparis No', 'Tarih', 'Durum', 'Isletme', 'Musteri', 'Koy', 'Bolge', 'Kaynak', 'Odeme', 'Ara Toplam', 'Teslimat', 'Indirim', 'Bahsis', 'Toplam', 'Kupon', 'Kurye'];
  const rows = db.orders.slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map(o => [
    o.no, o.createdAt, o.status, o.merchantName, o.userName, (db.villages.find(v => v.id === o.villageId) || {}).name ? db.villages.find(v => v.id === o.villageId).name.tr : '', o.zoneId, o.source, o.paymentMethod,
    o.subtotal, o.deliveryFee, r2((o.discount || 0) + (o.deliveryDiscount || 0)), o.tip || 0, o.total, o.couponCode || '', o.courierId || ''
  ].map(csvEscape).join(';'));
  const csv = '﻿' + header.join(';') + '\n' + rows.join('\n');
  ctx.res.writeHead(200, { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="sofra-siparisler.csv"' });
  ctx.res.end(csv);
  return null;
});

/* ---------- Admin: nakit teslimi olusturma ---------- */
route('POST', '/api/admin/handovers', async (ctx) => {
  if (!can(ctx.session.user, 'finance') && !can(ctx.session.user, 'manage') && !can(ctx.session.user, 'dispatch')) return { status: 403, body: { error: 'forbidden' } };
  const b = ctx.body || {};
  const res = newHandoverFor(b.merchantId, ctx.session.user.name, { method: b.method, amount: b.amount, note: b.note });
  if (res.error) return { status: res.status, body: res };
  const h = res.handover;
  audit(ctx.session.user, h.method === 'card' ? 'Kart hakedişi işletme hesabına aktarıldı' : 'Nakit teslimi oluşturuldu', h.no, h.merchantName + ' - ' + h.amount + ' €' + (h.method === 'card' ? ' (uygulama hesabına, imza bekleniyor)' : ' (işletme imzası bekleniyor)'));
  return { status: 201, body: { ok: true, handover: h, merchantBalance: (db.merchants.find(m => m.id === h.merchantId) || {}).accountBalance } };
});

/* ---------- Isletme (Partner) API ---------- */
route('POST', '/api/partner/login', async (ctx) => {
  const b = ctx.body || {};
  const phone = normPhone(b.phone);
  const m = db.merchants.find(x => (b.merchantId && x.id === b.merchantId) || (phone && normPhone(x.loginPhone) === phone));
  if (!m) return { status: 401, body: { error: 'not_found' } };
  if (String(b.password || '') !== m.password) return { status: 401, body: { error: 'wrong_password' } };
  if (m.status === 'suspended') return { status: 403, body: { error: 'suspended' } };
  const token = crypto.randomBytes(20).toString('hex');
  db.partnerSessions = db.partnerSessions || {};
  db.partnerSessions[token] = { merchantId: m.id, at: Date.now() };
  audit({ name: m.owner || m.name, title: 'İşletme' }, 'İşletme paneli girişi', m.name, 'Yeni oturum açıldı');
  return { status: 200, body: { token, merchant: { id: m.id, name: m.name, owner: m.owner, emoji: m.emoji, status: m.status }, state: partnerState(m.id) } };
});

route('POST', '/api/partner/logout', async (ctx) => {
  const s = getPartnerSession(ctx.req, ctx.url);
  if (s) delete db.partnerSessions[s.token];
  return { status: 200, body: { ok: true } };
});

route('GET', '/api/partner/state', async (ctx) => {
  const s = getPartnerSession(ctx.req, ctx.url);
  if (!s) return { status: 401, body: { error: 'unauthorized' } };
  return { status: 200, body: partnerState(s.merchant.id) };
});

route('POST', '/api/partner/orders/:id/status', async (ctx) => {
  const s = getPartnerSession(ctx.req, ctx.url);
  if (!s) return { status: 401, body: { error: 'unauthorized' } };
  const o = db.orders.find(x => x.id === ctx.params.id);
  if (!o || o.merchantId !== s.merchant.id) return { status: 404, body: { error: 'not_found' } };
  const b = ctx.body || {};
  const to = b.status;
  if (!['accepted', 'rejected', 'preparing', 'ready'].includes(to)) return { status: 400, body: { error: 'bad_status' } };
  if (to === 'rejected' && o.status !== 'new') return { status: 400, body: { error: 'invalid_transition' } };
  const res = setOrderStatus(o, to, s.merchant.name + ' (İşletme)', { reason: b.reason, prepTime: b.prepTime });
  if (!res.ok) return { status: 400, body: res };
  audit({ name: s.merchant.owner || s.merchant.name, title: 'İşletme' }, 'İşletme sipariş durumu', o.no, to + (b.reason ? ' (' + b.reason + ')' : '') + (b.prepTime ? ' - hazırlık ' + b.prepTime + ' dk' : ''));
  return { status: 200, body: { ok: true, order: o } };
});

route('POST', '/api/partner/merchant', async (ctx) => {
  const s = getPartnerSession(ctx.req, ctx.url);
  if (!s) return { status: 401, body: { error: 'unauthorized' } };
  const m = s.merchant; const b = ctx.body || {};
  const fields = ['name', 'cuisine', 'emoji', 'description', 'phone', 'address', 'hours', 'openOverride', 'minOrder', 'prepTime', 'tags', 'todayMenu', 'logo', 'cover'];
  const changed = [];
  for (const f of fields) if (f in b) {
    if (f === 'logo' || f === 'cover') { m[f] = cleanImage(b[f]); changed.push(f); }
    else if (f === 'minOrder' || f === 'prepTime') { m[f] = Math.max(0, Number(b[f]) || 0); changed.push(f); }
    else { m[f] = b[f]; changed.push(f); }
  }
  broadcast('merchant:update', { merchant: m });
  audit({ name: m.owner || m.name, title: 'İşletme' }, 'İşletme profilini güncelledi', m.name, changed.join(', '));
  return { status: 200, body: { ok: true, merchant: Object.assign({}, m, { isOpen: merchantIsOpen(m) }) } };
});

route('POST', '/api/partner/items', async (ctx) => {
  const s = getPartnerSession(ctx.req, ctx.url);
  if (!s) return { status: 401, body: { error: 'unauthorized' } };
  const b = ctx.body || {};
  if (!b.name) return { status: 400, body: { error: 'bad_request' } };
  const it = {
    id: nextId('itemSeq', 'i'), merchantId: s.merchant.id, cat: String(b.cat || 'Diğer').slice(0, 40), name: String(b.name).slice(0, 80),
    desc: String(b.desc || '').slice(0, 200), price: r2(Math.max(0, Number(b.price) || 0)), emoji: b.emoji || '🍽️', image: cleanImage(b.image),
    available: b.available !== false, popular: !!b.popular, allergens: Array.isArray(b.allergens) ? b.allergens : [], options: Array.isArray(b.options) ? b.options : [], soldOutUntil: null
  };
  db.items.push(it);
  broadcast('item:update', { item: it, isNew: true });
  audit({ name: s.merchant.owner || s.merchant.name, title: 'İşletme' }, 'Ürün ekledi', s.merchant.name + ' → ' + it.name, it.price + ' €' + (it.image ? ' (görselli)' : ''));
  return { status: 201, body: { ok: true, item: it } };
});

route('POST', '/api/partner/items/:id', async (ctx) => {
  const s = getPartnerSession(ctx.req, ctx.url);
  if (!s) return { status: 401, body: { error: 'unauthorized' } };
  const it = db.items.find(x => x.id === ctx.params.id && x.merchantId === s.merchant.id);
  if (!it) return { status: 404, body: { error: 'not_found' } };
  const b = ctx.body || {};
  const fields = ['cat', 'name', 'desc', 'price', 'emoji', 'image', 'available', 'popular', 'allergens', 'options', 'soldOutUntil'];
  const changed = [];
  for (const f of fields) if (f in b) {
    if (f === 'price') b[f] = r2(Math.max(0, Number(b[f]) || 0));
    if (f === 'image') b[f] = cleanImage(b[f]);
    it[f] = b[f]; changed.push(f);
  }
  broadcast('item:update', { item: it });
  audit({ name: s.merchant.owner || s.merchant.name, title: 'İşletme' }, 'Ürün güncelledi', s.merchant.name + ' → ' + it.name, changed.join(', '));
  return { status: 200, body: { ok: true, item: it } };
});

route('DELETE', '/api/partner/items/:id', async (ctx) => {
  const s = getPartnerSession(ctx.req, ctx.url);
  if (!s) return { status: 401, body: { error: 'unauthorized' } };
  const idx = db.items.findIndex(x => x.id === ctx.params.id && x.merchantId === s.merchant.id);
  if (idx < 0) return { status: 404, body: { error: 'not_found' } };
  const [it] = db.items.splice(idx, 1);
  broadcast('item:delete', { id: it.id, merchantId: it.merchantId });
  audit({ name: s.merchant.owner || s.merchant.name, title: 'İşletme' }, 'Ürün sildi', s.merchant.name + ' → ' + it.name, 'Menüden kaldırıldı');
  return { status: 200, body: { ok: true } };
});

route('POST', '/api/partner/handovers/:id/confirm', async (ctx) => {
  const s = getPartnerSession(ctx.req, ctx.url);
  if (!s) return { status: 401, body: { error: 'unauthorized' } };
  const h = (db.handovers || []).find(x => x.id === ctx.params.id && x.merchantId === s.merchant.id);
  if (!h) return { status: 404, body: { error: 'not_found' } };
  if (h.status !== 'offered') return { status: 400, body: { error: 'invalid_status', status: h.status } };
  const b = ctx.body || {};
  const sig = String(b.signature || '');
  if (!/^data:image\/(png|jpeg|webp);base64,/.test(sig) || sig.length > 1500000) return { status: 400, body: { error: 'signature_required' } };
  const signerName = String(b.signerName || s.merchant.owner || '').trim().slice(0, 80);
  if (!signerName) return { status: 400, body: { error: 'signer_required' } };
  h.status = 'confirmed'; h.confirmedAt = nowIso(); h.signature = sig; h.signerName = signerName; h.note = String(b.note || '').slice(0, 300);
  broadcast('handover:update', { handover: h });
  const isCard = h.method === 'card';
  const notif = { id: nextId('notifSeq', 'n'), title: isCard ? { tr: '✅ Kart hakedişi onaylandı: ' + h.merchantName, bg: '✅ Потвърден картов приход: ' + h.merchantName, en: '✅ Card payout confirmed: ' + h.merchantName } : { tr: '✅ Nakit teslimi onaylandı: ' + h.merchantName, bg: '✅ Потвърдено получаване на пари: ' + h.merchantName, en: '✅ Cash handover confirmed: ' + h.merchantName }, body: { tr: h.no + ' - ' + h.amount + ' € ' + signerName + ' tarafından imzalandı', bg: h.no + ' - ' + h.amount + ' €', en: h.no + ' - ' + h.amount + ' €' }, audience: 'admin', channel: 'push', type: 'info', at: nowIso(), sent: 1, opened: 0, clicked: 0 };
  db.notifications.unshift(notif);
  broadcast('notify', { notification: notif });
  audit({ name: signerName, title: 'İşletme' }, isCard ? 'Kart hakedişi imzalandı ve onaylandı' : 'Nakit teslimi imzalandı ve onaylandı', h.no, h.merchantName + ' - ' + h.amount + ' €');
  return { status: 200, body: { ok: true, handover: h } };
});

route('POST', '/api/partner/handovers/:id/dispute', async (ctx) => {
  const s = getPartnerSession(ctx.req, ctx.url);
  if (!s) return { status: 401, body: { error: 'unauthorized' } };
  const h = (db.handovers || []).find(x => x.id === ctx.params.id && x.merchantId === s.merchant.id);
  if (!h) return { status: 404, body: { error: 'not_found' } };
  if (h.status !== 'offered') return { status: 400, body: { error: 'invalid_status' } };
  h.status = 'disputed'; h.disputedAt = nowIso(); h.disputeNote = String((ctx.body || {}).note || 'Tutar/teslimat uyuşmuyor').slice(0, 300);
  broadcast('handover:update', { handover: h });
  const notif = { id: nextId('notifSeq', 'n'), title: { tr: '⚠️ Nakit teslimine itiraz: ' + h.merchantName, bg: '⚠️ Оспорване: ' + h.merchantName, en: '⚠️ Handover disputed: ' + h.merchantName }, body: { tr: h.no + ' - ' + h.disputeNote, bg: h.no, en: h.no + ' - ' + h.disputeNote }, audience: 'admin', channel: 'push', type: 'alert', at: nowIso(), sent: 1, opened: 0, clicked: 0 };
  db.notifications.unshift(notif);
  broadcast('notify', { notification: notif });
  audit({ name: s.merchant.owner || s.merchant.name, title: 'İşletme' }, 'Nakit teslimine itiraz', h.no, h.disputeNote);
  return { status: 200, body: { ok: true, handover: h } };
});

route('POST', '/api/partner/coupons', async (ctx) => {
  const s = getPartnerSession(ctx.req, ctx.url);
  if (!s) return { status: 401, body: { error: 'unauthorized' } };
  const b = ctx.body || {};
  if (!['percent', 'fixed', 'freeDelivery'].includes(b.type)) return { status: 400, body: { error: 'bad_request' } };
  let code = String(b.code || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!code) code = 'M' + s.merchant.id.replace(/\D/g, '') + crypto.randomBytes(2).toString('hex').toUpperCase();
  if (db.coupons.some(c => c.code === code)) return { status: 400, body: { error: 'code_exists' } };
  const hours = Math.max(1, Math.min(24 * 30, Number(b.expiresInHours) || 48));
  const c = {
    code, type: b.type, value: r2(Math.max(0, Number(b.value) || 0)), maxDiscount: b.maxDiscount ? r2(Number(b.maxDiscount)) : null,
    minOrder: r2(Math.max(0, Number(b.minOrder) || 0)),
    title: { tr: String(b.title || (s.merchant.name + ' fırsatı')).slice(0, 80), bg: String(b.title || (s.merchant.name + ' оферта')).slice(0, 80), en: String(b.title || (s.merchant.name + ' offer')).slice(0, 80) },
    desc: { tr: String(b.desc || ('Sadece ' + s.merchant.name + ' için geçerli')).slice(0, 140), bg: String(b.desc || ('Само за ' + s.merchant.name)).slice(0, 140), en: String(b.desc || ('Valid only at ' + s.merchant.name)).slice(0, 140) },
    badge: { tr: 'İşletme fırsatı', bg: 'Оферта', en: 'Merchant offer' },
    newOnly: false, active: true, expiresAt: new Date(Date.now() + hours * 3600000).toISOString(),
    usageLimit: Math.max(1, Math.min(5000, Number(b.usageLimit) || 100)), used: 0, perUser: Math.max(1, Number(b.perUser) || 1),
    funding: 'merchant', zoneIds: null, merchantIds: [s.merchant.id], createdAt: nowIso()
  };
  db.coupons.push(c);
  broadcast('coupon:update', { code: c.code, coupon: c, isNew: true });
  audit({ name: s.merchant.owner || s.merchant.name, title: 'İşletme' }, 'Kampanya kuponu oluşturdu', c.code, s.merchant.name + ' - ' + c.type + ' ' + c.value);
  return { status: 201, body: { ok: true, coupon: c } };
});

/* ---------- Kurye API ---------- */
route('POST', '/api/courier/login', async (ctx) => {
  const b = ctx.body || {};
  const phone = normPhone(b.phone);
  const c = db.couriers.find(x => (phone && normPhone(x.phone) === phone) || (b.courierId && x.id === b.courierId));
  if (!c) return { status: 401, body: { error: 'not_found' } };
  if (b.password && b.password !== c.password) return { status: 401, body: { error: 'wrong_password' } };
  return { status: 200, body: { ok: true, courier: c, data: courierBootstrap(c.id) } };
});

route('POST', '/api/courier/logout', async () => ({ status: 200, body: { ok: true } }));

route('GET', '/api/courier/bootstrap', async (ctx) => {
  const data = courierBootstrap(ctx.url.searchParams.get('courierId'));
  if (!data) return { status: 404, body: { error: 'not_found' } };
  return { status: 200, body: data };
});

route('POST', '/api/courier/status', async (ctx) => {
  const b = ctx.body || {};
  const c = db.couriers.find(x => x.id === b.courierId);
  if (!c) return { status: 404, body: { error: 'not_found' } };
  if (b.status) c.status = b.status;
  if ('shift' in b) c.shift = !!b.shift;
  broadcast('courier:update', { courier: c });
  audit({ name: c.name, title: 'Kurye' }, b.shift ? 'Vardiya başladı' : 'Vardiya bitti', c.name, c.status);
  return { status: 200, body: { ok: true, courier: c } };
});

route('POST', '/api/courier/location', async (ctx) => {
  const b = ctx.body || {};
  const c = db.couriers.find(x => x.id === b.courierId);
  if (!c) return { status: 404, body: { error: 'not_found' } };
  c.x = Math.max(0, Math.min(100, Number(b.x))); c.y = Math.max(0, Math.min(100, Number(b.y)));
  broadcast('courier:update', { courier: { id: c.id, x: c.x, y: c.y, status: c.status, partial: true } });
  return { status: 200, body: { ok: true } };
});

route('POST', '/api/courier/runs/:id/start', async (ctx) => {
  const b = ctx.body || {};
  const run = db.runs.find(r => r.id === ctx.params.id);
  const c = db.couriers.find(x => x.id === b.courierId);
  if (!run || !c) return { status: 404, body: { error: 'not_found' } };
  run.status = 'active';
  if (!run.courierId) run.courierId = c.id;
  if (c.status === 'offline') c.status = 'online';
  c.shift = true;
  broadcast('run:update', { run });
  broadcast('courier:update', { courier: c });
  return { status: 200, body: { ok: true, run } };
});

route('POST', '/api/courier/orders/:id/pickup', async (ctx) => {
  const b = ctx.body || {};
  const o = db.orders.find(x => x.id === ctx.params.id);
  const c = db.couriers.find(x => x.id === b.courierId);
  if (!o || !c) return { status: 404, body: { error: 'not_found' } };
  if (o.status !== 'ready' && o.status !== 'preparing' && o.status !== 'accepted') return { status: 400, body: { error: 'not_ready', status: o.status } };
  // Kurye siparisi sahiplenebilir mi? Kendisine atanmis, turunda veya sahipsiz hazir siparis
  const run = o.runId ? db.runs.find(r => r.id === o.runId) : null;
  const mine = o.courierId === c.id || (run && run.courierId === c.id) || (!o.courierId && o.status === 'ready');
  if (!mine) return { status: 403, body: { error: 'not_assigned', courierId: o.courierId, runCourier: run ? run.courierId : null } };
  if (run) { run.courierId = c.id; run.status = run.status === 'planned' ? 'active' : run.status; broadcast('run:update', { run }); }
  const res = setOrderStatus(o, 'onway', c.name + ' (Kurye)', { courierId: c.id, courierName: c.name, force: o.status !== 'ready' });
  if (!res.ok) return { status: 400, body: res };
  return { status: 200, body: { ok: true, order: o } };
});

route('POST', '/api/courier/orders/:id/deliver', async (ctx) => {
  const b = ctx.body || {};
  const o = db.orders.find(x => x.id === ctx.params.id);
  const c = db.couriers.find(x => x.id === b.courierId);
  if (!o || !c) return { status: 404, body: { error: 'not_found' } };
  if (o.status !== 'onway') return { status: 400, body: { error: 'not_onway', status: o.status } };
  if (o.courierId !== c.id) return { status: 403, body: { error: 'not_yours' } };
  if (!b.override && String(b.code || '') !== o.deliveryCode) return { status: 400, body: { error: 'wrong_code' } };
  o.deliveryProof = b.override ? 'Kod onaysız teslim (kurye beyanı)' : 'Teslim kodu doğrulandı';
  const res = setOrderStatus(o, 'delivered', c.name + ' (Kurye)');
  if (!res.ok) return { status: 400, body: res };
  broadcast('courier:update', { courier: c });
  return { status: 200, body: { ok: true, order: o, courier: c } };
});

route('POST', '/api/courier/orders/:id/unreachable', async (ctx) => {
  const b = ctx.body || {};
  const o = db.orders.find(x => x.id === ctx.params.id);
  const c = db.couriers.find(x => x.id === b.courierId);
  if (!o || !c) return { status: 404, body: { error: 'not_found' } };
  o.timeline.push({ status: 'note', at: nowIso(), by: c.name + ': Müşteriye 3 kez ulaşılamadı - ' + (b.note || 'kapı açılmadı') });
  o.unreachable = true;
  broadcast('order:update', { order: o });
  const notif = { id: nextId('notifSeq', 'n'), title: { tr: '⚠️ Ulaşılamayan müşteri: ' + o.no, bg: '⚠️ Недосегнат клиент: ' + o.no, en: '⚠️ Unreachable customer: ' + o.no }, body: { tr: c.name + ' - ' + (b.note || 'Müşteriye ulaşılamadı'), bg: c.name, en: c.name }, audience: 'admin', channel: 'push', type: 'alert', at: nowIso(), sent: 1, opened: 0, clicked: 0 };
  db.notifications.unshift(notif);
  broadcast('notify', { notification: notif });
  return { status: 200, body: { ok: true, order: o } };
});

route('POST', '/api/courier/cash/settle', async (ctx) => {
  const b = ctx.body || {};
  const c = db.couriers.find(x => x.id === b.courierId);
  if (!c) return { status: 404, body: { error: 'not_found' } };
  db.cashLog = db.cashLog || [];
  const entry = { id: 'cs' + Date.now(), courierId: c.id, courierName: c.name, amount: c.cashBalance, at: nowIso(), status: 'teslim edildi' };
  db.cashLog.unshift(entry);
  c.cashBalance = 0;
  broadcast('courier:update', { courier: c });
  broadcast('cash:new', { entry });
  audit({ name: c.name, title: 'Kurye' }, 'Nakit teslim edildi', c.name, entry.amount + ' €');
  return { status: 200, body: { ok: true, courier: c, entry } };
});

route('POST', '/api/courier/emergency', async (ctx) => {
  const b = ctx.body || {};
  const c = db.couriers.find(x => x.id === b.courierId);
  if (!c) return { status: 404, body: { error: 'not_found' } };
  const notif = { id: nextId('notifSeq', 'n'), title: { tr: '🚨 ACİL DURUM: ' + c.name, bg: '🚨 СПЕШНО: ' + c.name, en: '🚨 EMERGENCY: ' + c.name }, body: { tr: (b.text || 'Kurye acil yardım istiyor') + ' (' + normPhone(c.phone) + ')', bg: b.text || 'Куриерът иска помощ', en: b.text || 'Courier requests help' }, audience: 'admin', channel: 'push', type: 'alert', at: nowIso(), sent: 1, opened: 0, clicked: 0 };
  db.notifications.unshift(notif);
  broadcast('notify', { notification: notif });
  audit({ name: c.name, title: 'Kurye' }, 'Acil durum butonu', c.name, b.text || '');
  return { status: 200, body: { ok: true } };
});

/* ---------- Musteri uygulamasi API ---------- */
route('GET', '/api/app/bootstrap', async (ctx) => {
  const userId = ctx.url.searchParams.get('userId') || '';
  // userId gecersizse (veritabani sifirlanmissa) kullanici yok sayilir
  return { status: 200, body: appBootstrap(userId) };
});

route('POST', '/api/app/otp', async (ctx) => {
  const phone = normPhone(ctx.body.phone);
  if (phone.length < 6) return { status: 400, body: { error: 'invalid_phone' } };
  // Demo: SMS gonderimi simule edilir, kod her zaman 1234'tur.
  return { status: 200, body: { ok: true, demo: true, demoCode: '1234' } };
});

route('POST', '/api/app/auth', async (ctx) => {
  const b = ctx.body || {};
  const phone = normPhone(b.phone);
  if (phone.length < 6) return { status: 400, body: { error: 'invalid_phone' } };
  if (String(b.code || '') !== '1234') return { status: 400, body: { error: 'wrong_code' } };
  let user = db.users.find(u => normPhone(u.phone) === phone);
  let isNew = false;
  if (!user) {
    isNew = true;
    user = {
      id: nextId('userSeq', 'u'), name: String(b.name || 'Yeni Müşteri').slice(0, 60), phone, email: '',
      lang: b.lang || 'tr', points: 0, createdAt: nowIso(), blocked: false, totalSpent: 0,
      addresses: [], favorites: [], coupons: ['HOSGELDIN'], notes: '', lastOrderAt: null
    };
    db.users.push(user);
    broadcast('user:update', { user, isNew: true });
  } else if (user.blocked) {
    return { status: 403, body: { error: 'user_blocked' } };
  } else if (b.name && b.name.trim() && /Yeni Müşteri/.test(user.name)) {
    user.name = b.name.trim().slice(0, 60);
  }
  if (b.lang) user.lang = b.lang;
  return { status: 200, body: { ok: true, isNew, user, data: appBootstrap(user.id) } };
});

route('POST', '/api/app/profile', async (ctx) => {
  const b = ctx.body || {};
  const u = db.users.find(x => x.id === b.userId);
  if (!u) return { status: 404, body: { error: 'not_found' } };
  for (const f of ['name', 'email', 'lang']) if (f in b) u[f] = String(b[f]).slice(0, 80);
  if ('avatar' in b) u.avatar = cleanImage(b.avatar);
  if (b.deleteAccount) {
    u.blocked = true; u.deletedAt = nowIso(); u.name = 'Silinmiş kullanıcı'; u.email = '';
    broadcast('user:update', { user: u });
    return { status: 200, body: { ok: true, deleted: true } };
  }
  broadcast('user:update', { user: u });
  return { status: 200, body: { ok: true, user: u } };
});

route('POST', '/api/app/address', async (ctx) => {
  const b = ctx.body || {};
  const u = db.users.find(x => x.id === b.userId);
  if (!u) return { status: 404, body: { error: 'not_found' } };
  const a = b.address || {};
  const village = db.villages.find(v => v.id === a.villageId);
  if (!village) return { status: 400, body: { error: 'village_required' } };
  if (!village.zoneId || !village.active || !db.zones.find(z => z.id === village.zoneId && z.active)) return { status: 400, body: { error: 'out_of_zone', villageId: village.id } };
  u.addresses = u.addresses || [];
  let addr;
  if (a.id) {
    addr = u.addresses.find(x => x.id === a.id);
    if (!addr) return { status: 404, body: { error: 'not_found' } };
  } else {
    addr = { id: 'a' + Date.now().toString(36) + crypto.randomInt(10, 99) };
    u.addresses.push(addr);
  }
  Object.assign(addr, {
    label: String(a.label || 'Ev').slice(0, 30), villageId: village.id, zoneId: village.zoneId,
    text: String(a.text || '').slice(0, 200), note: String(a.note || '').slice(0, 200), x: village.x, y: village.y
  });
  if (a.isDefault || u.addresses.length === 1) u.addresses.forEach(x => { x.isDefault = x.id === addr.id; });
  broadcast('user:update', { user: u });
  return { status: 200, body: { ok: true, address: addr, user: u } };
});

route('POST', '/api/app/address/delete', async (ctx) => {
  const b = ctx.body || {};
  const u = db.users.find(x => x.id === b.userId);
  if (!u) return { status: 404, body: { error: 'not_found' } };
  u.addresses = (u.addresses || []).filter(a => a.id !== b.addressId);
  if (u.addresses.length && !u.addresses.some(a => a.isDefault)) u.addresses[0].isDefault = true;
  broadcast('user:update', { user: u });
  return { status: 200, body: { ok: true, user: u } };
});

route('POST', '/api/app/favorite', async (ctx) => {
  const b = ctx.body || {};
  const u = db.users.find(x => x.id === b.userId);
  if (!u) return { status: 404, body: { error: 'not_found' } };
  u.favorites = u.favorites || [];
  const has = u.favorites.includes(b.merchantId);
  u.favorites = has ? u.favorites.filter(x => x !== b.merchantId) : [...u.favorites, b.merchantId];
  broadcast('user:update', { user: u });
  return { status: 200, body: { ok: true, favorites: u.favorites } };
});

route('POST', '/api/coupons/validate', async (ctx) => {
  const b = ctx.body || {};
  const v = validateCoupon(b.code, { subtotal: Number(b.subtotal) || 0, deliveryFee: Number(b.deliveryFee) || 0, zoneId: b.zoneId, villageId: b.villageId, merchantId: b.merchantId, userId: b.userId, paymentMethod: b.paymentMethod });
  if (!v.ok) return { status: 200, body: v };

  // Kullanilabilir diger kuponlarla karsilastir: en avantajlisini oner
  let best = { code: v.code, saving: r2(v.discount + v.deliveryDiscount) };
  const user = b.userId ? db.users.find(u => u.id === b.userId) : null;
  if (user) {
    for (const c of db.coupons) {
      if (c.code === v.code) continue;
      const o = validateCoupon(c.code, { subtotal: Number(b.subtotal) || 0, deliveryFee: Number(b.deliveryFee) || 0, zoneId: b.zoneId, villageId: b.villageId, merchantId: b.merchantId, userId: b.userId, paymentMethod: b.paymentMethod });
      if (o.ok) { const s = r2(o.discount + o.deliveryDiscount); if (s > best.saving) best = { code: c.code, saving: s }; }
    }
  }
  return { status: 200, body: Object.assign({}, v, { bestAlternative: best.code !== v.code ? best : null }) };
});

route('POST', '/api/orders', async (ctx) => {
  const res = createOrder(ctx.body || {}, { source: 'app' });
  if (res.error) return { status: res.status, body: res };
  return { status: 201, body: { ok: true, order: res.order } };
});

route('POST', '/api/orders/:id/cancel', async (ctx) => {
  const o = db.orders.find(x => x.id === ctx.params.id);
  if (!o) return { status: 404, body: { error: 'not_found' } };
  const b = ctx.body || {};
  if (b.userId && o.userId !== b.userId) return { status: 403, body: { error: 'forbidden' } };
  if (!['new', 'accepted'].includes(o.status)) return { status: 400, body: { error: 'too_late', status: o.status } };
  const res = setOrderStatus(o, 'cancelled', (b.by === 'customer' ? 'Müşteri' : (o.userName || 'Müşteri')), { reason: b.reason || 'Müşteri iptal etti' });
  if (!res.ok) return { status: 400, body: res };
  return { status: 200, body: { ok: true, order: o } };
});

/* Aktif sipariste teslimat adresi degistirme (kurye yola cikmadan once, ayni bolge icinde) */
route('POST', '/api/orders/:id/address', async (ctx) => {
  const o = db.orders.find(x => x.id === ctx.params.id);
  if (!o) return { status: 404, body: { error: 'not_found' } };
  const b = ctx.body || {};
  if (b.userId && o.userId !== b.userId) return { status: 403, body: { error: 'forbidden' } };
  if (!['new', 'accepted', 'preparing'].includes(o.status)) return { status: 400, body: { error: 'too_late', status: o.status } };
  const u = db.users.find(x => x.id === o.userId);
  const addr = u ? (u.addresses || []).find(a => a.id === b.addressId) : null;
  if (!addr) return { status: 400, body: { error: 'address_not_found' } };
  const village = db.villages.find(v => v.id === addr.villageId);
  if (!village || !village.zoneId) return { status: 400, body: { error: 'out_of_zone' } };
  const zone = db.zones.find(z => z.id === village.zoneId);
  if (!zone || !zone.active) return { status: 400, body: { error: 'zone_closed' } };
  if (zone.id !== o.zoneId) return { status: 400, body: { error: 'different_zone', zoneName: zone.name } };
  if (o.couponCode) {
    const c = db.coupons.find(x => x.code === o.couponCode);
    if (c && c.villageIds && c.villageIds.length && !c.villageIds.includes(village.id)) return { status: 400, body: { error: 'coupon_village', villageName: (db.villages.find(v => v.id === c.villageIds[0]) || {}).name } };
  }
  if (addr.id === o.addressId && o.villageId === village.id) return { status: 200, body: { ok: true, order: o, unchanged: true } };
  o.address = { villageId: village.id, text: addr.text || '', note: addr.note || '', label: addr.label || 'Adres', x: addr.x != null ? addr.x : village.x, y: addr.y != null ? addr.y : village.y };
  o.villageId = village.id; o.updatedAt = nowIso();
  o.timeline = o.timeline || [];
  o.timeline.push({ status: 'address', at: o.updatedAt, by: 'Müşteri (adres değişikliği)' });
  broadcast('order:update', { order: o });
  return { status: 200, body: { ok: true, order: o } };
});

route('POST', '/api/orders/:id/review', async (ctx) => {
  const o = db.orders.find(x => x.id === ctx.params.id);
  if (!o) return { status: 404, body: { error: 'not_found' } };
  if (o.status !== 'delivered') return { status: 400, body: { error: 'not_delivered' } };
  const b = ctx.body || {};
  const rating = Math.max(1, Math.min(5, Math.round(Number(b.rating) || 5)));
  o.rating = rating; o.review = String(b.text || '').slice(0, 500);
  if (b.courierRating) o.courierRating = Math.max(1, Math.min(5, Math.round(Number(b.courierRating))));
  const m = db.merchants.find(x => x.id === o.merchantId);
  if (m) {
    m.ratingCount = (m.ratingCount || 0) + 1;
    m.rating = Math.round(((m.rating * (m.ratingCount - 1)) + rating) / m.ratingCount * 10) / 10;
    broadcast('merchant:update', { merchant: m });
  }
  broadcast('order:update', { order: o });
  return { status: 200, body: { ok: true, order: o } };
});

route('POST', '/api/orders/:id/issue', async (ctx) => {
  const o = db.orders.find(x => x.id === ctx.params.id);
  if (!o) return { status: 404, body: { error: 'not_found' } };
  const b = ctx.body || {};
  const subject = { missing: 'Eksik ürün', wrong: 'Yanlış ürün', cold: 'Soğuk geldi', late: 'Geç geldi', other: 'Diğer sorun' }[b.category] || 'Sipariş sorunu';
  const t = {
    id: nextId('ticketSeq', 't'), orderId: o.id, userId: o.userId, userName: o.userName,
    subject: subject + ' - ' + o.no, category: subject, priority: ['missing', 'wrong'].includes(b.category) ? 'high' : 'normal',
    status: 'open', createdAt: nowIso(), updatedAt: nowIso(),
    messages: [{ from: 'customer', text: String(b.text || subject).slice(0, 1000), at: nowIso() }]
  };
  db.tickets.unshift(t);
  o.issue = { category: b.category || 'other', text: String(b.text || '').slice(0, 500), at: nowIso(), ticketId: t.id };
  broadcast('order:update', { order: o });
  broadcast('ticket:update', { ticket: t, isNew: true });
  return { status: 201, body: { ok: true, ticket: t } };
});

route('POST', '/api/support', async (ctx) => {
  const b = ctx.body || {};
  const u = db.users.find(x => x.id === b.userId);
  if (!u) return { status: 404, body: { error: 'not_found' } };
  const t = {
    id: nextId('ticketSeq', 't'), orderId: b.orderId || null, userId: u.id, userName: u.name,
    subject: String(b.subject || 'Destek talebi').slice(0, 120), category: b.category || 'Genel', priority: 'normal', status: 'open',
    createdAt: nowIso(), updatedAt: nowIso(), messages: [{ from: 'customer', text: String(b.text || '').slice(0, 1000), at: nowIso() }]
  };
  db.tickets.unshift(t);
  broadcast('ticket:update', { ticket: t, isNew: true });
  return { status: 201, body: { ok: true, ticket: t } };
});

route('POST', '/api/support/:id/message', async (ctx) => {
  const b = ctx.body || {};
  const t = db.tickets.find(x => x.id === ctx.params.id);
  if (!t) return { status: 404, body: { error: 'not_found' } };
  t.messages.push({ from: b.from === 'support' ? 'support' : 'customer', text: String(b.text || '').slice(0, 1000), at: nowIso() });
  if (b.from !== 'support') t.status = 'open';
  t.updatedAt = nowIso();
  broadcast('ticket:update', { ticket: t });
  return { status: 200, body: { ok: true, ticket: t } };
});

route('POST', '/api/waitlist', async (ctx) => {
  const b = ctx.body || {};
  const entry = { id: nextId('waitSeq', 'w'), villageName: String(b.villageName || '').slice(0, 60), name: String(b.name || '').slice(0, 60), phone: normPhone(b.phone), note: String(b.note || '').slice(0, 200), at: nowIso() };
  db.waitlist.unshift(entry);
  broadcast('waitlist:new', { entry });
  return { status: 201, body: { ok: true, entry } };
});

route('POST', '/api/app/notify-test', async (ctx) => ({ status: 200, body: { ok: true } }));

/* ------------------------------------------------------------------ */
/* Sunucu dongusu                                                      */
/* ------------------------------------------------------------------ */
ensureRuns();
setInterval(() => { ensureRuns(); store.save(); }, 60000).unref();
setInterval(() => store.save(), 3000).unref();

async function handleRequest(req, res) {
  const url = new URL(req.url, 'http://' + (req.headers.host || 'localhost'));
  const pathname = url.pathname;

  // CORS (mobil uygulama / Capacitor WebView icin)
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
  if (req.method === 'OPTIONS') { res.writeHead(204); return res.end(); }

  if (pathname.startsWith('/api/')) {
    try {
      for (const r of routes) {
        if (r.method !== req.method) continue;
        const m = r.rx.exec(pathname);
        if (!m) continue;
        const params = {};
        r.keys.forEach((k, i) => { params[k] = decodeURIComponent(m[i + 1]); });
        let body = {};
        if (req.method === 'POST' || req.method === 'PUT' || req.method === 'PATCH') body = await readBody(req);
        const ctx = { req, res, url, params, body, session: getSession(req, url) };
        const out = await r.handler(ctx);
        if (out === null) return; // handler yaniti kendisi yazdi (SSE, CSV)
        store.save();
        return sendJson(res, out.status || 200, out.body);
      }
      return sendJson(res, 404, { error: 'not_found' });
    } catch (e) {
      console.error('[api] hata:', pathname, e);
      return sendJson(res, 500, { error: 'server_error', message: e.message });
    }
  }

  // Yonlendirmeler
  if (pathname === '/' || pathname === '/admin') { res.writeHead(302, { Location: '/admin/' }); return res.end(); }
  if (['/app', '/courier', '/shared', '/partner', '/business', '/uploads'].includes(pathname)) { res.writeHead(302, { Location: pathname + '/' }); return res.end(); }

  return serveStatic(req, res, pathname);
}

/** Telefondan erisim icin bu bilgisayarin yerel ag (Wi-Fi / Ethernet) IPv4 adresleri */
function lanAddresses() {
  try { return require('./lib/net').localIPv4(); } catch (e) { return []; }
}

const server = http.createServer(handleRequest);
const PID_FILE = path.join(__dirname, 'data', 'server.pid');
function writePid() { try { fs.mkdirSync(path.dirname(PID_FILE), { recursive: true }); fs.writeFileSync(PID_FILE, String(process.pid)); } catch (e) { /* yok say */ } }
function removePid() { try { if (fs.existsSync(PID_FILE) && fs.readFileSync(PID_FILE, 'utf8').trim() === String(process.pid)) fs.unlinkSync(PID_FILE); } catch (e) { /* yok say */ } }

server.on('error', async (e) => {
  if (e.code === 'EADDRINUSE') {
    // Portu baska bir SOFRA sunucusu mu tutuyor? Kontrol et ve anlasilir mesaj ver.
    let isSofra = false;
    try {
      const ctl = new AbortController(); const tm = setTimeout(() => ctl.abort(), 1500);
      const r = await fetch('http://127.0.0.1:' + PORT + '/api/health', { signal: ctl.signal }); clearTimeout(tm);
      const j = await r.json(); isSofra = !!(j && j.ok);
    } catch (er) { isSofra = false; }
    if (isSofra) {
      console.log('');
      console.log('  SOFRA sunucusu ZATEN calisiyor (port ' + PORT + '). Yeni sunucu baslatmaya gerek yok.');
      console.log('  Acmak icin:  http://localhost:' + PORT + '/admin/   veya   http://localhost:' + PORT + '/app/');
      console.log('  Kapatmak icin: durdur.bat dosyasina cift tiklayin (veya acik olan SOFRA penceresini kapatin).');
      console.log('');
      process.exit(0);
    }
    console.error('\n  HATA: ' + PORT + ' portunu baska bir program kullaniyor (SOFRA degil).');
    console.error('  O programi kapatin veya farkli port deneyin:  set PORT=4000 && node server.js\n');
    process.exit(1);
  }
  throw e;
});

let httpsReady = false;
let httpsFailCode = '';
function listenHttp() {
  server.listen(PORT, HOST, () => {
    writePid();
    const lan = lanAddresses();
    const httpsOn = httpsReady;
    if (httpsFailCode && httpsFailCode !== 'EADDRINUSE') console.warn('  [https] ' + HTTPS_PORT + ' portu acilamadi (' + httpsFailCode + ') — yalnizca HTTP ile devam ediliyor.');
    console.log('');
    console.log('  SOFRA platformu calisiyor  (ag arayuzu: ' + HOST + ':' + PORT + (httpsOn ? ' + HTTPS ' + HTTPS_PORT : '') + ')');
    console.log('  ------------------------------------------------');
    console.log('  Bu bilgisayardan:');
    console.log('    Yonetici sitesi    :  http://localhost:' + PORT + '/admin/');
    console.log('    Musteri uygulamasi :  http://localhost:' + PORT + '/app/');
    console.log('    Kurye uygulamasi   :  http://localhost:' + PORT + '/courier/');
    console.log('    Isletme paneli     :  http://localhost:' + PORT + '/partner/');
    console.log('    Isletme uygulamasi :  http://localhost:' + PORT + '/business/');
    if (httpsOn) console.log('    HTTPS (guvenli)    :  https://localhost:' + HTTPS_PORT + '/app/');
    if (lan.length) {
      const p = lan[0].address;
      console.log('  ------------------------------------------------');
      console.log('  Telefondan (ayni Wi-Fi agina bagli olmali) — tarayicinin adres cubuguna yaz:');
      for (const a of lan) {
        console.log('    ' + (a.virt ? '[sanal] ' : !a.active ? '[şu an bağlı değil] ' : '') + 'http://' + a.address + ':' + PORT + '/app/    (' + a.name + ')');
      }
      console.log('      Kurye    :  http://' + p + ':' + PORT + '/courier/');
      console.log('      Isletme  :  http://' + p + ':' + PORT + '/business/   ve   /partner/');
      console.log('      Yonetici :  http://' + p + ':' + PORT + '/admin/');
      if (httpsOn) {
        console.log('  ------------------------------------------------');
        console.log('  HTTPS (telefonda "Uygulamayi yukle / Ana ekrana ekle" icin):');
        console.log('      Musteri  :  https://' + p + ':' + HTTPS_PORT + '/app/');
        console.log('      Kurye    :  https://' + p + ':' + HTTPS_PORT + '/courier/');
        console.log('      Isletme  :  https://' + p + ':' + HTTPS_PORT + '/business/');
        console.log('      Yonetici :  https://' + p + ':' + HTTPS_PORT + '/admin/');
        console.log('  Telefonda uyari cikmamasi icin sertifikayi bir kez kurun:');
        console.log('      http://' + p + ':' + PORT + '/shared/sofra-ca.crt  (kurulum: README > HTTPS)');
      }
      console.log('  Telefon baglanamiyorsa: Windows Guvenlik Duvari\'nda 3000 (ve 3443) portlarina izin ver');
      console.log('  ("telefondan-baslat.bat" bunu sizin icin otomatik ekler).');
    } else {
      console.log('  (Yerel ag adresi bulunamadi — Wi-Fi/Ethernet baglantisi yok)');
    }
    console.log('  ------------------------------------------------');
    console.log('  Admin: admin@sofra.bg / sofra2026  (2FA kodu: 123456)');
    console.log('  Kapatmak icin: bu pencereyi kapatin veya durdur.bat dosyasina cift tiklayin.');
    console.log('');
  });
}

// HTTPS (PWA kurulumu / service worker icin): certs/cert.pem + certs/key.pem varsa 3443'te acilir
(function optionalHttps() {
  let httpsServer = null;
  try {
    const dir = path.join(__dirname, 'certs');
    const keyFile = path.join(dir, 'key.pem'), certFile = path.join(dir, 'cert.pem');
    if (!fs.existsSync(keyFile) || !fs.existsSync(certFile)) { listenHttp(); return; }
    httpsServer = https.createServer({ key: fs.readFileSync(keyFile), cert: fs.readFileSync(certFile) }, handleRequest);
    httpsServer.on('error', (e) => {
      httpsFailCode = e.code || 'error';
      if (!server.listening) listenHttp();
    });
    httpsServer.listen(HTTPS_PORT, HOST, () => { httpsReady = true; if (!server.listening) listenHttp(); });
  } catch (e) { console.warn('[https] atlandi:', e.message); if (!server.listening) listenHttp(); }
})();

function shutdown() { try { store.saveNow(); } catch (e) { /* yok say */ } removePid(); process.exit(0); }
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
process.on('SIGBREAK', shutdown);
process.on('SIGHUP', shutdown);
process.on('exit', removePid);
process.on('uncaughtException', (e) => { console.error('[beklenmeyen hata]', e); try { store.saveNow(); removePid(); } catch (er) { /* yok say */ } process.exit(1); });
