'use strict';

/**
 * Génère les icônes PWA sans dépendance native.
 * Encodeur PNG minimal (zlib) + tracé procédural de la marque Art'reo.
 *
 *   node scripts/make-icons.mjs
 */

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const OUT = path.join(__dirname, '..', 'public', 'icons');
fs.mkdirSync(OUT, { recursive: true });

/* ---------------------------------- PNG ---------------------------------- */

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

const crc32 = (buffer) => {
  let c = 0xffffffff;
  for (let i = 0; i < buffer.length; i += 1) c = CRC_TABLE[(c ^ buffer[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};

const chunk = (type, data) => {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([length, body, crc]);
};

const encodePng = (width, height, rgba) => {
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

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
  for (let y = 0; y < height; y += 1) {
    raw[y * (stride + 1)] = 0;
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, y * stride + stride);
  }

  return Buffer.concat([
    signature,
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
};

/* -------------------------------- Tracé ---------------------------------- */

const hex = (value) => {
  const clean = value.replace('#', '');
  return [parseInt(clean.slice(0, 2), 16), parseInt(clean.slice(2, 4), 16), parseInt(clean.slice(4, 6), 16), 255];
};

const makeCanvas = (size, color) => {
  const rgba = Buffer.alloc(size * size * 4);
  const [r, g, b, a] = hex(color);
  for (let i = 0; i < size * size; i += 1) {
    rgba[i * 4] = r;
    rgba[i * 4 + 1] = g;
    rgba[i * 4 + 2] = b;
    rgba[i * 4 + 3] = a;
  }
  return rgba;
};

const paint = (rgba, size, x, y, color) => {
  if (x < 0 || y < 0 || x >= size || y >= size) return;
  const index = (y * size + x) * 4;
  const [r, g, b] = hex(color);
  rgba[index] = r;
  rgba[index + 1] = g;
  rgba[index + 2] = b;
  rgba[index + 3] = 255;
};

const fillCircle = (rgba, size, cx, cy, radius, color) => {
  const r2 = radius * radius;
  const minX = Math.max(0, Math.floor(cx - radius));
  const maxX = Math.min(size - 1, Math.ceil(cx + radius));
  const minY = Math.max(0, Math.floor(cy - radius));
  const maxY = Math.min(size - 1, Math.ceil(cy + radius));
  for (let y = minY; y <= maxY; y += 1) {
    for (let x = minX; x <= maxX; x += 1) {
      const dx = x - cx;
      const dy = y - cy;
      if (dx * dx + dy * dy <= r2) paint(rgba, size, x, y, color);
    }
  }
};

const strokeSegment = (rgba, size, x0, y0, x1, y1, width, color) => {
  const radius = width / 2;
  const minX = Math.max(0, Math.floor(Math.min(x0, x1) - radius - 1));
  const maxX = Math.min(size - 1, Math.ceil(Math.max(x0, x1) + radius + 1));
  const minY = Math.max(0, Math.floor(Math.min(y0, y1) - radius - 1));
  const maxY = Math.min(size - 1, Math.ceil(Math.max(y0, y1) + radius + 1));
  const dx = x1 - x0;
  const dy = y1 - y0;
  const lengthSq = dx * dx + dy * dy || 1;
  const r2 = radius * radius;

  for (let y = minY; y <= maxY; y += 1) {
    for (let x = minX; x <= maxX; x += 1) {
      const t = Math.max(0, Math.min(1, ((x - x0) * dx + (y - y0) * dy) / lengthSq));
      const px = x0 + t * dx;
      const py = y0 + t * dy;
      const ddx = x - px;
      const ddy = y - py;
      if (ddx * ddx + ddy * ddy <= r2) paint(rgba, size, x, y, color);
    }
  }
};

const strokeRect = (rgba, size, x, y, w, h, width, color) => {
  strokeSegment(rgba, size, x, y, x + w, y, width, color);
  strokeSegment(rgba, size, x + w, y, x + w, y + h, width, color);
  strokeSegment(rgba, size, x + w, y + h, x, y + h, width, color);
  strokeSegment(rgba, size, x, y + h, x, y, width, color);
};

const downsample = (source, size, factor) => {
  const outSize = size / factor;
  const out = Buffer.alloc(outSize * outSize * 4);
  const samples = factor * factor;

  for (let y = 0; y < outSize; y += 1) {
    for (let x = 0; x < outSize; x += 1) {
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      for (let sy = 0; sy < factor; sy += 1) {
        for (let sx = 0; sx < factor; sx += 1) {
          const index = ((y * factor + sy) * size + (x * factor + sx)) * 4;
          r += source[index];
          g += source[index + 1];
          b += source[index + 2];
          a += source[index + 3];
        }
      }
      const index = (y * outSize + x) * 4;
      out[index] = Math.round(r / samples);
      out[index + 1] = Math.round(g / samples);
      out[index + 2] = Math.round(b / samples);
      out[index + 3] = Math.round(a / samples);
    }
  }

  return out;
};

/* -------------------------------- Dessin --------------------------------- */

const PAPER = '#F2E9DA';
const BONE = '#FBF6EC';
const INK = '#191310';
const TERRACOTTA = '#A94227';
const OCHRE = '#CF9236';

const drawMark = ({ size = 512, background = PAPER, frame = true, palette = {} }) => {
  const colors = {
    ink: palette.ink || INK,
    terra: palette.terra || TERRACOTTA,
    sun: palette.sun || OCHRE,
    ...palette,
  };

  const ss = 4;
  const big = size * ss;
  const rgba = makeCanvas(big, background);
  const u = (value) => value * big;

  if (frame) {
    strokeRect(rgba, big, u(0.115), u(0.115), u(0.77), u(0.77), u(0.032), colors.ink);
  }

  fillCircle(rgba, big, u(0.5), u(0.52), u(0.235), colors.sun);

  // A extérieur
  strokeSegment(rgba, big, u(0.305), u(0.755), u(0.5), u(0.275), u(0.03), colors.ink);
  strokeSegment(rgba, big, u(0.5), u(0.275), u(0.695), u(0.755), u(0.03), colors.ink);
  // A intérieur
  strokeSegment(rgba, big, u(0.405), u(0.755), u(0.5), u(0.565), u(0.026), colors.terra);
  strokeSegment(rgba, big, u(0.5), u(0.565), u(0.595), u(0.755), u(0.026), colors.terra);
  // Barre de base
  strokeSegment(rgba, big, u(0.25), u(0.805), u(0.75), u(0.805), u(0.017), colors.ink);

  return downsample(rgba, big, ss);
};

const write = (name, buffer) => {
  fs.writeFileSync(path.join(OUT, name), buffer);
  console.log(`  ${name} — ${(buffer.length / 1024).toFixed(1)} Ko`);
};

const save = (name, size, options) => {
  write(name, encodePng(size, size, drawMark({ size, ...options })));
};

save('icon-192.png', 192);
save('icon-512.png', 512);
save('icon-180.png', 180);
save('icon-32.png', 32);
save('icon-maskable-512.png', 512, {
  background: TERRACOTTA,
  frame: false,
  palette: { ink: BONE, terra: '#F2E9DA', sun: '#E8B45A' },
});

const favicon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="32" height="32" role="img" aria-label="Art’reo">
<rect width="32" height="32" fill="${PAPER}"/>
<rect x="3.6" y="3.6" width="24.8" height="24.8" fill="none" stroke="${INK}" stroke-width="1.2"/>
<circle cx="16" cy="16.6" r="7.4" fill="${OCHRE}"/>
<path d="M9.8 24.2 16 8.8l6.2 15.4M13 24.2l3-6.2 3 6.2" fill="none" stroke="${INK}" stroke-width="1.6"/>
<path d="M8 25.8h16" stroke="${INK}" stroke-width="1.2"/>
</svg>
`;

fs.writeFileSync(path.join(OUT, 'favicon.svg'), favicon);
console.log('  favicon.svg');

console.log('\n  Icônes Art’reo générées.');
