'use strict';

const express = require('express');
const { q } = require('../db');
const data = require('../data');
const { rateLimit } = require('../middleware');

const router = express.Router();

router.post('/api/favoris/:id', rateLimit({ name: 'fav', windowMs: 60_000, max: 60, json: true }), async (req, res) => {
  if (!req.user) return res.status(401).json({ ok: false, error: 'auth' });
  const artworkId = Number.parseInt(req.params.id, 10);
  const work = Number.isInteger(artworkId) ? await data.artworkById(artworkId) : null;
  if (!work || work.status !== 'published') return res.status(404).json({ ok: false, error: 'not_found' });

  const exists = await data.isFavorite(req.user.id, work.id);
  if (exists) {
    await q.run('DELETE FROM favorites WHERE user_id = ? AND artwork_id = ?', req.user.id, work.id);
  } else {
    await q.run('INSERT INTO favorites (user_id, artwork_id) VALUES (?, ?)', req.user.id, work.id);
  }
  const count = (await q.get('SELECT COUNT(*) AS n FROM favorites WHERE artwork_id = ?', work.id)).n;
  res.json({ ok: true, favorited: !exists, count });
});

router.get('/api/recherche', rateLimit({ name: 'search', windowMs: 60_000, max: 40, json: true }), async (req, res) => {
  const term = String(req.query.q || '').trim().slice(0, 80);
  if (term.length < 2) return res.json({ ok: true, works: [], artists: [] });

  const works = (await data.listArtworks({ term, perPage: 5, sort: 'popular' })).rows.map((w) => ({
    id: w.id,
    title: w.title,
    artist: w.artist_name,
    cover: w.cover,
    price: w.price,
    url: `/oeuvres/${w.slug}`,
  }));
  const artists = (
    await q.all(
      `SELECT id, name, city, avatar FROM users
        WHERE role = 'artist' AND status = 'active' AND (name ILIKE ? OR city ILIKE ?)
        ORDER BY name LIMIT 4`,
      `%${term}%`,
      `%${term}%`,
    )
  ).map((a) => ({ id: a.id, name: a.name, city: a.city, avatar: a.avatar, url: `/artistes/${a.id}` }));

  res.json({ ok: true, works, artists });
});

module.exports = router;
