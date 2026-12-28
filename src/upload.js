'use strict';

const fs = require('node:fs');
const path = require('node:path');
const multer = require('multer');
const { randomId } = require('./util');

const UPLOAD_DIR = process.env.UPLOAD_DIR || path.join(__dirname, '..', 'public', 'uploads');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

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

/**
 * Écrit une image validée par signature binaire (pas par mimetype déclaré).
 * @returns {string} chemin public (/uploads/…)
 */
const saveImage = (file) => {
  if (!file?.buffer) return null;
  const kind = sniff(file.buffer);
  if (!kind) return null;
  const name = `${Date.now().toString(36)}-${randomId(6)}.${kind.ext}`;
  fs.writeFileSync(path.join(UPLOAD_DIR, name), file.buffer);
  return `/uploads/${name}`;
};

const removeImage = (publicPath) => {
  if (!publicPath || !publicPath.startsWith('/uploads/')) return;
  const base = path.basename(publicPath);
  if (!/^[a-z0-9.\-]+$/i.test(base)) return;
  const target = path.resolve(UPLOAD_DIR, base);
  if (path.dirname(target) !== path.resolve(UPLOAD_DIR)) return;
  fs.rm(target, { force: true }, () => {});
};

module.exports = { upload, saveImage, removeImage, UPLOAD_DIR, MAX_BYTES };
