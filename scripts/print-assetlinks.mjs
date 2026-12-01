'use strict';

/**
 * Affiche le fichier /.well-known/assetlinks.json à servir pour l’application
 * Android (TWA). Le même contenu est renvoyé par la route Express quand
 * TWA_PACKAGE_NAME et TWA_SHA256 sont définis.
 *
 *   TWA_PACKAGE_NAME=mg.artreo.app TWA_SHA256=AA:BB:... node scripts/print-assetlinks.mjs
 */

const packageName = (process.env.TWA_PACKAGE_NAME || '').trim();
const fingerprints = (process.env.TWA_SHA256 || '')
  .split(',')
  .map((value) => value.trim())
  .filter(Boolean);

if (!packageName || fingerprints.length === 0) {
  console.error('TWA_PACKAGE_NAME et TWA_SHA256 sont requis.');
  process.exit(1);
}

const payload = [
  {
    relation: ['delegate_permission/common.handle_all_urls'],
    target: {
      namespace: 'android_app',
      package_name: packageName,
      sha256_cert_fingerprints: fingerprints,
    },
  },
];

console.log(JSON.stringify(payload, null, 2));
