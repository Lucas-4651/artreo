'use strict';

const crypto = require('node:crypto');
const { t, LANGS, DEFAULT_LANG } = require('./i18n');
const { parseCookies, safeEqual, money, formatDate, timeAgo, pick, truncate, initials, colorFor } = require('./util');
const { SESSION_COOKIE, getSessionUser } = require('./auth');
const { q } = require('./db');
const data = require('./data');
const { icon } = require('./icons');

const LANG_COOKIE = 'artreo_lang';
const CSRF_COOKIE = 'artreo_csrf';
const FLASH_COOKIE = 'artreo_flash';

const securityHeaders = (req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
  res.setHeader('X-Permitted-Cross-Domain-Policies', 'none');
  res.setHeader('Permissions-Policy', 'geolocation=(), microphone=(), camera=(), payment=()');
  res.setHeader(
    'Content-Security-Policy',
    [
      "default-src 'self'",
      "base-uri 'self'",
      "object-src 'none'",
      "frame-ancestors 'none'",
      "form-action 'self'",
      "script-src 'self'",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob:",
      "font-src 'self'",
      "connect-src 'self'",
      "manifest-src 'self'",
      "worker-src 'self'",
      "media-src 'self'",
    ].join('; '),
  );
  if (req.secure || req.get('x-forwarded-proto') === 'https') {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  next();
};

const cookies = (req, res, next) => {
  req.cookies = parseCookies(req.headers.cookie || '');
  next();
};

const language = (req, res, next) => {
  const fromQuery = req.query?.lang;
  const lang = LANGS.includes(fromQuery)
    ? fromQuery
    : LANGS.includes(req.cookies[LANG_COOKIE])
      ? req.cookies[LANG_COOKIE]
      : DEFAULT_LANG;
  req.lang = lang;
  if (fromQuery && LANGS.includes(fromQuery)) {
    res.cookie(LANG_COOKIE, lang, { maxAge: 365 * 24 * 3600 * 1000, sameSite: 'lax', path: '/' });
  }
  next();
};

const sessionUser = async (req, res, next) => {
  try {
    const token = req.cookies[SESSION_COOKIE];
    const user = token ? await getSessionUser(token) : null;
    req.sessionToken = token || null;
    req.user = user
      ? {
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
          avatar: user.avatar,
          cover: user.cover,
          bio: user.bio,
          bio_mg: user.bio_mg,
          city: user.city,
          phone: user.phone,
          website: user.website,
          instagram: user.instagram,
          facebook: user.facebook,
          created_at: user.created_at,
        }
      : null;
    req.csrf = user?.csrf || null;
    next();
  } catch (error) {
    next(error);
  }
};

// Le jeton CSRF n'est émis que là où il sert : pages authentifiées (formulaires,
// en-tête X-CSRF-Token) et formulaires de connexion / inscription. Les pages
// publiques restent ainsi sans jeton et donc sûres à mettre en cache.
const ANON_CSRF_PATHS = new Set(['/connexion', '/rejoindre']);

const ensureCsrf = (req, res, next) => {
  if (!req.user && !ANON_CSRF_PATHS.has(req.path)) {
    req.csrfToken = null;
    res.locals.csrf = null;
    return next();
  }

  let token = req.cookies[CSRF_COOKIE];
  if (!token || token.length < 20) {
    token = crypto.randomBytes(24).toString('hex');
    res.cookie(CSRF_COOKIE, token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: req.secure || req.get('x-forwarded-proto') === 'https',
      path: '/',
      maxAge: 12 * 3600 * 1000,
    });
  }
  req.csrfToken = token;
  res.locals.csrf = token;
  next();
};

// Seules ces routes passent par multer : leur jeton est vérifié APRÈS, par verifyCsrf.
const UPLOAD_PATHS = /^\/(atelier\/oeuvres(\/\d+(\/images)?)?|moi\/profil)\/?$/i;

const verifyCsrf = (req, res, next) => {
  if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) return next();
  const sent = req.body?._csrf || req.get('x-csrf-token') || '';
  const stored = req.cookies[CSRF_COOKIE] || '';
  if (!sent || !stored || !safeEqual(sent, stored)) {
    const wantsJson = req.accepts(['html', 'json']) === 'json' || req.path.startsWith('/api/');
    if (wantsJson) return res.status(419).json({ ok: false, error: 'csrf' });
    res.flash?.('flash.csrf', {}, 'error');
    return res.redirect(req.get('referer') || '/');
  }
  next();
};

const csrfCheck = (req, res, next) => {
  if (req.is('multipart/form-data') && UPLOAD_PATHS.test(req.path)) return next();
  return verifyCsrf(req, res, next);
};

const flash = (req, res, next) => {
  res.flash = (key, vars = {}, type = 'ok') => {
    res.cookie(FLASH_COOKIE, JSON.stringify({ k: key, v: vars, type }), {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      maxAge: 60 * 1000,
    });
  };
  const raw = req.cookies[FLASH_COOKIE];
  if (raw) {
    try {
      const data = JSON.parse(raw);
      res.locals.flash = { text: t(req.lang, data.k, data.v), type: data.type === 'error' ? 'error' : 'ok' };
      res.clearCookie(FLASH_COOKIE, { path: '/' });
    } catch {
      res.clearCookie(FLASH_COOKIE, { path: '/' });
    }
  }
  next();
};

const locals = async (req, res, next) => {
  try {
    res.locals.lang = req.lang;
    res.locals.otherLang = req.lang === 'fr' ? 'mg' : 'fr';
    res.locals.t = (key, vars) => t(req.lang, key, vars);
    res.locals.user = req.user;
    res.locals.path = req.path;
    res.locals.query = req.query || {};
    // Valeurs par défaut pour les vues d’erreur (rendues hors route).
    res.locals.page = 'default';
    res.locals.title = '';
    res.locals.description = '';
    res.locals.year = new Date().getFullYear();
    res.locals.h = { money, formatDate, timeAgo, pick, truncate, initials, colorFor };
    res.locals.money = money;
    res.locals.formatDate = formatDate;
    res.locals.timeAgo = timeAgo;
    res.locals.pick = pick;
    res.locals.truncate = truncate;
    res.locals.initials = initials;
    res.locals.colorFor = colorFor;
    res.locals.icon = icon;
    const [navCategories, favRows, unreadRow] = await Promise.all([
      data.categories(),
      req.user ? q.all('SELECT artwork_id FROM favorites WHERE user_id = ?', req.user.id) : Promise.resolve([]),
      req.user
        ? q.get('SELECT COUNT(*) AS n FROM messages WHERE to_artist_id = ? AND read_at IS NULL', req.user.id)
        : Promise.resolve({ n: 0 }),
    ]);
    res.locals.navCategories = navCategories;
    res.locals.favIds = new Set(favRows.map((r) => r.artwork_id));
    res.locals.currentUrl = req.originalUrl;
    res.locals.qs = (overrides = {}) => {
      const merged = { ...req.query, ...overrides };
      const params = new URLSearchParams();
      for (const [key, value] of Object.entries(merged)) {
        if (value === undefined || value === null || value === '') continue;
        params.set(key, String(value));
      }
      const str = params.toString();
      return str ? `?${str}` : '';
    };
    res.locals.active = (base) =>
      base === '/' ? req.path === '/' : req.path === base || req.path.startsWith(`${base}/`);
    res.locals.site = {
      name: "Art'reo",
      tagline: t(req.lang, 'meta.tagline'),
      url: process.env.SITE_URL || 'http://localhost:3000',
    };
    res.locals.unread = unreadRow.n;
    if (req.user) res.setHeader('Cache-Control', 'private, no-store');
    next();
  } catch (error) {
    next(error);
  }
};

const rateLimit = ({ windowMs = 60_000, max = 10, name = 'global', json = false } = {}) => {
  const hits = new Map();
  const timer = setInterval(() => {
    const now = Date.now();
    for (const [key, entry] of hits) if (entry.reset < now) hits.delete(key);
  }, Math.min(windowMs, 60_000));
  timer.unref?.();

  return (req, res, next) => {
    const key = `${name}:${req.ip}`;
    const now = Date.now();
    const entry = hits.get(key);
    if (!entry || entry.reset < now) {
      hits.set(key, { count: 1, reset: now + windowMs });
      return next();
    }
    entry.count += 1;
    if (entry.count > max) {
      res.setHeader('Retry-After', Math.ceil((entry.reset - now) / 1000));
      if (json || req.path.startsWith('/api/')) return res.status(429).json({ ok: false, error: 'rate' });
      res.flash?.('flash.rateLimited', {}, 'error');
      return res.redirect(req.get('referer') || '/');
    }
    next();
  };
};

const requireAuth = (req, res, next) => {
  if (!req.user) {
    res.flash?.('flash.unauthorized', {}, 'error');
    return res.redirect(`/connexion?next=${encodeURIComponent(req.originalUrl)}`);
  }
  next();
};

const requireRole =
  (...roles) =>
  (req, res, next) => {
    if (!req.user) {
      res.flash?.('flash.unauthorized', {}, 'error');
      return res.redirect(`/connexion?next=${encodeURIComponent(req.originalUrl)}`);
    }
    if (!roles.includes(req.user.role)) {
      return res.status(403).render('pages/error', {
        title: t(req.lang, 'flash.forbidden'),
        code: 403,
        message: t(req.lang, 'flash.forbidden'),
      });
    }
    next();
  };

const notFound = (req, res) => {
  res.status(404).render('pages/error', {
    title: t(req.lang, 'misc.notFoundTitle'),
    code: 404,
    message: t(req.lang, 'misc.notFoundBody'),
  });
};

module.exports = {
  securityHeaders,
  cookies,
  language,
  sessionUser,
  ensureCsrf,
  csrfCheck,
  verifyCsrf,
  flash,
  locals,
  rateLimit,
  requireAuth,
  requireRole,
  notFound,
  CSRF_COOKIE,
  LANG_COOKIE,
};
