'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { pipeline } = require('node:stream/promises');
const multer = require('multer');
const { randomId } = require('./util');

const UPLOAD_DIR = process.env.UPLOAD_DIR || path.join(__dirname, '..', 'public', 'uploads');

// Stockage objet compatible S3 (Neon Object Storage, S3, etc.).
// Neon fournit AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY, AWS_ENDPOINT_URL_S3
// et AWS_REGION ; le nom du bucket est à définir dans S3_BUCKET.
const STORAGE_VARS = {
  S3_BUCKET: (process.env.S3_BUCKET || '').trim(),
  AWS_ENDPOINT_URL_S3: (process.env.AWS_ENDPOINT_URL_S3 || '').trim(),
  AWS_REGION: (process.env.AWS_REGION || '').trim(),
  AWS_ACCESS_KEY_ID: (process.env.AWS_ACCESS_KEY_ID || '').trim(),
  AWS_SECRET_ACCESS_KEY: (process.env.AWS_SECRET_ACCESS_KEY || '').trim(),
};
const missingStorageVars = Object.keys(STORAGE_VARS).filter((key) => !STORAGE_VARS[key]);
const anyStorageVar = Object.values(STORAGE_VARS).some(Boolean);
if (anyStorageVar && missingStorageVars.length) {
  throw new Error(
    `Configuration du stockage objet incomplète : ${missingStorageVars.join(', ')} manquant(s). ` +
      'Définis toutes les variables S3_* / AWS_* ou aucune pour utiliser le disque local.',
  );
}
const usesObjectStorage = missingStorageVars.length === 0;

let s3 = null;
let storageCommands = null;
if (usesObjectStorage) {
  const { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand } = require('@aws-sdk/client-s3');
  s3 = new S3Client({
    region: STORAGE_VARS.AWS_REGION,
    endpoint: STORAGE_VARS.AWS_ENDPOINT_URL_S3,
    credentials: {
      accessKeyId: STORAGE_VARS.AWS_ACCESS_KEY_ID,
      secretAccessKey: STORAGE_VARS.AWS_SECRET_ACCESS_KEY,
    },
    // Neon Object Storage impose l’adressage path-style.
    forcePathStyle: true,
    requestChecksumCalculation: 'WHEN_REQUIRED',
    responseChecksumValidation: 'WHEN_REQUIRED',
  });
  storageCommands = { PutObjectCommand, GetObjectCommand, DeleteObjectCommand };
} else {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

const MAX_BYTES = 8 * 1024 * 1024;

const storage = multer.memoryStorage();
const upload = multer({
  storage,
  limits: { fileSize: MAX_BYTES, files: 8, fields: 40 },
  fileFilter: (req, file, cb) => {
    const ok = ['image/jpeg', 'image/png', 'image/webp', 'image/avif'].includes(file.mimetype);
    cb(ok ? null : new Error('INVALID_IMAGE_TYPE'), ok);
  },
});

const sniff = (buf) => {
  if (!buf || buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return { ext: 'jpg', mime: 'image/jpeg' };
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return { ext: 'png', mime: 'image/png' };
  }
  if (buf.subarray(0, 4).toString() === 'RIFF' && buf.subarray(8, 12).toString() === 'WEBP') {
    return { ext: 'webp', mime: 'image/webp' };
  }
  if (buf.subarray(4, 8).toString() === 'ftyp' && ['avif', 'avis'].includes(buf.subarray(8, 12).toString())) {
    return { ext: 'avif', mime: 'image/avif' };
  }
  return null;
};

const MIME_BY_EXT = {
  jpg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  avif: 'image/avif',
};

const safeName = (name) =>
  typeof name === 'string' &&
  /^[a-z0-9][a-z0-9.-]*$/i.test(name) &&
  !name.includes('..') &&
  Boolean(MIME_BY_EXT[path.extname(name).slice(1).toLowerCase()]);

const objectNameFromPath = (publicPath) => {
  if (!publicPath || !publicPath.startsWith('/uploads/')) return null;
  const name = publicPath.slice('/uploads/'.length);
  return safeName(name) ? name : null;
};

const putObject = async (name, buffer, contentType) => {
  await s3.send(
    new storageCommands.PutObjectCommand({
      Bucket: STORAGE_VARS.S3_BUCKET,
      Key: name,
      Body: buffer,
      ContentType: contentType,
      CacheControl: 'public, max-age=31536000, immutable',
    }),
  );
};

/**
 * Écrit une image validée par signature binaire (pas par mimetype déclaré).
 * @returns {Promise<string|null>} chemin public (/uploads/…)
 */
const saveImage = async (file) => {
  if (!file?.buffer) return null;
  const kind = sniff(file.buffer);
  if (!kind) return null;
  const name = `${Date.now().toString(36)}-${randomId(6)}.${kind.ext}`;
  if (usesObjectStorage) {
    await putObject(name, file.buffer, kind.mime);
  } else {
    fs.writeFileSync(path.join(UPLOAD_DIR, name), file.buffer);
  }
  return `/uploads/${name}`;
};

const removeImage = async (publicPath) => {
  const name = objectNameFromPath(publicPath);
  if (!name) return;
  if (usesObjectStorage) {
    try {
      await s3.send(
        new storageCommands.DeleteObjectCommand({
          Bucket: STORAGE_VARS.S3_BUCKET,
          Key: name,
        }),
      );
    } catch (error) {
      console.error('[artreo] suppression image stockage objet', error);
    }
    return;
  }
  await fs.promises.rm(path.join(UPLOAD_DIR, name), { force: true }).catch(() => {});
};

const removeImages = async (paths) => {
  const list = (paths || []).filter(Boolean);
  await Promise.all(list.map((item) => removeImage(typeof item === 'string' ? item : item.path)));
};

/**
 * Sert une image stockée dans le stockage objet sous la même URL /uploads/…
 * que le stockage disque local.
 */
const serveUpload = async (req, res, next) => {
  const name = req.params.name;
  if (!safeName(name)) return next();
  const ext = path.extname(name).slice(1).toLowerCase();
  try {
    const object = await s3.send(
      new storageCommands.GetObjectCommand({
        Bucket: STORAGE_VARS.S3_BUCKET,
        Key: name,
      }),
    );
    if (!object.Body) return next();
    res.type(MIME_BY_EXT[ext]);
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    if (object.ContentLength != null) res.setHeader('Content-Length', String(object.ContentLength));
    if (object.ETag) res.setHeader('ETag', object.ETag);
    await pipeline(object.Body, res);
  } catch (error) {
    const status = error?.$metadata?.httpStatusCode;
    if (error?.name === 'NoSuchKey' || error?.name === 'NotFound' || status === 404) {
      return next();
    }
    next(error);
  }
};

const describeStorage = () =>
  usesObjectStorage
    ? `Stockage objet S3 (${STORAGE_VARS.S3_BUCKET} @ ${STORAGE_VARS.AWS_ENDPOINT_URL_S3})`
    : UPLOAD_DIR;

module.exports = {
  upload,
  saveImage,
  removeImage,
  removeImages,
  serveUpload,
  putObject,
  usesObjectStorage,
  describeStorage,
  UPLOAD_DIR,
  MAX_BYTES,
};
