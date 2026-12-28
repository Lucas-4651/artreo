# Musée vivant — feuille de route multijoueur

> **Statut : planifié pour une prochaine mise à jour.** Rien n’est encore branché côté serveur ni côté client.
> Ce document sert de cahier des charges pour implémenter le mode multijoueur du musée 3D sans casser l’existant.

## 1. Objectif

Transformer chaque musée 3D d’artiste (`/artistes/:id/musee`) en salle partagée en temps réel : plusieurs visiteurs s’y promènent en même temps, se voient, interagissent avec les œuvres et peuvent suivre une visite guidée commune.

Le mode actuel reste le fonctionnement par défaut. Si le WebSocket échoue, le musée continue de fonctionner en solo, sans erreur visible.

## 2. Expérience visiteur

### Niveau 1 — Présence
- Voir les autres visiteurs sous forme d’avatars humains animés (même modèle que l’avatar local, avec palette de couleurs différente).
- Pseudo au-dessus de la tête (sprite canvas ou plaque 3D, jamais de HTML injecté).
- Déplacements fluides par interpolation entre les mises à jour réseau.
- Compteur discret : « 4 visiteurs en ligne ».
- Les utilisateurs connectés utilisent leur vrai pseudo ; les invités reçoivent un pseudo généré côté serveur (« Visiteur 27 ») et une couleur déterministe.
- Les avatars distants disparaissent quand on ouvre la fiche d’une œuvre pour ne pas gêner la contemplation.

### Niveau 2 — Interactions
- Réactions rapides prédéfinies : 👋 ❤️ 👏 🎨, affichées en bulle au-dessus de l’avatar, anti-spam.
- Œuvres vivantes : un halo coloré apparaît sur le cadre quand un ou plusieurs visiteurs la contemplent ; la fiche indique « 2 visiteurs devant cette œuvre ».
- Cœurs volants envoyés depuis la fiche d’une œuvre, visibles par tous.
- Visite guidée partagée : un visiteur devient guide, les autres voient « Guide : Lucas — Suivre la visite » et peuvent suivre automatiquement le parcours.

### Niveau 3 — Événements
- Vernissage en direct : salle temporaire, annonce, compte à rebours, affluence.
- Guide officiel / artiste présent.
- Statistiques de fréquentation en temps réel par œuvre.
- Plus tard : chat encadré par messages rapides ou modération, salons thématiques.

## 3. Architecture technique

### Transport
- **WebSocket** via le paquet `ws` (léger, compatible Node 22).
- Le serveur HTTP est créé explicitement dans `server.js` (`http.createServer(app)`) pour attacher le serveur WebSocket sur `upgrade`.
- Route : `/ws/musee?artist=<id>`.
- Un message JSON par événement ; taille maximale stricte (ex. 2 Ko).
- Le client envoie la position à ~8–10 Hz maximum ; le serveur diffuse à ~10 Hz uniquement quand l’état change.

### Salles
- Une salle en mémoire par artiste : `Map<artistId, Room>`.
- Chaque salle contient `Map<clientId, Visitor>` avec :
  - `id`, `name`, `color`, `avatar`, `role` (visiteur / guide)
  - `x`, `z`, `rot`, `moving`
  - `artworkId` en cours de contemplation (ou `null`)
  - `lastSeen`, `socket`
- Aucune position stockée en base de données : état éphémère uniquement.
- Limite conseillée : **24 à 32 visiteurs par salle**. Au-delà, connexion refusée avec message clair ou passage en mode spectateur.

### Authentification et identité
- Le handshake WebSocket lit le cookie de session existant (`artreo_sid`) et retrouve l’utilisateur via `getSessionUser(token)`.
- Le serveur décide du pseudo et de la couleur : le client ne peut pas usurper l’identité d’un autre utilisateur.
- Ne jamais envoyer d’e-mail, de rôle sensible ou de donnée privée aux autres clients.
- Invité : identifiant aléatoire par onglet + pseudo « Visiteur N » généré côté serveur ; couleur dérivée du pseudo.
- Reconnexion : le client se reconnecte avec backoff exponentiel (1 s, 2 s, 4 s… max 30 s) et reprend sa place.

### Protocole indicatif

Messages serveur → client :

```json
{ "t": "hello", "id": "v_ab12", "you": { "name": "Visiteur 12", "color": "#A94227" }, "count": 3 }
{ "t": "join", "v": { "id": "u_42", "name": "Hery", "color": "#1D3557", "x": 0, "z": 2, "rot": 3.14 } }
{ "t": "state", "v": [{ "id": "u_42", "x": 0.4, "z": 1.2, "rot": 3.0, "m": 1 }] }
{ "t": "leave", "id": "u_42" }
{ "t": "emote", "id": "u_42", "e": "wave" }
{ "t": "art", "id": "u_42", "work": 12 }
{ "t": "tour", "guide": "u_42", "step": 3, "total": 12 }
{ "t": "count", "n": 4 }
```

Messages client → serveur :

```json
{ "t": "pos", "x": 0.4, "z": 1.2, "rot": 3.0, "m": 1 }
{ "t": "emote", "e": "wave" }
{ "t": "art", "work": 12 }
{ "t": "tour", "action": "start" }
{ "t": "tour", "action": "follow" }
```

### Sécurité et robustesse
- Valider chaque message : type connu, coordonnées numériques finies et bornées aux dimensions de la salle, `work` entier existant dans la salle, emote dans une liste blanche.
- Limite de débit par connexion : ~20 messages/s max, fermeture des connexions abusive ; anti-spam réactions (1 toutes les 1,5 s).
- Heartbeat ping/pong toutes les 20–30 s ; suppression des visiteurs silencieux depuis > 60 s.
- Taille de message maximale et nombre de visiteurs par salle plafonnés.
- Aucun HTML utilisateur dans les pseudos ou bulles : rendu canvas uniquement, échappement si nécessaire.
- Pas de chat libre dans les premiers lots (modération trop lourde) : uniquement réactions prédéfinies.
- CSP actuelle : `connect-src 'self'`. Vérifier que `ws://` / `wss://` même origine passe sur les navigateurs ciblés ; sinon ajuster en `connect-src 'self' ws: wss:` dans `src/middleware.js`.
- En production derrière reverse proxy : laisser passer `Upgrade` / `Connection` (Caddy/Nginx le font par défaut).

## 4. Intégration côté client (`public/js/musee.js`)

1. **Factoriser la création d’avatar** en fonction réutilisable : `makeAvatar({ jacket, pants, skin, hair, sash })` retournant `{ root, body, legs, arms, animate(dt, speed) }`.
   - L’avatar local utilise cette fonction.
   - Chaque visiteur distant reçoit sa propre instance avec sa palette.
2. **Buffer d’interpolation** par visiteur distant : conserver les deux dernières positions et interpoler sur ~120–150 ms pour masquer la fréquence réseau (10 Hz).
3. **Animation distante** : déduire la vitesse des deltas de position pour piloter la marche ; l’orientation suit le déplacement.
4. **Pseudo** : texture canvas générée une fois (`makeNameTag(name)`), attachée en sprite/plaque au-dessus de la tête, cachée ou atténuée à grande distance.
5. **Fiche d’œuvre** : envoyer `art` à l’ouverture / fermeture, afficher le compteur de visiteurs devant l’œuvre et les halos.
6. **Reconnexion et mode solo** : si le WebSocket est indisponible, ne rien bloquer ; afficher éventuellement un petit point gris « mode solo ».
7. **Nettoyage** : supprimer le groupe 3D et libérer les géométries/textures d’un visiteur quand il quitte la salle.
8. **Performance** : limiter les mises à jour de particules et éviter de recréer des matériaux à chaque frame.

## 5. Fichiers à créer / modifier

| Fichier | Rôle |
|---|---|
| `src/musee-ws.js` (nouveau) | Serveur WebSocket, salles, validation, broadcast, heartbeat |
| `server.js` | Créer `http.createServer(app)`, attacher `musee-ws`, fermer proprement à l’arrêt |
| `src/middleware.js` | Ajuster `connect-src` si nécessaire pour WebSocket |
| `public/js/musee.js` | Avatars distants, interpolation, réactions, compteur, visite partagée |
| `views/pages/musee.ejs` | Badge visiteurs, boutons réactions, UI guide / suivre |
| `package.json` | Ajouter la dépendance `ws` |
| `docs/PRODUCTION.md` | Vérifier la compatibilité WebSocket de l’hébergement |

## 6. Découpage de réalisation

### Lot 1 — Présence multijoueur (priorité)
- Serveur WebSocket + salle par artiste.
- Connexion des visiteurs, diffusion des positions, pseudos et couleurs.
- Avatars distants animés et interpolés, compteur en ligne.
- Reconnexion automatique et mode solo de secours.

**Critères d’acceptation :** deux onglets ouverts sur le même musée se voient en moins de 2 secondes, se déplacent de façon fluide, et la fermeture de l’un le retire proprement chez l’autre.

### Lot 2 — Interactions
- Réactions rapides et anti-spam.
- Halos et compteur de visiteurs par œuvre.
- Visite guidée partagée avec bouton « Suivre le guide ».

### Lot 3 — Événements
- Vernissages en direct, guide officiel, statistiques de fréquentation.
- Chat encadré uniquement si un vrai besoin de modération est défini.

## 7. Hébergement et montée en charge

- **Une seule instance** : les salles vivent en mémoire. Render et Fly.io supportent les WebSockets sur une instance unique.
- **Plusieurs instances** (scaling horizontal) : prévoir un bus Redis / pub-sub pour partager les salles, ou coller les visiteurs d’un même artiste via une session partagée. À ne pas faire avant d’en avoir besoin.
- **Arrêt automatique** : sur Fly (`auto_stop_machines = suspend`) et Render gratuit, vérifier qu’une connexion WebSocket active maintient bien l’instance ou accepter un délai de réveil.
- **Timeouts proxy** : un heartbeat régulier évite les coupures des proxys (souvent 60 s d’inactivité).
- **Observabilité** : exposer dans `/healthz` le nombre de salles / connexions si utile, sans fuite de données.

## 8. Tests prévus

- Deux navigateurs sur le même musée : apparition, mouvement, déconnexion.
- Simulation de réseau lent / coupure puis reconnexion.
- Envoi de messages invalides (coordonnées hors salle, types inconnus, flood) : ignorés / connexion fermée sans crash.
- Musée avec 0 œuvre et avec 32 œuvres.
- Mobile : batterie / fluidité avec 8–10 visiteurs simulés.
- Vérification CSP et fonctionnement en HTTPS (`wss://`).
