'use strict';

const crypto = require('node:crypto');

const PALETTE = ['#A94227', '#1D3557', '#CF9236', '#6F7A5A', '#8A5A3C', '#7F2F1B'];

const escapeHtml = (s = '') =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const stripTags = (s = '') => String(s).replace(/<[^>]*>/g, ' ');

const slugify = (input = '') =>
  String(input)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64) || 'sans-titre';

const randomId = (n = 6) => crypto.randomBytes(n).toString('hex');

const uniqueSlug = async (base, exists) => {
  const slug = slugify(base);
  if (!(await exists(slug))) return slug;
  return `${slug}-${randomId(3)}`;
};

const truncate = (s = '', n = 160) => {
  const t = stripTags(s).trim().replace(/\s+/g, ' ');
  return t.length > n ? `${t.slice(0, n - 1).trimEnd()}…` : t;
};

const money = (value) => {
  if (value === null || value === undefined || value === '') return null;
  return `${new Intl.NumberFormat('fr-FR').format(Number(value)).replace(/\u202f|\u00a0/g, ' ')} Ar`;
};

const MONTHS = {
  fr: ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'],
  mg: ['Janoary', 'Febroary', 'Martsa', 'Aprily', 'Mey', 'Jona', 'Jolay', 'Aogositra', 'Septambra', 'Oktobra', 'Novambra', 'Desambra'],
};

const toDate = (v) => {
  if (!v) return null;
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? null : v;
  const str = String(v);
  const hasZone = /Z$|[+-]\d{2}:?\d{2}$/.test(str);
  const d = new Date(str.includes('T') || str.includes(' ') ? `${str.replace(' ', 'T')}${hasZone ? '' : 'Z'}` : `${str}T00:00:00Z`);
  return Number.isNaN(d.getTime()) ? null : d;
};

const formatDate = (v, lang = 'fr', withYear = true) => {
  const d = toDate(v);
  if (!d) return '';
  const months = MONTHS[lang] || MONTHS.fr;
  return `${d.getUTCDate()} ${months[d.getUTCMonth()]}${withYear ? ` ${d.getUTCFullYear()}` : ''}`;
};

const timeAgo = (v, lang = 'fr') => {
  const d = toDate(v);
  if (!d) return '';
  const secs = Math.max(1, Math.floor((Date.now() - d.getTime()) / 1000));
  const labels = {
    fr: { s: 's', min: 'min', h: 'h', d: 'j' },
    mg: { s: 'seg', min: 'min', h: 'ora', d: 'andro' },
  }[lang] || { s: 's', min: 'min', h: 'h', d: 'j' };
  const table = [
    [60, 1, 's'],
    [3600, 60, 'min'],
    [86400, 3600, 'h'],
    [604800, 86400, 'd'],
  ];
  for (const [limit, div, key] of table) {
    if (secs < limit) {
      const n = Math.max(1, Math.floor(secs / div));
      return lang === 'mg' ? `${n} ${labels[key]} lasa` : `il y a ${n} ${labels[key]}`;
    }
  }
  return formatDate(v, lang);
};

const initials = (name = '') =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0] || '')
    .join('')
    .toUpperCase();

const colorFor = (seed = '') => {
  let h = 0;
  for (let i = 0; i < seed.length; i += 1) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return PALETTE[h % PALETTE.length];
};

const pick = (row, field, lang) => {
  if (!row) return '';
  const fr = row[`${field}_fr`] ?? row[field];
  const mg = row[`${field}_mg`];
  if (lang === 'mg') return mg || fr || '';
  return fr || mg || '';
};

const paginate = (total, page, perPage) => {
  const pages = Math.max(1, Math.ceil(total / perPage));
  const current = Math.min(Math.max(1, Number(page) || 1), pages);
  return {
    total,
    pages,
    current,
    perPage,
    offset: (current - 1) * perPage,
    hasPrev: current > 1,
    hasNext: current < pages,
  };
};

const parseCookies = (header = '') => {
  const out = {};
  header.split(';').forEach((part) => {
    const idx = part.indexOf('=');
    if (idx < 0) return;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (!key) return;
    try {
      out[key] = decodeURIComponent(val);
    } catch {
      out[key] = val;
    }
  });
  return out;
};

const safeEqual = (a = '', b = '') => {
  const ba = Buffer.from(String(a));
  const bb = Buffer.from(String(b));
  if (ba.length !== bb.length) return false;
  return crypto.timingSafeEqual(ba, bb);
};

// Chemin local uniquement : refuse « //site », « /\site » et les URL complètes.
const safePath = (v) => (typeof v === 'string' && /^\/(?![\/\\])[^\\\x00-\x1f]*$/.test(v) ? v : null);

const hashToken = (token) => crypto.createHash('sha256').update(token).digest('hex');

module.exports = {
  PALETTE,
  escapeHtml,
  stripTags,
  slugify,
  uniqueSlug,
  randomId,
  truncate,
  money,
  formatDate,
  timeAgo,
  initials,
  colorFor,
  pick,
  paginate,
  parseCookies,
  safeEqual,
  hashToken,
  safePath,
};
