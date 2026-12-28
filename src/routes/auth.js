'use strict';

const express = require('express');
const { q } = require('../db');
const { hashPassword, verifyPassword, createSession, destroySession, setSessionCookie, clearSessionCookie } = require('../auth');
const { validate } = require('../validate');
const { rateLimit } = require('../middleware');
const { t } = require('../i18n');
const { safePath } = require('../util');

const router = express.Router();

const safeNext = safePath;

const homeFor = (role) => (role === 'admin' ? '/admin' : role === 'artist' ? '/atelier' : '/moi');

router.get('/connexion', (req, res) => {
  if (req.user) return res.redirect(homeFor(req.user.role));
  // Contient un jeton CSRF : jamais mis en cache (ni navigateur, ni proxy).
  res.set('Cache-Control', 'private, no-store');
  res.render('pages/login', {
    title: t(req.lang, 'auth.loginTitle'),
    page: 'auth',
    next: safeNext(req.query.next) || '',
    values: {},
    errors: {},
  });
});

router.get('/rejoindre', (req, res) => {
  if (req.user) return res.redirect(homeFor(req.user.role));
  res.set('Cache-Control', 'private, no-store');
  res.render('pages/register', {
    title: t(req.lang, 'auth.registerTitle'),
    page: 'auth',
    values: {},
    errors: {},
  });
});

router.post(
  '/auth/connexion',
  rateLimit({ name: 'login', windowMs: 60_000, max: 10 }),
  async (req, res) => {
    const { values, errors, ok } = validate(req.body, {
      email: ['required', 'email', ['max', 160]],
      password: ['required', ['max', 200]],
    }, req.lang);

    const nextUrl = safeNext(req.body?.next);
    if (!ok) {
      return res.status(400).render('pages/login', {
        title: t(req.lang, 'auth.loginTitle'),
        page: 'auth',
        next: nextUrl || '',
        values,
        errors,
      });
    }

    const user = await q.get('SELECT * FROM users WHERE email = ?', values.email.toLowerCase());
    if (!user || !verifyPassword(values.password, user.password_hash)) {
      return res.status(401).render('pages/login', {
        title: t(req.lang, 'auth.loginTitle'),
        page: 'auth',
        next: nextUrl || '',
        values: { email: values.email },
        errors: { form: t(req.lang, 'auth.errorInvalid') },
      });
    }
    if (user.status !== 'active') {
      return res.status(403).render('pages/login', {
        title: t(req.lang, 'auth.loginTitle'),
        page: 'auth',
        next: nextUrl || '',
        values: { email: values.email },
        errors: { form: t(req.lang, 'auth.errorSuspended') },
      });
    }

    const { token } = await createSession(user.id);
    setSessionCookie(req, res, token);
    res.flash('flash.loginOk');
    res.redirect(nextUrl || homeFor(user.role));
  },
);

router.post(
  '/auth/rejoindre',
  rateLimit({ name: 'register', windowMs: 10 * 60_000, max: 8 }),
  async (req, res) => {
    const { values, errors, ok } = validate(req.body, {
      name: ['required', ['min', 2], ['max', 80]],
      email: ['required', 'email', ['max', 160]],
      password: ['required', ['min', 8], ['max', 200]],
      role: ['required', ['in', ['visitor', 'artist']]],
    }, req.lang);

    if (!ok) {
      return res.status(400).render('pages/register', {
        title: t(req.lang, 'auth.registerTitle'),
        page: 'auth',
        values,
        errors,
      });
    }

    const email = values.email.toLowerCase();
    if (await q.get('SELECT 1 AS x FROM users WHERE email = ?', email)) {
      return res.status(409).render('pages/register', {
        title: t(req.lang, 'auth.registerTitle'),
        page: 'auth',
        values: { name: values.name, email },
        errors: { email: t(req.lang, 'auth.errorEmailTaken') },
      });
    }

    const role = values.role === 'artist' ? 'artist' : 'visitor';
    const { lastId } = await q.run(
      `INSERT INTO users (name, email, password_hash, role, status)
       VALUES (?, ?, ?, ?, 'active')
       RETURNING id`,
      values.name,
      email,
      hashPassword(values.password),
      role,
    );

    const { token } = await createSession(lastId);
    setSessionCookie(req, res, token);
    res.flash('flash.registerOk');
    res.redirect(role === 'artist' ? '/atelier/oeuvres/nouvelle' : '/moi');
  },
);

router.post('/auth/sortir', async (req, res) => {
  await destroySession(req.sessionToken);
  clearSessionCookie(req, res);
  // Le jeton CSRF tourne à chaque déconnexion (pas de réutilisation).
  res.clearCookie('artreo_csrf', { path: '/' });
  res.flash('flash.logoutOk');
  res.redirect('/');
});

router.post('/lang', (req, res) => {
  const lang = req.body?.lang === 'mg' ? 'mg' : 'fr';
  res.cookie('artreo_lang', lang, { maxAge: 365 * 24 * 3600 * 1000, sameSite: 'lax', path: '/' });
  const back = safeNext(req.body?.next) || req.get('referer') || '/';
  res.redirect(back);
});

module.exports = router;
