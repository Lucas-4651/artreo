# Art’reo

**La galerie communautaire de l’art malgache.** Une application web mobile-first, bilingue français / malgache, installable comme application (PWA) et empaquetable en APK Android.

> **Démo en ligne : <https://artreo.onrender.com>** — offre Render gratuite (voir [Déploiement](#déploiement)).
> Les comptes de démonstration de l’instance publique sont verrouillés ; créez un compte pour tester.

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
| Runtime | Node.js **≥ 22.5** | LTS moderne, aucune compilation native |
| Serveur | Express 5 | Simple, stable, écosystème connu |
| Vues | EJS (rendu serveur) | SEO, première peinture rapide, peu de JavaScript |
| Styles | Tailwind CSS 3.4 + composants maison | Design system contrôlé, pas de dépendance runtime |
| Base | PostgreSQL (`pg`) | Base permanente, sauvegardes et concurrence pour la production |
| Auth | scrypt + sessions PostgreSQL + cookie signé | Pas de dépendance externe |
| Uploads | multer + sniffing magique, **Neon Object Storage (S3)** ou disque local | Fichiers contrôlés, 8 Mo max, sans volume en production |
| PWA | Service worker maison | Hors ligne, installation, cache maîtrisé |
| Android | Capacitor + Bubblewrap (TWA) | APK immédiat, Play Store plus tard |

Aucune compilation native : le projet tourne tel quel sur Termux / ARM.

---

## Démarrage rapide

Prérequis : **Node.js 22.5 ou plus** (22.22 recommandé), npm et **PostgreSQL** (local ou géré).

```bash
docker compose up -d db   # PostgreSQL local (artreo/artreo, port 5432)
cp .env.example .env      # adapter DATABASE_URL si besoin
npm install
npm run setup             # polices, icônes, visuels de démo, CSS, schéma + données
npm run dev               # http://localhost:3000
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
| `DATABASE_URL` | — | **Obligatoire.** URL PostgreSQL (`postgres://…`), ex. `postgres://artreo:artreo@localhost:5432/artreo` ou l’URL Neon *pooled* |
| `DATABASE_URL_DIRECT` | — | Optionnel (recommandé sur Neon) : URL *directe* sans `-pooler`, utilisée par la migration SQLite et `pg_dump` |
| `PGSSLMODE` | — | Optionnel : `require`, `verify-full`, `no-verify` ou `disable` (sinon `sslmode` de l’URL s’applique) |
| `PG_POOL_MAX` | `10` | Optionnel : taille du pool de connexions PostgreSQL |
| `UPLOAD_DIR` | `./public/uploads` | Dossier local des images (utilisé si le stockage objet n’est pas configuré) |
| `S3_BUCKET` | — | Bucket Neon Object Storage (ou S3) pour les images. À définir avec les 4 variables `AWS_*` ci-dessous pour activer le stockage objet |
| `AWS_ENDPOINT_URL_S3` | — | Endpoint S3 de la branche Neon (fourni par `neon deploy` / `neon env pull`) |
| `AWS_REGION` | — | Région S3 Neon (fournie avec l’endpoint) |
| `AWS_ACCESS_KEY_ID` | — | Identifiant de la clé S3 Neon (`storage:read` + `storage:write`) |
| `AWS_SECRET_ACCESS_KEY` | — | Secret de la clé S3 Neon |
| `SEED_PASSWORD` | `artreo2026` en dev | Mot de passe des comptes de démo. **Obligatoire en production** si `SEED_ON_BOOT=1` (sinon le conteneur s’arrête) |
| `ADMIN_PASSWORD` | — | Mot de passe spécifique du compte admin de démo (optionnel) |
| `SEED_ON_BOOT` | — | `1` : insère les données de démo au démarrage du conteneur si la base est vide |
| `TWA_PACKAGE_NAME` | — | Package Android pour `assetlinks.json` |
| `TWA_SHA256` | — | Empreinte de signature (une ou plusieurs, séparées par des virgules) |

---

## Comptes de démonstration

En local, `npm run db:seed` crée les comptes de démo avec le mot de passe
`artreo2026` (modifiable avec `SEED_PASSWORD`).

En production, l’instance <https://artreo.onrender.com> a été sécurisée avant
l’ouverture : `SEED_ON_BOOT=0`, les comptes visiteurs de démo sont suspendus et
les mots de passe des comptes artistes/admin ont été régénérés
(`npm run launch:secure -- --apply`). Les nouveaux identifiants ne sont pas dans
Git.

La base de démonstration contient 5 catégories, 17 œuvres (dont 2 brouillons), des commentaires, des favoris et des messages.

---

## Scripts

| Commande | Effet |
|---|---|
| `npm run dev` | Serveur en mode watch |
| `npm start` | Serveur de production |
| `npm run build:css` | Compile Tailwind vers `public/css/app.css` |
| `npm run dev:css` | Tailwind en watch |
| `npm run db:seed` | Crée le schéma et insère les données de démo si la base est vide |
| `npm run db:reset` | Efface et réinsère les données de démo |
| `npm run db:migrate:sqlite` | Importe l’ancienne base `data/artreo.db` vers PostgreSQL |
| `npm run uploads:to-s3` | Copie les images locales vers Neon Object Storage / S3 |
| `npm run launch:secure` | Simule / applique (`-- --apply`) la sécurisation des comptes de démo |
| `npm run backup` | Sauvegarde PostgreSQL avec `pg_dump` dans `backups/` |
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
│   ├── schema.sql            # schéma PostgreSQL
│   ├── db.js                 # pool pg + adaptateur de requêtes async
│   ├── auth.js               # scrypt, sessions, cookies
│   ├── middleware.js         # sécurité, i18n, CSRF, rôles, locals
│   ├── i18n.js               # dictionnaire FR / MG
│   ├── data.js               # requêtes métier
│   ├── upload.js             # multer, validation + stockage S3 / disque local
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
├── scripts/                  # générateurs (icônes, art, polices, tunnel, Android), backup, migration SQLite
├── docs/
│   ├── PRODUCTION.md         # checklist de mise en production, sauvegardes, santé
│   └── MULTIJOUEUR.md        # cahier des charges du musée vivant multijoueur
├── .github/workflows/        # APK Capacitor + TWA Bubblewrap
├── Dockerfile                # image Node 22 non-root, pg_dump inclus
├── docker-compose.yml        # PostgreSQL local (+ app en option)
├── docker-entrypoint.sh      # prépare le dossier des images puis lance l’app
├── render.yaml               # déploiement Render (Neon PostgreSQL + Neon Object Storage)
├── fly.toml                  # déploiement Fly.io (Neon PostgreSQL + stockage objet, volume de secours)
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

**Instance en ligne : <https://artreo.onrender.com>** (Render, offre gratuite). Voir [Render](#render) pour les détails sur PostgreSQL et le stockage des images.

> Checklist complète de mise en production : [`docs/PRODUCTION.md`](docs/PRODUCTION.md).

Règles générales :

1. **HTTPS obligatoire** (PWA, cookies `Secure`, service worker). Un reverse proxy Caddy / Nginx convient.
2. **PostgreSQL permanent sur Neon** via `DATABASE_URL` : la base survit aux redéploiements. Le schéma est créé automatiquement au démarrage.
3. **Images dans Neon Object Storage (S3)** via `S3_BUCKET` + `AWS_*` : aucun disque persistant n’est nécessaire. À défaut, l’application utilise `UPLOAD_DIR` (disque persistant obligatoire en production).
4. Renseigner `SITE_URL` avec l’URL publique et `NODE_ENV=production`.
5. Définir un `SEED_PASSWORD` solide si `SEED_ON_BOOT=1` (obligatoire en production), puis désactiver `SEED_ON_BOOT` une fois la base initialisée.
6. Lancer `npm ci --omit=dev` puis `npm start` (le CSS est déjà compilé et versionné).
7. Sauvegarder la base avec `npm run backup` (`pg_dump`). Les images du bucket objet suivent la branche Neon (PITR/snapshots) ou doivent être copiées séparément si stockage local.
8. Surveiller `GET /healthz` (sonde utilisée par Docker, Render et Fly.io).

Migration de l’ancienne base SQLite : `npm run db:migrate:sqlite` (voir [`docs/PRODUCTION.md`](docs/PRODUCTION.md)).

Exemple de `Caddyfile` :

```
artreo.mg {
  encode zstd gzip
  reverse_proxy 127.0.0.1:3000
}
```

### Neon (PostgreSQL + Object Storage)

L’URL PostgreSQL (`DATABASE_URL`) ne transporte pas les images : Neon Object Storage est un service S3 compatible séparé dans le **même projet Neon**, avec son propre endpoint et ses propres identifiants.

1. Crée un projet sur <https://neon.tech> dans une région compatible Object Storage (Francfort, Virginie, Ohio ou Singapour).
2. Dans **Connect**, copie l’URL **pooled** (l’hôte contient `-pooler`) dans `DATABASE_URL`, avec `?sslmode=require` (ou `?sslmode=verify-full`, certificats Neon valides).
3. Renseigne l’URL **directe** (sans `-pooler`) dans `DATABASE_URL_DIRECT` : elle sert aux migrations et sauvegardes `pg_dump`.
4. Optionnel : `PG_POOL_MAX=5` pour limiter les connexions.
5. Pour les images, active Object Storage sur la branche de production (voir <https://neon.com/docs/storage/get-started>) : crée un bucket `artreo-uploads` et une clé `storage:read` + `storage:write`, puis récupère `AWS_ENDPOINT_URL_S3`, `AWS_REGION`, `AWS_ACCESS_KEY_ID` et `AWS_SECRET_ACCESS_KEY` (console Neon, `neon deploy` avec `neon.ts`, ou `neon env pull`).

Ajoute aussi `S3_BUCKET=artreo-uploads` (et les 4 variables `AWS_*`) dans `.env` ou chez l’hébergeur.
Les 5 variables doivent être définies ensemble ; sans elles, l’application utilise le disque local `UPLOAD_DIR`.

6. Initialise la base :

```bash
npm run db:seed     # crée le schéma et les données de démo si la base est vide
# ou pour importer l'ancienne base SQLite :
npm run db:migrate:sqlite
# puis copier les images locales vers le bucket :
npm run uploads:to-s3
```

Avec Render, renseigne `DATABASE_URL`, `DATABASE_URL_DIRECT`, `S3_BUCKET`, `AWS_ENDPOINT_URL_S3`, `AWS_REGION`, `AWS_ACCESS_KEY_ID` et `AWS_SECRET_ACCESS_KEY` dans les variables secrètes du service ; `render.yaml` ne crée plus de base Render. Voir la doc Neon : <https://neon.com/docs/storage/get-started>.

### Docker

En local, `docker compose up -d db` démarre PostgreSQL (`artreo/artreo`, port 5432) ; `docker compose up --build` lance aussi l’application.

```bash
docker build -t artreo .
docker run -d --name artreo -p 3000:3000 \
  -v artreo-uploads:/data/uploads \
  -e NODE_ENV=production \
  -e SITE_URL=https://artreo.mg \
  -e DATABASE_URL="postgres://artreo:motdepasse@hote:5432/artreo?sslmode=require" \
  -e SEED_ON_BOOT=1 \
  -e SEED_PASSWORD="un-mot-de-passe-solide" \
  artreo
```

Si le stockage objet est configuré, ajoute `-e S3_BUCKET=... -e AWS_ENDPOINT_URL_S3=... -e AWS_REGION=... -e AWS_ACCESS_KEY_ID=... -e AWS_SECRET_ACCESS_KEY=...` : le volume `/data/uploads` devient inutile. Sans ces variables, il contient les images (`UPLOAD_DIR=/data/uploads`). La base est externe via `DATABASE_URL`.
`SEED_ON_BOOT=1` insère les données de démonstration si la base PostgreSQL est vide.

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
# volume uniquement si le stockage objet n’est pas configuré
# fly volumes create artreo_uploads --size 1 --region cdg
fly secrets set DATABASE_URL="postgresql://..." DATABASE_URL_DIRECT="postgresql://..." SEED_PASSWORD="un-mot-de-passe-solide"
fly secrets set S3_BUCKET="artreo-uploads" AWS_ENDPOINT_URL_S3="https://..." AWS_REGION="..." AWS_ACCESS_KEY_ID="..." AWS_SECRET_ACCESS_KEY="..."
fly deploy
```

Branche la base Neon via `DATABASE_URL` et le stockage objet via `S3_BUCKET` + `AWS_*`.
Puis mettre `SITE_URL` à jour dans `fly.toml` (ou `fly secrets set SITE_URL=https://ton-domaine`).
Avec le stockage objet, retire le bloc `[mounts]` de `fly.toml` ; sinon il monte un volume persistant de secours sur `/data`. La machine est suspendue quand elle est inactive.

### Render

**Déploiement en ligne actuel : <https://artreo.onrender.com>** (offre gratuite, région Francfort).

`render.yaml` décrit le service Docker et attend une **base Neon externe** via `DATABASE_URL` / `DATABASE_URL_DIRECT`. Les images peuvent être stockées dans **Neon Object Storage** (recommandé, aucun volume nécessaire) :

| Mode | Configuration | Données |
|---|---|---|
| **Neon Object Storage** (recommandé) | `S3_BUCKET` + `AWS_*` | Base Neon + images persistantes, même sur `plan: free` |
| Disque de secours | `plan: starter` + bloc `disk` (1 Go sur `/data`) + `UPLOAD_DIR=/data/uploads` | Base Neon + images sur le disque Render |

Sans stockage objet ni disque, les images sont perdues à chaque redéploiement.

```bash
render login
render blueprint launch      # ou création du service depuis le dashboard
```

Variables à définir dans le tableau de bord : `DATABASE_URL` (URL Neon poolée), `DATABASE_URL_DIRECT` (URL Neon directe), `S3_BUCKET`, `AWS_ENDPOINT_URL_S3`, `AWS_REGION`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `SITE_URL`, `SEED_PASSWORD`, `SEED_ON_BOOT=1` (à passer à `0` après l’initialisation).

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
> requête suivante prend 30–60 s. Les comptes de démo de l’instance publique sont
> verrouillés ; les identifiants ne sont pas versionnés dans Git.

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

Avant une mise en production : exécuter `npm run launch:secure -- --apply`, passer `SEED_ON_BOOT=0`, sauvegarder la base, vérifier `SITE_URL` et utiliser `sslmode=verify-full`. Le guide de test avec de vrais utilisateurs est dans [`docs/TESTEURS_BETA.md`](docs/TESTEURS_BETA.md).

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
