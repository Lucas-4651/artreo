#!/usr/bin/env node
/**
 * Migration des données de l'ancienne base SQLite (data/artreo.db) vers PostgreSQL.
 *
 *   npm run db:migrate:sqlite                     # utilise data/artreo.db
 *   npm run db:migrate:sqlite -- /chemin/artreo.db
 *   npm run db:migrate:sqlite -- --reset          # vide d'abord la base PostgreSQL
 *
 * La base cible doit être vide (ou --reset fourni) pour éviter les doublons.
 * Les identifiants et séquences sont conservés.
 */

import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { createRequire } from 'node:module';

// Sur Neon, la migration utilise de préférence la connexion directe (sans -pooler).
if (process.env.DATABASE_URL_DIRECT) process.env.DATABASE_URL = process.env.DATABASE_URL_DIRECT;

const require = createRequire(import.meta.url);
const { pool, initDb, closeDb, describeDb } = require('../src/db.js');

const args = process.argv.slice(2);
const RESET = args.includes('--reset');
const sourceArg = args.find((arg) => !arg.startsWith('--'));
const source = path.resolve(sourceArg || path.join(process.cwd(), 'data', 'artreo.db'));

if (!fs.existsSync(source)) {
  console.error(`Base SQLite introuvable : ${source}`);
  process.exit(1);
}

// Ordre compatible avec les clés étrangères.
const TABLES = [
  'users',
  'categories',
  'artworks',
  'artwork_images',
  'favorites',
  'comments',
  'messages',
  'sessions',
];

const quoteIdent = (name) => `"${String(name).replace(/"/g, '""')}"`;

const sqlite = new DatabaseSync(source);

try {
  await initDb();

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query("SET LOCAL TIME ZONE 'UTC'");

    const existing = Number((await client.query('SELECT COUNT(*)::int AS n FROM users')).rows[0].n);
    if (existing > 0 && !RESET) {
      throw new Error(
        `La base PostgreSQL (${describeDb()}) contient déjà ${existing} utilisateur(s). Relance avec --reset pour la remplacer.`,
      );
    }

    if (RESET) {
      await client.query(
        `TRUNCATE TABLE ${TABLES.map(quoteIdent).join(', ')} RESTART IDENTITY CASCADE`,
      );
    }

    for (const table of TABLES) {
      const columns = sqlite
        .prepare(`PRAGMA table_info(${quoteIdent(table)})`)
        .all()
        .map((column) => column.name);
      if (!columns.length) throw new Error(`Table SQLite absente : ${table}`);

      const rows = sqlite.prepare(`SELECT * FROM ${quoteIdent(table)}`).all();
      if (!rows.length) {
        console.log(`  ${table}: 0 ligne`);
        continue;
      }

      const colList = columns.map(quoteIdent).join(', ');
      const placeholders = columns.map((_, index) => `$${index + 1}`).join(', ');
      const insert = `INSERT INTO ${quoteIdent(table)} (${colList}) VALUES (${placeholders})`;

      for (const row of rows) {
        const values = columns.map((column) => {
          const value = row[column];
          // SQLite stocke les dates en texte UTC « YYYY-MM-DD HH:MM:SS ».
          if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(value)) {
            return `${value.replace(' ', 'T')}Z`;
          }
          return value;
        });
        await client.query(insert, values);
      }
      console.log(`  ${table}: ${rows.length} ligne(s)`);
    }

    for (const table of ['users', 'categories', 'artworks', 'artwork_images', 'comments', 'messages']) {
      await client.query(
        `SELECT setval(
           pg_get_serial_sequence('${table}', 'id'),
           COALESCE((SELECT MAX(id) FROM ${quoteIdent(table)}), 1),
           (SELECT MAX(id) IS NOT NULL FROM ${quoteIdent(table)})
         )`,
      );
    }

    await client.query('COMMIT');
    console.log(`\nMigration SQLite → PostgreSQL terminée (${describeDb()}).`);
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
} catch (error) {
  console.error('[artreo] migration SQLite → PostgreSQL', error.message || error);
  process.exitCode = 1;
} finally {
  sqlite.close();
  await closeDb();
}
