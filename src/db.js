'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { Pool, types } = require('pg');

const DATABASE_URL = process.env.DATABASE_URL;
if (!DATABASE_URL) {
  throw new Error(
    'DATABASE_URL est obligatoire (ex. postgres://artreo:artreo@localhost:5432/artreo). Copie .env.example vers .env.',
  );
}

// COUNT(*) et SUM(...) sont renvoyés en bigint (int8) par PostgreSQL.
// Les convertir en Number garde le même comportement que l'ancien adaptateur SQLite.
types.setTypeParser(20, (value) => Number(value));
types.setTypeParser(1700, (value) => Number(value));

const poolConfig = {
  connectionString: DATABASE_URL,
  max: Number(process.env.PG_POOL_MAX) || 10,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 10_000,
};

// Option utile pour un PostgreSQL géré dont le certificat n'est pas reconnu.
// Par défaut, pg applique sslmode présent dans DATABASE_URL (préférer ?sslmode=verify-full).
const sslMode = process.env.PGSSLMODE;
if (sslMode === 'no-verify') poolConfig.ssl = { rejectUnauthorized: false };
else if (sslMode === 'require') poolConfig.ssl = { rejectUnauthorized: false };
else if (sslMode === 'verify-full') poolConfig.ssl = { rejectUnauthorized: true };
else if (sslMode === 'disable') poolConfig.ssl = false;

const pool = new Pool(poolConfig);
pool.on('error', (error) => {
  console.error('[artreo] erreur du pool PostgreSQL', error);
});

/** Convertit les placeholders `?` en `$1, $2…` sans toucher aux chaînes SQL. */
const toPgPlaceholders = (sql) => {
  let out = '';
  let index = 1;
  let quoted = false;
  for (let i = 0; i < sql.length; i += 1) {
    const ch = sql[i];
    if (ch === "'") {
      out += ch;
      if (quoted && sql[i + 1] === "'") {
        out += sql[i + 1];
        i += 1;
      } else {
        quoted = !quoted;
      }
      continue;
    }
    if (ch === '?' && !quoted) {
      out += `$${index}`;
      index += 1;
      continue;
    }
    out += ch;
  }
  return out;
};

const plain = (row) => (row ? { ...row } : row);

const q = {
  async all(sql, ...params) {
    const result = await pool.query(toPgPlaceholders(sql), params);
    return result.rows.map(plain);
  },
  async get(sql, ...params) {
    const result = await pool.query(toPgPlaceholders(sql), params);
    return plain(result.rows[0]);
  },
  async run(sql, ...params) {
    const result = await pool.query(toPgPlaceholders(sql), params);
    const lastId = result.rows[0]?.id;
    return {
      changes: Number(result.rowCount || 0),
      lastId: lastId === undefined ? null : Number(lastId),
    };
  },
  async exec(sql) {
    await pool.query(sql);
  },
};

let ready = null;

/** Crée les tables et index si nécessaire (idempotent). */
const initDb = () => {
  if (!ready) {
    ready = pool
      .query(fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8'))
      .catch((error) => {
        ready = null;
        throw error;
      });
  }
  return ready;
};

const closeDb = async () => {
  try {
    await pool.end();
  } catch {
    /* déjà fermé */
  }
};

const describeDb = () => {
  try {
    const url = new URL(DATABASE_URL);
    return `${url.hostname}${url.port ? `:${url.port}` : ''}${url.pathname}`;
  } catch {
    return 'PostgreSQL';
  }
};

module.exports = { pool, q, initDb, closeDb, describeDb, toPgPlaceholders };
