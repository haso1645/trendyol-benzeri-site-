'use strict';
/**
 * Bu bilgisayarin yerel ag IPv4 adresleri.
 * os.networkInterfaces() yalnizca "bagli" adaptorleri verir; Windows'ta Wi-Fi kapatilip Ethernet kullanilsa bile
 * Wi-Fi adaptorunun yapilandirilmis adresi (ornek 192.168.0.30) sertifikada bulunsun diye Get-NetIPAddress ile tamamlanir.
 */
const os = require('os');
const { execSync } = require('child_process');

function localIPv4() {
  const out = [];
  const push = (name, address, active) => {
    if (!address || out.some(x => x.address === address)) return;
    if (address.startsWith('127.') || address.startsWith('169.254.')) return;
    const virt = /vEthernet|Virtual|VMware|VirtualBox|WSL|Hyper-V|Loopback|Teredo|Tailscale|ZeroTier|Wi-Fi Direct|Yerel Ağ Bağlantısı\*|Local Area Connection\*/i.test(name || '');
    out.push({ name: name || 'Ağ', address, active: !!active, virt });
  };
  try {
    const ifs = os.networkInterfaces();
    for (const k of Object.keys(ifs)) for (const ni of ifs[k] || []) {
      if ((ni.family === 'IPv4' || ni.family === 4) && !ni.internal) push(k, ni.address, true);
    }
  } catch (e) { /* yok say */ }
  if (process.platform === 'win32') {
    try {
      const ps = "Get-NetIPAddress -AddressFamily IPv4 | Where-Object { $_.IPAddress -notlike '127.*' -and $_.IPAddress -notlike '169.254.*' } | ForEach-Object { $_.InterfaceAlias + '|' + $_.IPAddress + '|' + $_.AddressState }";
      const raw = execSync('powershell -NoProfile -Command "' + ps + '"', { timeout: 5000, encoding: 'utf8', windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] });
      raw.split(/\r?\n/).forEach((line) => {
        const p = line.trim().split('|');
        if (p.length >= 2 && /^\d{1,3}(\.\d{1,3}){3}$/.test(p[1])) push(p[0].trim(), p[1], false);
      });
    } catch (e) { /* PowerShell yoksa os sonucuyla devam */ }
  }
  // Sirayla: bagli + sanal olmayan (Wi-Fi / Ethernet), bagli sanal, bagli olmayan yapilandirilmis adresler
  out.sort((a, b) => (Number(a.virt) - Number(b.virt)) || (Number(b.active) - Number(a.active)));
  return out;
}

module.exports = { localIPv4 };
