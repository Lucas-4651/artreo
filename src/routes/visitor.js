'use strict';

const express = require('express');
const { q } = require('../db');
const data = require('../data');
const { validate } = require('../validate');
const { upload, saveImage, removeImage, removeImages } = require('../upload');
const { requireAuth, rateLimit, verifyCsrf } = require('../middleware');
const { hashPassword, verifyPassword, destroyUserSessions, clearSessionCookie } = require('../auth');
const { t } = require('../i18n');
const { safePath } = require('../util');

const router = express.Router();
router.use(['/moi', '/commentaires', '/messages'], requireAuth);

const backTo = (req) => (req.get('referer') && req.get('referer').startsWith(req.protocol + '://' + req.get('host')) ? req.get('referer') : '/moi');

/* ---------------------------------- Accueil --------------------------------- */

router.get('/moi', async (req, res) => {
  const [favorites, comments, unread, sent, recentComments] = await Promise.all([
    q.get('SELECT COUNT(*) AS n FROM favorites WHERE user_id = ?', req.user.id),
    q.get('SELECT COUNT(*) AS n FROM comments WHERE user_id = ?', req.user.id),
    data.unreadCount(req.user.id),
    q.get('SELECT COUNT(*) AS n FROM messages WHERE from_user_id = ?', req.user.id),
    q.all(
      `SELECT cm.*, a.title AS artwork_title, a.slug AS artwork_slug
         FROM comments cm JOIN artworks a ON a.id = cm.artwork_id
        WHERE cm.user_id = ? ORDER BY cm.created_at DESC LIMIT 5`,
      req.user.id,
    ),
  ]);
  const stats = { favorites: favorites.n, comments: comments.n, unread, sent: sent.n };
  res.render('pages/visitor/dashboard', {
    title: t(req.lang, 'dash.visitorSpace'),
    page: 'account',
    section: 'overview',
    stats,
    recentComments,
  });
});

/* ---------------------------------- Profil ---------------------------------- */

router.get('/moi/profil', (req, res) => {
  res.render('pages/visitor/profile', {
    title: t(req.lang, 'dash.myProfile'),
    page: 'account',
    section: 'profile',
    errors: {},
    values: req.user,
  });
});

router.post(
  '/moi/profil',
  upload.fields([
    { name: 'avatar', maxCount: 1 },
    { name: 'cover', maxCount: 1 },
  ]),
  verifyCsrf,
  async (req, res) => {
    const { values, errors, ok } = validate(req.body, {
      name: ['required', ['min', 2], ['max', 80]],
      city: [['max', 80]],
      phone: [['max', 40]],
      website: [['max', 200]],
      instagram: [['max', 100]],
      facebook: [['max', 100]],
      bio: [['max', 1200]],
      bio_mg: [['max', 1200]],
    }, req.lang);

    if (!ok) {
      return res.status(400).render('pages/visitor/profile', {
        title: t(req.lang, 'dash.myProfile'),
        page: 'account',
        section: 'profile',
        errors,
        values: { ...req.user, ...req.body },
      });
    }

    let avatar = req.user.avatar;
    let cover = req.user.cover;
    const avatarFile = req.files?.avatar?.[0];
    const coverFile = req.files?.cover?.[0];

    if (avatarFile) {
      const saved = await saveImage(avatarFile);
      if (!saved) {
        res.flash('flash.uploadInvalid', {}, 'error');
        return res.redirect('/moi/profil');
      }
      await removeImage(avatar);
      avatar = saved;
    } else if (req.body.remove_avatar === '1') {
      await removeImage(avatar);
      avatar = null;
    }

    if (coverFile) {
      const saved = await saveImage(coverFile);
      if (!saved) {
        res.flash('flash.uploadInvalid', {}, 'error');
        return res.redirect('/moi/profil');
      }
      await removeImage(cover);
      cover = saved;
    }

    await q.run(
      `UPDATE users SET name = ?, city = ?, phone = ?, website = ?, instagram = ?, facebook = ?,
              bio = ?, bio_mg = ?, avatar = ?, cover = ?, updated_at = NOW()
        WHERE id = ?`,
      values.name,
      values.city || null,
      values.phone || null,
      values.website || null,
      values.instagram || null,
      values.facebook || null,
      values.bio || null,
      values.bio_mg || null,
      avatar,
      cover,
      req.user.id,
    );
    res.flash('flash.profileUpdated');
    res.redirect('/moi/profil');
  },
);

router.post('/moi/mot-de-passe', rateLimit({ name: 'pwd', windowMs: 10 * 60_000, max: 8 }), async (req, res) => {
  const current = String(req.body.current || '');
  const next = String(req.body.password || '').trim(); // la connexion fait aussi trim
  const confirm = String(req.body.confirm || '').trim();
  const row = await q.get('SELECT password_hash FROM users WHERE id = ?', req.user.id);

  if (!verifyPassword(current, row.password_hash)) {
    res.flash('flash.wrongPassword', {}, 'error');
    return res.redirect('/moi/profil');
  }
  if (next.length < 8) {
    res.flash('err.passwordShort', {}, 'error');
    return res.redirect('/moi/profil');
  }
  if (next !== confirm) {
    res.flash('err.passwordMatch', {}, 'error');
    return res.redirect('/moi/profil');
  }

  await q.run('UPDATE users SET password_hash = ?, updated_at = NOW() WHERE id = ?', hashPassword(next), req.user.id);
  await destroyUserSessions(req.user.id, req.sessionToken);
  res.flash('flash.passwordChanged');
  res.redirect('/moi/profil');
});

router.post('/moi/supprimer', rateLimit({ name: 'delete-account', windowMs: 10 * 60_000, max: 4 }), async (req, res) => {
  const row = await q.get('SELECT password_hash FROM users WHERE id = ?', req.user.id);
  if (!verifyPassword(String(req.body.password || ''), row.password_hash)) {
    res.flash('flash.wrongPassword', {}, 'error');
    return res.redirect('/moi/profil');
  }
  if (req.user.role === 'admin') {
    res.flash('flash.adminProtected', {}, 'error');
    return res.redirect('/moi/profil');
  }
  // Sinon les images restent accessibles après la suppression du compte.
  const paths = await q.all(
    'SELECT cover AS path FROM artworks WHERE artist_id = ? UNION SELECT i.path FROM artwork_images i JOIN artworks a ON a.id = i.artwork_id WHERE a.artist_id = ?',
    req.user.id,
    req.user.id,
  );
  await removeImages([...paths.map((item) => item.path), req.user.avatar, req.user.cover]);
  await q.run('DELETE FROM users WHERE id = ?', req.user.id);
  clearSessionCookie(req, res);
  res.flash('flash.accountDeleted');
  res.redirect('/');
});

/* --------------------------------- Favoris ---------------------------------- */

router.get('/moi/favoris', async (req, res) => {
  res.render('pages/visitor/favorites', {
    title: t(req.lang, 'dash.myFavorites'),
    page: 'account',
    section: 'favorites',
    works: await data.favoriteArtworks(req.user.id),
  });
});

/* ------------------------------- Commentaires ------------------------------- */

router.get('/moi/commentaires', async (req, res) => {
  const comments = await q.all(
    `SELECT cm.*, a.title AS artwork_title, a.slug AS artwork_slug, a.cover AS artwork_cover,
            u.name AS artist_name
       FROM comments cm
       JOIN artworks a ON a.id = cm.artwork_id
       JOIN users u ON u.id = a.artist_id
      WHERE cm.user_id = ? ORDER BY cm.created_at DESC`,
    req.user.id,
  );
  res.render('pages/visitor/comments', {
    title: t(req.lang, 'dash.myComments'),
    page: 'account',
    section: 'comments',
    comments,
  });
});

router.post('/commentaires', rateLimit({ name: 'comment', windowMs: 60_000, max: 6 }), async (req, res) => {
  const artworkId = Number.parseInt(req.body.artwork_id, 10);
  const body = String(req.body.body || '').trim();
  const artwork = Number.isInteger(artworkId) ? await data.artworkById(artworkId) : null;

  if (!artwork || artwork.status !== 'published') {
    res.flash('err.notFound', {}, 'error');
    return res.redirect('/oeuvres');
  }
  if (body.length < 2 || body.length > 1200) {
    res.flash(body.length < 2 ? 'err.min' : 'err.max', { n: body.length < 2 ? 2 : 1200 }, 'error');
    return res.redirect(`/oeuvres/${artwork.slug}#commentaires`);
  }

  await q.run('INSERT INTO comments (artwork_id, user_id, body) VALUES (?, ?, ?)', artwork.id, req.user.id, body);
  res.flash('flash.commentOk');
  res.redirect(`/oeuvres/${artwork.slug}#commentaires`);
});

router.post('/commentaires/:id/modifier', async (req, res) => {
  const comment = await q.get('SELECT * FROM comments WHERE id = ?', Number(req.params.id));
  if (!comment || (comment.user_id !== req.user.id && req.user.role !== 'admin')) {
    res.flash('flash.forbidden', {}, 'error');
    return res.redirect('/moi/commentaires');
  }
  const body = String(req.body.body || '').trim();
  if (body.length < 2 || body.length > 1200) {
    res.flash('err.min', { n: 2 }, 'error');
    return res.redirect('/moi/commentaires');
  }
  await q.run('UPDATE comments SET body = ?, updated_at = NOW() WHERE id = ?', body, comment.id);
  res.flash('flash.updated');
  res.redirect(req.user.role === 'admin' ? '/admin/commentaires' : '/moi/commentaires');
});

router.post('/commentaires/:id/supprimer', async (req, res) => {
  const comment = await q.get('SELECT * FROM comments WHERE id = ?', Number(req.params.id));
  if (!comment || (comment.user_id !== req.user.id && req.user.role !== 'admin')) {
    res.flash('flash.forbidden', {}, 'error');
    return res.redirect('/moi/commentaires');
  }
  await q.run('DELETE FROM comments WHERE id = ?', comment.id);
  res.flash('flash.deleted');
  res.redirect(req.user.role === 'admin' ? '/admin/commentaires' : '/moi/commentaires');
});

/* --------------------------------- Messages --------------------------------- */

router.get('/messages', async (req, res) => {
  const box = req.query.box === 'sent' ? 'sent' : 'inbox';
  const [messages, unread] = await Promise.all([
    data.messagesFor(req.user.id, box),
    data.unreadCount(req.user.id),
  ]);
  res.render('pages/visitor/messages', {
    title: t(req.lang, 'dash.messages'),
    page: 'account',
    section: 'messages',
    box,
    messages,
    unread,
  });
});

router.get('/messages/:id', async (req, res, next) => {
  const message = await data.messageById(Number(req.params.id));
  if (!message) return next();
  if (message.from_user_id !== req.user.id && message.to_artist_id !== req.user.id) {
    return res.status(403).render('pages/error', {
      title: t(req.lang, 'flash.forbidden'),
      code: 403,
      message: t(req.lang, 'flash.forbidden'),
    });
  }

  if (message.to_artist_id === req.user.id && !message.read_at) {
    await q.run('UPDATE messages SET read_at = NOW() WHERE id = ?', message.id);
    message.read_at = new Date().toISOString();
  }

  const otherId = message.from_user_id === req.user.id ? message.to_artist_id : message.from_user_id;
  const [thread, other] = await Promise.all([
    q.all(
      `SELECT m.*, s.name AS sender_name, s.avatar AS sender_avatar
         FROM messages m JOIN users s ON s.id = m.from_user_id
        WHERE (m.from_user_id = ? AND m.to_artist_id = ?)
           OR (m.from_user_id = ? AND m.to_artist_id = ?)
        ORDER BY m.created_at ASC`,
      req.user.id,
      otherId,
      otherId,
      req.user.id,
    ),
    data.userById(otherId),
  ]);

  res.render('pages/visitor/thread', {
    title: t(req.lang, 'msg.thread'),
    page: 'account',
    section: 'messages',
    message,
    thread,
    other,
  });
});

router.post('/messages', rateLimit({ name: 'message', windowMs: 60_000, max: 5 }), async (req, res) => {
  const to = Number.parseInt(req.body.to, 10);
  const artworkId = Number.parseInt(req.body.artwork_id, 10) || null;
  const body = String(req.body.body || '').trim();
  const subject = String(req.body.subject || '').trim().slice(0, 140);
  const recipient = Number.isInteger(to) ? await data.userById(to) : null;

  const redirectBack = safePath(req.body?.return_to) || '/messages';

  if (!recipient || recipient.status !== 'active' || recipient.id === req.user.id) {
    res.flash('err.notFound', {}, 'error');
    return res.redirect(redirectBack);
  }
  if (body.length < 2 || body.length > 2000) {
    res.flash(body.length < 2 ? 'err.min' : 'err.max', { n: body.length < 2 ? 2 : 2000 }, 'error');
    return res.redirect(redirectBack);
  }

  await q.run(
    'INSERT INTO messages (from_user_id, to_artist_id, artwork_id, subject, body) VALUES (?, ?, ?, ?, ?)',
    req.user.id,
    recipient.id,
    artworkId,
    subject || null,
    body,
  );
  res.flash('flash.messageSent');
  res.redirect('/messages?box=sent');
});

router.post('/messages/:id/lu', async (req, res) => {
  const message = await data.messageById(Number(req.params.id));
  if (message && message.to_artist_id === req.user.id) {
    await q.run('UPDATE messages SET read_at = COALESCE(read_at, NOW()) WHERE id = ?', message.id);
  }
  res.redirect(`/messages/${req.params.id}`);
});

module.exports = router;
