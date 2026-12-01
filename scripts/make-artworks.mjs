'use strict';

/**
 * Génère 18 œuvres procédurales (SVG) pour la démo.
 * Chaque pièce est déterministe : même graine, même image.
 *
 *   node scripts/make-artworks.mjs
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(__dirname, '..', 'public', 'art');
fs.mkdirSync(OUT, { recursive: true });

const W = 800;
const H = 1000;

const C = {
  paper: '#F2E9DA',
  paperDeep: '#E7DAC4',
  bone: '#FBF6EC',
  ink: '#191310',
  inkSoft: '#4A3D34',
  terra: '#A94227',
  terraDeep: '#7F2F1B',
  ochre: '#CF9236',
  indigo: '#1D3557',
  indigoDeep: '#12233A',
  clay: '#8A5A3C',
  sage: '#6F7A5A',
  line: '#D8C9B2',
};

/* ------------------------------- Utilitaires ------------------------------ */

const mulberry32 = (seed) => () => {
  let t = (seed += 0x6d2b79f5);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

const round = (n) => Math.round(n * 10) / 10;

const grain = (id, seed, opacity = 0.5) => `
  <filter id="grain-${id}" x="0" y="0" width="100%" height="100%">
    <feTurbulence type="fractalNoise" baseFrequency="0.82" numOctaves="3" seed="${seed}" stitchTiles="stitch"/>
    <feColorMatrix type="saturate" values="0"/>
    <feComponentTransfer><feFuncA type="linear" slope="0.14"/></feComponentTransfer>
  </filter>
  <rect width="${W}" height="${H}" filter="url(#grain-${id})" opacity="${opacity}" style="mix-blend-mode:multiply"/>`;

const weave = (id, color = C.ink, opacity = 0.05) => `
  <pattern id="weave-${id}" width="14" height="14" patternUnits="userSpaceOnUse">
    <path d="M0 7h14M7 0v14" stroke="${color}" stroke-opacity="${opacity}" stroke-width="1"/>
  </pattern>`;

const zigzag = (id, color, opacity = 0.85, size = 22) => `
  <pattern id="zig-${id}" width="${size}" height="${size}" patternUnits="userSpaceOnUse">
    <path d="M0 ${size * 0.7} L${size / 2} ${size * 0.3} L${size} ${size * 0.7}" fill="none" stroke="${color}" stroke-width="2.4" stroke-opacity="${opacity}"/>
  </pattern>`;

const diamonds = (id, color, opacity = 0.9, size = 30) => `
  <pattern id="dia-${id}" width="${size}" height="${size}" patternUnits="userSpaceOnUse">
    <path d="M${size / 2} 2 L${size - 2} ${size / 2} L${size / 2} ${size - 2} L2 ${size / 2} Z" fill="none" stroke="${color}" stroke-width="2" stroke-opacity="${opacity}"/>
    <circle cx="${size / 2}" cy="${size / 2}" r="2" fill="${color}" fill-opacity="${opacity}"/>
  </pattern>`;

const svg = (id, label, body, extra = '') => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${label}">
<title>${label}</title>
${extra}
${body}
</svg>
`;

/* ------------------------------ 1. Marché --------------------------------- */

const marche = (id, rng, variant) => {
  const skies = [
    ['#E7B36A', '#A94227', '#1D3557'],
    ['#D9A05B', '#7F2F1B', '#12233A'],
    ['#EFC98F', '#B3542F', '#2B4A6F'],
  ][variant];
  const [skyTop, skyBottom, figure] = skies;

  const awnings = [
    { y: 280, h: 120 },
    { y: 470, h: 150 },
    { y: 690, h: 110 },
  ];

  const people = [];
  const count = 4 + variant;
  for (let i = 0; i < count; i += 1) {
    const x = 90 + i * (620 / count) + rng() * 30;
    const h = 210 + rng() * 90;
    const y = 830 - h;
    people.push(`
      <g opacity="${round(0.75 + rng() * 0.25)}">
        <circle cx="${round(x)}" cy="${round(y - 28)}" r="${round(22 + rng() * 8)}" fill="${figure}"/>
        <path d="M${round(x - 30)} 830 L${round(x - 22)} ${round(y + 20)} Q${round(x)} ${round(y - 6)} ${round(x + 22)} ${round(y + 20)} L${round(x + 30)} 830 Z" fill="${figure}"/>
      </g>`);
  }

  const stalls = awnings
    .map((a, i) => {
      const x = 40 + i * 90;
      return `
      <g>
        <rect x="${x}" y="${a.y}" width="${700 - i * 120}" height="${a.h}" fill="${C.paper}" opacity="0.12"/>
        <path d="M${x} ${a.y} h${700 - i * 120} l-40 ${a.h * 0.55} h-${620 - i * 120} Z" fill="${i % 2 ? C.terra : C.ochre}" opacity="0.55"/>
        <path d="M${x + 20} ${a.y + 8} h${660 - i * 120}" stroke="${C.bone}" stroke-opacity="0.4" stroke-width="3" stroke-dasharray="18 12"/>
      </g>`;
    })
    .join('');

  const goods = Array.from({ length: 14 }, () => {
    const x = 70 + rng() * 660;
    const y = 560 + rng() * 200;
    const r = 8 + rng() * 14;
    return `<circle cx="${round(x)}" cy="${round(y)}" r="${round(r)}" fill="${rng() > 0.5 ? C.ochre : C.bone}" opacity="${round(0.35 + rng() * 0.4)}"/>`;
  }).join('');

  return `
  <defs>
    <linearGradient id="sky-${id}" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${skyTop}"/>
      <stop offset="1" stop-color="${skyBottom}"/>
    </linearGradient>
    ${weave(id)}
    ${grain(id, id + 3, 0.45)}
  </defs>
  <rect width="${W}" height="${H}" fill="url(#sky-${id})"/>
  <rect width="${W}" height="${H}" fill="url(#weave-${id})"/>
  <circle cx="${variant === 2 ? 610 : 180}" cy="210" r="92" fill="${C.ochre}" opacity="0.85"/>
  <circle cx="${variant === 2 ? 610 : 180}" cy="210" r="118" fill="none" stroke="${C.bone}" stroke-opacity="0.28" stroke-width="2"/>
  ${stalls}
  <rect x="0" y="820" width="${W}" height="180" fill="${C.indigoDeep}" opacity="0.55"/>
  ${goods}
  ${people.join('')}
  <path d="M0 866 Q200 846 400 866 T800 862" fill="none" stroke="${C.bone}" stroke-opacity="0.22" stroke-width="2"/>
  `;
};

/* ------------------------------- 2. Lamba --------------------------------- */

const lamba = (id, rng, variant) => {
  const ground = [C.indigo, C.terraDeep, C.ink][variant];
  const bandA = [C.ochre, C.terra, C.sage][variant];
  const bandB = [C.paper, C.ochre, C.paperDeep][variant];

  const rows = [];
  let y = 40;
  while (y < 860) {
    const h = 34 + rng() * 58;
    const fill = rng() > 0.45 ? bandA : ground;
    const opacity = 0.45 + rng() * 0.4;
    rows.push(`<rect x="0" y="${round(y)}" width="${W}" height="${round(h)}" fill="${fill}" opacity="${round(opacity)}"/>`);
    if (rng() > 0.55) {
      rows.push(`<rect x="0" y="${round(y + h - 6)}" width="${W}" height="6" fill="${bandB}" opacity="0.75"/>`);
    }
    y += h;
  }

  const motif = variant === 0 ? `url(#zig-${id})` : variant === 1 ? `url(#dia-${id})` : `url(#weave-${id})`;
  const fringes = Array.from({ length: 46 }, (_, i) => {
    const x = i * (W / 46) + 4;
    const len = 38 + rng() * 26;
    return `<path d="M${round(x)} 940 v${round(len)}" stroke="${bandB}" stroke-opacity="0.65" stroke-width="2"/>`;
  }).join('');

  return `
  <defs>
    ${weave(id, C.bone, 0.06)}
    ${zigzag(id, bandB)}
    ${diamonds(id, bandB)}
    ${grain(id, id + 7, 0.4)}
  </defs>
  <rect width="${W}" height="${H}" fill="${ground}"/>
  ${rows.join('')}
  <rect x="40" y="250" width="${W - 80}" height="300" fill="${motif}" opacity="0.5"/>
  <rect x="0" y="900" width="${W}" height="40" fill="${bandB}" opacity="0.85"/>
  ${fringes}
  <path d="M0 220 h800" stroke="${bandB}" stroke-opacity="0.5" stroke-width="3"/>
  <path d="M0 780 h800" stroke="${bandB}" stroke-opacity="0.5" stroke-width="3"/>
  `;
};

/* -------------------------------- 3. Dunes -------------------------------- */

const dunes = (id, rng, variant) => {
  const sky = [C.indigoDeep, C.terraDeep, C.indigo][variant];
  const sun = [C.ochre, C.paper, C.terra][variant];
  const layers = [
    [C.clay, C.ochre, C.sage],
    [C.ochre, C.clay, C.inkSoft],
    [C.terra, C.ochre, C.indigoDeep],
  ][variant];

  const curves = layers
    .map((color, i) => {
      const base = 470 + i * 120;
      const amp = 60 + rng() * 50;
      const flip = rng() > 0.5 ? 1 : -1;
      return `<path d="M0 ${base} C 180 ${base - amp * flip}, 340 ${base + amp}, 520 ${base - amp * 0.6}, 800 ${base + amp * 0.3} L800 1000 L0 1000 Z" fill="${color}" opacity="${0.9 - i * 0.12}"/>`;
    })
    .join('');

  const birds = Array.from({ length: 4 + variant }, () => {
    const x = 120 + rng() * 560;
    const y = 130 + rng() * 160;
    const s = 8 + rng() * 10;
    return `<path d="M${round(x)} ${round(y)} q${round(s)} -${round(s * 0.8)} ${round(s * 2)} 0 M${round(x + s * 2)} ${round(y)} q${round(s)} -${round(s * 0.8)} ${round(s * 2)} 0" fill="none" stroke="${C.bone}" stroke-opacity="0.5" stroke-width="2"/>`;
  }).join('');

  return `
  <defs>
    <linearGradient id="dune-sky-${id}" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${sky}"/>
      <stop offset="1" stop-color="${variant === 1 ? C.ochre : C.terra}" stop-opacity="0.75"/>
    </linearGradient>
    ${grain(id, id + 11, 0.55)}
  </defs>
  <rect width="${W}" height="${H}" fill="url(#dune-sky-${id})"/>
  <circle cx="${variant === 2 ? 200 : 560}" cy="${variant === 1 ? 250 : 210}" r="${variant === 1 ? 130 : 96}" fill="${sun}" opacity="0.9"/>
  ${birds}
  ${curves}
  <path d="M0 700 Q 200 670 400 700 T800 692" fill="none" stroke="${C.bone}" stroke-opacity="0.35" stroke-width="2"/>
  `;
};

/* ------------------------------- 4. Vahiny --------------------------------- */

const vahiny = (id, rng, variant) => {
  const bg = [C.indigoDeep, C.terraDeep, C.ink][variant];
  const skin = [C.clay, C.ochre, C.terra][variant];
  const cloth = [C.ochre, C.paper, C.sage][variant];

  const rings = Array.from({ length: 7 }, (_, i) => {
    const r = 150 + i * 48;
    return `<circle cx="400" cy="430" r="${r}" fill="none" stroke="${C.bone}" stroke-opacity="${round(0.06 + i * 0.018)}" stroke-width="1.5"/>`;
  }).join('');

  const pattern = variant === 0 ? `url(#dia-${id})` : variant === 1 ? `url(#zig-${id})` : `url(#weave-${id})`;

  return `
  <defs>
    ${diamonds(id, C.ink, 0.6)}
    ${zigzag(id, C.ink, 0.6)}
    ${weave(id, C.ink, 0.08)}
    ${grain(id, id + 17, 0.5)}
  </defs>
  <rect width="${W}" height="${H}" fill="${bg}"/>
  ${rings}
  <circle cx="400" cy="408" r="150" fill="${skin}"/>
  <path d="M250 408 Q250 250 400 250 Q550 250 550 408 Q550 520 400 560 Q250 520 250 408 Z" fill="${skin}"/>
  <path d="M262 720 Q400 600 538 720 L590 1000 L210 1000 Z" fill="${cloth}"/>
  <path d="M262 720 Q400 600 538 720 L590 1000 L210 1000 Z" fill="${pattern}" opacity="0.65"/>
  <path d="M330 1000 L350 690 M470 1000 L450 690" stroke="${C.ink}" stroke-opacity="0.18" stroke-width="3"/>
  <path d="M250 760 Q400 690 550 760" fill="none" stroke="${C.ink}" stroke-opacity="0.4" stroke-width="3"/>
  <rect x="44" y="120" width="18" height="760" fill="${C.bone}" opacity="0.16"/>
  <rect x="738" y="120" width="18" height="760" fill="${C.bone}" opacity="0.16"/>
  <circle cx="400" cy="408" r="196" fill="none" stroke="${C.ochre}" stroke-opacity="0.55" stroke-width="2"/>
  `;
};

/* ------------------------------- 5. Aloalo -------------------------------- */

const aloalo = (id, rng, variant) => {
  const bg = [C.paper, C.paperDeep, C.bone][variant];
  const pole = [C.terraDeep, C.indigo, C.ink][variant];
  const accents = [C.ochre, C.terra, C.sage];

  const registers = [];
  let y = 120;
  const heights = [110, 90, 130, 90, 110, 80];
  heights.forEach((h, i) => {
    const w = 250 - (i % 2) * 40;
    const x = 400 - w / 2;
    const color = i % 2 === 0 ? pole : accents[variant];
    registers.push(`<rect x="${round(x)}" y="${y}" width="${round(w)}" height="${h}" fill="${color}"/>`);
    if (i % 3 === 0) {
      registers.push(`<path d="M${round(x)} ${y + h} L400 ${y + h + 46} L${round(x + w)} ${y + h} Z" fill="${color}"/>`);
    }
    if (i % 3 === 1) {
      registers.push(`<circle cx="400" cy="${y + h / 2}" r="${h * 0.3}" fill="${C.bone}" opacity="0.75"/>`);
    }
    if (i % 3 === 2) {
      registers.push(`<path d="M${round(x + 20)} ${y + h / 2} h${w - 40}" stroke="${C.bone}" stroke-width="4" stroke-dasharray="14 10" opacity="0.7"/>`);
    }
    y += h + 26;
  });

  const shadow = `<ellipse cx="470" cy="960" rx="190" ry="28" fill="${C.ink}" opacity="0.16"/>`;
  const sun = `<circle cx="660" cy="170" r="56" fill="${C.ochre}" opacity="0.9"/>`;

  return `
  <defs>
    ${weave(id, C.ink, 0.045)}
    ${grain(id, id + 23, 0.35)}
  </defs>
  <rect width="${W}" height="${H}" fill="${bg}"/>
  <rect width="${W}" height="${H}" fill="url(#weave-${id})"/>
  ${sun}
  ${shadow}
  <rect x="382" y="90" width="36" height="820" fill="${C.ink}" opacity="0.85"/>
  ${registers.join('')}
  <path d="M120 930 h560" stroke="${C.ink}" stroke-width="2" opacity="0.4"/>
  `;
};

/* ------------------------------ 6. Céramique ------------------------------- */

const ceramique = (id, rng, variant) => {
  const bg = [C.sage, C.paperDeep, C.indigoDeep][variant];
  const glaze = [C.bone, C.ochre, C.terra][variant];
  const accent = [C.terra, C.indigo, C.ochre][variant];
  const shadow = variant === 2 ? C.ink : C.inkSoft;

  const vessel = (cx, cy, rw, rh, fill, band) => `
    <g>
      <ellipse cx="${cx}" cy="${cy + rh * 0.95}" rx="${rw * 0.95}" ry="${rh * 0.12}" fill="${shadow}" opacity="0.22"/>
      <path d="M${cx - rw * 0.34} ${cy - rh * 0.8}
               Q${cx - rw} ${cy - rh * 0.1} ${cx - rw * 0.72} ${cy + rh * 0.5}
               Q${cx - rw * 0.4} ${cy + rh * 0.95} ${cx} ${cy + rh * 0.95}
               Q${cx + rw * 0.4} ${cy + rh * 0.95} ${cx + rw * 0.72} ${cy + rh * 0.5}
               Q${cx + rw} ${cy - rh * 0.1} ${cx + rw * 0.34} ${cy - rh * 0.8} Z" fill="${fill}"/>
      <ellipse cx="${cx}" cy="${cy - rh * 0.8}" rx="${rw * 0.34}" ry="${rh * 0.1}" fill="${accent}"/>
      <ellipse cx="${cx}" cy="${cy - rh * 0.8}" rx="${rw * 0.24}" ry="${rh * 0.06}" fill="${C.ink}" opacity="0.35"/>
      <path d="M${cx - rw * 0.62} ${cy + rh * 0.12} Q${cx} ${cy + rh * 0.34} ${cx + rw * 0.62} ${cy + rh * 0.12}" fill="none" stroke="${band}" stroke-width="8" opacity="0.55"/>
      <path d="M${cx - rw * 0.56} ${cy + rh * 0.42} Q${cx} ${cy + rh * 0.62} ${cx + rw * 0.56} ${cy + rh * 0.42}" fill="none" stroke="${band}" stroke-width="4" opacity="0.4"/>
      <path d="M${cx - rw * 0.3} ${cy - rh * 0.35} Q${cx - rw * 0.5} ${cy + rh * 0.1} ${cx - rw * 0.32} ${cy + rh * 0.45}" fill="none" stroke="${C.bone}" stroke-width="9" stroke-linecap="round" opacity="0.3"/>
    </g>`;

  return `
  <defs>
    ${weave(id, C.bone, 0.05)}
    ${grain(id, id + 29, 0.45)}
  </defs>
  <rect width="${W}" height="${H}" fill="${bg}"/>
  <rect width="${W}" height="${H}" fill="url(#weave-${id})"/>
  <circle cx="620" cy="210" r="86" fill="${C.ochre}" opacity="0.7"/>
  ${vessel(330, 590, 200, 260, glaze, accent)}
  ${vessel(600, 720, 130, 170, accent, glaze)}
  <path d="M80 900 Q400 860 720 900" fill="none" stroke="${C.bone}" stroke-opacity="0.25" stroke-width="2"/>
  <path d="M80 928 Q400 888 720 928" fill="none" stroke="${C.bone}" stroke-opacity="0.14" stroke-width="2"/>
  `;
};

/* --------------------------------- Sortie -------------------------------- */

const pieces = [
  { slug: 'marche', label: "Marché d'Analakely, 6 h", draw: marche },
  { slug: 'lamba', label: 'Lamba rouge de la Reine', draw: lamba },
  { slug: 'dunes', label: "Dunes de l'ouest", draw: dunes },
  { slug: 'vahiny', label: 'Vahiny', draw: vahiny },
  { slug: 'terre', label: 'Terre de rizière', draw: ceramique },
  { slug: 'portrait', label: 'Portrait de Rasoa', draw: vahiny },
  { slug: 'zebu', label: 'Zébu au crépuscule', draw: dunes },
  { slug: 'lamba-hauts', label: 'Lamba des hauts plateaux', draw: lamba },
  { slug: 'fianarantsoa', label: 'Fianarantsoa, saison des pluies', draw: dunes },
  { slug: 'aloalo', label: 'Aloalo', draw: aloalo },
  { slug: 'bol', label: 'Bol de vanille', draw: ceramique },
  { slug: 'vestiges', label: 'Vestiges de la côte', draw: dunes },
  { slug: 'tisserande', label: 'Tisserande', draw: vahiny },
  { slug: 'lamba-apparat', label: "Lamba d'apparat", draw: lamba },
  { slug: 'argile', label: 'Argile de Betafo', draw: ceramique },
  { slug: 'etude', label: 'Étude pour le marché', draw: marche },
  { slug: 'essai', label: 'Essai de lamba', draw: lamba },
  { slug: 'extra', label: 'Vue d’atelier', draw: aloalo },
];

pieces.forEach((piece, index) => {
  const rng = mulberry32(1000 + index * 97);
  const variant = index % 3;
  const id = String(index + 1).padStart(2, '0');
  const body = piece.draw(id, rng, variant);
  const content = svg(id, piece.label, body);
  const file = `work-${id}.svg`;
  fs.writeFileSync(path.join(OUT, file), content);
  console.log(`  ${file} — ${piece.label} (${(content.length / 1024).toFixed(1)} Ko)`);
});

console.log(`\n  ${pieces.length} œuvres générées dans public/art.`);
