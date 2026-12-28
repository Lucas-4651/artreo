'use strict';

const { q } = require('./db');

const ARTIST_JOIN = `
  JOIN users u ON u.id = a.artist_id
  LEFT JOIN categories c ON c.id = a.category_id`;

const ARTWORK_SELECT = `
  SELECT a.*,
         u.name AS artist_name, u.city AS artist_city, u.avatar AS artist_avatar,
         c.name_fr AS category_fr, c.name_mg AS category_mg, c.slug AS category_slug,
         (SELECT COUNT(*) FROM favorites f WHERE f.artwork_id = a.id) AS fav_count,
         (SELECT COUNT(*) FROM comments cm WHERE cm.artwork_id = a.id AND cm.status = 'visible') AS comment_count
    FROM artworks a ${ARTIST_JOIN}`;

const categories = () =>
  q.all(
    `SELECT c.*, (SELECT COUNT(*) FROM artworks a WHERE a.category_id = c.id AND a.status = 'published') AS works
       FROM categories c
      ORDER BY c.position, c.name_fr`,
  );

const categoryBySlug = (slug) => q.get('SELECT * FROM categories WHERE slug = ?', slug);

const buildFilters = ({ q: term, category, artist, excludeId }) => {
  const where = ["a.status = 'published'"];
  const params = [];
  if (term) {
    where.push('(a.title ILIKE ? OR a.title_mg ILIKE ? OR a.description ILIKE ? OR a.description_mg ILIKE ? OR a.medium ILIKE ? OR u.name ILIKE ?)');
    const like = `%${term}%`;
    params.push(like, like, like, like, like, like);
  }
  if (category) {
    where.push('c.slug = ?');
    params.push(category);
  }
  if (artist) {
    where.push('a.artist_id = ?');
    params.push(artist);
  }
  if (excludeId) {
    where.push('a.id <> ?');
    params.push(excludeId);
  }
  return { sql: where.join(' AND '), params };
};

const listArtworks = async ({ term, category, artist, sort = 'recent', page = 1, perPage = 12, excludeId } = {}) => {
  const filters = buildFilters({ q: term, category, artist, excludeId });
  const total = (
    await q.get(
      `SELECT COUNT(*) AS n FROM artworks a ${ARTIST_JOIN} WHERE ${filters.sql}`,
      ...filters.params,
    )
  ).n;

  const orders = {
    recent: 'a.featured DESC, a.created_at DESC',
    popular: 'a.views DESC, fav_count DESC, a.created_at DESC',
    priceAsc: 'a.price IS NULL, a.price ASC, a.created_at DESC',
    priceDesc: 'a.price IS NULL, a.price DESC, a.created_at DESC',
  };
  const order = orders[sort] || orders.recent;
  const pages = Math.max(1, Math.ceil(total / perPage));
  const current = Math.min(Math.max(1, Number(page) || 1), pages);
  const offset = (current - 1) * perPage;

  const rows = await q.all(
    `${ARTWORK_SELECT} WHERE ${filters.sql} ORDER BY ${order} LIMIT ? OFFSET ?`,
    ...filters.params,
    perPage,
    offset,
  );

  return {
    rows,
    total,
    pages,
    current,
    perPage,
    hasPrev: current > 1,
    hasNext: current < pages,
  };
};

const featuredArtworks = (limit = 5) =>
  q.all(`${ARTWORK_SELECT} WHERE a.status = 'published' AND a.featured = 1 ORDER BY a.created_at DESC LIMIT ?`, limit);

const latestArtworks = (limit = 8) =>
  q.all(`${ARTWORK_SELECT} WHERE a.status = 'published' ORDER BY a.created_at DESC LIMIT ?`, limit);

const artworkBySlug = (slug) =>
  q.get(`${ARTWORK_SELECT} WHERE a.slug = ?`, slug);

const artworkById = (id) => q.get(`${ARTWORK_SELECT} WHERE a.id = ?`, id);

const artworkImages = (artworkId) =>
  q.all('SELECT * FROM artwork_images WHERE artwork_id = ? ORDER BY position, id', artworkId);

const commentsFor = (artworkId, limit = 60) =>
  q.all(
    `SELECT cm.*, u.name AS user_name, u.avatar AS user_avatar, u.role AS user_role
       FROM comments cm JOIN users u ON u.id = cm.user_id
      WHERE cm.artwork_id = ? AND cm.status = 'visible'
      ORDER BY cm.created_at DESC LIMIT ?`,
    artworkId,
    limit,
  );

const isFavorite = async (userId, artworkId) =>
  !!(await q.get('SELECT 1 AS x FROM favorites WHERE user_id = ? AND artwork_id = ?', userId, artworkId));

const favoriteArtworks = (userId) =>
  q.all(
    `${ARTWORK_SELECT} JOIN favorites f ON f.artwork_id = a.id AND f.user_id = ?
      WHERE a.status = 'published' ORDER BY f.created_at DESC`,
    userId,
  );

const artists = (limit = 24) =>
  q.all(
    `SELECT u.id, u.name, u.avatar, u.cover, u.bio, u.bio_mg, u.city, u.created_at,
            COUNT(a.id) AS works,
            COALESCE(SUM(a.views), 0) AS views
       FROM users u
       LEFT JOIN artworks a ON a.artist_id = u.id AND a.status = 'published'
      WHERE u.role = 'artist' AND u.status = 'active'
      GROUP BY u.id
      ORDER BY works DESC, u.name ASC
      LIMIT ?`,
    limit,
  );

const artistById = (id) =>
  q.get(
    `SELECT u.id, u.name, u.email, u.avatar, u.cover, u.bio, u.bio_mg, u.city, u.phone,
            u.website, u.instagram, u.facebook, u.created_at, u.role, u.status,
            (SELECT COUNT(*) FROM artworks a WHERE a.artist_id = u.id AND a.status = 'published') AS works,
            (SELECT COALESCE(SUM(a.views), 0) FROM artworks a WHERE a.artist_id = u.id) AS views
       FROM users u WHERE u.id = ?`,
    id,
  );

const siteStats = () =>
  q.get(
    `SELECT
       (SELECT COUNT(*) FROM artworks WHERE status = 'published') AS works,
       (SELECT COUNT(*) FROM users WHERE role = 'artist' AND status = 'active') AS artists,
       (SELECT COUNT(DISTINCT city) FROM users WHERE role = 'artist' AND city IS NOT NULL AND city <> '') AS cities,
       (SELECT COALESCE(SUM(views), 0) FROM artworks) AS views,
       (SELECT COUNT(*) FROM comments WHERE status = 'visible') AS comments,
       (SELECT COUNT(*) FROM favorites) AS favorites,
       (SELECT COUNT(*) FROM users) AS users,
       (SELECT COUNT(*) FROM messages) AS messages`,
  );

const recentComments = (limit = 8) =>
  q.all(
    `SELECT cm.*, u.name AS user_name, a.title AS artwork_title, a.slug AS artwork_slug
       FROM comments cm
       JOIN users u ON u.id = cm.user_id
       JOIN artworks a ON a.id = cm.artwork_id
      ORDER BY cm.created_at DESC LIMIT ?`,
    limit,
  );

const adminWorks = async ({ term, status, page = 1, perPage = 20 }) => {
  const where = ['1 = 1'];
  const params = [];
  if (term) {
    where.push('(a.title ILIKE ? OR u.name ILIKE ?)');
    params.push(`%${term}%`, `%${term}%`);
  }
  if (status) {
    where.push('a.status = ?');
    params.push(status);
  }
  const total = (
    await q.get(
      `SELECT COUNT(*) AS n FROM artworks a JOIN users u ON u.id = a.artist_id WHERE ${where.join(' AND ')}`,
      ...params,
    )
  ).n;
  const pages = Math.max(1, Math.ceil(total / perPage));
  const current = Math.min(Math.max(1, Number(page) || 1), pages);
  const rows = await q.all(
    `${ARTWORK_SELECT} WHERE ${where.join(' AND ')} ORDER BY a.created_at DESC LIMIT ? OFFSET ?`,
    ...params,
    perPage,
    (current - 1) * perPage,
  );
  return { rows, total, pages, current, hasPrev: current > 1, hasNext: current < pages };
};

const adminUsers = async ({ term, role, status, page = 1, perPage = 20 }) => {
  const where = ['1 = 1'];
  const params = [];
  if (term) {
    where.push('(u.name ILIKE ? OR u.email ILIKE ?)');
    params.push(`%${term}%`, `%${term}%`);
  }
  if (role) {
    where.push('u.role = ?');
    params.push(role);
  }
  if (status) {
    where.push('u.status = ?');
    params.push(status);
  }
  const total = (await q.get(`SELECT COUNT(*) AS n FROM users u WHERE ${where.join(' AND ')}`, ...params)).n;
  const pages = Math.max(1, Math.ceil(total / perPage));
  const current = Math.min(Math.max(1, Number(page) || 1), pages);
  const rows = await q.all(
    `SELECT u.id, u.name, u.email, u.role, u.status, u.city, u.avatar, u.created_at,
            (SELECT COUNT(*) FROM artworks a WHERE a.artist_id = u.id) AS works
       FROM users u WHERE ${where.join(' AND ')}
      ORDER BY u.created_at DESC LIMIT ? OFFSET ?`,
    ...params,
    perPage,
    (current - 1) * perPage,
  );
  return { rows, total, pages, current, hasPrev: current > 1, hasNext: current < pages };
};

const adminComments = async ({ status, page = 1, perPage = 25 }) => {
  const where = ['1 = 1'];
  const params = [];
  if (status) {
    where.push('cm.status = ?');
    params.push(status);
  }
  const total = (await q.get(`SELECT COUNT(*) AS n FROM comments cm WHERE ${where.join(' AND ')}`, ...params)).n;
  const pages = Math.max(1, Math.ceil(total / perPage));
  const current = Math.min(Math.max(1, Number(page) || 1), pages);
  const rows = await q.all(
    `SELECT cm.*, u.name AS user_name, a.title AS artwork_title, a.slug AS artwork_slug
       FROM comments cm
       JOIN users u ON u.id = cm.user_id
       JOIN artworks a ON a.id = cm.artwork_id
      WHERE ${where.join(' AND ')}
      ORDER BY cm.created_at DESC LIMIT ? OFFSET ?`,
    ...params,
    perPage,
    (current - 1) * perPage,
  );
  return { rows, total, pages, current, hasPrev: current > 1, hasNext: current < pages };
};

const userById = (id) => q.get('SELECT * FROM users WHERE id = ?', id);

const unreadCount = async (userId) =>
  (await q.get('SELECT COUNT(*) AS n FROM messages WHERE to_artist_id = ? AND read_at IS NULL', userId)).n;

const messagesFor = (userId, box = 'inbox') =>
  q.all(
    box === 'sent'
      ? `SELECT m.*, u.name AS other_name, u.avatar AS other_avatar, a.title AS artwork_title, a.slug AS artwork_slug
           FROM messages m JOIN users u ON u.id = m.to_artist_id
           LEFT JOIN artworks a ON a.id = m.artwork_id
          WHERE m.from_user_id = ? ORDER BY m.created_at DESC`
      : `SELECT m.*, u.name AS other_name, u.avatar AS other_avatar, a.title AS artwork_title, a.slug AS artwork_slug
           FROM messages m JOIN users u ON u.id = m.from_user_id
           LEFT JOIN artworks a ON a.id = m.artwork_id
          WHERE m.to_artist_id = ? ORDER BY m.created_at DESC`,
    userId,
  );

const messageById = (id) =>
  q.get(
    `SELECT m.*, s.name AS sender_name, s.avatar AS sender_avatar,
            r.name AS recipient_name, r.avatar AS recipient_avatar,
            a.title AS artwork_title, a.slug AS artwork_slug
       FROM messages m
       JOIN users s ON s.id = m.from_user_id
       JOIN users r ON r.id = m.to_artist_id
       LEFT JOIN artworks a ON a.id = m.artwork_id
      WHERE m.id = ?`,
    id,
  );

module.exports = {
  categories,
  categoryBySlug,
  listArtworks,
  featuredArtworks,
  latestArtworks,
  artworkBySlug,
  artworkById,
  artworkImages,
  commentsFor,
  isFavorite,
  favoriteArtworks,
  artists,
  artistById,
  siteStats,
  recentComments,
  adminWorks,
  adminUsers,
  adminComments,
  userById,
  unreadCount,
  messagesFor,
  messageById,
};
