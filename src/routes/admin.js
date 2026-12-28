'use strict';

const express = require('express');
const { q } = require('../db');
const data = require('../data');
const { validate } = require('../validate');
const { requireRole, rateLimit } = require('../middleware');
const { hashPassword, destroyUserSessions } = require('../auth');
const { removeImage } = require('../upload');
const { slugify, uniqueSlug, safePath } = require('../util');
const { t } = require('../i18n');

const router = express.Router();
router.use('/admin', requireRole('admin'));

/* --------------------------------- Aperçu ----------------------------------- */

router.get('/admin', (req, res) => {
  const stats = data.siteStats();
  const recentUsers = q.all(
    "SELECT id, name, email, role, status, city, created_at FROM users ORDER BY created_at DESC LIMIT 5",
  );
  const recentWorks = data.latestArtworks(5);
  const recentComments = data.recentComments(6);
  res.render('pages/admin/dashboard', {
    title: t(req.lang, 'dash.adminSpace'),
    page: 'account',
    section: 'overview',
    stats,
    recentUsers,
    recentWorks,
    recentComments,
  });
});

/* -------------------------------- Utilisateurs ------------------------------- */

router.get('/admin/utilisateurs', (req, res) => {
  const { q: term = '', role = '', statut = '', page = 1 } = req.query;
  const result = data.adminUsers({
    term: String(term).slice(0, 80),
    role: ['visitor', 'artist', 'admin'].includes(role) ? role : '',
    status: ['active', 'suspended'].includes(statut) ? statut : '',
    page,
  });
  res.render('pages/admin/users', {
    title: t(req.lang, 'admin.users'),
    page: 'account',
    section: 'users',
    result,
    term,
    role,
    statut,
  });
});

router.get('/admin/utilisateurs/nouveau', (req, res) => {
  res.render('pages/admin/user-form', {
    title: t(req.lang, 'admin.newUser'),
    page: 'account',
    section: 'users',
    mode: 'create',
    values: { role: 'visitor', status: 'active' },
    errors: {},
  });
});

router.post('/admin/utilisateurs', rateLimit({ name: 'admin-user', windowMs: 60_000, max: 20 }), (req, res) => {
  const { values, errors, ok } = validate(req.body, {
    name: ['required', ['min', 2], ['max', 80]],
    email: ['required', 'email', ['max', 160]],
    password: ['required', ['min', 8], ['max', 200]],
    role: ['required', ['in', ['visitor', 'artist', 'admin']]],
    status: [['in', ['active', 'suspended']]],
    city: [['max', 80]],
    bio: [['max', 1200]],
  }, req.lang);

  if (!ok) {
    return res.status(400).render('pages/admin/user-form', {
      title: t(req.lang, 'admin.newUser'),
      page: 'account',
      section: 'users',
      mode: 'create',
      values: req.body,
      errors,
    });
  }

  const email = values.email.toLowerCase();
  if (q.get('SELECT 1 AS x FROM users WHERE email = ?', email)) {
    return res.status(409).render('pages/admin/user-form', {
      title: t(req.lang, 'admin.newUser'),
      page: 'account',
      section: 'users',
      mode: 'create',
      values: req.body,
      errors: { email: t(req.lang, 'auth.errorEmailTaken') },
    });
  }

  q.run(
    `INSERT INTO users (name, email, password_hash, role, status, city, bio)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    values.name,
    email,
    hashPassword(values.password),
    values.role,
    values.status || 'active',
    values.city || null,
    values.bio || null,
  );
  res.flash('flash.created');
  res.redirect('/admin/utilisateurs');
});

router.get('/admin/utilisateurs/:id', (req, res, next) => {
  const user = data.userById(Number(req.params.id));
  if (!user) return next();
  res.render('pages/admin/user-form', {
    title: t(req.lang, 'admin.editUser', { name: user.name }),
    page: 'account',
    section: 'users',
    mode: 'edit',
    target: user,
    values: user,
    errors: {},
  });
});

router.post('/admin/utilisateurs/:id', (req, res, next) => {
  const user = data.userById(Number(req.params.id));
  if (!user) return next();

  const { values, errors, ok } = validate(req.body, {
    name: ['required', ['min', 2], ['max', 80]],
    email: ['required', 'email', ['max', 160]],
    role: ['required', ['in', ['visitor', 'artist', 'admin']]],
    status: [['in', ['active', 'suspended']]],
    city: [['max', 80]],
    bio: [['max', 1200]],
    password: [['min', 8], ['max', 200]],
  }, req.lang);

  if (!ok) {
    return res.status(400).render('pages/admin/user-form', {
      title: t(req.lang, 'admin.editUser', { name: user.name }),
      page: 'account',
      section: 'users',
      mode: 'edit',
      target: user,
      values: { ...user, ...req.body },
      errors,
    });
  }

  const email = values.email.toLowerCase();
  const clash = q.get('SELECT id FROM users WHERE email = ? AND id <> ?', email, user.id);
  if (clash) {
    return res.status(409).render('pages/admin/user-form', {
      title: t(req.lang, 'admin.editUser', { name: user.name }),
      page: 'account',
      section: 'users',
      mode: 'edit',
      target: user,
      values: { ...user, ...req.body },
      errors: { email: t(req.lang, 'auth.errorEmailTaken') },
    });
  }

  if (user.id === req.user.id && values.role !== 'admin') {
    values.role = 'admin';
  }
  if (user.id === req.user.id && values.status === 'suspended') {
    values.status = 'active';
  }

  if (values.password) {
    destroyUserSessions(user.id, req.sessionToken); // déconnecte partout
    q.run('UPDATE users SET password_hash = ? WHERE id = ?', hashPassword(values.password), user.id);
  }

  q.run(
    `UPDATE users SET name = ?, email = ?, role = ?, status = ?, city = ?, bio = ?, updated_at = datetime('now')
      WHERE id = ?`,
    values.name,
    email,
    values.role,
    values.status || 'active',
    values.city || null,
    values.bio || null,
    user.id,
  );
  res.flash('flash.updated');
  res.redirect('/admin/utilisateurs');
});

router.post('/admin/utilisateurs/:id/statut', (req, res, next) => {
  const user = data.userById(Number(req.params.id));
  if (!user) return next();
  if (user.id === req.user.id) {
    res.flash('flash.ownAccount', {}, 'error');
    return res.redirect('/admin/utilisateurs');
  }
  const nextStatus = user.status === 'active' ? 'suspended' : 'active';
  q.run("UPDATE users SET status = ?, updated_at = datetime('now') WHERE id = ?", nextStatus, user.id);
  if (nextStatus === 'suspended') q.run('DELETE FROM sessions WHERE user_id = ?', user.id);
  res.flash(nextStatus === 'active' ? 'flash.reactivated' : 'flash.suspended');
  res.redirect('/admin/utilisateurs');
});

router.post('/admin/utilisateurs/:id/supprimer', (req, res, next) => {
  const user = data.userById(Number(req.params.id));
  if (!user) return next();
  if (user.id === req.user.id) {
    res.flash('flash.ownAccount', {}, 'error');
    return res.redirect('/admin/utilisateurs');
  }
  const admins = q.get("SELECT COUNT(*) AS n FROM users WHERE role = 'admin' AND status = 'active'").n;
  if (user.role === 'admin' && admins <= 1) {
    res.flash('flash.adminProtected', {}, 'error');
    return res.redirect('/admin/utilisateurs');
  }
  q.all('SELECT cover FROM artworks WHERE artist_id = ?', user.id).forEach((row) => removeImage(row.cover));
  q.all(
    'SELECT i.path FROM artwork_images i JOIN artworks a ON a.id = i.artwork_id WHERE a.artist_id = ?',
    user.id,
  ).forEach((row) => removeImage(row.path));
  removeImage(user.avatar);
  removeImage(user.cover);
  q.run('DELETE FROM users WHERE id = ?', user.id);
  res.flash('flash.deleted');
  res.redirect('/admin/utilisateurs');
});

/* ---------------------------------- Œuvres ---------------------------------- */

router.get('/admin/oeuvres', (req, res) => {
  const { q: term = '', statut = '', page = 1 } = req.query;
  const result = data.adminWorks({
    term: String(term).slice(0, 80),
    status: ['draft', 'published', 'archived'].includes(statut) ? statut : '',
    page,
  });
  res.render('pages/admin/works', {
    title: t(req.lang, 'admin.works'),
    page: 'account',
    section: 'works',
    result,
    term,
    statut,
  });
});

router.post('/admin/oeuvres/:id/statut', (req, res) => {
  const work = data.artworkById(Number(req.params.id));
  if (!work) {
    res.flash('err.notFound', {}, 'error');
    return res.redirect('/admin/oeuvres');
  }
  const status = ['draft', 'published', 'archived'].includes(req.body.status) ? req.body.status : 'draft';
  q.run("UPDATE artworks SET status = ?, updated_at = datetime('now') WHERE id = ?", status, work.id);
  res.flash(status === 'published' ? 'flash.published' : 'flash.updated');
  res.redirect(safePath(req.body.return_to) || '/admin/oeuvres');
});

router.post('/admin/oeuvres/:id/une', (req, res) => {
  const work = data.artworkById(Number(req.params.id));
  if (!work) {
    res.flash('err.notFound', {}, 'error');
    return res.redirect('/admin/oeuvres');
  }
  const next = work.featured ? 0 : 1;
  q.run('UPDATE artworks SET featured = ? WHERE id = ?', next, work.id);
  res.flash(next ? 'flash.featured' : 'flash.unfeatured');
  res.redirect(safePath(req.body.return_to) || '/admin/oeuvres');
});

router.post('/admin/oeuvres/:id/supprimer', (req, res) => {
  const work = data.artworkById(Number(req.params.id));
  if (!work) {
    res.flash('err.notFound', {}, 'error');
    return res.redirect('/admin/oeuvres');
  }
  data.artworkImages(work.id).forEach((img) => removeImage(img.path));
  removeImage(work.cover);
  q.run('DELETE FROM artworks WHERE id = ?', work.id);
  res.flash('flash.deleted');
  res.redirect('/admin/oeuvres');
});

/* -------------------------------- Catégories -------------------------------- */

router.get('/admin/categories', (req, res) => {
  res.render('pages/admin/categories', {
    title: t(req.lang, 'admin.categories'),
    page: 'account',
    section: 'categories',
    categories: data.categories(),
    errors: {},
    values: {},
    editing: null,
  });
});

router.post('/admin/categories', (req, res) => {
  const { values, errors, ok } = validate(req.body, {
    name_fr: ['required', ['min', 2], ['max', 60]],
    name_mg: ['required', ['min', 2], ['max', 60]],
    position: [['int']],
  }, req.lang);

  if (!ok) {
    return res.status(400).render('pages/admin/categories', {
      title: t(req.lang, 'admin.categories'),
      page: 'account',
      section: 'categories',
      categories: data.categories(),
      errors,
      values: req.body,
      editing: null,
    });
  }

  const slug = uniqueSlug(values.name_fr, (s) => !!q.get('SELECT 1 AS x FROM categories WHERE slug = ?', s));
  q.run('INSERT INTO categories (slug, name_fr, name_mg, position) VALUES (?, ?, ?, ?)', slug, values.name_fr, values.name_mg, values.position || 0);
  res.flash('flash.created');
  res.redirect('/admin/categories');
});

router.post('/admin/categories/:id', (req, res) => {
  const category = q.get('SELECT * FROM categories WHERE id = ?', Number(req.params.id));
  if (!category) {
    res.flash('err.notFound', {}, 'error');
    return res.redirect('/admin/categories');
  }
  const { values, errors, ok } = validate(req.body, {
    name_fr: ['required', ['min', 2], ['max', 60]],
    name_mg: ['required', ['min', 2], ['max', 60]],
    position: [['int']],
  }, req.lang);

  if (!ok) {
    return res.status(400).render('pages/admin/categories', {
      title: t(req.lang, 'admin.categories'),
      page: 'account',
      section: 'categories',
      categories: data.categories(),
      errors,
      values: { ...category, ...req.body },
      editing: category,
    });
  }

  const newSlug =
    slugify(values.name_fr) !== category.slug
      ? uniqueSlug(values.name_fr, (s) => !!q.get('SELECT 1 AS x FROM categories WHERE slug = ? AND id <> ?', s, category.id))
      : category.slug;

  q.run('UPDATE categories SET slug = ?, name_fr = ?, name_mg = ?, position = ? WHERE id = ?', newSlug, values.name_fr, values.name_mg, values.position || 0, category.id);
  res.flash('flash.updated');
  res.redirect('/admin/categories');
});

router.post('/admin/categories/:id/supprimer', (req, res) => {
  q.run('DELETE FROM categories WHERE id = ?', Number(req.params.id));
  res.flash('flash.deleted');
  res.redirect('/admin/categories');
});

/* ------------------------------- Commentaires -------------------------------- */

router.get('/admin/commentaires', (req, res) => {
  const statut = ['visible', 'hidden'].includes(req.query.statut) ? req.query.statut : '';
  const result = data.adminComments({ status: statut, page: req.query.page });
  res.render('pages/admin/comments', {
    title: t(req.lang, 'admin.comments'),
    page: 'account',
    section: 'comments',
    result,
    statut,
  });
});

router.post('/admin/commentaires/:id/statut', (req, res) => {
  const comment = q.get('SELECT * FROM comments WHERE id = ?', Number(req.params.id));
  if (!comment) {
    res.flash('err.notFound', {}, 'error');
    return res.redirect('/admin/commentaires');
  }
  const next = comment.status === 'visible' ? 'hidden' : 'visible';
  q.run('UPDATE comments SET status = ? WHERE id = ?', next, comment.id);
  res.flash(next === 'visible' ? 'flash.visible' : 'flash.hidden');
  res.redirect(safePath(req.body.return_to) || '/admin/commentaires');
});

router.post('/admin/commentaires/:id/supprimer', (req, res) => {
  q.run('DELETE FROM comments WHERE id = ?', Number(req.params.id));
  res.flash('flash.deleted');
  res.redirect('/admin/commentaires');
});

module.exports = router;
