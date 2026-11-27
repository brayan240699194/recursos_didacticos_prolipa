// Genera los íconos PNG de la PWA sin dependencias externas (solo zlib de Node).
// Uso: npm run icons
import { writeFileSync, mkdirSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (buf) => {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const chunk = (type, data) => {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
};

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const FONDO = hex('#4f46e5'), BLANCO = [255, 255, 255], PAGINA = hex('#e0e7ff'), LINEA = hex('#a5b4fc');

// Ícono: libro abierto sobre fondo índigo (mismo diseño que public/icons/icon.svg).
function dentro(x, y, pts) {
  let d = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i], [xj, yj] = pts[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) d = !d;
  }
  return d;
}
const IZQ = [[110, 160], [244, 186], [244, 372], [110, 346]];
const DER = [[402, 160], [268, 186], [268, 372], [402, 346]];
const enLinea = (x, y) => x >= 130 && x <= 224 && [200, 240, 280].some((y0) => Math.abs(y - (y0 + ((x - 130) * 18) / 94)) <= 5);

function draw(size, { rounded = true } = {}) {
  const s = size / 512;
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let py = 0; py < size; py++) {
    raw[py * (size * 4 + 1)] = 0;
    for (let px = 0; px < size; px++) {
      const x = (px + 0.5) / s, y = (py + 0.5) / s;
      let col = FONDO, a = 255;
      if (rounded) {
        const r = 112, cx = Math.min(Math.max(x, r), 512 - r), cy = Math.min(Math.max(y, r), 512 - r);
        if ((x - cx) ** 2 + (y - cy) ** 2 > r * r) a = 0;
      }
      if (dentro(x, y, IZQ)) col = enLinea(x, y) ? LINEA : BLANCO;
      if (dentro(x, y, DER)) col = PAGINA;
      const o = py * (size * 4 + 1) + 1 + px * 4;
      raw[o] = col[0]; raw[o + 1] = col[1]; raw[o + 2] = col[2]; raw[o + 3] = a;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0)),
  ]);
}

mkdirSync('public/icons', { recursive: true });
writeFileSync('public/icons/icon-192.png', draw(192));
writeFileSync('public/icons/icon-512.png', draw(512, { rounded: false })); // sin esquinas: sirve como "maskable"
writeFileSync('public/icons/apple-touch-icon.png', draw(180, { rounded: false }));
console.log('✔ Íconos generados en public/icons/');
