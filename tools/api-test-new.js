'use strict';
/* Yeni arka uc ozellikleri icin API testi: kart/nakit odeme gonderimi, hesap bakiyesi, imza, siparis adresi degistirme */
const BASE = 'http://localhost:3000';
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let pass = 0, fail = 0;
function check(name, ok, info) { if (ok) { pass++; console.log('  PASS ' + name); } else { fail++; console.log('  FAIL ' + name + (info ? ' -> ' + info : '')); } }
async function api(method, p, body, token) {
  const r = await fetch(BASE + p, { method, headers: Object.assign({ 'Content-Type': 'application/json' }, token ? { Authorization: 'Bearer ' + token } : {}), body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, data: await r.json().catch(() => ({})) };
}
(async () => {
  const adm = await api('POST', '/api/admin/login', { email: 'admin@sofra.bg', password: 'sofra2026', totp: '123456' });
  const tk = adm.data.token; check('admin giris', !!tk);
  let st = (await api('GET', '/api/admin/state', null, tk)).data;
  const m3before = st.merchants.find(m => m.id === 'm3').accountBalance;
  check('tohum: NT-1003 kart hakedisi m3 hesabinda gorunuyor', m3before === 27.37, 'balance=' + m3before);
  check('tohum: NT-1004 kart hakedisi imzali', st.handovers.some(h => h.no === 'NT-1004' && h.method === 'card' && h.status === 'confirmed' && !!h.signature));

  // 1) Elle tutarli kart hakedisi gonderimi -> hesaba aktarilir
  const h1 = await api('POST', '/api/admin/handovers', { merchantId: 'm3', method: 'card', amount: 12.5, note: 'Test elle kart aktarimi' }, tk);
  check('kart hakedisi (elle tutar) olusturuldu', h1.status === 201 && h1.data.handover.custom === true && h1.data.handover.amount === 12.5 && h1.data.handover.method === 'card', JSON.stringify(h1.data).slice(0, 160));
  check('tutar isletme uygulama hesabina eklendi (27.37 -> 39.87)', h1.data.merchantBalance === 39.87, 'balance=' + h1.data.merchantBalance);
  st = (await api('GET', '/api/admin/state', null, tk)).data;
  check('accountTx kaydi olustu', st.accountTx.some(tx => tx.handoverId === h1.data.handover.id && tx.amount === 12.5 && tx.merchantId === 'm3'));

  // 2) Otomatik kart hakedisi (m9 icin uygun kart sipariri var mi?)
  const eligibleM9 = st.orders.filter(o => o.merchantId === 'm9' && o.status === 'delivered' && o.paymentMethod === 'card' && !st.handovers.some(h => (h.orderIds || []).includes(o.id)));
  const h2 = await api('POST', '/api/admin/handovers', { merchantId: 'm9', method: 'card' }, tk);
  if (eligibleM9.length) check('otomatik kart hakedisi hesaplandi (m9)', h2.status === 201 && h2.data.handover.custom === false && h2.data.handover.ordersCount === eligibleM9.length && h2.data.handover.amount > 0, JSON.stringify(h2.data).slice(0, 160));
  else { check('uygun kart siparisi yoksa 400 doner', h2.status === 400 && h2.data.error === 'no_eligible_orders', JSON.stringify(h2.data)); }

  // 3) Gecersiz tutar
  const bad = await api('POST', '/api/admin/handovers', { merchantId: 'm3', method: 'card', amount: -5 }, tk);
  check('gecersiz tutar reddedilir', bad.status === 400 && bad.data.error === 'invalid_amount');

  // 4) Nakit elle tutar (m4) -> hesap bakiyesi degismez (nakit elden)
  const m4before = (await api('GET', '/api/admin/state', null, tk)).data.merchants.find(m => m.id === 'm4').accountBalance;
  const h3 = await api('POST', '/api/admin/handovers', { merchantId: 'm4', method: 'cash', amount: 20 }, tk);
  const m4after = (await api('GET', '/api/admin/state', null, tk)).data.merchants.find(m => m.id === 'm4').accountBalance;
  check('nakit elle tutar olusturuldu, uygulama hesabi degismedi', h3.status === 201 && h3.data.handover.method === 'cash' && m4after === m4before, `${h3.status} ${m4before}->${m4after}`);

  // 5) Isletme (m3) kendi uygulamasinda goruyor ve imzaliyor
  const pl = await api('POST', '/api/partner/login', { merchantId: 'm3', password: 'sofra123' });
  check('isletme girisi + hesap bakiyesi state icinde', pl.status === 200 && pl.data.state.merchant.accountBalance === 39.87 && pl.data.state.accountTx.length >= 2, 'acc=' + (pl.data.state.merchant.accountBalance));
  const ptk = pl.data.token;
  const offered = pl.data.state.handovers.filter(h => h.status === 'offered' && h.method === 'card');
  check('m3 icin imza bekleyen kart hakedisleri var', offered.length >= 2, 'n=' + offered.length);
  const sig = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  const cf = await api('POST', '/api/partner/handovers/' + offered[0].id + '/confirm', { signature: sig, signerName: 'Marco Bellini', note: 'Hesabima aktarildi' }, ptk);
  check('isletme kart hakedisini imzayla onayladi', cf.status === 200 && cf.data.handover.status === 'confirmed' && cf.data.handover.signerName === 'Marco Bellini');
  const cf2 = await api('POST', '/api/partner/handovers/' + offered[0].id + '/confirm', { signature: sig, signerName: 'X' }, ptk);
  check('ayni belge ikinci kez onaylanamaz', cf2.status === 400);
  const cfBad = await api('POST', '/api/partner/handovers/' + offered[1].id + '/confirm', { signature: '', signerName: 'X' }, ptk);
  check('imzasiz onay reddedilir', cfBad.status === 400 && cfBad.data.error === 'signature_required');
  const ds = await api('POST', '/api/partner/handovers/' + offered[1].id + '/dispute', { note: 'Tutar eksik gorunuyor' }, ptk);
  check('itiraz akisi', ds.status === 200 && ds.data.handover.status === 'disputed');

  // 6) Siparis adresi degistirme
  const boot = (await api('GET', '/api/app/bootstrap?userId=u1')).data;
  const newAddr = await api('POST', '/api/app/address', { userId: 'u1', address: { label: 'Köy evi', villageId: 'v1', text: 'Cerkovna, merkez 7', note: 'Camiden sonra ikinci sokak' } });
  check('farkli bolgede adres eklendi (v1 / zB)', newAddr.status === 200 && newAddr.data.address.zoneId === 'zB', JSON.stringify(newAddr.data).slice(0, 120));
  const ord = await api('POST', '/api/orders', { userId: 'u1', merchantId: 'm1', addressId: 'a1', paymentMethod: 'cash', items: [{ itemId: 'i1001', qty: 1, choices: ['Normal'] }, { itemId: 'i1008', qty: 1 }] });
  check('yeni siparis olusturuldu (zA, a1)', ord.status === 201 && ord.data.order.zoneId === 'zA', JSON.stringify(ord.data).slice(0, 140));
  const oid = ord.data.order.id;
  const ch1 = await api('POST', '/api/orders/' + oid + '/address', { userId: 'u1', addressId: 'a2' });
  check('ayni bolgede adres degistirildi (a1 -> a2)', ch1.status === 200 && ch1.data.order.address.text === 'ul. Silistra 4, Dulovo Belediyesi yanı' && ch1.data.order.timeline.some(x => x.status === 'address'), JSON.stringify(ch1.data).slice(0, 160));
  const ch2 = await api('POST', '/api/orders/' + oid + '/address', { userId: 'u1', addressId: newAddr.data.address.id });
  check('farkli bolge adresi reddedilir (different_zone)', ch2.status === 400 && ch2.data.error === 'different_zone', JSON.stringify(ch2.data));
  const other = await api('POST', '/api/orders/' + oid + '/address', { userId: 'u2', addressId: 'a3' });
  check('baskasinin siparisi degistirilemez (403)', other.status === 403);
  // durum ilerlet -> preparing'de degistirilebilir, onway'de hayir
  for (const s of ['accepted', 'preparing']) await api('POST', '/api/admin/orders/' + oid + '/status', { status: s }, tk);
  const ch3 = await api('POST', '/api/orders/' + oid + '/address', { userId: 'u1', addressId: 'a1' });
  check('preparing durumunda hala degistirilebilir', ch3.status === 200 && ch3.data.order.address.text.startsWith('ul. Nezavisimost 21'));
  await api('POST', '/api/admin/orders/' + oid + '/status', { status: 'ready' }, tk);
  await api('POST', '/api/admin/orders/' + oid + '/assign', { courierId: 'c2' }, tk);
  await api('POST', '/api/admin/orders/' + oid + '/status', { status: 'onway' }, tk);
  const ch4 = await api('POST', '/api/orders/' + oid + '/address', { userId: 'u1', addressId: 'a2' });
  check('yolda (onway) adres degistirilemez (too_late)', ch4.status === 400 && ch4.data.error === 'too_late', JSON.stringify(ch4.data));
  await api('POST', '/api/orders/' + oid + '/cancel', { userId: 'u1', by: 'customer', reason: 'test' });

  // 7) Kurye bootstrap'ta koordinat var mi (musteri uygulamasi canli harita icin)
  const cb = (await api('GET', '/api/courier/bootstrap?courierId=c2')).data;
  check('kurye bootstrap + app bootstrap koordinat alanlari', cb.courier && cb.courier.x != null);
  const b2 = (await api('GET', '/api/app/bootstrap?userId=u1')).data;
  check('app bootstrap kuryelerde x/y var', b2.couriers.every(c => c.x != null && c.y != null));

  console.log('\nSONUC: ' + pass + ' gecti, ' + fail + ' basarisiz');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('TEST HATASI:', e); process.exit(2); });
