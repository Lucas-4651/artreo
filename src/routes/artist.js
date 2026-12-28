'use strict';

const express = require('express');
const { q } = require('../db');
const data = require('../data');
const { validate } = require('../validate');
const { upload, saveImage, removeImage, removeImages } = require('../upload');
const { requireRole, verifyCsrf } = require('../middleware');
const { uniqueSlug, slugify, safePath } = require('../util');
const { t } = require('../i18n');

const router = express.Router();
router.use('/atelier', requireRole('artist'));

const slugExists = async (slug) => !!(await q.get('SELECT 1 AS x FROM artworks WHERE slug = ?', slug));

const ownWork = async (req) => {
  const work = await data.artworkById(Number(req.params.id));
  return work && work.artist_id === req.user.id ? work : null;
};

const workFields = (body, lang) =>
  validate(body, {
    title: ['required', ['min', 2], ['max', 140]],
    title_mg: [['max', 140]],
    description: [['max', 4000]],
    description_mg: [['max', 4000]],
    category_id: [['int']],
    year: [['int']],
    medium: [['max', 120]],
    medium_mg: [['max', 120]],
    dimensions: [['max', 80]],
    price: [['int']],
    status: [['in', ['draft', 'published']]],
  }, lang);

const formData = async (req) => ({
  categories: await data.categories(),
  values: req.body || {},
  errors: {},
  work: null,
  images: [],
});

/* --------------------------------- Atelier ---------------------------------- */

router.get('/atelier', async (req, res) => {
  const [stats, recentWorks, recentComments, unread] = await Promise.all([
    q.get(
      `SELECT
         (SELECT COUNT(*) FROM artworks WHERE artist_id = ?) AS works,
         (SELECT COUNT(*) FROM artworks WHERE artist_id = ? AND status = 'published') AS published,
         (SELECT COUNT(*) FROM artworks WHERE artist_id = ? AND status = 'draft') AS drafts,
         (SELECT COALESCE(SUM(views), 0) FROM artworks WHERE artist_id = ?) AS views,
         (SELECT COUNT(*) FROM favorites f JOIN artworks a ON a.id = f.artwork_id WHERE a.artist_id = ?) AS favorites,
         (SELECT COUNT(*) FROM comments cm JOIN artworks a ON a.id = cm.artwork_id WHERE a.artist_id = ? AND cm.status = 'visible') AS comments`,
      req.user.id,
      req.user.id,
      req.user.id,
      req.user.id,
      req.user.id,
      req.user.id,
    ),
    q.all(
      `SELECT a.*, (SELECT COUNT(*) FROM favorites f WHERE f.artwork_id = a.id) AS fav_count
         FROM artworks a WHERE a.artist_id = ? ORDER BY a.created_at DESC LIMIT 6`,
      req.user.id,
    ),
    q.all(
      `SELECT cm.*, u.name AS user_name, a.title AS artwork_title, a.slug AS artwork_slug
         FROM comments cm JOIN users u ON u.id = cm.user_id JOIN artworks a ON a.id = cm.artwork_id
        WHERE a.artist_id = ? ORDER BY cm.created_at DESC LIMIT 6`,
      req.user.id,
    ),
    data.unreadCount(req.user.id),
  ]);
  res.render('pages/artist/dashboard', {
    title: t(req.lang, 'dash.artistSpace'),
    page: 'account',
    section: 'overview',
    stats,
    recentWorks,
    recentComments,
    unread,
  });
});

router.get('/atelier/oeuvres', async (req, res) => {
  const status = ['draft', 'published', 'archived'].includes(req.query.statut) ? req.query.statut : '';
  const rows = await q.all(
    `SELECT a.*,
            (SELECT COUNT(*) FROM favorites f WHERE f.artwork_id = a.id) AS fav_count,
            (SELECT COUNT(*) FROM comments c WHERE c.artwork_id = a.id AND c.status = 'visible') AS comment_count,
            (SELECT COUNT(*) FROM artwork_images i WHERE i.artwork_id = a.id) AS image_count
       FROM artworks a
      WHERE a.artist_id = ? ${status ? 'AND a.status = ?' : ''}
      ORDER BY a.updated_at DESC`,
    ...(status ? [req.user.id, status] : [req.user.id]),
  );
  res.render('pages/artist/works', {
    title: t(req.lang, 'dash.myWorks'),
    page: 'account',
    section: 'works',
    works: rows,
    status,
  });
});

router.get('/atelier/oeuvres/nouvelle', async (req, res) => {
  res.render('pages/artist/work-form', {
    title: t(req.lang, 'dash.newWork'),
    page: 'account',
    section: 'works',
    mode: 'create',
    ...(await formData(req)),
  });
});

router.post(
  '/atelier/oeuvres',
  upload.fields([
    { name: 'cover', maxCount: 1 },
    { name: 'images', maxCount: 8 },
  ]),
  verifyCsrf,
  async (req, res) => {
    const { values, errors, ok } = workFields(req.body, req.lang);
    if (!ok) {
      return res.status(400).render('pages/artist/work-form', {
        title: t(req.lang, 'dash.newWork'),
        page: 'account',
        section: 'works',
        mode: 'create',
        ...(await formData(req)),
        errors,
      });
    }

    const status = values.status === 'published' ? 'published' : 'draft';
    const slug = await uniqueSlug(values.title, slugExists);
    const categoryId = values.category_id ? Number(values.category_id) : null;

    const { lastId } = await q.run(
      `INSERT INTO artworks (artist_id, category_id, title, title_mg, slug, description, description_mg,
                             year, medium, medium_mg, dimensions, price, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       RETURNING id`,
      req.user.id,
      categoryId,
      values.title,
      values.title_mg || null,
      slug,
      values.description || null,
      values.description_mg || null,
      values.year || null,
      values.medium || null,
      values.medium_mg || null,
      values.dimensions || null,
      values.price || null,
      status,
    );

    const coverFile = req.files?.cover?.[0];
    const galleryFiles = req.files?.images || [];
    let cover = null;
    if (coverFile) {
      cover = await saveImage(coverFile);
      if (!cover) {
        res.flash('flash.uploadInvalid', {}, 'error');
        return res.redirect(`/atelier/oeuvres/${lastId}`);
      }
    }
    for (let index = 0; index < galleryFiles.length; index += 1) {
      const saved = await saveImage(galleryFiles[index]);
      if (!saved) continue;
      await q.run('INSERT INTO artwork_images (artwork_id, path, position) VALUES (?, ?, ?)', lastId, saved, index);
      if (!cover) cover = saved;
    }
    if (cover) await q.run('UPDATE artworks SET cover = ? WHERE id = ?', cover, lastId);

    res.flash('flash.created');
    res.redirect(`/atelier/oeuvres/${lastId}`);
  },
);

router.get('/atelier/oeuvres/:id', async (req, res, next) => {
  const work = await ownWork(req);
  if (!work) return next();
  const [categories, images] = await Promise.all([data.categories(), data.artworkImages(work.id)]);
  res.render('pages/artist/work-form', {
    title: work.title,
    page: 'account',
    section: 'works',
    mode: 'edit',
    categories,
    values: work,
    errors: {},
    work,
    images,
  });
});

router.post(
  '/atelier/oeuvres/:id',
  upload.fields([
    { name: 'cover', maxCount: 1 },
    { name: 'images', maxCount: 8 },
  ]),
  verifyCsrf,
  async (req, res, next) => {
    const work = await ownWork(req);
    if (!work) return next();

    const { values, errors, ok } = workFields(req.body, req.lang);
    if (!ok) {
      const [categories, images] = await Promise.all([data.categories(), data.artworkImages(work.id)]);
      return res.status(400).render('pages/artist/work-form', {
        title: work.title,
        page: 'account',
        section: 'works',
        mode: 'edit',
        categories,
        values: { ...work, ...req.body },
        errors,
        work,
        images,
      });
    }

    let cover = work.cover;
    const coverFile = req.files?.cover?.[0];
    if (coverFile) {
      const saved = await saveImage(coverFile);
      if (!saved) {
        res.flash('flash.uploadInvalid', {}, 'error');
        return res.redirect(`/atelier/oeuvres/${work.id}`);
      }
      cover = saved;
    }

    const galleryFiles = req.files?.images || [];
    if (galleryFiles.length) {
      const start = (await q.get('SELECT COALESCE(MAX(position), -1) + 1 AS n FROM artwork_images WHERE artwork_id = ?', work.id)).n;
      for (let index = 0; index < galleryFiles.length; index += 1) {
        const saved = await saveImage(galleryFiles[index]);
        if (!saved) continue;
        await q.run('INSERT INTO artwork_images (artwork_id, path, position) VALUES (?, ?, ?)', work.id, saved, start + index);
        if (!cover) cover = saved;
      }
    }

    const newSlug =
      slugify(values.title) !== slugify(work.title) ? await uniqueSlug(values.title, slugExists) : work.slug;

    await q.run(
      `UPDATE artworks SET category_id = ?, title = ?, title_mg = ?, slug = ?, description = ?,
              description_mg = ?, year = ?, medium = ?, medium_mg = ?, dimensions = ?, price = ?,
              status = ?, cover = ?, updated_at = NOW()
        WHERE id = ?`,
      values.category_id ? Number(values.category_id) : null,
      values.title,
      values.title_mg || null,
      newSlug,
      values.description || null,
      values.description_mg || null,
      values.year || null,
      values.medium || null,
      values.medium_mg || null,
      values.dimensions || null,
      values.price || null,
      values.status === 'published' ? 'published' : 'draft',
      cover,
      work.id,
    );

    res.flash('flash.updated');
    res.redirect(`/atelier/oeuvres/${work.id}`);
  },
);

router.post('/atelier/oeuvres/:id/statut', async (req, res, next) => {
  const work = await ownWork(req);
  if (!work) return next();
  const action = req.body?.action;
  const nextStatus = action === 'publish' ? 'published' : action === 'archive' ? 'archived' : 'draft';
  await q.run('UPDATE artworks SET status = ?, updated_at = NOW() WHERE id = ?', nextStatus, work.id);
  res.flash(action === 'publish' ? 'flash.published' : action === 'archive' ? 'flash.updated' : 'flash.unpublished');
  res.redirect(safePath(req.body?.return_to) || '/atelier/oeuvres');
});

router.post('/atelier/oeuvres/:id/supprimer', async (req, res, next) => {
  const work = await ownWork(req);
  if (!work) return next();
  const images = await data.artworkImages(work.id);
  await removeImages([...images.map((img) => img.path), work.cover]);
  await q.run('DELETE FROM artworks WHERE id = ?', work.id);
  res.flash('flash.deleted');
  res.redirect('/atelier/oeuvres');
});

router.post('/atelier/oeuvres/:id/images', upload.array('images', 8), verifyCsrf, async (req, res, next) => {
  const work = await ownWork(req);
  if (!work) return next();
  const files = req.files || [];
  if (!files.length) {
    res.flash('flash.uploadInvalid', {}, 'error');
    return res.redirect(`/atelier/oeuvres/${work.id}`);
  }
  const start = (await q.get('SELECT COALESCE(MAX(position), -1) + 1 AS n FROM artwork_images WHERE artwork_id = ?', work.id)).n;
  let cover = work.cover;
  for (let index = 0; index < files.length; index += 1) {
    const saved = await saveImage(files[index]);
    if (!saved) continue;
    await q.run('INSERT INTO artwork_images (artwork_id, path, position) VALUES (?, ?, ?)', work.id, saved, start + index);
    if (!cover) cover = saved;
  }
  if (!work.cover && cover) await q.run('UPDATE artworks SET cover = ? WHERE id = ?', cover, work.id);
  res.flash('flash.saved');
  res.redirect(`/atelier/oeuvres/${work.id}`);
});

router.post('/atelier/images/:id/supprimer', async (req, res) => {
  const image = await q.get(
    `SELECT i.*, a.artist_id, a.cover, a.id AS work_id FROM artwork_images i
       JOIN artworks a ON a.id = i.artwork_id WHERE i.id = ?`,
    Number(req.params.id),
  );
  if (!image || image.artist_id !== req.user.id) {
    res.flash('flash.forbidden', {}, 'error');
    return res.redirect('/atelier/oeuvres');
  }
  await removeImage(image.path);
  await q.run('DELETE FROM artwork_images WHERE id = ?', image.id);
  if (image.cover === image.path) {
    const nextImage = await q.get('SELECT path FROM artwork_images WHERE artwork_id = ? ORDER BY position, id LIMIT 1', image.work_id);
    await q.run('UPDATE artworks SET cover = ? WHERE id = ?', nextImage?.path || null, image.work_id);
  }
  res.flash('flash.deleted');
  res.redirect(`/atelier/oeuvres/${image.work_id}`);
});

router.post('/atelier/images/:id/couverture', async (req, res) => {
  const image = await q.get(
    `SELECT i.*, a.artist_id FROM artwork_images i JOIN artworks a ON a.id = i.artwork_id WHERE i.id = ?`,
    Number(req.params.id),
  );
  if (!image || image.artist_id !== req.user.id) {
    res.flash('flash.forbidden', {}, 'error');
    return res.redirect('/atelier/oeuvres');
  }
  await q.run("UPDATE artworks SET cover = ?, updated_at = NOW() WHERE id = ?", image.path, image.artwork_id);
  res.flash('flash.saved');
  res.redirect(`/atelier/oeuvres/${image.artwork_id}`);
});

/* ------------------------------- Commentaires ------------------------------- */

router.get('/atelier/commentaires', async (req, res) => {
  const comments = await q.all(
    `SELECT cm.*, u.name AS user_name, u.avatar AS user_avatar, a.title AS artwork_title, a.slug AS artwork_slug
       FROM comments cm
       JOIN users u ON u.id = cm.user_id
       JOIN artworks a ON a.id = cm.artwork_id
      WHERE a.artist_id = ?
      ORDER BY cm.created_at DESC LIMIT 200`,
    req.user.id,
  );
  res.render('pages/artist/comments', {
    title: t(req.lang, 'admin.comments'),
    page: 'account',
    section: 'comments',
    comments,
  });
});

router.post('/atelier/commentaires/:id/statut', async (req, res) => {
  const comment = await q.get(
    `SELECT cm.* FROM comments cm JOIN artworks a ON a.id = cm.artwork_id WHERE cm.id = ? AND a.artist_id = ?`,
    Number(req.params.id),
    req.user.id,
  );
  if (!comment) {
    res.flash('flash.forbidden', {}, 'error');
    return res.redirect('/atelier/commentaires');
  }
  const next = comment.status === 'visible' ? 'hidden' : 'visible';
  await q.run('UPDATE comments SET status = ? WHERE id = ?', next, comment.id);
  res.flash(next === 'visible' ? 'flash.visible' : 'flash.hidden');
  res.redirect('/atelier/commentaires');
});

module.exports = router;
