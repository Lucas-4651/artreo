'use strict';

const app = require('./src/app');

const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '0.0.0.0';

const server = app.listen(PORT, HOST, () => {
  const where = process.env.SITE_URL || `http://localhost:${PORT}`;
  console.log(`\n  Art'reo — ${where}\n  Galerie ouverte. Ctrl+C pour fermer.\n`);
});

const shutdown = (signal) => {
  console.log(`\n  ${signal} — fermeture.`);
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 5000).unref();
};

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
