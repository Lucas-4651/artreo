# Mise en production — checklist Art’reo

Ce guide résume tout ce qui doit être vérifié avant d’ouvrir Art’reo au public et après chaque déploiement.

## 1. Variables d’environnement obligatoires

| Variable | Valeur en production | Notes |
|---|---|---|
| `NODE_ENV` | `production` | Active les cookies `Secure` via HTTPS et les contrôles de production |
| `SITE_URL` | `https://votre-domaine.tld` | Liens canoniques, partages, sitemap. Un avertissement est loggé si absent/localhost |
| `PORT` | `3000` (ou imposé par l’hébergeur) | Port HTTP interne |
| `HOST` | `0.0.0.0` | Interface d’écoute |
| `DATA_DIR` | `/data` | Base SQLite sur disque persistant |
| `UPLOAD_DIR` | `/data/uploads` | Images utilisateurs sur disque persistant |
| `SEED_PASSWORD` | mot de passe fort et unique | **Obligatoire** si `SEED_ON_BOOT=1` en production, sinon le démarrage échoue volontairement |
| `ADMIN_PASSWORD` | mot de passe fort distinct (optionnel) | Remplace `SEED_PASSWORD` pour le compte admin de démo |
| `SEED_ON_BOOT` | `1` uniquement si base vide | À désactiver dès que la base est initialisée (ou sur disque persistant) |
| `TWA_PACKAGE_NAME` | ex. `mg.artreo.app` | Pour `/.well-known/assetlinks.json` |
| `TWA_SHA256` | empreinte(s) SHA-256 | Une ou plusieurs, séparées par des virgules |

Ne jamais committer le fichier `.env` ni les secrets. En local, copier `.env.example` vers `.env`.

## 2. Disque persistant et sauvegardes

Sans disque persistant, la base et les images disparaissent à chaque redéploiement.

À sauvegarder :
- la base SQLite : `$DATA_DIR/artreo.db` (utiliser la commande dédiée pour un export cohérent WAL) ;
- les images : `$UPLOAD_DIR` (ou `public/uploads` en local).

### Sauvegarde de la base

```bash
npm run backup
# ou vers un dossier précis :
npm run backup -- /chemin/vers/sauvegardes
```

La commande crée `backups/artreo-AAAAMMJJ-HHMMSS.db` via `VACUUM INTO` (fichier cohérent même si l’application tourne).

### Restauration

1. Arrêter l’application.
2. Remplacer `$DATA_DIR/artreo.db` par la sauvegarde choisie.
3. Supprimer les fichiers `artreo.db-wal` et `artreo.db-shm` résiduels.
4. Redémarrer et vérifier `/healthz` puis une page publique.

Penser à copier aussi `$UPLOAD_DIR` (rsync, snapshot du disque, etc.).

## 3. Santé et supervision

- Sonde : **`GET /healthz`** → `200 {"ok":true}` si la base répond, `503` sinon. Aucune donnée sensible n’est exposée.
- Render : `healthCheckPath: /healthz` dans `render.yaml`.
- Fly.io : check `http` sur `/healthz` dans `fly.toml`.
- Docker : `HEALTHCHECK` intégré au `Dockerfile`.
- Les logs applicatifs doivent être collectés par l’hébergeur (stdout/stderr). Les erreurs 500 sont loggées avec le préfixe `[artreo]`.

## 4. Sécurité

- **HTTPS obligatoire** : PWA, cookies `Secure`, service worker et en-têtes HSTS.
- **Reverse proxy** : transmettre `X-Forwarded-Proto` (Caddy/Nginx/Render/Fly le font). `trust proxy` est activé côté Express.
- **Comptes de démo** : en production réelle, changer les mots de passe ou supprimer les comptes de démonstration. `SEED_ON_BOOT=1` est prévu pour une démo fraîche, pas pour une base de production durable.
- **En-têtes actifs** : CSP stricte (`script-src 'self'`), `X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options`, `Cross-Origin-Opener-Policy`, `Cross-Origin-Resource-Policy`, `Permissions-Policy`, HSTS en HTTPS.
- **API** : réponses en `Cache-Control: private, no-store`.
- **Uploads** : 8 Mo max, types image contrôlés par signature binaire, noms générés.
- **Sessions** : jetons hachés en base, cookie `HttpOnly` + `SameSite=Lax` + `Secure` en HTTPS, expiration 30 jours.
- **Rate limiting** sur connexion, inscription, commentaires, messages, favoris, recherche, admin.
- **Pages privées** : `Cache-Control: private, no-store`.
- Vérifier que le jeton GitHub présent dans l’URL du remote local n’est pas exposé et le renouveler si nécessaire.

## 5. Vérifications avant mise en ligne

1. `npm run check` passe.
2. `npm ci --omit=dev` fonctionne dans l’image Docker (`npm run build:css` déjà compilé et versionné).
3. `GET /healthz` répond `{"ok":true}`.
4. `GET /` répond en HTTPS, la page de connexion et le musée 3D s’affichent.
5. Créer un compte, publier une œuvre test, téléverser une image, vérifier qu’elle survit à un redémarrage (disque persistant).
6. Vérifier les en-têtes avec `curl -I https://votre-domaine.tld/`.
7. Vérifier le manifeste PWA, le service worker et l’installation sur mobile.
8. Tester une sauvegarde `npm run backup` et vérifier la taille du fichier produit.
9. Vérifier que `SEED_ON_BOOT` est désactivé ou que `SEED_PASSWORD` est défini solidement.
10. Vérifier `SITE_URL` (pas de `localhost`).

## 6. Déploiement Docker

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

Ensuite, placer Caddy ou Nginx en HTTPS devant le port 3000.

## 7. Mise à jour de l’application

1. Déployer le nouveau code (`git push` sur `main` pour Render).
2. Le conteneur redémarre ; la sonde `/healthz` valide le démarrage.
3. Le service worker passe en `artreo-vN` et purge les anciens caches.
4. Vérifier les logs de démarrage (URL, mode production, chemins de données).
5. En cas de problème : restaurer la dernière sauvegarde et redéployer le commit précédent.

## 8. Prochaine évolution planifiée

Le mode multijoueur du musée est spécifié dans [`docs/MULTIJOUEUR.md`](MULTIJOUEUR.md). Avant de l’activer en production, vérifier le support WebSocket de l’hébergeur et adapter la CSP (`connect-src`) si nécessaire.
