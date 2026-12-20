'use strict';
/**
 * SOFRA yerel HTTPS sertifikalari (sifir bagimlilik, OpenSSL gerekmez).
 *   - certs/ca.pem + ca.key   : Yerel Sertifika Yetkilisi (10 yil) — telefon/bilgisayara "guvenilen" olarak kurulabilir
 *   - certs/cert.pem + key.pem: Sunucu sertifikasi (localhost, 127.0.0.1, bu bilgisayarin tum LAN IP'leri, makine adi)
 *   - certs/ca.cer            : CA sertifikasi (DER) — Windows'a cift tiklayarak kurulabilir
 *   - public/shared/sofra-ca.crt : ayni CA (PEM) — telefondan http://IP:3000/shared/sofra-ca.crt ile indirilebilir
 *
 * Kullanim:  node tools/make-cert.js
 * IP adresin degisirse (farkli Wi-Fi) yeniden calistir ve sunucuyu yeniden baslat.
 */
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const CERT_DIR = path.join(ROOT, 'certs');
fs.mkdirSync(CERT_DIR, { recursive: true });

/* ---------- ASN.1 DER yardimcilari ---------- */
const derLen = (n) => { if (n < 0x80) return Buffer.from([n]); const b = []; let v = n; while (v > 0) { b.unshift(v & 0xff); v = Math.floor(v / 256); } return Buffer.from([0x80 | b.length, ...b]); };
const tlv = (tag, content) => Buffer.concat([Buffer.from([tag]), derLen(content.length), content]);
const seq = (...items) => tlv(0x30, Buffer.concat(items));
const setOf = (...items) => tlv(0x31, Buffer.concat(items));
const int = (v) => {
  if (Buffer.isBuffer(v)) { let b = v; if (b[0] & 0x80) b = Buffer.concat([Buffer.from([0]), b]); return tlv(0x02, b); }
  const arr = []; let n = Math.max(0, Math.floor(v)); do { arr.unshift(n & 0xff); n = Math.floor(n / 256); } while (n > 0);
  let b = Buffer.from(arr); if (b[0] & 0x80) b = Buffer.concat([Buffer.from([0]), b]);
  return tlv(0x02, b);
};
const oid = (str) => { const p = str.split('.').map(Number); const out = [p[0] * 40 + p[1]]; for (let i = 2; i < p.length; i++) { const enc = []; let v = p[i]; do { enc.unshift(v & 0x7f); v = Math.floor(v / 128); } while (v > 0); for (let k = 0; k < enc.length - 1; k++) enc[k] |= 0x80; out.push(...enc); } return tlv(0x06, Buffer.from(out)); };
const NULLBUF = Buffer.from([0x05, 0x00]);
const bool = (v) => Buffer.from([0x01, 0x01, v ? 0xff : 0x00]);
const octet = (buf) => tlv(0x04, buf);
const bitStr = (buf, unused) => tlv(0x03, Buffer.concat([Buffer.from([unused || 0]), buf]));
const utf8 = (s) => tlv(0x0c, Buffer.from(s, 'utf8'));
const printable = (s) => tlv(0x13, Buffer.from(s, 'ascii'));
const fmtTime = (d, yearDigits) => { const p = (n, l) => String(n).padStart(l || 2, '0'); const y = yearDigits === 2 ? p(d.getUTCFullYear() % 100) : p(d.getUTCFullYear(), 4); return y + p(d.getUTCMonth() + 1) + p(d.getUTCDate()) + p(d.getUTCHours()) + p(d.getUTCMinutes()) + p(d.getUTCSeconds()) + 'Z'; };
const asnTime = (d) => (d.getUTCFullYear() >= 2050 ? tlv(0x18, Buffer.from(fmtTime(d, 4), 'ascii')) : tlv(0x17, Buffer.from(fmtTime(d, 2), 'ascii')));
const ALG = seq(oid('1.2.840.113549.1.1.11'), NULLBUF); // sha256WithRSAEncryption
const name = (cn, org) => seq(setOf(seq(oid('2.5.4.6'), printable('BG'))), setOf(seq(oid('2.5.4.10'), utf8(org))), setOf(seq(oid('2.5.4.3'), utf8(cn))));
const ext = (id, critical, valueDer) => seq(oid(id), ...(critical ? [bool(true)] : []), octet(valueDer));
const randSerial = () => { const b = crypto.randomBytes(16); b[0] = (b[0] & 0x7f) | 0x01; return b; };
const toPem = (der, label) => { const b64 = der.toString('base64'); const lines = b64.match(/.{1,64}/g).join('\n'); return '-----BEGIN ' + label + '-----\n' + lines + '\n-----END ' + label + '-----\n'; };

function buildCert(o) {
  const tbs = seq(tlv(0xa0, int(2)), int(o.serial), ALG, o.issuer, seq(asnTime(o.notBefore), asnTime(o.notAfter)), o.subject, o.spkiDer, tlv(0xa3, o.exts));
  const sig = crypto.sign('sha256', tbs, o.signKey);
  return seq(tbs, ALG, bitStr(sig, 0));
}

function lanIps() {
  // Wi-Fi + Ethernet + yapilandirilmis (o an bagli olmasa bile) tum yerel IPv4 adresleri
  const out = ['127.0.0.1'];
  try { require('../lib/net').localIPv4().forEach(x => { if (!out.includes(x.address)) out.push(x.address); }); } catch (e) { /* yok say */ }
  return out;
}

/* ---------- 1) Yerel CA ---------- */
const caKeys = crypto.generateKeyPairSync('rsa', { modulusLength: 2048, publicKeyEncoding: { type: 'spki', format: 'der' }, privateKeyEncoding: { type: 'pkcs8', format: 'pem' } });
const now = new Date();
const caSubject = name('SOFRA Yerel Sertifika Yetkilisi', 'SOFRA Delivery (yerel ag)');
const caDer = buildCert({
  serial: randSerial(), issuer: caSubject, subject: caSubject, spkiDer: caKeys.publicKey,
  signKey: caKeys.privateKey, notBefore: new Date(now.getTime() - 86400000), notAfter: new Date(now.getTime() + 3650 * 86400000),
  exts: seq(ext('2.5.29.19', true, seq(bool(true))), ext('2.5.29.15', true, bitStr(Buffer.from([0x06]), 1)))
});
const caPem = toPem(caDer, 'CERTIFICATE');

/* ---------- 2) Sunucu sertifikasi ---------- */
const srvKeys = crypto.generateKeyPairSync('rsa', { modulusLength: 2048, publicKeyEncoding: { type: 'spki', format: 'der' }, privateKeyEncoding: { type: 'pkcs8', format: 'pem' } });
const ips = lanIps();
const hostName = (os.hostname() || 'sofra-pc').replace(/[^A-Za-z0-9.-]/g, '') || 'sofra-pc';
const dnsNames = Array.from(new Set(['localhost', hostName, hostName + '.local', hostName.toLowerCase() + '.local']));
const san = Buffer.concat([].concat(
  dnsNames.map(d => tlv(0x82, Buffer.from(d, 'ascii'))),
  ips.map(ip => tlv(0x87, Buffer.from(ip.split('.').map(Number))))
));
const srvSubject = name('SOFRA Sunucusu (' + hostName + ')', 'SOFRA Delivery (yerel ag)');
const srvDer = buildCert({
  serial: randSerial(), issuer: caSubject, subject: srvSubject, spkiDer: srvKeys.publicKey, signKey: caKeys.privateKey,
  notBefore: new Date(now.getTime() - 86400000), notAfter: new Date(now.getTime() + 800 * 86400000),
  exts: seq(
    ext('2.5.29.19', true, seq()),
    ext('2.5.29.15', true, bitStr(Buffer.from([0xa0]), 5)), // digitalSignature + keyEncipherment
    ext('2.5.29.37', false, seq(oid('1.3.6.1.5.5.7.3.1'))), // serverAuth
    ext('2.5.29.17', false, seq(san))
  )
});

fs.writeFileSync(path.join(CERT_DIR, 'ca.key'), caKeys.privateKey);
fs.writeFileSync(path.join(CERT_DIR, 'ca.pem'), caPem);
fs.writeFileSync(path.join(CERT_DIR, 'ca.cer'), caDer);
fs.writeFileSync(path.join(CERT_DIR, 'key.pem'), srvKeys.privateKey);
fs.writeFileSync(path.join(CERT_DIR, 'cert.pem'), toPem(srvDer, 'CERTIFICATE'));
fs.mkdirSync(path.join(ROOT, 'public', 'shared'), { recursive: true });
fs.writeFileSync(path.join(ROOT, 'public', 'shared', 'sofra-ca.crt'), caPem);

console.log('Sertifikalar olusturuldu: ' + CERT_DIR);
console.log('  Sunucu sertifikasi (SAN): ' + dnsNames.join(', ') + ' | ' + ips.join(', '));
console.log('  Gecerlilik: sunucu 800 gun, CA 10 yil');
console.log('  Telefondan CA indirme adresi: http://' + (ips[1] || ips[0]) + ':3000/shared/sofra-ca.crt');
