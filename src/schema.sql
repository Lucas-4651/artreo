-- Art'reo — schéma de base
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  name          TEXT    NOT NULL,
  email         TEXT    NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT    NOT NULL,
  role          TEXT    NOT NULL DEFAULT 'visitor' CHECK (role IN ('visitor','artist','admin')),
  status        TEXT    NOT NULL DEFAULT 'active'  CHECK (status IN ('active','suspended')),
  avatar        TEXT,
  cover         TEXT,
  bio           TEXT,
  bio_mg        TEXT,
  city          TEXT,
  phone         TEXT,
  website       TEXT,
  instagram     TEXT,
  facebook      TEXT,
  created_at    TEXT    NOT NULL DEFAULT (datetime('now')),
  updated_at    TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS categories (
  id       INTEGER PRIMARY KEY AUTOINCREMENT,
  slug     TEXT    NOT NULL UNIQUE,
  name_fr  TEXT    NOT NULL,
  name_mg  TEXT    NOT NULL,
  position INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS artworks (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  artist_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  category_id    INTEGER REFERENCES categories(id) ON DELETE SET NULL,
  title          TEXT    NOT NULL,
  title_mg       TEXT,
  slug           TEXT    NOT NULL UNIQUE,
  description    TEXT,
  description_mg TEXT,
  year           INTEGER,
  medium         TEXT,
  medium_mg      TEXT,
  dimensions     TEXT,
  price          INTEGER,
  status         TEXT    NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published','archived')),
  featured       INTEGER NOT NULL DEFAULT 0,
  cover          TEXT,
  views          INTEGER NOT NULL DEFAULT 0,
  created_at     TEXT    NOT NULL DEFAULT (datetime('now')),
  updated_at     TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS artwork_images (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  artwork_id INTEGER NOT NULL REFERENCES artworks(id) ON DELETE CASCADE,
  path       TEXT    NOT NULL,
  alt        TEXT,
  position   INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS favorites (
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  artwork_id INTEGER NOT NULL REFERENCES artworks(id) ON DELETE CASCADE,
  created_at TEXT    NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (user_id, artwork_id)
);

CREATE TABLE IF NOT EXISTS comments (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  artwork_id INTEGER NOT NULL REFERENCES artworks(id) ON DELETE CASCADE,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body       TEXT    NOT NULL,
  status     TEXT    NOT NULL DEFAULT 'visible' CHECK (status IN ('visible','hidden')),
  created_at TEXT    NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS messages (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  from_user_id  INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  to_artist_id  INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  artwork_id    INTEGER REFERENCES artworks(id) ON DELETE SET NULL,
  subject       TEXT,
  body          TEXT    NOT NULL,
  read_at       TEXT,
  created_at    TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS sessions (
  token      TEXT    PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  csrf       TEXT    NOT NULL,
  expires_at TEXT    NOT NULL,
  created_at TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_artworks_status  ON artworks(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_artworks_artist  ON artworks(artist_id, status);
CREATE INDEX IF NOT EXISTS idx_artworks_cat     ON artworks(category_id);
CREATE INDEX IF NOT EXISTS idx_images_artwork   ON artwork_images(artwork_id, position);
CREATE INDEX IF NOT EXISTS idx_comments_artwork ON comments(artwork_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_comments_user    ON comments(user_id);
CREATE INDEX IF NOT EXISTS idx_messages_to      ON messages(to_artist_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_messages_from    ON messages(from_user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_exp     ON sessions(expires_at);
CREATE INDEX IF NOT EXISTS idx_users_role       ON users(role, status);
