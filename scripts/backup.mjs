#!/usr/bin/env node
/**
 * Sauvegarde cohérente de la base SQLite (WAL inclus) avec VACUUM INTO.
 *
 *   npm run backup                 → backups/artreo-AAAAMMJJ-HHMMSS.db
 *   npm run backup -- /mon/dossier → dossier personnalisé
 *
 * Les images de public/uploads (ou UPLOAD_DIR) doivent être sauvegardées séparément.
 */

import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const dataDir = path.resolve(process.env.DATA_DIR || path.join(process.cwd(), 'data'));
const source = path.join(dataDir, 'artreo.db');

if (!fs.existsSync(source)) {
  console.error(`Base introuvable : ${source}`);
  process.exit(1);
}

const dir = path.resolve(process.argv[2] || path.join(process.cwd(), 'backups'));
fs.mkdirSync(dir, { recursive: true });

const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
const target = path.join(dir, `artreo-${stamp}.db`);
const escaped = target.replace(/'/g, "''");

const db = new DatabaseSync(source);
try {
  db.exec(`VACUUM INTO '${escaped}'`);
} finally {
  db.close();
}

const ko = Math.max(1, Math.round(fs.statSync(target).size / 1024));
console.log(`Sauvegarde créée : ${target} (${ko} Ko)`);
console.log('Pensez à sauvegarder aussi le dossier des images (UPLOAD_DIR / public/uploads).');
