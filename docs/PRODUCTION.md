# Mise en production — checklist Art’reo

Ce guide résume tout ce qui doit être vérifié avant d’ouvrir Art’reo au public et après chaque déploiement.

## 1. Variables d’environnement obligatoires

| Variable | Valeur en production | Notes |
|---|---|---|
| `NODE_ENV` | `production` | Active les cookies `Secure` via HTTPS et les contrôles de production |
| `SITE_URL` | `https://artreo.onrender.com` | Liens canoniques, partages, sitemap. Un avertissement est loggé si absent/localhost |
| `PORT` | `3000` (ou imposé par l’hébergeur) | Port HTTP interne |
| `HOST` | `0.0.0.0` | Interface d’écoute |
| `DATABASE_URL` | `postgresql://…@ep-xxx-pooler…neon.tech/neondb?sslmode=verify-full` | **Obligatoire.** Base PostgreSQL permanente (Neon : URL *pooled* avec `-pooler`) |
| `DATABASE_URL_DIRECT` | `postgresql://…@ep-xxx…neon.tech/neondb?sslmode=verify-full` | Optionnel mais recommandé sur Neon : URL *directe* (sans `-pooler`) pour `npm run db:migrate:sqlite` et `npm run backup` |
| `PGSSLMODE` | `require` / `verify-full` / `no-verify` / `disable` | Optionnel. Par défaut, le `sslmode` présent dans `DATABASE_URL` s’applique |
| `PG_POOL_MAX` | `10` | Optionnel. Taille maximale du pool de connexions PostgreSQL |
| `UPLOAD_DIR` | `/data/uploads` | Secours local si le stockage objet n’est pas configuré (disque persistant obligatoire) |
| `S3_BUCKET` | ex. `artreo-uploads` | Bucket Neon Object Storage / S3. **Recommandé en production** avec les 4 variables `AWS_*` ci-dessous |
| `AWS_ENDPOINT_URL_S3` | fourni par Neon | Endpoint S3 de la branche (`https://br-xxx.storage.c-2.…neon.tech`) |
| `AWS_REGION` | fourni par Neon | Région S3 associée à l’endpoint |
| `AWS_ACCESS_KEY_ID` | fourni par Neon | Clé S3 (`storage:read` + `storage:write`) |
| `AWS_SECRET_ACCESS_KEY` | fourni par Neon | Secret S3 associé |
| `SEED_PASSWORD` | mot de passe fort et unique | **Obligatoire** si `SEED_ON_BOOT=1` en production, sinon le démarrage échoue volontairement |
| `ADMIN_PASSWORD` | mot de passe fort distinct (optionnel) | Remplace `SEED_PASSWORD` pour le compte admin de démo |
| `SEED_ON_BOOT` | `1` uniquement pour initialiser une base vide | À désactiver (`0`) dès que la base est initialisée |
| `TWA_PACKAGE_NAME` | ex. `mg.artreo.app` | Pour `/.well-known/assetlinks.json` |
| `TWA_SHA256` | empreinte(s) SHA-256 | Une ou plusieurs, séparées par des virgules |

Ne jamais committer le fichier `.env` ni les secrets. En local, copier `.env.example` vers `.env`.
Le schéma PostgreSQL (`src/schema.sql`) est créé automatiquement au démarrage (idempotent).

## 2. Base PostgreSQL, sauvegardes et migration

La base vit dans Neon PostgreSQL : elle survit aux redéploiements et redémarrages de l’application.
Les images envoyées sont stockées dans **Neon Object Storage** (compatible S3) via `S3_BUCKET` + `AWS_*` : aucun disque persistant n’est nécessaire. Sans ces variables, elles retombent sur `UPLOAD_DIR` et nécessitent alors un disque persistant sauvegardé séparément.

### Configuration Neon

- Dans le tableau de bord Neon (**Connect**), récupère les deux chaînes :
  - **Pooled connection** (l’hôte contient `-pooler`) → `DATABASE_URL` pour l’application ;
  - **Direct connection** (sans `-pooler`) → `DATABASE_URL_DIRECT` pour les scripts de maintenance (`db:migrate:sqlite`, `backup`).
- Utilise `?sslmode=verify-full` (les certificats Neon étant valides ; `require` est déprécié).
- `PG_POOL_MAX=5` est un bon réglage pour un petit service.
- `npm run db:seed` crée le schéma et les données de démo si la base est vide ; `npm run db:reset` repart de zéro.
- Le schéma (`src/schema.sql`) est aussi créé automatiquement au démarrage de l’application.

### Configuration Neon Object Storage (images)

L’URL PostgreSQL (`DATABASE_URL`) ne stocke pas les fichiers : Neon Object Storage est un service S3 séparé dans le même projet Neon, sur la même branche.

1. Vérifie que le projet est dans une région compatible (Francfort, Virginie, Ohio ou Singapour) et que la branche est prête.
2. Crée un bucket (par ex. `artreo-uploads`) et une clé avec les droits `storage:read` + `storage:write` (console Neon, `neon deploy` avec `neon.ts`, CLI ou API — voir <https://neon.com/docs/storage/get-started>).
3. Renseigne dans l’environnement du service :
   - `S3_BUCKET=artreo-uploads`
   - `AWS_ENDPOINT_URL_S3`, `AWS_REGION`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` (fournis par Neon).
4. L’application sert toujours les images sous `/uploads/…` (même URL qu’en local) et les stocke dans le bucket.

Les 5 variables doivent être définies ensemble : si elles sont partielles, l’application refuse de démarrer pour éviter un basculement silencieux vers le disque.

### Migration des données SQLite existantes

L’ancienne base locale `data/artreo.db` (et le volume `/data/artreo.db` en production) peut être importée :

```bash
# Base cible vide, DATABASE_URL défini dans .env
npm run db:migrate:sqlite
# ou vers un fichier précis :
npm run db:migrate:sqlite -- /chemin/vers/artreo.db
# pour remplacer le contenu d’une base cible déjà initialisée :
npm run db:migrate:sqlite -- --reset
```

La migration conserve les identifiants, les mots de passe, les dates et remet les séquences à jour.

Pour les images de l’ancien `UPLOAD_DIR` vers Neon Object Storage :

```bash
npm run uploads:to-s3
# ou depuis un dossier précis :
npm run uploads:to-s3 -- /ancien/dossier/uploads
```

Les noms de fichiers sont conservés, donc les URLs déjà stockées en base restent valables.

### Sauvegarde de la base

Prérequis : `pg_dump` (paquet `postgresql-client`, déjà présent dans l’image Docker). **La version majeure de `pg_dump` doit être au moins égale à celle du serveur** (Neon est actuellement en PostgreSQL 18 : utiliser `postgresql-client-18` ou plus récent).

```bash
npm run backup
# ou vers un dossier précis :
npm run backup -- /chemin/vers/sauvegardes
```

La commande crée `backups/artreo-AAAAMMJJ-HHMMSS.dump` (format custom PostgreSQL). Si `DATABASE_URL_DIRECT` est défini, il est utilisé automatiquement (recommandé sur Neon). Avec `sslmode=verify-full`, le script ajoute automatiquement `PGSSLROOTCERT=system` pour `pg_dump` (PostgreSQL 17+) ; sinon définir `PGSSLROOTCERT` ou `sslrootcert=`.
Sur un hébergeur, pense aussi aux sauvegardes automatiques / snapshots de la base gérée (Neon : historique / PITR selon l’offre).

Le dump PostgreSQL ne contient **pas** les images. Avec Neon Object Storage, elles sont versionnées avec la branche Neon (PITR/snapshots selon l’offre) ; en stockage local, sauvegarde séparément `UPLOAD_DIR`.

### Restauration

```bash
DIRECT_URL="${DATABASE_URL_DIRECT:-$DATABASE_URL}"
PGSSLROOTCERT=system pg_restore --clean --if-exists --no-owner --no-privileges \
  --dbname "$DIRECT_URL" backups/artreo-AAAAMMJJ-HHMMSS.dump
```

Si `DATABASE_URL_DIRECT` contient déjà `?sslmode=verify-full`, `PGSSLROOTCERT=system` peut être nécessaire. Idéalement, tester la restauration dans une branche Neon de test pour ne pas écraser la production.

1. Idéalement arrêter l’application ou les écritures pendant la restauration.
2. Restaurer le dump dans la base cible.
3. Redémarrer et vérifier `/healthz` puis une page publique.
4. Vérifier aussi les images : bucket Neon Object Storage (restaurer la branche si besoin) ou copie de `UPLOAD_DIR`.

## 3. Santé et supervision

- Sonde : **`GET /healthz`** → `200 {"ok":true}` si PostgreSQL répond, `503` sinon. Aucune donnée sensible n’est exposée.
- Render : `healthCheckPath: /healthz` dans `render.yaml`.
- Fly.io : check `http` sur `/healthz` dans `fly.toml`.
- Docker : `HEALTHCHECK` intégré au `Dockerfile`.
- Les logs applicatifs doivent être collectés par l’hébergeur (stdout/stderr). Les erreurs 500 sont loggées avec le préfixe `[artreo]`.

## 4. Sécurité

- **HTTPS obligatoire** : PWA, cookies `Secure`, service worker et en-têtes HSTS.
- **Reverse proxy** : transmettre `X-Forwarded-Proto` (Caddy/Nginx/Render/Fly le font). `trust proxy` est activé côté Express.
- **Secrets** : `DATABASE_URL`, `DATABASE_URL_DIRECT`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `SEED_PASSWORD`, `ADMIN_PASSWORD` en variables d’environnement secrètes de l’hébergeur, jamais dans Git.
- **Comptes de démo** : avant ouverture, lancer `npm run launch:secure` (simulation) puis `npm run launch:secure -- --apply`. Le script suspend les visiteurs de démo, régénère les mots de passe artistes/admin, supprime leurs sessions et écrit les identifiants dans `backups/launch-credentials-*.txt` (mode 600, ignoré par Git). Ensuite, passer `SEED_ON_BOOT=0`. `SEED_ON_BOOT=1` est prévu pour une démo fraîche, pas pour une base de production durable.
- **En-têtes actifs** : CSP stricte (`script-src 'self'`), `X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options`, `Cross-Origin-Opener-Policy`, `Cross-Origin-Resource-Policy`, `Permissions-Policy`, HSTS en HTTPS.
- **API** : réponses en `Cache-Control: private, no-store`.
- **Uploads** : 8 Mo max, types image contrôlés par signature binaire, noms générés.
- **Sessions** : jetons hachés en base PostgreSQL, cookie `HttpOnly` + `SameSite=Lax` + `Secure` en HTTPS, expiration 30 jours.
- **Rate limiting** sur connexion, inscription, commentaires, messages, favoris, recherche, admin.
- **Pages privées** : `Cache-Control: private, no-store`.
- Vérifier que le jeton GitHub présent dans l’URL du remote local n’est pas exposé et le renouveler si nécessaire.

## 5. Vérifications avant mise en ligne

1. `npm run check` passe.
2. `npm ci --omit=dev` fonctionne dans l’image Docker (`npm run build:css` déjà compilé et versionné).
3. `GET /healthz` répond `{"ok":true}`.
4. `GET /` répond en HTTPS, la page de connexion et le musée 3D s’affichent.
5. Créer un compte, publier une œuvre test, téléverser une image, vérifier que **compte, œuvre et image** survivent à un redéploiement (et que l’image est bien dans le bucket Neon Object Storage, ou sur le volume `UPLOAD_DIR` en secours).
6. Vérifier les en-têtes avec `curl -I https://votre-domaine.tld/`.
7. Vérifier le manifeste PWA, le service worker et l’installation sur mobile.
8. Tester une sauvegarde `npm run backup` et vérifier la taille du fichier produit ; vérifier aussi la sauvegarde/PITR du stockage objet.
9. Vérifier que `SEED_ON_BOOT=0` et que les comptes de démo sont verrouillés (`npm run launch:secure`).
10. Vérifier `SITE_URL` (pas de `localhost`).
11. Pour une bêta : dérouler le protocole de test avec de vrais utilisateurs (`docs/TESTEURS_BETA.md`) et corriger les P0/P1 avant l’ouverture publique.

## 6. Déploiement Docker

Pour le développement local, `docker compose up -d db` démarre PostgreSQL (identifiants `artreo` / `artreo`).

```bash
docker build -t artreo .
docker run -d --name artreo -p 3000:3000 \
  -e NODE_ENV=production \
  -e SITE_URL=https://artreo.mg \
  -e DATABASE_URL="postgresql://user:pass@ep-xxx-pooler.eu-central-1.aws.neon.tech/neondb?sslmode=verify-full" \
  -e DATABASE_URL_DIRECT="postgresql://user:pass@ep-xxx.eu-central-1.aws.neon.tech/neondb?sslmode=verify-full" \
  -e S3_BUCKET="artreo-uploads" \
  -e AWS_ENDPOINT_URL_S3="https://..." \
  -e AWS_REGION="..." \
  -e AWS_ACCESS_KEY_ID="..." \
  -e AWS_SECRET_ACCESS_KEY="..." \
  -e SEED_ON_BOOT=1 \
  -e SEED_PASSWORD="un-mot-de-passe-solide" \
  artreo
```

Avec `S3_BUCKET` + `AWS_*`, les images vont dans Neon Object Storage et aucun volume n’est nécessaire.
Sans ces variables, ajoute `-v artreo-uploads:/data/uploads` pour conserver les images sur disque (`UPLOAD_DIR=/data/uploads`).
`SEED_ON_BOOT=1` insère les données de démonstration si la base PostgreSQL est vide.
Ensuite, placer Caddy ou Nginx en HTTPS devant le port 3000.

## 7. Mise à jour de l’application

1. Déployer le nouveau code (`git push` sur `main` pour Render).
2. Le conteneur redémarre ; la sonde `/healthz` valide le démarrage et le schéma est vérifié.
3. Le service worker passe en `artreo-vN` et purge les anciens caches.
4. Vérifier les logs de démarrage (URL, mode production, base PostgreSQL, stockage des images S3 ou dossier local).
5. En cas de problème : restaurer la dernière sauvegarde PostgreSQL et les images (branche/bucket Neon Object Storage ou `UPLOAD_DIR`), puis redéployer le commit précédent.

## 8. Prochaine évolution planifiée

Le mode multijoueur du musée est spécifié dans [`docs/MULTIJOUEUR.md`](MULTIJOUEUR.md). Avant de l’activer en production, vérifier le support WebSocket de l’hébergeur et adapter la CSP (`connect-src`) si nécessaire.
