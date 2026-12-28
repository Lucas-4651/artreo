'use strict';

const express = require('express');
const { q } = require('../db');
const data = require('../data');
const { t } = require('../i18n');
const { colorFor, initials, pick, truncate, escapeHtml } = require('../util');

const router = express.Router();

/* Limite le comptage de vues : 1 par IP+œuvre / 6 h (en mémoire). */
const seen = new Map();
const countView = (ip, id) => {
  const key = `${ip}:${id}`;
  const now = Date.now();
  const last = seen.get(key);
  if (last && now - last < 6 * 3600 * 1000) return false;
  seen.set(key, now);
  if (seen.size > 5000) seen.clear();
  return true;
};

router.get('/', async (req, res) => {
  const [stats, featured, latest, artists, allCategories] = await Promise.all([
    data.siteStats(),
    data.featuredArtworks(5),
    data.latestArtworks(8),
    data.artists(6),
    data.categories(),
  ]);
  const categories = allCategories.filter((c) => c.works > 0);
  res.render('pages/home', {
    title: t(req.lang, 'nav.home'),
    description: t(req.lang, 'meta.description'),
    page: 'home',
    stats,
    featured,
    latest,
    artists,
    categories,
  });
});

router.get('/oeuvres', async (req, res) => {
  const { q: term = '', categorie = '', tri = 'recent', page = 1 } = req.query;
  const sort = ['recent', 'popular', 'priceAsc', 'priceDesc'].includes(tri) ? tri : 'recent';
  const [result, categories] = await Promise.all([
    data.listArtworks({
      term: String(term).slice(0, 80),
      category: String(categorie).slice(0, 60),
      sort,
      page,
      perPage: 12,
    }),
    data.categories(),
  ]);
  const activeCategory = categories.find((c) => c.slug === categorie);
  res.render('pages/works', {
    title: activeCategory ? pick(activeCategory, 'name', req.lang) : t(req.lang, 'works.title'),
    description: t(req.lang, 'works.lede'),
    page: 'works',
    result,
    categories,
    term,
    categorie,
    tri,
  });
});

router.get('/oeuvres/:slug', async (req, res, next) => {
  const artwork = await data.artworkBySlug(req.params.slug);
  if (!artwork || artwork.status !== 'published') return next();

  if (countView(req.ip, artwork.id)) {
    await q.run('UPDATE artworks SET views = views + 1 WHERE id = ?', artwork.id);
    artwork.views += 1;
  }

  const [images, comments, artist, favorite, relatedResult] = await Promise.all([
    data.artworkImages(artwork.id),
    data.commentsFor(artwork.id),
    data.artistById(artwork.artist_id),
    req.user ? data.isFavorite(req.user.id, artwork.id) : false,
    data.listArtworks({ category: artwork.category_slug, excludeId: artwork.id, perPage: 3 }),
  ]);
  const related = relatedResult.rows;

  res.render('pages/work', {
    title: artwork.title,
    description: truncate(artwork.description || `${artwork.title} — ${artwork.artist_name}`, 160),
    ogImage: artwork.cover,
    page: 'work',
    artwork,
    images,
    comments,
    artist,
    favorite,
    related,
  });
});

router.get('/artistes', async (req, res) => {
  const artists = await data.artists(60);
  res.render('pages/artists', {
    title: t(req.lang, 'nav.artists'),
    description: t(req.lang, 'home.artistsLede'),
    page: 'artists',
    artists,
  });
});

router.get('/artistes/:id', async (req, res, next) => {
  const artist = await data.artistById(Number(req.params.id));
  if (!artist || artist.role !== 'artist' || artist.status !== 'active') return next();
  const works = await data.listArtworks({ artist: artist.id, perPage: 24, sort: 'recent' });
  res.render('pages/artist', {
    title: artist.name,
    description: truncate(pick(artist, 'bio', req.lang) || `${artist.name} — ${artist.city || 'Madagascar'}`, 160),
    ogImage: artist.cover || artist.avatar,
    page: 'artists',
    artist,
    works,
  });
});

/* ---------------------------------- Musée 3D --------------------------------- */

router.get('/artistes/:id/musee', async (req, res, next) => {
  const artist = await data.artistById(Number(req.params.id));
  if (!artist || artist.role !== 'artist' || artist.status !== 'active') return next();

  const works = (await data.listArtworks({ artist: artist.id, perPage: 40, sort: 'recent' })).rows;
  const worksForMusee = works.map((w) => ({
    id: w.id,
    title: w.title,
    title_mg: w.title_mg,
    cover: w.cover || `/avatar/${artist.id}`,
    description: w.description,
    description_mg: w.description_mg,
    slug: w.slug,
  }));

  res.render('pages/musee', {
    title: `Musée — ${artist.name}`,
    description: `Musée virtuel de ${artist.name}`,
    page: 'musee',
    artist,
    works: worksForMusee,
  });
});

router.get('/api/artistes/:id/musee', async (req, res) => {
  const artist = await data.artistById(Number(req.params.id));
  if (!artist || artist.role !== 'artist' || artist.status !== 'active') return res.status(404).json({ ok: false, error: 'not_found' });

  const works = (await data.listArtworks({ artist: artist.id, perPage: 60, sort: 'recent' })).rows;
  const payload = works.map((w) => ({
    id: w.id,
    title: w.title,
    title_mg: w.title_mg,
    slug: w.slug,
    cover: w.cover || `/avatar/${artist.id}`,
    description: pick(w, 'description', req.lang) || w.description_mg || '',
    description_mg: w.description_mg || '',
  }));

  res.json({ ok: true, artist: { id: artist.id, name: artist.name }, works: payload });
});

router.get('/a-propos', async (req, res) => {
  const stats = await data.siteStats();
  res.render('pages/about', {
    title: t(req.lang, 'nav.about'),
    description: t(req.lang, 'home.manifestoBody'),
    page: 'about',
    stats,
  });
});

router.get('/hors-ligne', (req, res) => {
  res.render('pages/offline', { title: t(req.lang, 'misc.offlineTitle'), page: 'offline' });
});

router.get('/avatar/:id', async (req, res) => {
  const id = Number.parseInt(req.params.id, 10);
  const user = await q.get('SELECT name, avatar FROM users WHERE id = ?', id);
  if (!user) return res.status(404).end();
  if (user.avatar) return res.redirect(302, user.avatar);

  const bg = colorFor(user.name);
  const label = escapeHtml(initials(user.name) || 'A');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" width="120" height="120" role="img" aria-label="${label}">
<rect width="120" height="120" fill="${bg}"/>
<g fill="none" stroke="#f7efe2" stroke-opacity=".18" stroke-width="2">
<path d="M0 30h120M0 60h120M0 90h120M30 0v120M60 0v120M90 0v120"/>
</g>
<text x="60" y="62" text-anchor="middle" dominant-baseline="middle" font-family="Georgia, 'Times New Roman', serif" font-size="44" fill="#f7efe2" letter-spacing="2">${label}</text>
</svg>`;
  res.type('image/svg+xml').set('Cache-Control', 'public, max-age=86400').send(svg);
});

router.get('/robots.txt', (req, res) => {
  const base = process.env.SITE_URL || `${req.protocol}://${req.get('host')}`;
  res.type('text/plain').send(`User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /atelier\nDisallow: /moi\nSitemap: ${base}/sitemap.xml\n`);
});

router.get('/sitemap.xml', async (req, res) => {
  const base = process.env.SITE_URL || `${req.protocol}://${req.get('host')}`;
  const [works, artists] = await Promise.all([
    q.all("SELECT slug, updated_at FROM artworks WHERE status = 'published' ORDER BY updated_at DESC LIMIT 2000"),
    q.all("SELECT id, updated_at FROM users WHERE role = 'artist' AND status = 'active' LIMIT 2000"),
  ]);
  const urls = [
    { loc: `${base}/`, pri: '1.0' },
    { loc: `${base}/oeuvres`, pri: '0.9' },
    { loc: `${base}/artistes`, pri: '0.8' },
    { loc: `${base}/a-propos`, pri: '0.5' },
    ...works.map((w) => ({ loc: `${base}/oeuvres/${w.slug}`, last: w.updated_at, pri: '0.7' })),
    ...artists.map((a) => ({ loc: `${base}/artistes/${a.id}`, last: a.updated_at, pri: '0.6' })),
  ];
  const body = urls
    .map(
      (u) =>
        `<url><loc>${escapeHtml(u.loc)}</loc>${u.last ? `<lastmod>${new Date(u.last).toISOString().slice(0, 10)}</lastmod>` : ''}<priority>${u.pri}</priority></url>`,
    )
    .join('');
  res.type('application/xml').send(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${body}</urlset>`);
});

router.get('/.well-known/assetlinks.json', (req, res) => {
  const pkg = process.env.TWA_PACKAGE_NAME;
  const fingerprint = process.env.TWA_SHA256;
  if (!pkg || !fingerprint) return res.status(404).json({ error: 'not_configured' });
  res.type('application/json').send(
    JSON.stringify([
      {
        relation: ['delegate_permission/common.handle_all_urls'],
        target: { namespace: 'android_app', package_name: pkg, sha256_cert_fingerprints: [fingerprint] },
      },
    ]),
  );
});

module.exports = router;
