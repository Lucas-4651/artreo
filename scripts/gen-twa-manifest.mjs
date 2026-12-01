'use strict';

/**
 * Génère twa-manifest.json pour Bubblewrap.
 *
 *   TWA_HOST=artreo.mg TWA_PACKAGE_NAME=mg.artreo.app \
 *   TWA_KEYSTORE_PATH=./android.keystore node scripts/gen-twa-manifest.mjs
 *
 * Variables optionnelles :
 *   TWA_APP_NAME, TWA_VERSION_NAME, TWA_VERSION_CODE,
 *   TWA_THEME_COLOR, TWA_BACKGROUND_COLOR, TWA_START_URL,
 *   TWA_KEY_ALIAS, TWA_MIN_SDK, TWA_ORIENTATION
 */

import fs from 'node:fs';

const host = (process.env.TWA_HOST || '').trim().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
if (!host) {
  console.error('TWA_HOST est requis (ex. artreo.mg).');
  process.exit(1);
}

const packageId = (process.env.TWA_PACKAGE_NAME || 'mg.artreo.app').trim();
const appName = (process.env.TWA_APP_NAME || 'Art’reo').trim();
const versionName = (process.env.TWA_VERSION_NAME || '1.0.0').trim();
const versionCode = Number(process.env.TWA_VERSION_CODE || 1);
const themeColor = (process.env.TWA_THEME_COLOR || '#F2E9DA').trim();
const backgroundColor = (process.env.TWA_BACKGROUND_COLOR || '#F2E9DA').trim();
const startUrl = (process.env.TWA_START_URL || '/').trim();
const keystorePath = (process.env.TWA_KEYSTORE_PATH || './android.keystore').trim();
const keyAlias = (process.env.TWA_KEY_ALIAS || 'android').trim();
const minSdk = Number(process.env.TWA_MIN_SDK || 23);
const orientation = (process.env.TWA_ORIENTATION || 'any').trim();

const base = `https://${host}`;

const manifest = {
  packageId,
  host,
  name: appName,
  launcherName: appName,
  display: 'standalone',
  themeColor,
  themeColorDark: '#191310',
  navigationColor: themeColor,
  navigationColorDark: '#191310',
  navigationDividerColor: themeColor,
  navigationDividerColorDark: '#191310',
  backgroundColor,
  enableNotifications: false,
  startUrl,
  iconUrl: `${base}/icons/icon-512.png`,
  maskableIconUrl: `${base}/icons/icon-maskable-512.png`,
  splashScreenFadeOutDuration: 300,
  signingKey: {
    path: keystorePath,
    alias: keyAlias,
  },
  appVersionName: versionName,
  appVersionCode: versionCode,
  shortcuts: [
    {
      name: 'Les œuvres',
      shortName: 'Œuvres',
      url: '/oeuvres',
      chosenIconUrl: `${base}/icons/icon-192.png`,
    },
    {
      name: 'Les artistes',
      shortName: 'Artistes',
      url: '/artistes',
      chosenIconUrl: `${base}/icons/icon-192.png`,
    },
  ],
  generatorApp: 'bubblewrap-cli',
  webManifestUrl: `${base}/manifest.webmanifest`,
  fallbackType: 'customtabs',
  features: {},
  alphaDependencies: { enabled: false },
  enableSiteSettingsShortcut: true,
  isChromeOSOnly: false,
  isMetaQuest: false,
  fullScopeUrl: `${base}/`,
  minSdkVersion: minSdk,
  orientation,
  fingerprints: [],
  additionalTrustedOrigins: [],
  retainedBundles: [],
};

fs.writeFileSync('twa-manifest.json', `${JSON.stringify(manifest, null, 2)}\n`);
console.log(`  twa-manifest.json prêt : ${packageId} → ${base}`);
