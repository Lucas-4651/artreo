'use strict';

/**
 * Ajoute la configuration de signature release au projet Android généré par
 * Capacitor, quand les secrets de signature sont disponibles.
 *
 *   ANDROID_KEYSTORE_PASSWORD=... ANDROID_KEY_ALIAS=... ANDROID_KEY_PASSWORD=... \
 *   node scripts/patch-capacitor-signing.mjs
 *
 * Le fichier de clé doit se trouver dans android/app/artreo.keystore.
 */

import fs from 'node:fs';

const file = 'android/app/build.gradle';
if (!fs.existsSync(file)) {
  console.error(`${file} introuvable. Lance ce script depuis le dossier android-app/.`);
  process.exit(1);
}

let source = fs.readFileSync(file, 'utf8');

if (source.includes('signingConfigs')) {
  console.log('  Signature déjà configurée.');
  process.exit(0);
}

const signing = `
    signingConfigs {
        release {
            storeFile file("artreo.keystore")
            storePassword System.getenv("ANDROID_KEYSTORE_PASSWORD")
            keyAlias System.getenv("ANDROID_KEY_ALIAS") ?: "artreo"
            keyPassword System.getenv("ANDROID_KEY_PASSWORD")
        }
    }
`;

if (!/\n\s*buildTypes\s*\{/.test(source)) {
  console.error('Bloc buildTypes introuvable dans build.gradle.');
  process.exit(1);
}

source = source.replace(/(\n\s*buildTypes\s*\{)/, `${signing}$1`);

if (!/buildTypes\s*\{[\s\S]*?release\s*\{/.test(source)) {
  console.error('Bloc release introuvable dans buildTypes.');
  process.exit(1);
}

source = source.replace(
  /(buildTypes\s*\{[\s\S]*?release\s*\{)/,
  '$1\n            signingConfig signingConfigs.release',
);

fs.writeFileSync(file, source);
console.log('  Signature release ajoutée à android/app/build.gradle.');
