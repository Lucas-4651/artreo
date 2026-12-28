'use strict';

const app = require('./src/app');
const { closeDb, DATA_DIR } = require('./src/db');
const { UPLOAD_DIR } = require('./src/upload');

const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '0.0.0.0';
const PROD = process.env.NODE_ENV === 'production';
const SITE_URL = process.env.SITE_URL || `http://localhost:${PORT}`;

if (PROD && (!process.env.SITE_URL || /^https?:\/\/(localhost|127\.0\.0\.1)/i.test(process.env.SITE_URL))) {
  console.warn('[artreo] SITE_URL doit être défini avec l’URL HTTPS publique en production.');
}

const server = app.listen(PORT, HOST, () => {
  console.log(`\n  Art'reo — ${SITE_URL}`);
  console.log(`  Écoute ${HOST}:${PORT} | ${PROD ? 'production' : 'développement'}`);
  console.log(`  Données : ${DATA_DIR} | Images : ${UPLOAD_DIR}\n`);
});

let closing = false;
const shutdown = (signal, code = 0) => {
  if (closing) return;
  closing = true;
  console.log(`\n  ${signal} — fermeture.`);
  const done = () => {
    closeDb();
    process.exit(code);
  };
  server.close(done);
  server.closeIdleConnections?.();
  setTimeout(done, 5000).unref();
};

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('unhandledRejection', (error) => {
  console.error('[artreo] unhandledRejection', error);
});
process.on('uncaughtException', (error) => {
  console.error('[artreo] uncaughtException', error);
  shutdown('uncaughtException', 1);
});
