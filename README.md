# Art’reo

**La galerie communautaire de l’art malgache.** Une application web mobile-first, bilingue français / malgache, installable comme application (PWA) et empaquetable en APK Android.

> **Démo en ligne : <https://artreo.onrender.com>** — offre Render gratuite (voir [Déploiement](#déploiement)).
> Comptes de démo, mot de passe **`Artreo-Lamba-2026`** sur cette instance.

Le parti pris visuel — **« Lamba & Terre »** — associe terre cuite, ocre et indigo profond, un grain de raphia, une serif éditoriale (Fraunces) et un grotesque sobre (Instrument Sans). Pas de dégradé violet, pas de carte générique : une galerie qui ressemble à un lieu, pas à un modèle.

---

## Sommaire

- [Fonctionnalités](#fonctionnalités)
- [Stack](#stack)
- [Démarrage rapide](#démarrage-rapide)
- [Comptes de démonstration](#comptes-de-démonstration)
- [Scripts](#scripts)
- [Structure du projet](#structure-du-projet)
- [Application installable (PWA)](#application-installable-pwa)
- [APK Android](#apk-android)
- [Déploiement](#déploiement)
- [Sécurité](#sécurité)
- [Bilinguisme](#bilinguisme)
- [Crédits](#crédits)

---

## Fonctionnalités

### Visiteur
- Parcourir les œuvres, filtrer par catégorie, rechercher (instantané).
- Voir une œuvre, sa galerie d’images, l’artiste, les commentaires.
- Créer un compte, se connecter, modifier son profil et son avatar.
- Ajouter des œuvres aux favoris.
- Commenter et modifier / supprimer ses commentaires.
- Contacter un artiste (messagerie interne, boîte de réception et envoyés).
- Entrer dans le musée virtuel 3D de l’artiste depuis son profil (œuvres exposées aux murs, navigable avec un avatar).

### Artiste
- Tout ce que fait un visiteur.
- Tableau de bord : vues, favoris, commentaires, brouillons.
- Créer, modifier, publier, archiver et supprimer ses œuvres.
- Téléverser une couverture et jusqu’à 8 images par œuvre (redimensionnées côté navigateur).
- Choisir l’image de couverture, supprimer des images.
- Modérer les commentaires reçus sur ses œuvres.
- Répondre aux messages.

### Administrateur
- Tableau de bord global.
- Gérer les utilisateurs : créer, modifier, changer le rôle, activer / suspendre, supprimer.
- Gérer les œuvres : publier, dépublier, mettre à la une, supprimer.
- Gérer les catégories (FR / MG, ordre d’affichage).
- Modérer tous les commentaires.

---

## Stack

| Élément | Choix | Pourquoi |
|---|---|---|
| Runtime | Node.js **≥ 22.5** | `node:sqlite` intégré, aucune compilation native |
| Serveur | Express 5 | Simple, stable, écosystème connu |
| Vues | EJS (rendu serveur) | SEO, première peinture rapide, peu de JavaScript |
| Styles | Tailwind CSS 3.4 + composants maison | Design system contrôlé, pas de dépendance runtime |
| Base | SQLite (`node:sqlite`) | Un seul fichier, sauvegarde facile, zéro service |
| Auth | scrypt + sessions SQLite + cookie signé | Pas de dépendance externe |
| Uploads | multer (mémoire) + sniffing magique | Fichiers contrôlés, 8 Mo max |
| PWA | Service worker maison | Hors ligne, installation, cache maîtrisé |
| Android | Capacitor + Bubblewrap (TWA) | APK immédiat, Play Store plus tard |

Aucune compilation native : le projet tourne tel quel sur Termux / ARM.

---

## Démarrage rapide

Prérequis : **Node.js 22.5 ou plus** (22.22 recommandé) et npm.

```bash
npm install
npm run setup      # polices, icônes, visuels de démo, CSS, base + données
npm run dev        # http://localhost:3000
```

`npm run setup` est idempotent : il ne réinsère pas les données si la base est déjà remplie.

Pour repartir de zéro :

```bash
npm run db:reset
```

Sur Termux, `npm install` ne compile rien. Si les polices ne se téléchargent pas, `npm run fonts` peut être relancé ; le reste fonctionne avec les polices système en secours.

### Variables d’environnement

Copie `.env.example` en `.env` :

```bash
cp .env.example .env
```

| Variable | Défaut | Rôle |
|---|---|---|
| `SITE_URL` | `http://localhost:3000` | Liens canoniques, sitemap, partages |
| `NODE_ENV` | `development` | `production` en ligne (cache, cookies `Secure`, logs) |
| `PORT` | `3000` | Port HTTP |
| `HOST` | `0.0.0.0` | Interface d’écoute |
| `DATA_DIR` | `./data` | Dossier de la base SQLite |
| `UPLOAD_DIR` | `./public/uploads` | Dossier des images envoyées |
| `SEED_PASSWORD` | `artreo2026` en dev | Mot de passe des comptes de démo. **Obligatoire en production** si `SEED_ON_BOOT=1` (sinon le conteneur s’arrête) |
| `ADMIN_PASSWORD` | — | Mot de passe spécifique du compte admin de démo (optionnel) |
| `SEED_ON_BOOT` | — | `1` : insère les données de démo au démarrage du conteneur si la base est vide |
| `TWA_PACKAGE_NAME` | — | Package Android pour `assetlinks.json` |
| `TWA_SHA256` | — | Empreinte de signature (une ou plusieurs, séparées par des virgules) |

---

## Comptes de démonstration

Mot de passe par défaut en local : **`artreo2026`** (modifiable avec `SEED_PASSWORD`).
Sur l’instance en ligne <https://artreo.onrender.com>, `SEED_PASSWORD` est défini :
le mot de passe est **`Artreo-Lamba-2026`**.

| Rôle | E-mail |
|---|---|
| Admin | `admin@artreo.mg` |
| Artiste | `soa@artreo.mg` |
| Artiste | `tovo@artreo.mg` |
| Artiste | `miora@artreo.mg` |
| Artiste | `faly@artreo.mg` |
| Visiteur | `hery@artreo.mg` |
| Visiteur | `nadia@artreo.mg` |

La base de démonstration contient 5 catégories, 17 œuvres (dont 2 brouillons), des commentaires, des favoris et des messages.

---

## Scripts

| Commande | Effet |
|---|---|
| `npm run dev` | Serveur en mode watch |
| `npm start` | Serveur de production |
| `npm run build:css` | Compile Tailwind vers `public/css/app.css` |
| `npm run dev:css` | Tailwind en watch |
| `npm run db:seed` | Insère les données de démo si la base est vide |
| `npm run db:reset` | Efface et réinsère les données de démo |
| `npm run backup` | Sauvegarde cohérente de la base SQLite dans `backups/` |
| `npm run icons` | Génère les icônes PWA (PNG, sans dépendance) |
| `npm run art` | Génère les 18 visuels SVG de démonstration |
| `npm run fonts` | Télécharge et auto-héberge les polices |
| `npm run check` | Vérifie la syntaxe de tous les fichiers JS |
| `npm run setup` | Tout installer : fonts + icons + art + CSS + données |

Scripts d’appoint (utilisés par la CI Android, pas par le développement quotidien) :

| Script | Rôle |
|---|---|
| `scripts/dev-tunnel.sh` | Serveur + tunnel Cloudflare jetable, affiche l’URL publique |
| `scripts/gen-capacitor-config.mjs` | Écrit `capacitor.config.json` pour le workflow Capacitor |
| `scripts/gen-twa-manifest.mjs` | Écrit `twa-manifest.json` pour Bubblewrap |
| `scripts/patch-capacitor-signing.mjs` | Branche la signature de release dans `build.gradle` |
| `scripts/print-assetlinks.mjs` | Affiche l’empreinte SHA-256 du keystore pour `TWA_SHA256` |

---

## Structure du projet

```
.
├── server.js                 # point d’entrée HTTP
├── src/
│   ├── app.js                # Express, middlewares, erreurs
│   ├── schema.sql            # schéma SQLite
│   ├── db.js                 # adaptateur node:sqlite
│   ├── auth.js               # scrypt, sessions, cookies
│   ├── middleware.js         # sécurité, i18n, CSRF, rôles, locals
│   ├── i18n.js               # dictionnaire FR / MG
│   ├── data.js               # requêtes métier
│   ├── upload.js             # multer + validation d’images
│   ├── icons.js              # icônes SVG inline
│   ├── seed.js               # données de démonstration
│   ├── input.css             # Tailwind + composants
│   └── routes/               # public, auth, api, visitor, artist, admin
├── views/
│   ├── partials/             # head, nav, footer, cartes, pagination
│   └── pages/                # pages publiques + espaces par rôle
├── public/
│   ├── css/                  # app.css compilé + fonts.css
│   ├── fonts/                # woff2 auto-hébergés
│   ├── icons/                # icônes PWA
│   ├── art/                  # visuels de démonstration
│   ├── js/app.js             # comportements (aucun script inline)
│   ├── sw.js                 # service worker
│   ├── manifest.webmanifest  # manifeste PWA
│   └── uploads/              # images utilisateurs (ignoré par git)
├── scripts/                  # générateurs (icônes, art, polices, tunnel, Android) + backup.mjs
├── docs/
│   ├── PRODUCTION.md         # checklist de mise en production, sauvegardes, santé
│   └── MULTIJOUEUR.md        # cahier des charges du musée vivant multijoueur
├── .github/workflows/        # APK Capacitor + TWA Bubblewrap
├── Dockerfile                # image Node 22 non-root, disque /data
├── docker-entrypoint.sh      # prépare le volume puis lance l’app
├── render.yaml               # déploiement Render (gratuit ou Starter + disque)
├── fly.toml                  # déploiement Fly.io (volume persistant)
└── .env.example              # toutes les variables documentées
```

---

## Application installable (PWA)

- Manifeste : `public/manifest.webmanifest` (standalone, icônes 192/512/maskable, raccourcis).
- Service worker : `public/sw.js`.
  - Navigations : réseau d’abord, cache ensuite, page `/hors-ligne` en secours.
  - Assets (`/css`, `/js`, `/fonts`, `/icons`, `/art`, `/uploads`) : stale-while-revalidate.
  - API : jamais mise en cache.
  - Pages privées (`Cache-Control: private, no-store`) : jamais mises en cache.
- Bandeau d’installation discret, avec instructions iOS.
- Badge « Hors ligne » piloté par `online` / `offline`.

Le service worker ne s’enregistre qu’en HTTPS ou sur `localhost`.

> **Note** : le bandeau d’installation PWA est activé. Il s’affiche au chargement (si l’application n’est pas déjà installée et que le refus n’a pas été mémorisé) et se ferme proprement via la croix ou après acceptation. Sur mobile, il glisse vers le bas puis est totalement retiré du flux (`display: none`) afin de ne pas masquer le menu de navigation en bas de l’écran.

---

## Musée virtuel 3D

Chaque artiste dispose d’un musée virtuel accessible depuis son profil via le bouton **« Musée 3D »** :

```
GET /artistes/:id/musee
GET /api/artistes/:id/musee   (API JSON des œuvres)
```

### Fonctionnement

- Les œuvres publiées de l’artiste sont accrochées aux murs d’une salle 3D (sol bois, murs argile, plafonniers, plinthes et appliques).
- **Avatar humain animé style jeu vidéo** : jambes et bras articulés, marche, orientation vers la direction de déplacement, caméra troisième personne.
- **Navigation libre** : toucher le sol pour marcher, glisser pour regarder, touches **ZQSD** / flèches sur ordinateur (sans joystick virtuel).
- **Plaques sous les œuvres** : titre et nom de l’artiste, comme dans un musée.
- **Visite guidée** : démarre à la première œuvre, avec navigation œuvre précédente / suivante.
- **Écran de chargement** avec progression réelle des œuvres.
- Cliquer / toucher un tableau ouvre une fiche avec titre, description et lien vers l’œuvre complète.
- Bouton « Quitter le musée » pour revenir au profil.

### Stack 3D

- **Three.js** hébergé en local (`public/js/vendor/three.min.js`) pour respecter la CSP `script-src 'self'`.
- Textures peintes à la volée sur canvas, aucune ombre dynamique : pensé pour rester fluide sur mobile.
- Si WebGL est indisponible, un message propre est affiché.

### Fichiers clés

| Fichier | Rôle |
|---------|------|
| `views/pages/musee.ejs` | Page du musée (canvas, UI, chargement, fiche, visite guidée) |
| `public/js/musee.js` | Moteur Three.js : salle, œuvres, avatar, navigation, étiquettes |
| `public/js/vendor/three.min.js` | Three.js local (669 Ko) |
| `src/routes/public.js` | Routes `/artistes/:id/musee` et `/api/artistes/:id/musee` |

> **Prochaine évolution planifiée :** le musée vivant multijoueur (voir les autres visiteurs en temps réel, réactions, visite guidée partagée). Le cahier des charges complet est dans [`docs/MULTIJOUEUR.md`](docs/MULTIJOUEUR.md).

---

## APK Android

Deux workflows GitHub Actions sont fournis. Les deux se lancent manuellement (`workflow_dispatch`) ou sur un tag `v*`.

### 1. Capacitor — APK immédiat

`.github/workflows/android-capacitor.yml`

L’application Android charge l’URL publique d’Art’reo (pas de site embarqué à reconstruire). Lance le workflow avec `server_url` (HTTPS) et récupère l’artefact `artreo-capacitor-apk`. La valeur par défaut est `https://artreo.onrender.com`.

- Sans secrets : APK **debug**, installable directement.
- Avec les secrets de signature : APK **release** signé.

Secrets optionnels :

| Secret | Contenu |
|---|---|
| `ANDROID_KEYSTORE_BASE64` | Keystore encodé en base64 |
| `ANDROID_KEYSTORE_PASSWORD` | Mot de passe du keystore |
| `ANDROID_KEY_ALIAS` | Alias de la clé |
| `ANDROID_KEY_PASSWORD` | Mot de passe de la clé |

Créer une clé :

```bash
keytool -genkey -v -keystore artreo.keystore -alias artreo \
  -keyalg RSA -keysize 2048 -validity 10000
base64 -w0 artreo.keystore > artreo.keystore.b64
```

### 2. TWA / Bubblewrap — prêt pour le Play Store

`.github/workflows/android-twa.yml`

Construit un APK et un AAB signés à partir du site déployé. Prérequis : un domaine HTTPS **qui sert `/.well-known/assetlinks.json`** (le domaine Render actuel convient) et les secrets suivants.

| Secret | Contenu |
|---|---|
| `TWA_KEYSTORE_BASE64` | Keystore encodé en base64 |
| `TWA_KEYSTORE_PASSWORD` | Mot de passe du keystore |
| `TWA_KEY_PASSWORD` | Mot de passe de la clé |

Variable de dépôt optionnelle : `TWA_PACKAGE_NAME` (défaut `mg.artreo.app`).

Après le build, le workflow affiche l’empreinte SHA-256 dans le résumé. Renseigne-la côté serveur :

```bash
TWA_PACKAGE_NAME=mg.artreo.app
TWA_SHA256=AA:BB:CC:...
```

`/.well-known/assetlinks.json` est alors servi automatiquement, ce qui supprime la barre d’URL du navigateur dans l’application.

> Un APK Capacitor charge une URL distante : il nécessite une connexion. C’est le compromis pour garder un seul code et des mises à jour instantanées. Le TWA offre la même chose avec l’avantage Play Store.

---

## Déploiement

**Instance en ligne : <https://artreo.onrender.com>** (Render, offre gratuite). Voir [Render](#render) pour les détails et le passage à un disque persistant.

> Checklist complète de mise en production : [`docs/PRODUCTION.md`](docs/PRODUCTION.md).

Règles générales :

1. **HTTPS obligatoire** (PWA, cookies `Secure`, service worker). Un reverse proxy Caddy / Nginx convient.
2. **Disque persistant** pour `DATA_DIR` et `UPLOAD_DIR`. Sans cela, la base et les images disparaissent à chaque redéploiement.
3. Renseigner `SITE_URL` avec l’URL publique et `NODE_ENV=production`.
4. Définir un `SEED_PASSWORD` solide si `SEED_ON_BOOT=1` (obligatoire en production), puis désactiver `SEED_ON_BOOT` une fois la base initialisée.
5. Lancer `npm ci --omit=dev` puis `npm start` (le CSS est déjà compilé et versionné).
6. Sauvegarder la base avec `npm run backup` et les images de `UPLOAD_DIR` séparément.
7. Surveiller `GET /healthz` (sonde utilisée par Docker, Render et Fly.io).

Exemple de `Caddyfile` :

```
artreo.mg {
  encode zstd gzip
  reverse_proxy 127.0.0.1:3000
}
```

### Docker

```bash
docker build -t artreo .
docker run -d --name artreo -p 3000:3000 \
  -v artreo-data:/data \
  -e NODE_ENV=production \
  -e SITE_URL=https://artreo.mg \
  -e SEED_ON_BOOT=1 \
  -e SEED_PASSWORD="un-mot-de-passe-solide" \
  artreo
```

Le volume `/data` contient la base et les images (`DATA_DIR=/data`, `UPLOAD_DIR=/data/uploads`).
`SEED_ON_BOOT=1` insère les données de démonstration si la base est vide.

### Tunnel Cloudflare (gratuit, immédiat)

Pour montrer l’application ou tester la PWA sur un téléphone sans hébergeur :

```bash
./scripts/dev-tunnel.sh          # port 3000
PORT=8080 ./scripts/dev-tunnel.sh
```

Le script démarre le serveur puis un tunnel Cloudflare rapide, et affiche une URL
`https://….trycloudflare.com`. L’URL change à chaque lancement et le tunnel s’arrête
avec le terminal. C’est suffisant pour installer la PWA et tester l’APK, pas pour
une mise en production durable.

### Fly.io (alternative, non utilisée)

```bash
fly launch --copy-config --no-deploy
fly volumes create artreo_data --size 1 --region cdg
fly secrets set SEED_PASSWORD="un-mot-de-passe-solide"
fly deploy
```

Puis mettre `SITE_URL` à jour dans `fly.toml` (ou `fly secrets set SITE_URL=https://ton-domaine`).
`fly.toml` monte un volume persistant sur `/data` et suspend la machine quand elle est inactive.

### Render

**Déploiement en ligne actuel : <https://artreo.onrender.com>** (offre gratuite, région Francfort).

`render.yaml` décrit le service Docker. Deux modes :

| Mode | Configuration | Données |
|---|---|---|
| **Gratuit** (actuel) | `plan: free`, pas de disque | Base et images réinitialisées à chaque déploiement ; les données de démo sont réinsérées au démarrage (`SEED_ON_BOOT=1`) |
| Persistant | `plan: starter` + bloc `disk` (1 Go sur `/data`) décommentés | Comptes, œuvres et images conservés |

```bash
render login
render blueprint launch      # ou création du service depuis le dashboard
```

Variables à définir dans le tableau de bord : `SITE_URL`, `SEED_PASSWORD`, `SEED_ON_BOOT=1`,
`DATA_DIR=/data`, `UPLOAD_DIR=/data/uploads`.

Le service redéploie automatiquement à chaque `git push` sur `main`.

| Détail | Valeur |
|---|---|
| URL | <https://artreo.onrender.com> |
| Dashboard | <https://dashboard.render.com/web/srv-dc7acjt9el5s73ctlnh0> |
| Région / plan | Francfort (`frankfurt`) / `free` |
| Runtime | Docker (`Dockerfile`), health check sur `/healthz` |

Le service a été créé via l’API Render : `render.yaml` sert de référence mais n’est pas
encore lié comme Blueprint. Un `render blueprint launch` créera un second service.

> En gratuit, Render endort le service après ~15 min d'inactivité : la première
> requête suivante prend 30–60 s. Et **le mot de passe des comptes de démo est celui
> de `SEED_PASSWORD`** (`Artreo-Lamba-2026` en ligne), pas `artreo2026`.

---

## Sécurité

- Mots de passe : **scrypt** (`node:crypto`), sel aléatoire, comparaison à temps constant.
- Sessions : jeton aléatoire 32 octets, stocké **haché** (SHA-256) en base, cookie `HttpOnly` + `SameSite=Lax` + `Secure` en HTTPS, expiration 30 jours.
- CSRF : double-submit cookie (`artreo_csrf`, `HttpOnly`) + champ `_csrf` ou en-tête `X-CSRF-Token`. Les formulaires multipart sont vérifiés après multer. Le jeton n’est émis que sur les pages qui en ont besoin (session connectée, `/connexion`, `/rejoindre`) : les pages publiques n’en contiennent aucun et restent cacheables ; ces deux pages sont en `no-store` ; le jeton tourne à la déconnexion.
- Cap CSP strict : `script-src 'self'`, aucun script inline. Les données passent par des attributs `data-*`.
- En-têtes : `X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options`, `Permissions-Policy`.
- Uploads : 8 Mo max, types autorisés (JPEG, PNG, WebP, AVIF), vérification des octets magiques, noms générés.
- Rate limiting sur connexion, inscription, commentaires, messages et actions admin.
- Rôles vérifiés côté serveur ; les pages privées ne sont jamais mises en cache.

Avant une mise en production : changer `SEED_PASSWORD`, supprimer ou désactiver les comptes de démo, sauvegarder la base, vérifier `SITE_URL`.

---

## Bilinguisme

- Dictionnaire unique dans `src/i18n.js` (FR + MG), 340+ clés.
- Langue stockée dans le cookie `artreo_lang`, commutateur dans la navigation (`POST /lang`).
- Contenu éditorial : colonnes `*_mg` optionnelles avec repli automatique sur le français (`pick(row, 'title', lang)`).
- Les dates et montants sont formatés côté serveur (`Intl`), les libellés JS passent par des attributs `data-*` localisés.

---

## Crédits

- Les 18 visuels de démonstration sont générés procéduralement (`scripts/make-artworks.mjs`) : compositions abstraites inspirées du lamba, des marchés, des dunes et de la céramique malgache. Aucun visuel sous licence tierce.
- Polices : **Fraunces** et **Instrument Sans** (SIL Open Font License), auto-hébergées.
- Icônes : tracés SVG maison (`src/icons.js`, `scripts/make-icons.mjs`).

---

Fait pour la communauté artistique malgache — **Miarahaba ny zavakanto.**
