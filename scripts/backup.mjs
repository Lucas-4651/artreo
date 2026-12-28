#!/usr/bin/env node
/**
 * Sauvegarde PostgreSQL avec pg_dump (format custom, restaurable avec pg_restore).
 *
 *   npm run backup                 → backups/artreo-AAAAMMJJ-HHMMSS.dump
 *   npm run backup -- /mon/dossier → dossier personnalisé
 *
 * Prérequis : pg_dump installé et DATABASE_URL défini.
 * Les images de public/uploads (ou UPLOAD_DIR) doivent être sauvegardées séparément.
 */

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const databaseUrl = process.env.DATABASE_URL_DIRECT || process.env.DATABASE_URL;
if (!databaseUrl) {
  console.error('DATABASE_URL (ou DATABASE_URL_DIRECT) est obligatoire pour sauvegarder la base PostgreSQL.');
  process.exit(1);
}

const dir = path.resolve(process.argv[2] || path.join(process.cwd(), 'backups'));
fs.mkdirSync(dir, { recursive: true });

const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
const target = path.join(dir, `artreo-${stamp}.dump`);
const pgDump = process.env.PG_DUMP || 'pg_dump';

// Avec sslmode=verify-full, libpq exige un certificat racine. Les certificats
// système conviennent pour Neon : PGSSLROOTCERT=system (PostgreSQL 17+).
const childEnv = { ...process.env };
if (
  /(?:^|[?&])sslmode=verify-full(?:&|$)/.test(databaseUrl) &&
  !/(?:^|[?&])sslrootcert=/.test(databaseUrl) &&
  !childEnv.PGSSLROOTCERT
) {
  const version = spawnSync(pgDump, ['--version'], { encoding: 'utf8' });
  const major = Number((version.stdout || '').match(/(\d+)(?:\.\d+)?/)?.[1] || 0);
  if (major >= 17) childEnv.PGSSLROOTCERT = 'system';
}

const result = spawnSync(
  pgDump,
  ['--format=custom', '--no-owner', '--no-privileges', '--file', target, '--dbname', databaseUrl],
  { stdio: ['ignore', 'inherit', 'inherit'], env: childEnv },
);

if (result.error) {
  console.error(`Impossible de lancer ${pgDump} : ${result.error.message}`);
  console.error('Installe le client PostgreSQL (ex. apt install postgresql-client) ou définis PG_DUMP.');
  process.exit(1);
}
if (result.status !== 0) {
  fs.rmSync(target, { force: true });
  console.error(`pg_dump a échoué (code ${result.status}).`);
  process.exit(result.status || 1);
}

const ko = Math.max(1, Math.round(fs.statSync(target).size / 1024));
console.log(`Sauvegarde créée : ${target} (${ko} Ko)`);
console.log(`Restauration : pg_restore --clean --if-exists --no-owner --dbname "$DATABASE_URL" ${target}`);
console.log('Pensez à sauvegarder aussi les images (bucket Neon Object Storage ou dossier UPLOAD_DIR).');
