# Kit de test utilisateurs — bêta Art’reo

Ce document sert à organiser les tests avec de vrais utilisateurs avant l’ouverture publique.
Objectif : confronter l’application à des usages réels (mobile, connexion lente, artistes, visiteurs)
et recueillir des retours exploitables, sans guider les testeurs.

---

## 1. Objectifs de la bêta

À la fin de la vague de tests, on doit pouvoir répondre à :

1. Un visiteur comprend-il à quoi sert Art’reo en moins de 30 secondes ?
2. Un artiste peut-il publier une œuvre sans aide (inscription → création → publication) ?
3. Les parcours clés fonctionnent-ils sur téléphone Android réel, en 3G/4G ?
4. Quels sont les points de friction qui empêchent l’inscription, la publication ou le contact ?
5. Les testeurs reviendraient-ils / recommanderaient-ils l’application ?

**Critères de succès indicatifs :**
- 80 % des testeurs terminent le parcours principal sans aide.
- Aucun bug bloquant (P0) non corrigé avant l’ouverture.
- Au moins 7 testeurs sur 10 comprennent l’objectif de l’app et se déclarent prêts à l’utiliser.
- Au moins 3 artistes testeurs arrivent à publier une œuvre complète (image + description).

---

## 2. Profils à recruter (6 à 8 personnes)

| Profil | Nombre | Pourquoi |
|---|---|---|
| Artistes / artisans (peinture, photo, lamba, sculpture…) | 3 | Cœur de cible : parcours de publication |
| Visiteurs / amateurs d’art | 2 | Découverte, favoris, commentaires, contact |
| Collectionneurs / acheteurs potentiels | 1 | Confiance, envie de contacter l’artiste |
| Utilisateur malgachophone à l’aise avec le malgache | 1 | Qualité de la traduction et du ton |
| Utilisateur peu technophile ou téléphone ancien | 1 | Accessibilité et performance |

Diversifier les villes (Antananarivo, ailleurs à Madagascar, diaspora) et les opérateurs mobiles.
Prévoir au moins une session sur un téléphone Android d’entrée/milieu de gamme et une en connexion
dégradée (3G ou réseau limité).

---

## 3. Format des sessions

### Option A — Session guidée (recommandée) : 30 à 40 min

- 5 min : accueil, explication du contexte, consentement.
- 25 min : 4 à 5 tâches à réaliser à voix haute (« pense tout haut »).
- 5 min : questions de synthèse.
- Ne jamais montrer la solution ni cliquer à la place du testeur.
- L’observateur note les hésitations, erreurs, réactions, verbatims.

### Option B — Test autonome à distance : 15 à 20 min

- Envoyer le lien + le guide de tâches + un formulaire de retour.
- Demander une capture d’écran ou un court enregistrement en cas de bug.
- Relancer sous 48 h si nécessaire.

### Matériel et cadre

- Téléphone du testeur (ou téléphone de test), navigateur Chrome/Safari.
- Lien : <https://artreo.onrender.com>
- Noter la durée de chargement au premier accès (offre Render gratuite : le service peut s’endormir).
- Demander l’autorisation d’enregistrer l’écran et/ou d’enregistrer la voix (facultatif).
- Ne pas utiliser de données personnelles réelles sensibles (téléphone, adresse) dans les tests.

---

## 4. Guide d’animation (à lire à voix haute)

### Accueil et consentement

> « Merci d’avoir accepté de tester Art’reo. Nous construisons une galerie en ligne pour les artistes
> malgaches. Ce n’est pas un examen : c’est l’application qui est testée, pas vous. Si quelque chose
> est confus ou ne marche pas, c’est utile pour nous.
> Je vais vous demander de réaliser quelques actions et de dire à voix haute ce que vous cherchez,
> ce que vous comprenez et ce qui vous gêne. Je ne peux pas vous aider pendant les tâches, mais
> nous pourrons en parler après.
> Acceptez-vous que je prenne des notes ? Souhaitez-vous que je masque votre nom dans le compte rendu ? »

### Pendant les tâches

- Rester neutre : ne pas dire « cliquez en haut à droite », ne pas valider ni corriger.
- Reformuler la tâche si nécessaire sans donner la solution.
- Noter : où le regard se pose, ce qui est compris, les mots employés, les blocages, les erreurs.
- Si le testeur est bloqué plus de 2 minutes : noter le blocage, proposer la suite ou passer à la tâche suivante.

---

## 5. Scénarios de test

> Adapter les scénarios au profil (visiteur ou artiste). Les comptes de test peuvent être créés
> avec des adresses jetables de type `test-<prenom>-<date>@exemple.mg`.

### Parcours visiteur (15 min)

1. **Découverte** — Ouvrez le site. Sans rien cliquer, dites-moi ce que vous pensez qu’on peut faire ici.
2. **Trouver une œuvre** — Cherchez une œuvre qui vous plais et ouvrez-la. Que voyez-vous ? Que comprenez-vous sur l’artiste ?
3. **Explorer un artiste** — Allez sur le profil d’un artiste, puis entrez dans son musée virtuel. Est-ce fluide ? Que manque-t-il ?
4. **Compte et favoris** — Créez un compte visiteur, ajoutez une œuvre en favori, retrouvez-la.
5. **Commentaire** — Laissez un commentaire sur une œuvre, modifiez-le, puis supprimez-le.
6. **Contact** — Envoyez un message à un artiste depuis une œuvre. Est-ce clair sur ce qui se passe ensuite ?
7. **Langue** — Passez en malgache, naviguez sur 2 pages, revenez en français. Relevez les erreurs ou tournures étranges.
8. **Installation mobile** — Installez l’application sur l’écran d’accueil si le navigateur le propose. Revenez ensuite sur le site.

### Parcours artiste (20 min)

1. **Inscription** — Créez un compte artiste depuis « Rejoindre ».
2. **Publier une œuvre** — Créez une œuvre avec titre, catégorie, description, au moins une image et publiez-la. Faites-le comme si c’était votre vraie œuvre.
3. **Gérer l’œuvre** — Modifiez une information, changez l’image de couverture, ajoutez une deuxième image.
4. **Visibilité** — Déconnectez-vous, retrouvez votre œuvre et votre profil depuis la navigation publique et la recherche.
5. **Commentaires / messages** — Reconnectez-vous : modérez un commentaire, répondez à un message reçu.
6. **Tableau de bord** — Que comprenez-vous des statistiques affichées ? Qu’est-ce qui vous aiderait à suivre vos ventes ou contacts ?
7. **Image lourde** — Essayez d’envoyer une photo prise avec votre téléphone (plusieurs Mo). Le temps d’envoi est-il acceptable ?

### Pendant les tests, vérifier aussi (sans orienter)

- Chargement initial et navigation sur mobile.
- Lisibilité des textes, tailles des boutons, zones tactiles.
- Messages d’erreur et confirmations (envoi, publication, suppression).
- Comportement du bouton retour du navigateur.
- Français et malgache.
- Confiance ressentie : « est-ce que cela ressemble à un vrai site d’art ? À un site sûr ? »

---

## 6. Questions de synthèse (5 min, après les tâches)

1. Sur une échelle de 1 à 5, à quel point était-ce facile à utiliser ? Pourquoi ?
2. Sur une échelle de 1 à 5, à quel point faites-vous confiance à ce site pour créer un compte ou contacter un artiste ?
3. Qu’est-ce qui vous a le plus plu ? Qu’est-ce qui vous a le plus gêné ?
4. À quoi cela vous fait-il penser ? Qu’est-ce qui manque pour que vous l’utilisiez vraiment ?
5. Recommanderiez-vous Art’reo à un artiste ou à un ami ? Pourquoi ? (0 à 10)
6. Utiliseriez-vous l’application sur votre téléphone au quotidien ? Qu’est-ce qui vous en empêcherait ?
7. Un mot ou une impression pour résumer votre expérience.

---

## 7. Formulaire de retour à envoyer aux testeurs à distance

À copier dans Google Forms / Framaforms / un simple message :

```
Merci d'avoir testé Art'reo ! Vos réponses nous aident à améliorer l'expérience.

1. Prénom / ville / profil (visiteur, artiste, autre) :
2. Appareil et navigateur (ex. Tecno Spark, Chrome Android) :
3. Type de connexion (Wi-Fi, 4G, 3G...) :
4. Avez-vous créé un compte ?  Oui / Non
5. Qu'avez-vous réussi à faire ? (cochez)
   [ ] Parcourir les œuvres
   [ ] Voir un profil artiste
   [ ] Créer un compte
   [ ] Ajouter un favori
   [ ] Commenter une œuvre
   [ ] Envoyer un message à un artiste
   [ ] Publier une œuvre (artistes)
   [ ] Installer l'application sur l'écran d'accueil
6. Note de facilité (1 = très difficile, 5 = très facile) :
7. Note de confiance (1 = pas confiance, 5 = totale confiance) :
8. Recommanderiez-vous Art'reo ? (0 à 10) :
9. Qu'est-ce qui vous a plu ?
10. Qu'est-ce qui vous a gêné ou ralenti ?
11. Avez-vous rencontré un bug ? Si oui, décrivez ce que vous faisiez, ce que vous attendiez et ce qui s'est passé (capture bienvenue).
12. Qu'est-ce qui manque le plus avant que vous utilisiez l'application ?
13. Langue testée : Français / Malgache / Les deux
14. Seriez-vous prêt à être recontacté pour re-tester après corrections ? Oui / Non
```

---

## 8. Grille de consignation des retours

Utiliser un tableur (ou `docs/testeurs-retours-modele.csv`) avec une ligne par observation :

| Champ | Description |
|---|---|
| Date / testeur | Prénom ou code anonyme, profil |
| Appareil / réseau | Téléphone, navigateur, connexion |
| Parcours | Visiteur, artiste, mobile, etc. |
| Tâche | Numéro et libellé du scénario |
| Type | Bug, friction UX, incompréhension, contenu, performance, idée |
| Gravité | P0 bloquant / P1 majeur / P2 mineur / P3 suggestion |
| Description factuelle | Ce que le testeur a fait, attendu, obtenu |
| Verbatim | Citation exacte si possible |
| Statut | À faire / en cours / corrigé / re-testé |
| Priorité | Haute / moyenne / basse |

**Définition des gravités :**
- **P0 — Bloquant** : impossible d’inscrire, publier, se connecter, payer, ou perte de données ; sécurité.
- **P1 — Majeur** : parcours terminable mais très difficile/confus, bug visible, lenteur majeure.
- **P2 — Mineur** : petit bug visuel, texte incohérent, friction légère.
- **P3 — Suggestion** : amélioration, fonctionnalité souhaitée.

Ne pas promettre une fonctionnalité demandée : consigner la demande, puis la prioriser avec l’équipe.

---

## 9. Planning type sur 2 semaines

| Quand | Action |
|---|---|
| J-10 | Recruter 8 testeurs (cibler artistes, étudiants, collectionneurs), créer le formulaire de retour et le tableau de suivi |
| J-8 → J-4 | Réaliser les sessions (2 par jour max), compléter le tableau le jour même |
| J-3 | Synthèse : regrouper les retours, compter les occurrences, classer P0/P1/P2/P3 |
| J-2 | Corriger les P0 et les P1 rapides ; rédiger les réponses aux testeurs |
| J-1 | Re-tester les correctifs avec 2 testeurs (session courte de 10 min), vérifier `/healthz` et sauvegarde |
| J-0 | Verrouiller, déployer, annoncer, surveiller les logs et les retours |

---

## 10. Template de synthèse à remplir

```markdown
# Synthèse bêta Art’reo — [date]

- Nombre de testeurs : | profils :
- Sessions guidées : | autonomes :
- Appareils / réseaux :
- Taux de réussite parcours visiteur : %
- Taux de réussite parcours artiste : %

## Ce qui fonctionne bien
- …

## Top frictions (par nombre de testeurs concernés)
1. [Gravité] … (n=…)
2. …

## Bugs bloquants / majeurs
- [P0] … → correctif : … → statut :

## Verbatims marquants
> « … » — testeur 3

## Décisions prises
- …

## Reste à faire avant lancement
- [ ] …
```

---

## 11. Message de recrutement (à adapter)

```
Bonjour,

Je prépare le lancement d'Art'reo, une galerie en ligne pour les artistes malgaches
(https://artreo.onrender.com). Je cherche 3 artistes et 4 visiteurs pour tester l'application
sur leur téléphone pendant 20 à 30 minutes, à distance ou autour d'un café.

Ce n'est pas un examen : vos remarques servent à repérer ce qui est clair et ce qui bloque.
Si cela vous est possible, répondez-moi avec :
- votre profil (artiste / visiteur / autre),
- votre ville,
- votre téléphone (Android/iPhone) et votre opérateur,
- vos créneaux disponibles cette semaine.
Merci beaucoup !
```

---

## 12. Points de vigilance spécifiques Art’reo

- L’instance Render gratuite peut mettre 30 à 60 s à se réveiller : prévenir les testeurs et noter
  ce temps, ou envisager un plan payant avant l’ouverture publique.
- Les comptes de démonstration ne doivent plus être communiqués : chaque testeur crée son propre compte.
- Les images lourdes peuvent échouer ou être lentes : noter le poids et l’appareil.
- Le musée virtuel 3D et le PWA sont des points forts à montrer, mais demandent un appareil
  suffisamment récent : les tester explicitement sur au moins 2 téléphones.
- Ne pas collecter de données personnelles inutiles dans les formulaires de test. Conserver les
  retours dans un espace privé, anonymiser les verbatims, supprimer les enregistrements après analyse.
- Après les tests, supprimer les comptes de test créés en production ou les suspendre.
