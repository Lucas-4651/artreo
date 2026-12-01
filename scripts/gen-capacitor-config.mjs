'use strict';

/**
 * Prépare un projet Capacitor qui charge l’application Art’reo hébergée.
 *
 *   CAPACITOR_SERVER_URL=https://artreo.mg node scripts/gen-capacitor-config.mjs
 *
 * À exécuter depuis le dossier du projet Android (ex. android-app/).
 * Écrit capacitor.config.json et www/index.html.
 */

import fs from 'node:fs';
import path from 'node:path';

const rawUrl = (process.env.CAPACITOR_SERVER_URL || '').trim();
if (!rawUrl) {
  console.error('CAPACITOR_SERVER_URL est requis (ex. https://artreo.mg).');
  process.exit(1);
}

let url;
try {
  url = new URL(rawUrl);
} catch {
  console.error(`CAPACITOR_SERVER_URL invalide : ${rawUrl}`);
  process.exit(1);
}

const isLocal = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
if (url.protocol !== 'https:' && !isLocal) {
  console.error('CAPACITOR_SERVER_URL doit utiliser HTTPS (sauf en local).');
  process.exit(1);
}

const appId = (process.env.CAPACITOR_APP_ID || 'mg.artreo.app').trim();
const appName = (process.env.CAPACITOR_APP_NAME || 'Art’reo').trim();
const version = (process.env.CAPACITOR_VERSION || '1.0.0').trim();

const config = {
  appId,
  appName,
  webDir: 'www',
  bundledWebRuntime: false,
  backgroundColor: '#F2E9DA',
  server: {
    url: url.toString().replace(/\/$/, ''),
    cleartext: url.protocol === 'http:',
    androidScheme: 'https',
  },
  android: {
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: false,
  },
  ios: {
    contentInset: 'always',
  },
};

fs.writeFileSync('capacitor.config.json', `${JSON.stringify(config, null, 2)}\n`);

fs.mkdirSync('www', { recursive: true });
fs.writeFileSync(
  path.join('www', 'index.html'),
  `<!doctype html>
<html lang="fr">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <meta name="theme-color" content="#F2E9DA">
  <title>Art’reo</title>
  <style>
    :root { color-scheme: light; }
    html, body { height: 100%; margin: 0; }
    body {
      display: grid;
      place-items: center;
      padding: 2rem;
      background: #F2E9DA;
      color: #191310;
      font-family: Georgia, 'Times New Roman', serif;
      text-align: center;
    }
    .mark {
      width: 64px; height: 64px; margin: 0 auto 1.25rem;
      border: 3px solid #191310; border-radius: 50%;
      background: #CF9236; box-shadow: inset 0 0 0 6px #F2E9DA;
    }
    h1 { font-size: 1.6rem; letter-spacing: -0.02em; margin: 0 0 0.5rem; }
    p { max-width: 28ch; margin: 0 auto; color: #4A3D34; line-height: 1.6; font-size: 0.95rem; }
    a { display: inline-block; margin-top: 1.5rem; padding: 0.75rem 1.25rem;
        border: 1px solid #191310; color: #191310; text-decoration: none;
        font-family: system-ui, sans-serif; font-size: 0.8rem; letter-spacing: 0.08em;
        text-transform: uppercase; }
  </style>
</head>
<body>
  <main>
    <div class="mark" aria-hidden="true"></div>
    <h1>Art’reo</h1>
    <p>La galerie a besoin d’une connexion pour s’ouvrir. Vérifie ton réseau puis réessaie.</p>
    <a href="${url.toString()}">Ouvrir la galerie</a>
  </main>
</body>
</html>
`,
);

console.log(`  Capacitor prêt : ${appId} → ${url.toString()} (v${version})`);
