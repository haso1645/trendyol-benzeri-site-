'use strict';
/**
 * SOFRA uygulama ikonlarini (SVG + PNG 192/512) sifir bagimlilikla uretir.
 * Kullanim: node tools/make-icons.js
 */
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const OUT = path.join(__dirname, '..', 'public', 'shared', 'icons');
fs.mkdirSync(OUT, { recursive: true });

/* ---------------- SVG ---------------- */
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#F97316"/><stop offset="1" stop-color="#D9480F"/>
    </linearGradient>
  </defs>
  <rect width="512" height="512" rx="120" fill="url(#g)"/>
  <circle cx="256" cy="140" r="24" fill="#FFF8F0"/>
  <path d="M122 312a134 134 0 0 1 268 0z" fill="#FFF8F0"/>
  <path d="M208 246c12-24 24-36 48-36" stroke="#F8C9A8" stroke-width="16" fill="none" stroke-linecap="round"/>
  <rect x="92" y="332" width="328" height="36" rx="18" fill="#FFF8F0"/>
  <rect x="146" y="388" width="220" height="22" rx="11" fill="#FFF8F0" opacity=".78"/>
</svg>`;
fs.writeFileSync(path.join(OUT, 'icon.svg'), svg, 'utf8');

/* ---------------- PNG (SDF rasterizer) ---------------- */
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = (e0, e1, x) => { const t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); };
function sdRoundRect(px, py, x, y, w, h, r) {
  const cx = x + w / 2, cy = y + h / 2, qx = Math.abs(px - cx) - (w / 2 - r), qy = Math.abs(py - cy) - (h / 2 - r);
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
}
const sdCircle = (px, py, cx, cy, r) => Math.hypot(px - cx, py - cy) - r;

function render(size) {
  const buf = Buffer.alloc(size * size * 4);
  const aa = 1.2 / size; // yumusak kenar genisligi (normalize)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x + 0.5) / size, v = (y + 0.5) / size;
      // arka plan: yuvarlatilmis kare + turuncu degrade
      const bgA = 1 - smooth(-aa, aa, sdRoundRect(u, v, 0, 0, 1, 1, 0.23));
      const g = clamp((u + v) / 2, 0, 1);
      let r = 0xF9 + (0xD9 - 0xF9) * g, gg = 0x73 + (0x48 - 0x73) * g, b = 0x16 + (0x0F - 0x16) * g;
      let a = bgA;
      // krema rengi ogeler
      const cream = [0xFF, 0xF8, 0xF0];
      const over = (d, alpha, col) => {
        const cov = alpha * (1 - smooth(-aa, aa, d));
        if (cov <= 0) return;
        r = r * (1 - cov) + col[0] * cov; gg = gg * (1 - cov) + col[1] * cov; b = b * (1 - cov) + col[2] * cov;
      };
      // kubbe: yarim daire | r=0.262, merkez (0.5, 0.61), ust yarisi
      const dDome = Math.max(sdCircle(u, v, 0.5, 0.61, 0.262), v - 0.61);
      over(dDome, 1, cream);
      // topuz
      over(sdCircle(u, v, 0.5, 0.275, 0.047), 1, cream);
      // taban
      over(sdRoundRect(u, v, 0.18, 0.648, 0.64, 0.07, 0.035), 1, cream);
      // tabak cizgisi
      over(sdRoundRect(u, v, 0.285, 0.757, 0.43, 0.043, 0.0215), 0.78, cream);
      // kubbe uzerindeki isik cizgisi
      const dHi = Math.abs(Math.hypot(u - 0.5, v - 0.61) - 0.205) - 0.013;
      const hiMask = Math.max(dHi, Math.max(0.33 - u, u - 0.44, 0.44 - v, v - 0.52));
      over(hiMask, 0.9, [0xF8, 0xC9, 0xA8]);
      const i = (y * size + x) * 4;
      buf[i] = Math.round(r); buf[i + 1] = Math.round(gg); buf[i + 2] = Math.round(b); buf[i + 3] = Math.round(a * 255);
    }
  }
  return buf;
}

/* ---------------- PNG kodlayici ---------------- */
const CRC_TABLE = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(buf) { let c = 0xFFFFFFFF; for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function encodePng(size, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    rgba.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  }
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]), chunk('IHDR', ihdr), chunk('IDAT', idat), chunk('IEND', Buffer.alloc(0))]);
}

for (const size of [192, 512]) {
  const png = encodePng(size, render(size));
  fs.writeFileSync(path.join(OUT, `icon-${size}.png`), png);
  console.log('olusturuldu:', `icon-${size}.png`, png.length, 'bayt');
}
// favicon
fs.writeFileSync(path.join(OUT, 'favicon.png'), encodePng(64, render(64)));
console.log('olusturuldu: icon.svg, favicon.png ->', OUT);
