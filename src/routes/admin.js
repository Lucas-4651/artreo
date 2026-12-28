'use strict';

const express = require('express');
const { q } = require('../db');
const data = require('../data');
const { validate } = require('../validate');
const { requireRole, rateLimit } = require('../middleware');
const { hashPassword, destroyUserSessions } = require('../auth');
const { removeImages } = require('../upload');
const { slugify, uniqueSlug, safePath } = require('../util');
const { t } = require('../i18n');

const router = express.Router();
router.use('/admin', requireRole('admin'));

/* --------------------------------- Aperçu ----------------------------------- */

router.get('/admin', async (req, res) => {
  const [stats, recentUsers, recentWorks, recentComments] = await Promise.all([
    data.siteStats(),
    q.all("SELECT id, name, email, role, status, city, created_at FROM users ORDER BY created_at DESC LIMIT 5"),
    data.latestArtworks(5),
    data.recentComments(6),
  ]);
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

router.get('/admin/utilisateurs', async (req, res) => {
  const { q: term = '', role = '', statut = '', page = 1 } = req.query;
  const result = await data.adminUsers({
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

router.post('/admin/utilisateurs', rateLimit({ name: 'admin-user', windowMs: 60_000, max: 20 }), async (req, res) => {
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
  if (await q.get('SELECT 1 AS x FROM users WHERE email = ?', email)) {
    return res.status(409).render('pages/admin/user-form', {
      title: t(req.lang, 'admin.newUser'),
      page: 'account',
      section: 'users',
      mode: 'create',
      values: req.body,
      errors: { email: t(req.lang, 'auth.errorEmailTaken') },
    });
  }

  await q.run(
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

router.get('/admin/utilisateurs/:id', async (req, res, next) => {
  const user = await data.userById(Number(req.params.id));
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

router.post('/admin/utilisateurs/:id', async (req, res, next) => {
  const user = await data.userById(Number(req.params.id));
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
  const clash = await q.get('SELECT id FROM users WHERE email = ? AND id <> ?', email, user.id);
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
    await destroyUserSessions(user.id, req.sessionToken); // déconnecte partout
    await q.run('UPDATE users SET password_hash = ? WHERE id = ?', hashPassword(values.password), user.id);
  }

  await q.run(
    `UPDATE users SET name = ?, email = ?, role = ?, status = ?, city = ?, bio = ?, updated_at = NOW()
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

router.post('/admin/utilisateurs/:id/statut', async (req, res, next) => {
  const user = await data.userById(Number(req.params.id));
  if (!user) return next();
  if (user.id === req.user.id) {
    res.flash('flash.ownAccount', {}, 'error');
    return res.redirect('/admin/utilisateurs');
  }
  const nextStatus = user.status === 'active' ? 'suspended' : 'active';
  await q.run('UPDATE users SET status = ?, updated_at = NOW() WHERE id = ?', nextStatus, user.id);
  if (nextStatus === 'suspended') await q.run('DELETE FROM sessions WHERE user_id = ?', user.id);
  res.flash(nextStatus === 'active' ? 'flash.reactivated' : 'flash.suspended');
  res.redirect('/admin/utilisateurs');
});

router.post('/admin/utilisateurs/:id/supprimer', async (req, res, next) => {
  const user = await data.userById(Number(req.params.id));
  if (!user) return next();
  if (user.id === req.user.id) {
    res.flash('flash.ownAccount', {}, 'error');
    return res.redirect('/admin/utilisateurs');
  }
  const admins = (await q.get("SELECT COUNT(*) AS n FROM users WHERE role = 'admin' AND status = 'active'")).n;
  if (user.role === 'admin' && admins <= 1) {
    res.flash('flash.adminProtected', {}, 'error');
    return res.redirect('/admin/utilisateurs');
  }
  const [covers, gallery] = await Promise.all([
    q.all('SELECT cover FROM artworks WHERE artist_id = ?', user.id),
    q.all(
      'SELECT i.path FROM artwork_images i JOIN artworks a ON a.id = i.artwork_id WHERE a.artist_id = ?',
      user.id,
    ),
  ]);
  await removeImages([...covers.map((row) => row.cover), ...gallery.map((row) => row.path), user.avatar, user.cover]);
  await q.run('DELETE FROM users WHERE id = ?', user.id);
  res.flash('flash.deleted');
  res.redirect('/admin/utilisateurs');
});

/* ---------------------------------- Œuvres ---------------------------------- */

router.get('/admin/oeuvres', async (req, res) => {
  const { q: term = '', statut = '', page = 1 } = req.query;
  const result = await data.adminWorks({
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

router.post('/admin/oeuvres/:id/statut', async (req, res) => {
  const work = await data.artworkById(Number(req.params.id));
  if (!work) {
    res.flash('err.notFound', {}, 'error');
    return res.redirect('/admin/oeuvres');
  }
  const status = ['draft', 'published', 'archived'].includes(req.body?.status) ? req.body.status : 'draft';
  await q.run("UPDATE artworks SET status = ?, updated_at = NOW() WHERE id = ?", status, work.id);
  res.flash(status === 'published' ? 'flash.published' : 'flash.updated');
  res.redirect(safePath(req.body?.return_to) || '/admin/oeuvres');
});

router.post('/admin/oeuvres/:id/une', async (req, res) => {
  const work = await data.artworkById(Number(req.params.id));
  if (!work) {
    res.flash('err.notFound', {}, 'error');
    return res.redirect('/admin/oeuvres');
  }
  const next = work.featured ? 0 : 1;
  await q.run('UPDATE artworks SET featured = ? WHERE id = ?', next, work.id);
  res.flash(next ? 'flash.featured' : 'flash.unfeatured');
  res.redirect(safePath(req.body?.return_to) || '/admin/oeuvres');
});

router.post('/admin/oeuvres/:id/supprimer', async (req, res) => {
  const work = await data.artworkById(Number(req.params.id));
  if (!work) {
    res.flash('err.notFound', {}, 'error');
    return res.redirect('/admin/oeuvres');
  }
  const images = await data.artworkImages(work.id);
  await removeImages([...images.map((img) => img.path), work.cover]);
  await q.run('DELETE FROM artworks WHERE id = ?', work.id);
  res.flash('flash.deleted');
  res.redirect('/admin/oeuvres');
});

/* -------------------------------- Catégories -------------------------------- */

router.get('/admin/categories', async (req, res) => {
  res.render('pages/admin/categories', {
    title: t(req.lang, 'admin.categories'),
    page: 'account',
    section: 'categories',
    categories: await data.categories(),
    errors: {},
    values: {},
    editing: null,
  });
});

router.post('/admin/categories', async (req, res) => {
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
      categories: await data.categories(),
      errors,
      values: req.body,
      editing: null,
    });
  }

  const slug = await uniqueSlug(values.name_fr, async (s) => !!(await q.get('SELECT 1 AS x FROM categories WHERE slug = ?', s)));
  await q.run('INSERT INTO categories (slug, name_fr, name_mg, position) VALUES (?, ?, ?, ?)', slug, values.name_fr, values.name_mg, values.position || 0);
  res.flash('flash.created');
  res.redirect('/admin/categories');
});

router.post('/admin/categories/:id', async (req, res) => {
  const category = await q.get('SELECT * FROM categories WHERE id = ?', Number(req.params.id));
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
      categories: await data.categories(),
      errors,
      values: { ...category, ...req.body },
      editing: category,
    });
  }

  const newSlug =
    slugify(values.name_fr) !== category.slug
      ? await uniqueSlug(values.name_fr, async (s) => !!(await q.get('SELECT 1 AS x FROM categories WHERE slug = ? AND id <> ?', s, category.id)))
      : category.slug;

  await q.run('UPDATE categories SET slug = ?, name_fr = ?, name_mg = ?, position = ? WHERE id = ?', newSlug, values.name_fr, values.name_mg, values.position || 0, category.id);
  res.flash('flash.updated');
  res.redirect('/admin/categories');
});

router.post('/admin/categories/:id/supprimer', async (req, res) => {
  await q.run('DELETE FROM categories WHERE id = ?', Number(req.params.id));
  res.flash('flash.deleted');
  res.redirect('/admin/categories');
});

/* ------------------------------- Commentaires -------------------------------- */

router.get('/admin/commentaires', async (req, res) => {
  const statut = ['visible', 'hidden'].includes(req.query.statut) ? req.query.statut : '';
  const result = await data.adminComments({ status: statut, page: req.query.page });
  res.render('pages/admin/comments', {
    title: t(req.lang, 'admin.comments'),
    page: 'account',
    section: 'comments',
    result,
    statut,
  });
});

router.post('/admin/commentaires/:id/statut', async (req, res) => {
  const comment = await q.get('SELECT * FROM comments WHERE id = ?', Number(req.params.id));
  if (!comment) {
    res.flash('err.notFound', {}, 'error');
    return res.redirect('/admin/commentaires');
  }
  const next = comment.status === 'visible' ? 'hidden' : 'visible';
  await q.run('UPDATE comments SET status = ? WHERE id = ?', next, comment.id);
  res.flash(next === 'visible' ? 'flash.visible' : 'flash.hidden');
  res.redirect(safePath(req.body?.return_to) || '/admin/commentaires');
});

router.post('/admin/commentaires/:id/supprimer', async (req, res) => {
  await q.run('DELETE FROM comments WHERE id = ?', Number(req.params.id));
  res.flash('flash.deleted');
  res.redirect('/admin/commentaires');
});

module.exports = router;
