'use strict';
/* Hizli CDP degerlendirme: node tools/cdp-eval.js <url> <width> <height> "<js ifadesi>" [screenshot.png] */
const { spawn } = require('child_process'); const fs = require('fs'); const os = require('os'); const path = require('path');
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe'; const PORT = 9334;
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
(async () => {
  const [url, w, h, expr, shotName] = process.argv.slice(2);
  const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=' + PORT, '--user-data-dir=' + path.join(os.tmpdir(), 'sofra-cdp-eval-' + Date.now()), '--no-first-run', '--disable-gpu', '--hide-scrollbars', 'about:blank'], { stdio: 'ignore' });
  let v = null; for (let i = 0; i < 40; i++) { try { v = await (await fetch('http://127.0.0.1:' + PORT + '/json/version')).json(); break; } catch (e) { await sleep(250); } }
  const t = await (await fetch('http://127.0.0.1:' + PORT + '/json/new?url=about:blank', { method: 'PUT' })).json();
  const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let seq = 0; const pend = new Map(); const errs = [];
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { const p = pend.get(m.id); pend.delete(m.id); m.error ? p.rej(new Error(JSON.stringify(m.error))) : p.res(m.result); } else if (m.method === 'Runtime.exceptionThrown') errs.push(((m.params.exceptionDetails.exception || {}).description) || m.params.exceptionDetails.text); else if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errs.push(m.params.args.map(a => a.value || a.description).join(' ')); };
  const send = (method, params) => new Promise((res, rej) => { const id = ++seq; pend.set(id, { res, rej }); ws.send(JSON.stringify({ id, method, params: params || {} })); });
  await send('Runtime.enable'); await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: Number(w) || 390, height: Number(h) || 844, deviceScaleFactor: 2, mobile: true });
  await send('Page.navigate', { url });
  await sleep(3200);
  try { await send('Runtime.evaluate', { expression: 'if(window.A&&document.querySelector(".sheet-backdrop"))A.closeSheet(true)' }); } catch (e) {}
  const r = await send('Runtime.evaluate', { expression: '(async()=>{' + expr + '})()', awaitPromise: true, returnByValue: true });
  console.log(JSON.stringify(r.result.value, null, 1), r.exceptionDetails ? 'EXC ' + JSON.stringify(r.exceptionDetails) : '');
  if (errs.length) console.log('ERRORS:', errs.join(' | '));
  if (shotName) { const s = await send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(path.join(os.tmpdir(), 'sofra-app-test', shotName), Buffer.from(s.data, 'base64')); console.log('shot:', path.join(os.tmpdir(), 'sofra-app-test', shotName)); }
  ws.close(); chrome.kill(); setTimeout(() => process.exit(0), 300);
})();
