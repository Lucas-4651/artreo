'use strict';

const path = require('node:path');
const fs = require('node:fs');
const { DatabaseSync } = require('node:sqlite');

const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
fs.mkdirSync(DATA_DIR, { recursive: true });

const db = new DatabaseSync(path.join(DATA_DIR, 'artreo.db'));
db.exec('PRAGMA journal_mode = WAL');
db.exec('PRAGMA foreign_keys = ON');
db.exec('PRAGMA busy_timeout = 5000');
db.exec(fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8'));

/** Petit adaptateur : renvoie des objets simples (pas de null-prototype). */
const plain = (row) => (row ? { ...row } : row);

const q = {
  all(sql, ...params) {
    return db.prepare(sql).all(...params).map(plain);
  },
  get(sql, ...params) {
    return plain(db.prepare(sql).get(...params));
  },
  run(sql, ...params) {
    const r = db.prepare(sql).run(...params);
    return { changes: Number(r.changes), lastId: Number(r.lastInsertRowid) };
  },
  exec(sql) {
    db.exec(sql);
  },
};

const closeDb = () => {
  try {
    db.exec('PRAGMA wal_checkpoint(TRUNCATE)');
    db.close();
  } catch {
    /* déjà fermée */
  }
};

module.exports = { db, q, DATA_DIR, closeDb };
