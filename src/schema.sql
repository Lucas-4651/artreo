-- Art'reo — schéma PostgreSQL

CREATE TABLE IF NOT EXISTS users (
  id            SERIAL PRIMARY KEY,
  name          TEXT    NOT NULL,
  email         TEXT    NOT NULL,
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
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- E-mails uniques sans tenir compte de la casse (équivalent de COLLATE NOCASE).
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email_lower ON users (lower(email));

CREATE TABLE IF NOT EXISTS categories (
  id       SERIAL PRIMARY KEY,
  slug     TEXT    NOT NULL UNIQUE,
  name_fr  TEXT    NOT NULL,
  name_mg  TEXT    NOT NULL,
  position INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS artworks (
  id             SERIAL PRIMARY KEY,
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
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS artwork_images (
  id         SERIAL PRIMARY KEY,
  artwork_id INTEGER NOT NULL REFERENCES artworks(id) ON DELETE CASCADE,
  path       TEXT    NOT NULL,
  alt        TEXT,
  position   INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS favorites (
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  artwork_id INTEGER NOT NULL REFERENCES artworks(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, artwork_id)
);

CREATE TABLE IF NOT EXISTS comments (
  id         SERIAL PRIMARY KEY,
  artwork_id INTEGER NOT NULL REFERENCES artworks(id) ON DELETE CASCADE,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body       TEXT    NOT NULL,
  status     TEXT    NOT NULL DEFAULT 'visible' CHECK (status IN ('visible','hidden')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS messages (
  id            SERIAL PRIMARY KEY,
  from_user_id  INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  to_artist_id  INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  artwork_id    INTEGER REFERENCES artworks(id) ON DELETE SET NULL,
  subject       TEXT,
  body          TEXT    NOT NULL,
  read_at       TIMESTAMPTZ,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS sessions (
  token      TEXT    PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  csrf       TEXT    NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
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
