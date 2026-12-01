'use strict';

const path = require('node:path');
const express = require('express');
const multer = require('multer');
const mw = require('./middleware');
const { t } = require('./i18n');
const { cleanupSessions } = require('./auth');

const app = express();

app.set('trust proxy', 1);
app.disable('x-powered-by');
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, '..', 'views'));

app.use(mw.securityHeaders);
app.use(mw.cookies);
app.use(mw.language);
app.use(mw.flash);
app.use(mw.sessionUser);

app.use(express.urlencoded({ extended: false, limit: '200kb' }));
app.use(express.json({ limit: '200kb' }));

app.use(
  express.static(path.join(__dirname, '..', 'public'), {
    maxAge: '7d',
    setHeaders(res, filePath) {
      if (/sw\.js$|manifest\.webmanifest$|index\.html$/.test(filePath)) {
        res.setHeader('Cache-Control', 'no-cache');
      }
      if (/\/uploads\//.test(filePath)) {
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      }
    },
  }),
);

// Les images envoyées peuvent vivre hors de public/ (disque persistant).
app.use(
  '/uploads',
  express.static(require('./upload').UPLOAD_DIR, {
    maxAge: '1y',
    immutable: true,
    index: false,
  }),
);

app.use(mw.ensureCsrf);
app.use(mw.locals);
app.use(mw.csrfCheck);

app.use(require('./routes/public'));
app.use(require('./routes/auth'));
app.use(require('./routes/api'));
app.use(require('./routes/visitor'));
app.use(require('./routes/artist'));
app.use(require('./routes/admin'));

app.use(mw.notFound);

// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  const lang = req.lang || 'fr';

  if (err instanceof multer.MulterError) {
    const key = err.code === 'LIMIT_FILE_SIZE' ? 'flash.uploadTooBig' : 'flash.uploadInvalid';
    res.flash?.(key, {}, 'error');
    return res.redirect(req.get('referer') || '/');
  }
  if (err?.message === 'INVALID_IMAGE_TYPE') {
    res.flash?.('flash.uploadInvalid', {}, 'error');
    return res.redirect(req.get('referer') || '/');
  }
  if (err?.type === 'entity.too.large') {
    return res.status(413).render('pages/error', {
      title: t(lang, 'misc.error'),
      code: 413,
      message: t(lang, 'flash.uploadTooBig'),
    });
  }
  if (err instanceof SyntaxError && 'body' in err) {
    return res.status(400).render('pages/error', {
      title: t(lang, 'misc.error'),
      code: 400,
      message: t(lang, 'err.generic'),
    });
  }

  console.error('[artreo]', err);
  if (res.headersSent) return next(err);
  res.status(500).render('pages/error', {
    title: t(lang, 'misc.error'),
    code: 500,
    message: t(lang, 'err.generic'),
  });
});

setInterval(() => {
  try {
    cleanupSessions();
  } catch (error) {
    console.error('[artreo] session cleanup', error);
  }
}, 6 * 3600 * 1000).unref();

module.exports = app;
