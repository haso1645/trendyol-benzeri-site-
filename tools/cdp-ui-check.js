'use strict';
/* Yeni ozellikler icin arayuz kontrolu (headless Chrome + CDP):
 *  - Admin: Canli Operasyon gercek harita + gorunum modlari, Finans > Odeme Gonder / imza
 *  - Musteri: takip ekraninda gercek harita + aktif sipariste adres degistirme
 *  - Kurye: gercek harita + navigasyon
 *  - Isletme: uygulama hesabi + kart hakedisi karti
 *  - Isletme paneli: uygulama hesabi KPI + kart hakedisi karti
 * Kullanim: node tools/cdp-ui-check.js   (sunucu + internet gerekir)
 */
const { spawn } = require('child_process'); const fs = require('fs'); const os = require('os'); const path = require('path');
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe'; const PORT = 9335; const BASE = 'http://localhost:3000';
const SHOTS = path.join(os.tmpdir(), 'sofra-app-test'); fs.mkdirSync(SHOTS, { recursive: true });
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let pass = 0, fail = 0; const fails = [];
function check(name, ok, info) { if (ok) { pass++; console.log('  PASS ' + name); } else { fail++; fails.push(name + (info ? ' -> ' + info : '')); console.log('  FAIL ' + name + (info ? ' -> ' + info : '')); } }

(async () => {
  const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=' + PORT, '--user-data-dir=' + path.join(os.tmpdir(), 'sofra-cdp-ui-' + Date.now()), '--no-first-run', '--no-default-browser-check', '--disable-gpu', '--hide-scrollbars', '--window-size=1400,900', 'about:blank'], { stdio: 'ignore' });
  let v = null; for (let i = 0; i < 40; i++) { try { v = await (await fetch('http://127.0.0.1:' + PORT + '/json/version')).json(); break; } catch (e) { await sleep(250); } }
  if (!v) { console.error('Chrome yok'); process.exit(1); }
  const target = await (await fetch('http://127.0.0.1:' + PORT + '/json/new?url=about:blank', { method: 'PUT' })).json();
  const ws = new WebSocket(target.webSocketDebuggerUrl); await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let seq = 0; const pend = new Map(); let errors = [];
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { const p = pend.get(m.id); pend.delete(m.id); m.error ? p.rej(new Error(JSON.stringify(m.error))) : p.res(m.result); return; } if (m.method === 'Runtime.exceptionThrown') { const d = m.params.exceptionDetails; errors.push('EXC: ' + ((d.exception && d.exception.description) || d.text)); } else if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') { errors.push('CONSOLE: ' + m.params.args.map(a => a.value || a.description || '').join(' ')); } };
  const send = (method, params) => new Promise((res, rej) => { const id = ++seq; pend.set(id, { res, rej }); ws.send(JSON.stringify({ id, method, params: params || {} })); });
  const ev = async (expr) => { const r = await send('Runtime.evaluate', { expression: '(async()=>{' + expr + '})()', awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error('EVAL: ' + ((r.exceptionDetails.exception && r.exceptionDetails.exception.description) || r.exceptionDetails.text)); return r.result.value; };
  const setViewport = (w, h, mobile) => send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: !!mobile });
  const shot = async (name) => { const r = await send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(path.join(SHOTS, name + '.png'), Buffer.from(r.data, 'base64')); };
  const open = async (url, wait) => { errors = []; await send('Page.navigate', { url }); await sleep(wait || 3000); };
  const tilesInfo = (sel) => `(() => { const imgs = [...document.querySelectorAll('${sel} .sfmap-tile')]; return { tiles: imgs.length, loaded: imgs.filter(i => i.complete && i.naturalWidth > 0).length, markers: document.querySelectorAll('${sel} .sfmap-marker').length, couriers: document.querySelectorAll('${sel} .sfm-courier').length }; })()`;
  await send('Runtime.enable'); await send('Page.enable');

  /* ============ 1) ADMIN ============ */
  console.log('\n[Admin]');
  await setViewport(1400, 900, false);
  await open(BASE + '/admin/', 3000);
  await ev("const f=document.querySelector('form[data-form=login]'); f.email.value='admin@sofra.bg'; f.password.value='sofra2026'; f.totp.value='123456'; f.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));");
  await sleep(2600);
  check('admin giris', await ev("return !!Adm.state && !!Adm.token"));
  await ev("Adm.view='dispatch'; Adm.render();"); await sleep(4200);
  let ti = await ev(`return ${tilesInfo('#dispatchMap')}`);
  check('Canli Operasyon: gercek harita karolari yuklendi', ti.tiles >= 4 && ti.loaded >= 4, JSON.stringify(ti));
  check('haritada kurye + siparis isaretcileri', ti.couriers === 4 && ti.markers >= 20, JSON.stringify(ti));
  check('harita modu gercek varsayilan', await ev("return Adm.ui.mapMode === 'real' && !!Adm.dispatchMap"));
  await shot('n-admin-dispatch-map');
  // Gorunum modu: Uydu
  await ev("document.querySelector('[data-act=\"map-view\"][data-view=\"satellite\"]').click();"); await sleep(3200);
  check('Uydu gorunumu (Esri karolari)', await ev("return Adm.ui.mapView === 'satellite' && document.querySelector('#dispatchMap').dataset.tiles === 'sat' && [...document.querySelectorAll('#dispatchMap .sfmap-tile')].some(i => i.complete && i.naturalWidth > 0)"));
  await ev("document.querySelector('[data-act=\"map-view\"][data-view=\"standard\"]').click();"); await sleep(2600);
  // Zoom dugmeleri
  const z0 = await ev("return Adm.dispatchMap.getView().zoom");
  await ev("document.querySelector('[data-act=\"map-zoom\"][data-dir=\"in\"]').click();"); await sleep(500);
  const z1 = await ev("return Adm.dispatchMap.getView().zoom");
  check('harita yakinlastirma dugmesi', z1 === z0 + 1, z0 + '->' + z1);
  // Sematik moda gecis ve geri
  await ev("document.querySelector('[data-act=\"map-mode\"][data-mode=\"schematic\"]').click();"); await sleep(700);
  check('sematik mod hala calisiyor', await ev("return !Adm.dispatchMap && !!document.querySelector('.map-wrap svg.map-svg')"));
  await ev("document.querySelector('[data-act=\"map-mode\"][data-mode=\"real\"]').click();"); await sleep(2500);
  check('gercek haritaya geri donus', await ev("return !!Adm.dispatchMap && !!document.querySelector('#dispatchMap')"));
  // Kurye canli hareket (SSE benzetimi: partial courier:update)
  const mv = await ev("const mk=Adm.dispatchMap.state.markers.get('c-c1'); const before=mk.el.style.transform; Adm.onEvent({type:'courier:update', courier:{id:'c1', x:33.3, y:44.4, partial:true}}); const after=Adm.dispatchMap.state.markers.get('c-c1').el.style.transform; return before !== after;");
  check('kurye haritada canli hareket ediyor (partial guncelleme)', mv === true);

  // Finans: odeme gonder
  await ev("Adm.view='finance'; Adm.render();"); await sleep(900);
  const fin0 = await ev("const c=document.querySelector('#payments-card'); return c ? { rows: c.querySelectorAll('tbody tr').length, hasCardChip: c.innerText.includes('Kart → uygulama hesabı'), hasCashChip: c.innerText.includes('Nakit teslimi (elden)'), hasBtn: c.innerText.includes('Ödeme Gönder'), hasSignBtn: c.innerText.includes('İmzayı gör'), acc: /uygulama hesap/i.test(c.innerText) } : null;");
  check('Finans: Isletmelere odemeler karti', fin0 && fin0.hasBtn && fin0.hasCardChip && fin0.hasCashChip && fin0.rows >= 4 && fin0.hasSignBtn, JSON.stringify(fin0));
  check('Finans: isletme uygulama hesaplari listesi', fin0 && fin0.acc, JSON.stringify(fin0));
  await shot('n-admin-finance');
  // Imza belgesi modali
  await ev("document.querySelector('[data-act=\"ho-sign\"]').click();"); await sleep(500);
  check('imza belgesi modali (imza gorseli)', await ev("const m=document.querySelector('#modal-root .modal'); return !!m && !!m.querySelector('img[src^=\"data:image\"]');"));
  await shot('n-admin-sign-modal');
  await ev("Adm.closeModal();"); await sleep(300);
  // Odeme gonder modali
  await ev("document.querySelector('#payments-card [data-act=\"pay-open\"]').click();"); await sleep(450);
  check('odeme gonder modali acildi', await ev("return !!document.querySelector('#payMerchant') && !!document.querySelector('#payAmount') && !!document.querySelector('#payHint')"));
  await ev("const s=document.querySelector('#payMerchant'); s.value='m4'; s.dispatchEvent(new Event('change',{bubbles:true}));"); await sleep(200);
  await ev("document.querySelector('#payMethod [data-m=\"cash\"]').click();"); await sleep(200);
  const hintTxt = await ev("return document.querySelector('#payHint').innerText");
  check('modal ipucu yonteme gore guncelleniyor', /nakit teslim edilmiş|Uygun nakit/i.test(hintTxt), hintTxt.slice(0, 90));
  await shot('n-admin-pay-modal');
  await ev("document.querySelector('#payAmount').value='15'; document.querySelector('#payNote').value='Elle test gonderimi'; document.querySelector('[data-act=\"pay-submit\"]').click();"); await sleep(2200);
  const fin1 = await ev("const c=document.querySelector('#payments-card'); return { rows: c.querySelectorAll('tbody tr').length, custom: c.innerText.includes('Elle tutar'), modal: !!document.querySelector('#modal-root .modal') };");
  check('odeme gonderildi (elle tutar satiri eklendi)', fin1.rows === fin0.rows + 1 && fin1.custom && !fin1.modal, JSON.stringify(fin1));
  await ev("document.querySelector('#payments-card').scrollIntoView();"); await sleep(400);
  await shot('n-admin-finance-after');

  /* ============ 2) MUSTERI UYGULAMASI ============ */
  console.log('\n[Musteri uygulamasi]');
  await setViewport(390, 844, true);
  await open(BASE + '/app/', 3300);
  await ev("if(document.querySelector('.sheet-backdrop')) A.closeSheet(true); localStorage.setItem('sofra_lang','tr'); SofraI18n.setLang('tr'); A.openLogin('profile');"); await sleep(500);
  await ev("A.demoLogin('+359885550101');"); await sleep(1700);
  check('musteri girisi (Ayse Demir)', await ev("return (A.S.data.user||{}).name && /^Ayşe/.test(A.S.data.user.name)"));
  // Aktif siparise git: SF-1041 (yeni)
  const oid = await ev("const o=(A.S.data.orders||[]).find(x=>x.status==='new')||(A.S.data.orders||[]).find(x=>['accepted','preparing'].includes(x.status)); if(o) A.go('tracking',{orderId:o.id}); return o?o.id:null;");
  check('aktif siparis bulundu', !!oid, String(oid));
  await sleep(3600);
  ti = await ev(`return ${tilesInfo('#trackMap')}`);
  check('takip ekrani: gercek harita yuklendi', ti.loaded >= 2 && ti.markers >= 2, JSON.stringify(ti));
  check('takip haritasi: isletme + adres isaretcisi', (await ev("return A.trackMap ? [...A.trackMap.state.markers.keys()].join(',') : ''")).includes('src,dest'));
  await shot('n-app-tracking-map');
  // Adres degistirme butonu ve sayfasi (farkli bolge adresi test icin eklenir)
  check('adres degistirme butonu gorunur', await ev("return [...document.querySelectorAll('.btn')].some(b => /adresini değiştir/i.test(b.textContent))"));
  await ev("await fetch('/api/app/address',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({userId:A.S.userId,address:{label:'Köy evi',villageId:'v1',text:'Cerkovna merkez 7',note:'Camiden sonra ikinci sokak'}})}); await A.refreshData(true);");
  await sleep(400);
  await ev("A.openOrderAddrSheet(A.trackOrderId);"); await sleep(600);
  const sheetInfo = await ev("const bd=document.querySelector('.sheet-backdrop.open'); return bd ? { n: bd.querySelectorAll('.addr-card').length, diff: /Farklı teslimat bölgesi/.test(bd.innerText), enabled: [...bd.querySelectorAll('.addr-card')].filter(b => !b.disabled).length } : null;");
  check('adres secim sayfasi (farkli bolge pasif)', sheetInfo && sheetInfo.n >= 2 && sheetInfo.diff && sheetInfo.enabled >= 1, JSON.stringify(sheetInfo));
  await shot('n-app-addr-sheet');
  const beforeTxt = await ev("return A.orderById(A.trackOrderId).address.text");
  await ev("const b=[...document.querySelectorAll('.sheet-backdrop.open .addr-card')].find(x => !x.disabled); b.click();"); await sleep(1100);
  const afterInfo = await ev("const o=A.orderById(A.trackOrderId); return { txt:o.address.text, tl:o.timeline.some(x=>x.status==='address'), sheet: !!document.querySelector('.sheet-backdrop.open') };");
  check('adres degistirildi + zaman cizelgesine islendi', afterInfo.txt !== beforeTxt && afterInfo.tl && !afterInfo.sheet, JSON.stringify(afterInfo));
  await sleep(2600);
  await shot('n-app-tracking-after-addr');
  check('musteri uygulamasi: JS hatasi yok', errors.length === 0, errors.slice(0, 3).join(' | '));

  /* ============ 3) KURYE UYGULAMASI ============ */
  console.log('\n[Kurye uygulamasi]');
  await open(BASE + '/courier/', 3000);
  await ev("const p=document.querySelector('#loginPhone'), s=document.querySelector('#loginPass'); p.value='+359887770101'; s.value='sofra123'; document.querySelector('#loginBtn').click();"); await sleep(2200);
  check('kurye girisi', await ev("return !!document.querySelector('#tabbar') || document.querySelectorAll('[data-tab]').length >= 3"));
  await ev("const b=[...document.querySelectorAll('[data-tab]')].find(x=>x.dataset.tab==='map'); if(b) b.click();"); await sleep(3600);
  ti = await ev(`return ${tilesInfo('#courierRealMap')}`);
  check('kurye haritasi: gercek harita + kurye isaretcisi', ti.loaded >= 2 && ti.couriers >= 1, JSON.stringify(ti));
  await shot('n-courier-map');
  // Navigasyon baslat -> kurye isaretcisi hareket etsin, rota cizgisi gorunsun
  const beforeMk = await ev("const m=document.querySelector('#courierRealMap .sfm-courier'); return m ? m.parentElement.style.transform : null;");
  const navOk = await ev("const b=document.querySelector('[data-action=\"start-nav\"]'); if(!b) return 'no-btn'; b.click(); return 'clicked';");
  await sleep(4200);
  const afterMk = await ev("const m=document.querySelector('#courierRealMap .sfm-courier'); return m ? m.parentElement.style.transform : null;");
  check('kurye navigasyonu: isaretci gercek haritada hareket etti', navOk === 'clicked' && !!beforeMk && beforeMk !== afterMk, navOk + ' ' + beforeMk + ' -> ' + afterMk);
  check('kurye haritasinda rota cizgisi var', (await ev("return document.querySelectorAll('#courierRealMap .sfmap-routes polyline').length")) >= 1);
  await shot('n-courier-nav');
  check('kurye uygulamasi: JS hatasi yok', errors.length === 0, errors.slice(0, 3).join(' | '));

  /* ============ 4) ISLETME MOBIL UYGULAMASI ============ */
  console.log('\n[Isletme mobil uygulamasi]');
  await open(BASE + '/business/', 3000);
  await ev("const b=document.querySelector('.demo-chip[data-demo=\"m3\"]'); if(b) b.click();"); await sleep(2500);
  await ev("const b=document.querySelector('#tabbar .tab-btn[data-tab=\"pay\"]'); if(b) b.click();"); await sleep(1000);
  const bizTxt = await ev("return document.body.innerText");
  check('isletme uygulamasi: uygulama hesabi karti', /Uygulama hesabınız/.test(bizTxt) && /Kart → hesap/.test(bizTxt), bizTxt.length);
  check('isletme uygulamasi: kart hakedisi imza bekliyor', /Hesaba aktarıldı|imza bekliyor/i.test(bizTxt));
  await shot('n-business-pay');
  check('isletme uygulamasi: JS hatasi yok', errors.length === 0, errors.slice(0, 3).join(' | '));

  /* ============ 5) ISLETME PANELI (WEB) ============ */
  console.log('\n[Isletme paneli]');
  await setViewport(1400, 900, false);
  await open(BASE + '/partner/', 3000);
  await ev("const b=document.querySelector('.demo-chip[data-i=\"2\"]'); if(b) b.click();"); await sleep(2800);
  await ev("const b=document.querySelector('[data-p=\"nav\"][data-view=\"handovers\"]'); if(b) b.click(); else location.hash='#handovers';"); await sleep(1600);
  const pTxt = await ev("return document.body.innerText");
  check('isletme paneli: giris + Teslimatlar sayfasi', /Uygulama hesabınız/.test(pTxt), pTxt.slice(0, 80).replace(/\s+/g, ' '));
  check('isletme paneli: Kart Hakedisi karti + imza butonu', /Kart Hakedişi/.test(pTxt) && /Teslim Aldım – İmzala/.test(pTxt) && /Uygulama hesabı hareketleri/.test(pTxt));
  await shot('n-partner-handovers');
  check('isletme paneli: JS hatasi yok', errors.length === 0, errors.slice(0, 3).join(' | '));

  console.log('\nSONUC: ' + pass + ' gecti, ' + fail + ' basarisiz');
  if (fails.length) console.log('BASARISIZ: ' + fails.join(' ; '));
  ws.close(); chrome.kill(); setTimeout(() => process.exit(fail ? 1 : 0), 400);
})().catch((e) => { console.error('TEST HATASI:', e.message); try { const { execSync } = require('child_process'); execSync('powershell -NoProfile -Command "Get-CimInstance Win32_Process -Filter \\"Name=\'chrome.exe\'\\" | Where-Object { $_.CommandLine -like \'*sofra-cdp-ui*\' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }"', { stdio: 'ignore' }); } catch (er) { /* yok say */ } process.exit(2); });
