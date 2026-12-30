import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const publicDir = path.resolve(__dirname, '..', 'public');
fs.mkdirSync(publicDir, { recursive: true });

// Vector Knight polygon in normalized [0..512] coordinate space
const KNIGHT_HEAD_POLY = [
  [164, 372],
  [172, 338],
  [184, 300],
  [212, 262],
  [226, 240],
  [192, 244],
  [168, 250],
  [152, 238],
  [148, 218],
  [162, 198],
  [194, 172],
  [214, 146],
  [224, 118],
  [246, 108],
  [254, 128],
  [272, 118],
  [298, 128],
  [324, 152],
  [342, 188],
  [350, 232],
  [346, 282],
  [334, 326],
  [346, 372],
];

const KNIGHT_BASE_POLY = [
  [144, 382],
  [368, 382],
  [376, 408],
  [136, 408],
];

const ACCENT_CHEVRON_POLY = [
  [172, 418],
  [340, 418],
  [334, 434],
  [178, 434],
];

function buildSvg(maskable = false) {
  const scale = maskable ? 0.78 : 0.92;
  const offset = (512 * (1 - scale)) / 2;
  const pts = (poly) => poly.map(([x, y]) => `${x},${y}`).join(' ');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <defs>
    <radialGradient id="bgGlow" cx="50%" cy="38%" r="60%">
      <stop offset="0%" stop-color="#1e293b"/>
      <stop offset="100%" stop-color="#0f172a"/>
    </radialGradient>
    <linearGradient id="knightGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#f8fafc"/>
      <stop offset="60%" stop-color="#e2e8f0"/>
      <stop offset="100%" stop-color="#cbd5e1"/>
    </linearGradient>
    <linearGradient id="accentGrad" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#10b981"/>
      <stop offset="100%" stop-color="#34d399"/>
    </linearGradient>
  </defs>
  <rect width="512" height="512" rx="${maskable ? 0 : 96}" fill="url(#bgGlow)"/>
  <g opacity="0.14">
    <rect x="64" y="64" width="96" height="96" rx="12" fill="#34d399"/>
    <rect x="256" y="64" width="96" height="96" rx="12" fill="#34d399"/>
    <rect x="160" y="160" width="96" height="96" rx="12" fill="#34d399"/>
    <rect x="352" y="160" width="96" height="96" rx="12" fill="#34d399"/>
    <rect x="64" y="256" width="96" height="96" rx="12" fill="#34d399"/>
    <rect x="256" y="256" width="96" height="96" rx="12" fill="#34d399"/>
    <rect x="160" y="352" width="96" height="96" rx="12" fill="#34d399"/>
    <rect x="352" y="352" width="96" height="96" rx="12" fill="#34d399"/>
  </g>
  <g transform="translate(${offset.toFixed(1)}, ${offset.toFixed(1)}) scale(${scale})">
    <circle cx="256" cy="248" r="196" fill="none" stroke="#10b981" stroke-opacity="0.35" stroke-width="10"/>
    <polygon points="${pts(KNIGHT_HEAD_POLY)}" fill="url(#knightGrad)" stroke="#0f172a" stroke-width="8" stroke-linejoin="round"/>
    <circle cx="218" cy="184" r="12" fill="#0f172a"/>
    <circle cx="222" cy="181" r="4" fill="#34d399"/>
    <polygon points="${pts(KNIGHT_BASE_POLY)}" fill="url(#knightGrad)" stroke="#0f172a" stroke-width="8" stroke-linejoin="round"/>
    <polygon points="${pts(ACCENT_CHEVRON_POLY)}" fill="url(#accentGrad)"/>
  </g>
</svg>
`;
}

// Pure-Node PNG encoder with CRC32
const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  }
  CRC_TABLE[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePng(width, height, rgba) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0; // filter None
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    sig,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function pointInPoly(x, y, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    const intersect =
      yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function renderIconPng(size, maskable) {
  const rgba = Buffer.alloc(size * size * 4);
  const scale = maskable ? 0.78 : 0.92;
  const offset = (512 * (1 - scale)) / 2;
  const samples = 2; // 2x2 MSAA anti-aliasing

  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      let rAcc = 0;
      let gAcc = 0;
      let bAcc = 0;
      let aAcc = 0;

      for (let sy = 0; sy < samples; sy++) {
        for (let sx = 0; sx < samples; sx++) {
          const u = ((px + (sx + 0.5) / samples) / size) * 512;
          const v = ((py + (sy + 0.5) / samples) / size) * 512;

          // Radial slate background (#1e293b center to #0f172a edge)
          const dxBg = (u - 256) / 310;
          const dyBg = (v - 195) / 310;
          const tBg = Math.min(1, Math.sqrt(dxBg * dxBg + dyBg * dyBg));
          let r = 30 * (1 - tBg) + 15 * tBg;
          let g = 41 * (1 - tBg) + 23 * tBg;
          let b = 59 * (1 - tBg) + 42 * tBg;

          // Subtle 4x4 checkerboard pattern in background
          if (u >= 64 && u < 448 && v >= 64 && v < 448) {
            const gx = Math.floor((u - 64) / 96);
            const gy = Math.floor((v - 64) / 96);
            if ((gx + gy) % 2 === 0) {
              r = r * 0.88 + 52 * 0.12;
              g = g * 0.88 + 211 * 0.12;
              b = b * 0.88 + 153 * 0.12;
            }
          }

          // Map into scaled inner artwork coordinates
          const lx = (u - offset) / scale;
          const ly = (v - offset) / scale;

          // Emerald halo ring
          const distRing = Math.hypot(lx - 256, ly - 248);
          if (Math.abs(distRing - 196) <= 5.5) {
            r = r * 0.55 + 16 * 0.45;
            g = g * 0.55 + 185 * 0.45;
            b = b * 0.55 + 129 * 0.45;
          }

          // Knight gradient fill
          const tK = Math.min(1, Math.max(0, (lx + ly - 220) / 480));
          const kr = 248 * (1 - tK) + 203 * tK;
          const kg = 250 * (1 - tK) + 213 * tK;
          const kb = 252 * (1 - tK) + 225 * tK;

          if (
            pointInPoly(lx, ly, KNIGHT_HEAD_POLY) ||
            pointInPoly(lx, ly, KNIGHT_BASE_POLY)
          ) {
            r = kr;
            g = kg;
            b = kb;
          }

          // Knight eye & emerald spark
          if (Math.hypot(lx - 218, ly - 184) <= 12) {
            r = 15;
            g = 23;
            b = 42;
          }
          if (Math.hypot(lx - 222, ly - 181) <= 4.5) {
            r = 52;
            g = 211;
            b = 153;
          }

          // Emerald strategic accent bar
          if (pointInPoly(lx, ly, ACCENT_CHEVRON_POLY)) {
            const ta = Math.min(1, Math.max(0, (lx - 172) / 168));
            r = 16 * (1 - ta) + 52 * ta;
            g = 185 * (1 - ta) + 211 * ta;
            b = 129 * (1 - ta) + 153 * ta;
          }

          rAcc += r;
          gAcc += g;
          bAcc += b;
          aAcc += 255;
        }
      }

      const idx = (py * size + px) * 4;
      const denom = samples * samples;
      rgba[idx] = Math.round(rAcc / denom);
      rgba[idx + 1] = Math.round(gAcc / denom);
      rgba[idx + 2] = Math.round(bAcc / denom);
      rgba[idx + 3] = Math.round(aAcc / denom);
    }
  }

  return encodePng(size, size, rgba);
}

fs.writeFileSync(path.join(publicDir, 'icon.svg'), buildSvg(false), 'utf8');
fs.writeFileSync(path.join(publicDir, 'icon-192.png'), renderIconPng(192, false));
fs.writeFileSync(
  path.join(publicDir, 'icon-192-maskable.png'),
  renderIconPng(192, true),
);
fs.writeFileSync(path.join(publicDir, 'icon-512.png'), renderIconPng(512, false));
fs.writeFileSync(
  path.join(publicDir, 'icon-512-maskable.png'),
  renderIconPng(512, true),
);
fs.writeFileSync(
  path.join(publicDir, 'apple-touch-icon.png'),
  renderIconPng(180, false),
);

console.log('Generated SVG & PNG PWA icons in public/');
