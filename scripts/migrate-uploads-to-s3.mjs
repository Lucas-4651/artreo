#!/usr/bin/env node
/**
 * Copie les images locales déjà téléversées vers le stockage objet S3 configuré
 * (Neon Object Storage). À lancer après avoir migré la base et avant de couper
 * l’ancien disque.
 *
 *   npm run uploads:to-s3
 *   npm run uploads:to-s3 -- /ancien/dossier/uploads
 *
 * Les noms de fichiers sont conservés : les URLs /uploads/… déjà enregistrées
 * en base restent valables.
 */

import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { putObject, usesObjectStorage } = require('../src/upload.js');

if (!usesObjectStorage) {
  console.error(
    'Stockage objet non configuré. Définis S3_BUCKET, AWS_ENDPOINT_URL_S3, AWS_REGION, AWS_ACCESS_KEY_ID et AWS_SECRET_ACCESS_KEY.',
  );
  process.exit(1);
}

const args = process.argv.slice(2);
const source = path.resolve(
  args.find((arg) => !arg.startsWith('--')) || process.env.UPLOAD_DIR || path.join(process.cwd(), 'public', 'uploads'),
);

if (!fs.existsSync(source) || !fs.statSync(source).isDirectory()) {
  console.error(`Dossier d’images introuvable : ${source}`);
  process.exit(1);
}

const MIME_BY_EXT = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  avif: 'image/avif',
};

const files = fs
  .readdirSync(source, { withFileTypes: true })
  .filter((entry) => entry.isFile() && !entry.name.startsWith('.'))
  .map((entry) => entry.name)
  .filter((name) => MIME_BY_EXT[path.extname(name).slice(1).toLowerCase()]);

let copied = 0;
let skipped = 0;
for (const name of files) {
  if (name.includes('..') || !/^[a-z0-9][a-z0-9.-]*$/i.test(name)) {
    skipped += 1;
    continue;
  }
  const ext = path.extname(name).slice(1).toLowerCase();
  const buffer = fs.readFileSync(path.join(source, name));
  await putObject(name, buffer, MIME_BY_EXT[ext]);
  copied += 1;
  console.log(`  ${name}`);
}

console.log(`\n${copied} image(s) copiée(s) vers le stockage objet, ${skipped} ignorée(s) (${source}).`);
