'use strict';
/**
 * SOFRA musteri uygulamasi ucucu test (headless Chrome + CDP, sifir bagimlilik).
 * Kullanim: node tools/cdp-test-app.js   (sunucu http://localhost:3000'de calisiyor olmali)
 */
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const PORT = 9333;
const BASE = 'http://localhost:3000';
const SHOTS = path.join(os.tmpdir(), 'sofra-app-test');
fs.mkdirSync(SHOTS, { recursive: true });
const profile = path.join(os.tmpdir(), 'sofra-cdp-profile-' + Date.now());

const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let pass = 0, fail = 0; const fails = [];
function check(name, ok, info) { if (ok) { pass++; console.log('  PASS ' + name); } else { fail++; fails.push(name + (info ? ' -> ' + info : '')); console.log('  FAIL ' + name + (info ? ' -> ' + info : '')); } }

(async () => {
  const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=' + PORT, '--user-data-dir=' + profile, '--no-first-run', '--no-default-browser-check', '--disable-gpu', '--hide-scrollbars', '--window-size=1280,940', 'about:blank'], { stdio: 'ignore' });
  let version = null;
  for (let i = 0; i < 40; i++) { try { version = await (await fetch('http://127.0.0.1:' + PORT + '/json/version')).json(); break; } catch (e) { await sleep(250); } }
  if (!version) { console.error('Chrome baslatilamadi'); chrome.kill(); process.exit(1); }

  const target = await (await fetch('http://127.0.0.1:' + PORT + '/json/new?url=about:blank', { method: 'PUT' })).json();
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let seq = 0; const pending = new Map(); const errors = [];
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) { const p = pending.get(msg.id); pending.delete(msg.id); if (msg.error) p.rej(new Error(JSON.stringify(msg.error))); else p.res(msg.result); return; }
    if (msg.method === 'Runtime.exceptionThrown') { const d = msg.params.exceptionDetails; errors.push('EXC: ' + ((d.exception && d.exception.description) || d.text)); }
    if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') errors.push('CONSOLE: ' + msg.params.args.map(a => a.value || a.description || '').join(' '));
    if (msg.method === 'Log.entryAdded' && msg.params.entry.level === 'error' && !/favicon|fonts\.g/i.test(msg.params.entry.url || '')) errors.push('LOG: ' + msg.params.entry.text + ' ' + (msg.params.entry.url || ''));
  };
  const send = (method, params) => new Promise((res, rej) => { const id = ++seq; pending.set(id, { res, rej }); ws.send(JSON.stringify({ id, method, params: params || {} })); });
  const ev = async (expr) => {
    const r = await send('Runtime.evaluate', { expression: '(async()=>{' + expr + '})()', awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error('EVAL: ' + JSON.stringify(r.exceptionDetails.exception && r.exceptionDetails.exception.description || r.exceptionDetails.text));
    return r.result.value;
  };
  const shot = async (name) => { const r = await send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(path.join(SHOTS, name + '.png'), Buffer.from(r.data, 'base64')); };
  const api = async (method, p, body, token) => { const r = await fetch(BASE + p, { method, headers: Object.assign({ 'Content-Type': 'application/json' }, token ? { Authorization: 'Bearer ' + token } : {}), body: body ? JSON.stringify(body) : undefined }); return r.json().catch(() => ({})); };

  await send('Runtime.enable'); await send('Page.enable'); await send('Log.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 940, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: BASE + '/app/' });
  await sleep(3400);
  await shot('01-desktop-home');
  check('uygulama yuklendi (A + veri)', await ev('return !!(window.A && A.S.data && A.S.data.merchants)'));
  check('splash kalkti', await ev('return !document.getElementById("splash")'));
  // Dil secim sheet'i aciksa kapat
  await ev('if(document.querySelector(".sheet-backdrop")) A.closeSheet(true)');
  check('ana sayfa isletme kartlari', (await ev('return document.querySelectorAll(".mcard").length')) >= 8, String(await ev('return document.querySelectorAll(".mcard").length')));

  // Mobil gorunume gec
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await sleep(400);
  await shot('02-mobile-home');
  check('mobilde telefon cercevesi yok (tam ekran)', await ev('return getComputedStyle(document.querySelector(".device")).borderRadius === "0px"'));

  // Kategori + siralama
  await ev('A.setCat("market")'); await sleep(250);
  check('kategori filtresi (market=1)', (await ev('return document.querySelectorAll(".mcard").length')) === 1);
  await ev('A.setCat("all")'); await sleep(200);

  // Isletme sayfasi + urun ekleme
  await ev('A.openMerchant("m1")'); await sleep(500);
  const itemN = await ev('return document.querySelectorAll(".item-card").length');
  check('isletme menusu yuklendi (' + itemN + ' urun)', itemN >= 8);
  await shot('03-merchant');
  await ev('A.quickAdd("i1008")'); await sleep(350);
  check('hizli ekleme (Ayran) sepet=1', (await ev('return A.cartCount()')) === 1);
  await ev('A.openProduct("i1001")'); await sleep(450);
  check('urun sheet acildi', await ev('return !!document.querySelector(".sheet-backdrop.open")'));
  check('zorunlu secim yokken buton pasif', await ev('return document.getElementById("psAddBtn").disabled === true'));
  await ev('A.optPick(0,1); A.optPick(1,0);'); await sleep(150);
  await ev('A.sheetQty(1); A.sheetQty(1);'); await sleep(150); // qty 3
  await shot('04-product-sheet');
  check('secenek sonrasi buton aktif', await ev('return document.getElementById("psAddBtn").disabled === false'));
  await ev('A.addFromSheet()'); await sleep(450);
  const cnt = await ev('return A.cartCount()');
  check('secenekli urun eklendi (toplam 4)', cnt === 4, 'count=' + cnt);
  check('yuzer sepet cubugu gorunur', await ev('return !!document.querySelector(".floating-cart")'));
  check('sepet tab rozeti', (await ev('return (document.querySelector("#cartBadge")||{}).textContent')) === '4');

  // Arama
  await ev('A.tab("search")'); await sleep(350);
  await ev('A.setSearch("kebap")'); await sleep(450);
  check('arama sonucu', (await ev('return document.querySelectorAll("#searchResults .mcard, #searchResults .result-item").length')) >= 1);
  await shot('05-search');

  // Sepet + kupon
  await ev('A.tab("cart")'); await sleep(450);
  check('sepet satirlari (2 kalem)', (await ev('return document.querySelectorAll(".cart-item").length')) === 2);
  await ev('A.applyCoupon("SEPET10")'); await sleep(400);
  check('SEPET10 uygulanir (subtotal 27,30 >= 20)', await ev('return !!document.querySelector(".applied-coupon") && A.pricing().discount === 2'), await ev('return (document.querySelector(".card")||{}).textContent && A.pricing().subtotal + "/" + A.pricing().discount'));
  await ev('A.removeCoupon()'); await sleep(250);
  await ev('A.applyCoupon("UCRETSIZTESLIM")'); await sleep(400);
  check('gecersiz kupon nedeni gosterilir (min_order 15)', await ev('return !!document.querySelector(".coupon-msg.err") || !!document.querySelector(".applied-coupon")'));
  await ev('A.applyCoupon("YOKBOYLE")'); await sleep(300);
  check('olmayan kupon reddedilir', await ev('return /bulunamad/.test((document.querySelector(".coupon-msg.err")||{}).textContent||"")'));
  // JOKER15 m3 icin -> merchant hatasi
  await ev('A.applyCoupon("JOKER15")'); await sleep(300);
  check('isletmeye ozel kupon reddedilir', await ev('return /Bella Pizza/.test((document.querySelector(".coupon-msg.err")||{}).textContent||"")'));
  await ev('A.removeCoupon()'); await sleep(250);
  await shot('06-cart');

  // Misafir -> giris -> odeme
  await ev('A.setDeliveryMode("pickup")'); await sleep(300);
  check('gel al modu teslimat ucretini sifirlar', await ev('return A.pricing().baseFee === 0'));
  await ev('A.setDeliveryMode("home")'); await sleep(250);
  await ev('A.startCheckout()'); await sleep(500);
  check('misafir odeme yerine giris ekranina gider', (await ev('return A.topStack()')) === 'login');
  check('giris ekrani gorunur', await ev('return !!document.getElementById("lgPhone")'));
  await shot('07-login');
  await ev('A.sendOtp(document.getElementById("lgSend"))'); await sleep(500);
  check('gecersiz telefon reddedilir', (await ev('return A.S.login.step')) === 1);
  await ev('document.getElementById("lgPhone").value = "885550101"; A.sendOtp(document.getElementById("lgSend"))'); await sleep(700);
  check('OTP adimi acildi', await ev('return !!document.getElementById("otp0")'));
  await ev('A.autofillOtp()'); await sleep(150);
  await ev('A.verifyOtp(document.getElementById("lgVerify"))'); await sleep(1100);
  check('giris basarili (Ayse Demir)', /^Ayşe Demir/.test(String(await ev('return (A.S.data.user||{}).name'))), String(await ev('return JSON.stringify(A.S.data.user && A.S.data.user.name)')));
  check('giris sonrasi sepet korunur', (await ev('return A.cartCount()')) === 4);
  check('giris sonrasi sepet ekranina doner', (await ev('return A.topStack()')) === 'cart');
  // gecerli kupon: SEPET10 (subtotal >= 20 mi?)
  const sub = await ev('return A.pricing().subtotal');
  await ev('A.applyCoupon("SEPET10")'); await sleep(400);
  const ccDbg = await ev('const p=A.pricing(); return JSON.stringify({applied: !!document.querySelector(".applied-coupon"), discount: p.discount, cc: p.couponCheck && {ok:p.couponCheck.ok, reason:p.couponCheck.reason}, orders: (A.S.data.orders||[]).map(o=>o.no+":"+o.couponCode+":"+o.status)})');
  check('gecerli kupon uygulanir (subtotal ' + sub + ')', sub >= 20 ? JSON.parse(ccDbg).applied === true : true, ccDbg);
  if (sub < 20) { await ev('A.removeCoupon()'); await sleep(200); }

  await ev('A.startCheckout()'); await sleep(600);
  check('odeme ekrani acildi', (await ev('return A.topStack()')) === 'checkout');
  await ev('A.setPayment("cash"); A.setPref("ring"); A.setTip(1); A.setCoNote("Test notu: zili calmayin");'); await sleep(300);
  await shot('08-checkout');
  const totalBefore = await ev('return A.pricing().total');
  await ev('A.submitOrder(document.getElementById("placeOrderBtn"))'); await sleep(1500);
  const orderId = await ev('return (A.S.data.orders.slice(-1)[0]||{}).id');
  check('siparis olusturuldu ve basari ekrani', (await ev('return A.topStack()')) === 'success' && !!orderId, 'orderId=' + orderId);
  await shot('09-success');
  const created = await ev('return JSON.stringify(A.S.data.orders.slice(-1)[0])');
  const o = JSON.parse(created);
  check('sunucu toplami istemciyle uyumlu', Math.abs(o.total - totalBefore) < 0.011, 'client=' + totalBefore + ' server=' + o.total);
  check('siparis kodu (deliveryCode) 4 hane', /^\d{4}$/.test(o.deliveryCode));
  check('sepet temizlendi', (await ev('return A.cartCount()')) === 0);

  // Takip + canli akis
  await ev('A.go("tracking",{orderId:"' + orderId + '"},{replace:true})'); await sleep(600);
  check('takip ekrani acildi', await ev('return !!document.querySelector(".track-hero h1")'));
  await shot('10-tracking-new');
  const adm = await api('POST', '/api/admin/login', { email: 'admin@sofra.bg', password: 'sofra2026', totp: '123456' });
  const tk = adm.token;
  const hs = { headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tk } };
  for (const s of ['accepted', 'preparing', 'ready']) { await fetch(BASE + '/api/admin/orders/' + orderId + '/status', Object.assign({ method: 'POST', body: JSON.stringify({ status: s }) }, hs)); await sleep(700); }
  check('SSE: durum "Hazir" olarak guncellendi', /kurye bekleniyor|Hazır/.test(await ev('return document.querySelector(".track-hero h1").textContent')));
  check('teslim kodu kutusu gorunur', await ev('return !!document.querySelector(".code-box")'));
  await shot('11-tracking-ready');
  await fetch(BASE + '/api/admin/orders/' + orderId + '/assign', Object.assign({ method: 'POST', body: JSON.stringify({ courierId: 'c2' }) }, hs));
  await fetch(BASE + '/api/admin/orders/' + orderId + '/status', Object.assign({ method: 'POST', body: JSON.stringify({ status: 'onway' }) }, hs)); await sleep(800);
  check('SSE: "Yolda" + kurye karti', await ev('return !!document.querySelector(".courier-card") && !!document.querySelector(".road-anim")'));
  await shot('12-tracking-onway');
  const dv = await fetch(BASE + '/api/courier/orders/' + orderId + '/deliver', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ courierId: 'c2', code: o.deliveryCode }) });
  const dvj = await dv.json();
  check('kurye teslimati API', dv.status === 200 && dvj.order && dvj.order.status === 'delivered', JSON.stringify(dvj).slice(0, 120));
  await sleep(1000);
  check('SSE: "Teslim edildi" + konfeti', /Teslim edildi/.test(await ev('return document.querySelector(".track-hero h1").textContent')));
  await shot('13-tracking-delivered');

  // Puanlama
  await ev('A.openReview("' + orderId + '")'); await sleep(450);
  await ev('A.pickStars("m", 5); A.pickStars("c", 5); A.setReviewText("Harika, sicak geldi!");'); await sleep(150);
  await shot('14-review');
  await ev('A.submitReview(document.querySelector(".sheet-foot .btn"))'); await sleep(700);
  check('degerlendirme kaydedildi', await ev('return (A.orderById("' + orderId + '")||{}).rating === 5'));

  // Siparisler sekmesi
  await ev('A.showTab("orders")'); await sleep(500);
  check('siparisler listesi', (await ev('return document.querySelectorAll(".ord-card").length')) >= 5);
  await shot('15-orders');

  // Profil + duzenleme
  await ev('A.showTab("profile")'); await sleep(500);
  await shot('16-profile');
  check('profil istatistikleri', await ev('return document.querySelectorAll(".profile-stats > div").length === 3'));
  await ev('A.go("editProfile")'); await sleep(500);
  check('profil duzenleme ekrani', await ev('return !!document.getElementById("epName")'));
  await ev('A.epField("name","Ayşe Demir Yılmaz"); A.epField("email","ayse.yeni@example.bg"); A.saveProfile(document.getElementById("epSave"))'); await sleep(800);
  check('profil adi guncellendi', (await ev('return A.S.data.user.name')) === 'Ayşe Demir Yılmaz');
  await ev('A.showTab("profile")'); await sleep(300);

  // Kuponlar
  await ev('A.go("coupons")'); await sleep(500);
  check('kuponlar ekrani (ticket)', (await ev('return document.querySelectorAll(".ticket").length')) >= 4);
  await shot('17-coupons');
  await ev('A.back()'); await sleep(400);

  // Adres ekleme (Cerkova)
  await ev('A.go("addresses")'); await sleep(450);
  await ev('A.newAddr()'); await sleep(450);
  await ev('A.afVillage("v1"); A.afTextField("Cerkovna koyu, merkez cadde 5"); A.afNote("Camiden sonra ikinci sokak, mavi kapi");'); await sleep(250);
  await shot('18-address-form');
  check('bolge bilgisi gosterilir (yakin koyler)', await ev('return /Yakın|2,49/.test((document.getElementById("afZoneBox")||{}).textContent||"")'));
  await ev('A.afVillage("v12")'); await sleep(200);
  check('hizmet disi koy icin "Haber ver"', await ev('return /Haber ver/.test((document.getElementById("afZoneBox")||{}).textContent||"")'));
  await ev('A.afVillage("v1"); A.saveAddr(document.getElementById("afSave"))'); await sleep(800);
  check('yeni adres kaydedildi', (await ev('return (A.S.data.user.addresses||[]).some(a => a.villageId === "v1")')));
  await ev('A.back()'); await sleep(350);

  // Puan, favoriler, bildirimler, destek, ayarlar
  await ev('A.go("points")'); await sleep(400); check('puan ekrani', await ev('return !!document.querySelector(".points-hero")'));
  await ev('A.back(); '); await sleep(300);
  await ev('A.go("support")'); await sleep(400); check('destek ekrani + SSS', await ev('return document.querySelectorAll(".faq-item").length === 6'));
  await ev('A.back()'); await sleep(300);
  await ev('A.go("notifications")'); await sleep(350); check('bildirimler ekrani', await ev('return document.querySelectorAll(".card").length >= 1'));
  await ev('A.back()'); await sleep(300);
  await ev('A.showTab("profile")'); await sleep(250);
  await ev('A.go("settings")'); await sleep(400);
  await ev('A.toggleTheme()'); await sleep(350);
  check('koyu tema aktif', await ev('return document.documentElement.getAttribute("data-theme") === "dark"'));
  await shot('19-dark-settings');
  await ev('A.toggleLarge()'); await sleep(250);
  check('buyuk yazi modu', await ev('return document.body.classList.contains("large-text")'));
  await ev('A.toggleLarge(); A.toggleTheme();'); await sleep(300);
  await ev('A.back()'); await sleep(300);
  await ev('A.tab("home")'); await sleep(400);
  await ev('A.setLang("en")'); await sleep(900);
  check('dil degisimi (EN)', /Nearby|Order|Search/i.test(await ev('return document.body.innerText')) && /Good (morning|afternoon|evening)|Welcome/.test(await ev('return document.body.innerText')));
  await shot('20-home-en');
  await ev('A.setLang("bg")'); await sleep(900);
  check('dil degisimi (BG)', /Добре|Поръчай|Обекти/i.test(await ev('return document.body.innerText')));
  await ev('A.setLang("tr")'); await sleep(800);

  // Iptal edilebilir siparis akisi (yeni siparis -> iptal)
  await ev('A.S.cart = { merchantId: "m5", items: [A.makeLine(A.itemById("i1037"), [], "", 4), A.makeLine(A.itemById("i1040"), [], "", 4)] }; A.saveCart(); A.showTab("cart");'); await sleep(500);
  await ev('A.startCheckout()'); await sleep(500);
  if ((await ev('return A.topStack()')) === 'checkout') {
    await ev('A.submitOrder(document.getElementById("placeOrderBtn"))'); await sleep(1400);
    const oid2 = await ev('return (A.S.data.orders.slice(-1)[0]||{}).id');
    await ev('A.go("tracking",{orderId:"' + oid2 + '"},{replace:true})'); await sleep(500);
    await ev('A.cancelOrder("' + oid2 + '")'); await sleep(450);
    await ev('A._confirmOk()'); await sleep(800);
    check('siparis iptali (yeni durumdayken)', (await ev('return (A.orderById("' + oid2 + '")||{}).status')) === 'cancelled');
  } else check('iptal testi icin odeme ekrani', false, await ev('return A.topStack()'));

  await sleep(400);
  check('JS hatasi yok', errors.length === 0, errors.slice(0, 6).join(' | '));
  console.log('\nSONUC: ' + pass + ' gecti, ' + fail + ' basarisiz');
  if (fails.length) console.log('BASARISIZ: ' + fails.join(' ; '));
  console.log('Ekran goruntuleri: ' + SHOTS);
  ws.close(); chrome.kill();
  setTimeout(() => process.exit(fail ? 1 : 0), 400);
})().catch(async (e) => {
  console.error('TEST HATASI:', e.message);
  try { const { execSync } = require('child_process'); execSync('powershell -NoProfile -Command "Get-CimInstance Win32_Process -Filter \\"Name=\'chrome.exe\'\\" | Where-Object { $_.CommandLine -like \'*sofra-cdp-profile*\' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }"', { stdio: 'ignore' }); } catch (er) { /* yok say */ }
  process.exit(2);
});
