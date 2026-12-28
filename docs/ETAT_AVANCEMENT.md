# État d’avancement — PostgreSQL Neon, stockage S3 et production Render

Dernière mise à jour : **28 décembre 2026**

Ce document retrace tout ce qui a été mis en place, déployé et vérifié pour passer Art’reo de SQLite local à une production persistante sur **Render + Neon PostgreSQL + Neon Object Storage**. Il sert de point de reprise pour la suite du projet.

---

## 1. Vue d’ensemble de la production

| Élément | Valeur actuelle |
|---|---|
| URL publique | <https://artreo.onrender.com> |
| Santé | `GET /healthz` → `200 {"ok":true}` |
| Hébergeur | Render, service web Docker `artreo` |
| ID service Render | `srv-dc7acjt9el5s73ctlnh0` |
| Dashboard Render | <https://dashboard.render.com/web/srv-dc7acjt9el5s73ctlnh0> |
| Région / offre | Francfort · plan gratuit (instance unique, mise en veille possible) |
| Déploiement | Auto-deploy sur `main` (dernier déploiement réussi : `dep-dcpb46ivcj2c73b28840`) |
| Commit en production | `8772e6f` — `feat(db): passe à PostgreSQL Neon et au stockage objet S3` |
| Base de données | Neon PostgreSQL, `eu-central-1`, URL *pooled* pour l’app, URL *directe* pour scripts |
| Images | Neon Object Storage (compatible S3), bucket `artreo`, exposé via `/uploads/<nom>` |
| Gestion Render dans OpenCode | MCP Render connecté et opérationnel (`tools.render.*`) |

### Flux technique

```
Navigateur / PWA
      │ HTTPS
      ▼
Render (Docker, Express 5, Node 22)
      │                         │
      │ pg Pool (DATABASE_URL)  │ @aws-sdk/client-s3 (S3_BUCKET + AWS_*)
      ▼                         ▼
Neon PostgreSQL            Neon Object Storage
(tables métier, sessions)  (images /uploads/…)
```

- Les pages et l’administration sont rendues côté serveur (EJS).
- `src/db.js` expose un adaptateur asynchrone (`q.all`, `q.get`, `q.run`, `q.exec`) au-dessus de `pg.Pool` ; les requêtes SQL conservent leurs placeholders `?` (convertis en `$1, $2…`) et le schéma cible PostgreSQL (`SERIAL`, `TIMESTAMPTZ`, `ILIKE`, `ON CONFLICT DO NOTHING`, `RETURNING id`).
- `src/upload.js` stocke les images dans Neon Object Storage quand les 5 variables S3 sont présentes, sinon dans `UPLOAD_DIR`. Toutes les images restent servies publiquement sous `/uploads/…` (l’application proxy les objets S3).

---

## 2. Travaux réalisés

### 2.1 Migration SQLite → PostgreSQL (commit `8772e6f`)

- Remplacement complet de l’accès SQLite par PostgreSQL :
  - `src/db.js` : pool `pg`, conversion des placeholders, gestion des types `COUNT`/`SUM`, configuration SSL, `initDb`/`closeDb`/`describeDb`.
  - `src/schema.sql` : schéma PostgreSQL avec clés étrangères `ON DELETE CASCADE` / `SET NULL`, index et contraintes.
  - Toutes les routes (`public`, `auth`, `api`, `visitor`, `artist`, `admin`), `src/auth.js`, `src/data.js`, `src/middleware.js`, `src/util.js`, `src/seed.js`, `server.js` passés en asynchrone PostgreSQL.
  - Vérification SSL/tLS via `DATABASE_URL` (option `PGSSLMODE` également disponible).
- Scripts ajoutés :
  - `scripts/migrate-sqlite-to-pg.mjs` (`npm run db:migrate:sqlite`) : importe `data/artreo.db` en conservant identifiants, mots de passe, dates et séquences.
  - `scripts/backup.mjs` (`npm run backup`) : sauvegarde `pg_dump` au format custom, utilise `DATABASE_URL_DIRECT` si défini.
- Documentation mise à jour : `README.md`, `docs/PRODUCTION.md`, `.env.example`, `render.yaml`, `fly.toml`, `docker-compose.yml`, `Dockerfile`.
- `npm run check` validé.
- Migration commitée et poussée sur `main` (`8772e6f`).

### 2.2 Neon Object Storage pour les images

- `src/upload.js` :
  - Variables lues : `S3_BUCKET`, `AWS_ENDPOINT_URL_S3`, `AWS_REGION`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`.
  - Les 5 variables doivent être définies ensemble ; une configuration partielle arrête le démarrage pour éviter un basculement silencieux vers le disque.
  - Client S3 avec `forcePathStyle: true` (imposé par Neon Object Storage), upload/suppression d’objets, proxy `GET /uploads/:name`.
  - Fallback local `UPLOAD_DIR` si aucune variable S3 n’est définie.
- Tous les appels d’enregistrement/suppression d’images dans les routes ont été passés en `await`.
- Script `scripts/migrate-uploads-to-s3.mjs` (`npm run uploads:to-s3`) pour copier un ancien dossier `uploads/` vers le bucket.
- Test réel effectué en local sur le bucket `artreo` : upload, lecture via `/uploads/…` et suppression confirmés.

### 2.3 Base Neon : état des données

- Connexion réelle vérifiée : 8 tables présentes (`users`, `categories`, `artworks`, `artwork_images`, `favorites`, `comments`, `messages`, `sessions`).
- La base était initialement vide. Au déploiement réussi, `SEED_ON_BOOT=1` et `SEED_PASSWORD` ont initialisé les données de démonstration.
- Données actuellement en production (identiques à la base SQLite locale `data/artreo.db`) :
  - **7 comptes** (1 admin, 4 artistes, 2 visiteurs) ;
  - **17 œuvres** (dont 2 brouillons), **5 catégories** ;
  - **8 commentaires**, **8 favoris**, **4 messages**.
- Aucun dossier `uploads/` local à migrer : les visuels de démonstration sont les SVG versionnés dans `public/art/`. `data/artreo.db` reste une archive locale, l’application ne l’utilise plus.

### 2.4 Configuration Render

Le service Render existait déjà (créé précédemment, non relié automatiquement au `render.yaml` du dépôt) ; sa configuration a été complétée par l’API Render.

Variables présentes sur le service `artreo` (les valeurs secrètes ne sont pas dans Git) :

- `NODE_ENV=production`
- `SITE_URL=https://artreo.onrender.com`
- `DATABASE_URL`
- `DATABASE_URL_DIRECT`
- `PG_POOL_MAX=5`
- `S3_BUCKET`, `AWS_ENDPOINT_URL_S3`, `AWS_REGION`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`
- `SEED_ON_BOOT=1`, `SEED_PASSWORD`
- `UPLOAD_DIR=/data/uploads` (secours)
- `DATA_DIR=/data` (hérité de l’ancienne version SQLite)

Autres actions :

- Health check Render corrigé de `/` vers **`/healthz`**.
- Premier déploiement du commit `8772e6f` en échec (`Error: DATABASE_URL est obligatoire`) car les variables Neon/S3 manquaient ; l’ancienne version SQLite restait en ligne.
- Après ajout des variables, redéploiement déclenché : `dep-dcpb46ivcj2c73b28840` est **live** depuis le `2026-12-28T19:02:28Z`.
- Logs de démarrage confirmant :
  - `Base PostgreSQL : …neon.tech/neondb`
  - `Images : Stockage objet S3 (artreo @ https://…neon.tech)`
  - `Écoute 0.0.0.0:10000 | production`
- Vérifications HTTP : `/healthz`, `/`, `/oeuvres`, `/artistes`, `/a-propos`, `/connexion` → `200`.

> `render.yaml` documente la configuration cible et peut servir de Blueprint, mais le service actuel a été configuré via l’API/dashboard : ne pas lancer un déploiement Blueprint sans vérifier qu’il ne recrée pas un doublon de service.

### 2.5 Outillage Render dans OpenCode

- Installation du plugin OpenCode Render avec MCP :
  ```bash
  curl -fsSL https://raw.githubusercontent.com/render-oss/render-opencode-plugin/main/install.sh | bash -s -- --enable-mcp
  ```
- Fichiers installés dans `~/.config/opencode/` :
  - `opencode.json` : MCP distant `https://mcp.render.com/mcp` avec en-tête `Authorization: Bearer {env:RENDER_API_KEY}` ;
  - `plugins/render.ts` ;
  - `agents/render.md` ;
  - commandes `deploy-to-render.md` et `check-render-status.md` ;
  - 21 compétences Render dans `~/.config/opencode/skills/`.
- `RENDER_API_KEY` (clé API Render, jamais dans Git) est exportée depuis `~/.bashrc`.
- Cause du premier `unauthorized` MCP : un service OpenCode en arrière-plan lancé avant l’ajout de la clé, donc sans `RENDER_API_KEY` dans son environnement. Après redémarrage complet d’OpenCode, le MCP fonctionne (`list_workspaces`, `list_services`, `list_environment_variables`, `list_deploys`, `list_logs`, `trigger_deploy`, etc.).
- La clé API Render a aussi été testée directement sur l’API REST Render et sur l’endpoint MCP (HTTP 200, workspace « My Workspace ») ; elle est valide.

### 2.6 Tests de bout en bout de la production

Un test complet a été exécuté contre `https://artreo.onrender.com` via le script versionné **`scripts/e2e-prod.mjs`** :

```bash
node --no-warnings scripts/e2e-prod.mjs
# options : PROD_URL=…, E2E_ADMIN_PASSWORD=…
```

Le script crée ses propres comptes/œuvres/catégories de test (préfixe `e2e-prod-<horodatage>`), effectue les parcours via HTTP comme un vrai navigateur, puis supprime tout (y compris un filet de sécurité SQL/S3 en `finally`).

**Résultat : 31 PASS / 0 FAIL.**

Couverture :

- **Public et sécurité** : `/healthz`, CSP, HSTS, `nosniff`, `X-Frame-Options`, absence de `X-Powered-By`, pages principales, 404, `robots.txt`, `sitemap.xml`, manifest PWA, CSS/JS/SVG, avatar, bascule de langue FR/MG, cookie CSRF.
- **API** : recherche, musée virtuel, musée JSON, favoris (CSRF obligatoire `419`, anonyme `401`).
- **Authentification et rôles** : mauvais mot de passe `401`, CSRF absent, inscription visiteur/artiste, doublon `409`, cookies de session `HttpOnly` + `Secure` + `SameSite=Lax`, isolation `/admin` et `/atelier` (`403`), suspension bloquant la connexion (`403`).
- **Admin** : pages, CRUD catégories, CRUD utilisateurs (création, édition, suspension/réactivation, suppression), mise à la une, archivage/publication d’œuvre, modération et suppression de commentaires.
- **Visiteur** : profil complet, upload avatar + cover vers Neon S3, lecture des images, refus d’un faux fichier image, suppression d’avatar (objet S3 supprimé), favoris, commentaires (création, édition, masquage/réaffichage, suppression), changement de mot de passe, déconnexion/reconnexion, suppression de compte et nettoyage des données liées.
- **Artiste** : inscription, accès atelier, création d’œuvre brouillon, upload multi-images S3, changement de couverture, suppression d’images et vérification `404`, édition, cover S3, publication, visibilité recherche/page artiste/API musée, suppression d’œuvre et de son cover S3.
- **Messagerie** : envoi visiteur → artiste, boîte d’envoi, lecture/marquage lu, réponse artiste, fil complet, accès tiers bloqué (`403`).
- **Nettoyage** : tous les comptes/œuvres/catégories/commentaires/messages de test supprimés, **5 objets S3** de test supprimés et vérifiés en `404`, compteurs restaurés à l’identique (`7 users`, `17 artworks`, `5 categories`, `8 comments`, `8 favorites`, `4 messages`).

### 2.7 Préparation du lancement (28 décembre 2026)

- **Comptes de démo sécurisés en production** : `npm run launch:secure -- --apply` exécuté sur Neon.
  - Visiteurs de démo `hery@artreo.mg` et `nadia@artreo.mg` suspendus, sessions supprimées.
  - Mots de passe des 4 artistes de démo et de `admin@artreo.mg` régénérés aléatoirement, sessions supprimées.
  - Identifiants écrits uniquement dans `backups/launch-credentials-20261228T200532Z.txt` (mode 600, ignoré par Git), à importer dans un gestionnaire de mots de passe puis à supprimer.
  - `SEED_ON_BOOT=0` positionné sur le service Render.
- **SSL PostgreSQL** : `sslmode=require` remplacé par `sslmode=verify-full` dans `.env` et dans les variables Render `DATABASE_URL` / `DATABASE_URL_DIRECT`.
- **Robustesse `req.body`** : middleware de normalisation (`req.body ?? {}`) dans `src/app.js` + accès optionnels dans les routes admin/artiste/visiteur/auth.
- **Kit de test utilisateurs** : `docs/TESTEURS_BETA.md` (profils, scénarios, guide d’animation, questionnaire, gravités, planning, synthèse) et `docs/testeurs-retours-modele.csv`.
- **README** : suppression du mot de passe de démo public, mention du script `launch:secure` et du guide testeurs.
- **Sauvegarde testée** : dump réel de la base de prod créé avec `pg_dump 18.7` dans `/tmp/opencode/backups/artreo-20261228T200738Z.dump` (32 Ko), TOC `pg_restore --list` vérifiée (8 tables + données). Points découverts : Neon sert PostgreSQL 18.7 (le client `pg_dump` 17 échoue) et `sslmode=verify-full` exige `PGSSLROOTCERT=system` pour libpq ; `scripts/backup.mjs` le gère désormais automatiquement. Restauration complète à faire dans une branche Neon de test avant le lancement.

---

## 3. État local actuel

- `.env` local complet, ignoré par Git, permissions `600`, contient les URLs Neon pooled/direct, le bucket et les clés S3, `SITE_URL=https://artreo.onrender.com`, `NODE_ENV=development`, `PG_POOL_MAX=5`. **Ne jamais committer ni afficher `.env`.**
- Branche `main`, dernier commit `8772e6f` ; les fichiers de patch non suivis `musee-fix.patch`, `musee-mobile.patch`, `securite.patch` ont été conservés tels quels.
- Le remote Git local contient un jeton GitHub dans son URL : à ne pas afficher et à renouveler si nécessaire.

---

## 4. Points de vigilance / dette technique

1. ~~**Comptes de démonstration avec mot de passe connu**~~ — traité le 28/12 : comptes verrouillés via `npm run launch:secure -- --apply`, `SEED_ON_BOOT=0` sur Render, mot de passe retiré du README. Penser à supprimer le fichier local `backups/launch-credentials-*.txt` après transfert dans un gestionnaire de mots de passe.
2. ~~**Avertissement SSL `pg`**~~ — traité : `sslmode=verify-full` dans `.env` et sur Render.
3. ~~**Robustesse `req.body`**~~ — traité : normalisation dans `src/app.js` et accès optionnels dans les routes.
4. **Plan Render gratuit** : l’instance peut s’endormir après inactivité (démarrage à froid) et n’offre pas de disque persistant ; c’est pour cela que PostgreSQL et les images sont externalisés sur Neon. Les sauvegardes `pg_dump` doivent être testées périodiquement (`npm run backup`) et les snapshots/PITR Neon vérifiés.
5. **`render.yaml` non lié au service existant** : les variables secrètes ont été configurées sur le service Render via l’API ; `render.yaml` reste la référence de configuration pour un futur Blueprint.
6. **Dépendance à ne pas oublier** : les identifiants S3 et `DATABASE_URL` sont à renseigner dans tout nouvel environnement (Render, Docker, autre hébergeur) ; les 5 variables S3 vont toujours ensemble.

---

## 5. Commandes utiles

```bash
# Local
npm run setup               # polices, icônes, art, CSS, schéma + données
npm run dev                 # développement
npm run check               # vérification syntaxe
npm run db:seed             # données de démo si base vide
npm run db:reset            # remise à zéro des données de démo
npm run db:migrate:sqlite   # import data/artreo.db vers PostgreSQL
npm run uploads:to-s3       # ancien dossier uploads/ → Neon Object Storage
npm run backup              # dump PostgreSQL dans backups/

# Test complet de la production (crée puis nettoie ses données)
node --no-warnings scripts/e2e-prod.mjs

# Vérification rapide production
curl -sS https://artreo.onrender.com/healthz
```

### Gestion Render depuis OpenCode

Une fois OpenCode relancé avec `RENDER_API_KEY` chargée :

- lister les services / déploiements / logs / variables avec les outils MCP `render` (namespace `tools.render.*` dans `execute`) ;
- redéployer après un échec ou un changement de variables sans push de code ;
- ne jamais afficher les valeurs des variables secrètes dans le chat.

En cas de `unauthorized` MCP alors que la clé API fonctionne : vérifier que le processus OpenCode en cours a bien été lancé après l’export de `RENDER_API_KEY` (un service d’arrière-plan plus ancien peut conserver l’ancien environnement).

---

## 6. Fichiers clés

- `src/db.js`, `src/schema.sql`, `src/seed.js` — accès PostgreSQL et données.
- `src/upload.js` — stockage local / Neon Object Storage et proxy `/uploads`.
- `scripts/migrate-sqlite-to-pg.mjs`, `scripts/migrate-uploads-to-s3.mjs`, `scripts/backup.mjs` — migration et sauvegarde.
- `scripts/e2e-prod.mjs` — test de bout en bout contre la production.
- `render.yaml`, `Dockerfile`, `docker-entrypoint.sh`, `.env.example` — déploiement.
- `docs/PRODUCTION.md` — checklist opérationnelle de mise en production.
- `.env` local — secrets, ignoré par Git, à ne jamais diffuser.

---

## 7. Prochaines étapes possibles

1. Sécuriser les comptes de démo et désactiver `SEED_ON_BOOT` en production.
2. Corriger les points de robustesse mineurs (`req.body?.…`, `sslmode=verify-full`).
3. Mettre en place une routine de sauvegarde/restauration testée (base + snapshots Neon Storage).
4. Poursuivre le chantier suivant (musée multijoueur, voir `docs/MULTIJOUEUR.md`, ou autre fonctionnalité).
