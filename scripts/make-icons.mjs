// Erzeugt die App-Icons als PNG ohne zusätzliche Programme (nur Node).
import { writeFileSync, mkdirSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = b => { let c = 0xffffffff; for (const x of b) c = crcTable[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const chunk = (t, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };

function png(size, { maskable = false, rounded = true } = {}) {
  const px = Buffer.alloc(size * (size * 4 + 1));
  const r = rounded && !maskable ? size * 0.22 : 0;
  const inside = (x, y) => {
    if (!r) return true;
    const cx = Math.min(Math.max(x, r), size - r), cy = Math.min(Math.max(y, r), size - r);
    return (x - cx) ** 2 + (y - cy) ** 2 <= r * r;
  };
  // Kacheln: 2x2 Raster, eine Kachel hervorgehoben
  const pad = size * (maskable ? 0.27 : 0.2), gap = size * 0.05, tile = (size - 2 * pad - gap) / 2, tr = tile * 0.22;
  const inTile = (x, y) => {
    for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
      const x0 = pad + i * (tile + gap), y0 = pad + j * (tile + gap);
      if (x < x0 || y < y0 || x > x0 + tile || y > y0 + tile) continue;
      const cx = Math.min(Math.max(x, x0 + tr), x0 + tile - tr), cy = Math.min(Math.max(y, y0 + tr), y0 + tile - tr);
      if ((x - cx) ** 2 + (y - cy) ** 2 <= tr * tr) return i === 1 && j === 0 ? 2 : 1;
    }
    return 0;
  };
  for (let y = 0; y < size; y++) {
    px[y * (size * 4 + 1)] = 0;
    for (let x = 0; x < size; x++) {
      const o = y * (size * 4 + 1) + 1 + x * 4, t = (x + y) / (2 * size);
      let R = Math.round(37 + (99 - 37) * t), G = Math.round(99 + (102 - 99) * t), B = Math.round(235 + (241 - 235) * t), A = 255;
      if (!inside(x + 0.5, y + 0.5)) A = 0;
      const k = inTile(x + 0.5, y + 0.5);
      if (A && k === 1) { R = 255; G = 255; B = 255; }
      if (A && k === 2) { R = 253; G = 224; B = 71; }
      px[o] = R; px[o + 1] = G; px[o + 2] = B; px[o + 3] = A;
    }
  }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(px)), chunk('IEND', Buffer.alloc(0))]);
}
mkdirSync('public', { recursive: true });
writeFileSync('public/icon-192.png', png(192));
writeFileSync('public/icon-512.png', png(512));
writeFileSync('public/icon-maskable-512.png', png(512, { maskable: true }));
writeFileSync('public/apple-touch-icon.png', png(180, { rounded: false }));
writeFileSync('public/favicon-64.png', png(64));
console.log('Icons erstellt');
