# Palabre v0.2 — le Carrefour

Jeu multijoueur en ligne : un voleur vide la caisse d'une tontine, le village discute (la palabre), puis vote.
Cette version ajoute le Carrefour (lieu de rencontre), des salons publics et privés, des avatars, des réactions, des événements et des distinctions.

## Lancer sur ton ordinateur

1. Installer Node.js (version LTS) : https://nodejs.org
2. Dans le dossier du projet, ouvrir PowerShell puis :
   - `npm.cmd install`
   - `npm.cmd start`
3. Ouvrir http://localhost:3000. Pour tester à plusieurs, ouvrir plusieurs fenêtres de navigation privée (chacune est un joueur différent, car le profil est stocké dans le navigateur).

Options (variables d'environnement) : `PORT`, `SPEED` (accélère les parties pour tester, ex. 6), `MIN_PLAYERS` (par défaut 5), `EVENT_PROB` (probabilité d'un événement chaque jour à partir du jour 2, par défaut 0.5).

## Tests

`npm.cmd test` lance le serveur et des clients simulés : parties complètes à 5, salon privé, signalement, rôles secrets, bots, reconnexion, amis, maquis, événements, messages invalides.

## Hébergement

Il faut un hébergeur qui garde un serveur Node allumé avec WebSockets (ex. Render). Une seule instance : tout est en mémoire.

## Ce qui fonctionne réellement (testé par des clients simulés)

- Carrefour : joueurs connectés, maquis (chat public), liste des salons publics avec statut, création de salons publics/privés, code et lien d'invitation, jeu rapide.
- Salon : avatars, niveau, état « prêt », lancement automatique au minimum de joueurs, lancement immédiat quand tout le monde est prêt, bouton Lancer pour l'hôte d'un salon privé, bots (toujours marqués « bot »).
- Partie : cotisation, nuit, palabre, vote, dépouillement, révélation. Rôles secrets gardés côté serveur. Déconnexion : un bot prend la place, reconnexion possible.
- Interactions : 14 émoticônes, 8 gestes, « pointer du doigt » (compté comme accusation), messages rapides, bulles au-dessus des avatars, panneau de réponse quand on est accusé, espace des éliminés.
- Événements aléatoires (au plus 2 par partie, à partir du jour 2) : registre disparu, rumeur du marché, témoin surprise, soupçon collectif.
- Après-match : discussion, distinctions calculées sur les actions réelles, statistiques, rejouer avec le même groupe.
- Amis mutuels : demande, acceptation, présence, invitation, rejoindre un ami.
- Sécurité : signalement (réduit au silence au-delà d'un seuil), blocage, pas de messages privés, limitation de débit.

## Limites connues (honnêtes)

- Profil, niveau, amis et historique sont stockés dans le navigateur, pas sur le serveur. Ils sont perdus si on efface les données ou change d'appareil, et le niveau n'est pas infalsifiable (il ne sert qu'à l'esthétique).
- Les demandes d'amis ne sont livrées que si l'autre joueur est connecté.
- Pas de comptes, pas de paiement, pas de modération humaine : les signalements sont seulement écrits dans les journaux du serveur.
- Pas de filtre automatique de gros mots.
- L'événement « La visite inattendue » et les actions de rôle supplémentaires (protéger, etc.) ne sont pas développés.
- L'équilibrage des rôles et des événements n'a pas été éprouvé avec de vrais joueurs.
- Les sons sont synthétisés (pas d'ambiance sonore enregistrée).
- Le jeu est en 2D illustrée : pas de 3D.
- Sur l'offre gratuite de Render, le serveur s'endort après 15 minutes sans trafic et les parties en mémoire sont perdues à chaque redémarrage.
- Mineurs : jeu annoncé pour les 15 ans et plus, sans vérification d'âge. À revoir avec un juriste (loi camerounaise n° 2024/017 sur les données personnelles, nom « Palabre » à vérifier).


## Village isométrique et partie complète (v0.4, version test)

Accès : bouton « Explorer le village » du Carrefour, ou `/village.html`. Un village = 3 à 8 joueurs réels ; le code ou le lien (toucher le code en haut) invite les amis. L'hôte lance la partie.

**Déroulement** : salon (exploration libre) → partie (4 min) → palabre sur la place (90 s) → vote (25 s) → résultat et débriefing → retour au salon. Durées modifiables avec la variable `VTIME` (ex. `VTIME=0.2` pour tester vite).

**Rôles** : Voleur (1), Sage (dès 4 joueurs), Griot (dès 5), Commère (dès 6), Villageois. Le rôle n'est envoyé qu'à son propriétaire.

**Mécanique** : le voleur doit rester 6 s seul devant le bureau pour détourner 1 500 F (objectif : 2 détournements). Il est visible en train d'agir, interrompu si quelqu'un s'approche à moins de 2 cases, et les joueurs à moins de 7 cases reçoivent un indice partiel (tenue vue de près, simple silhouette de loin). La caisse affichée ne change pas : seul le registre montre l'écart, sans nom. Des traces (porte, lumière, pompe chaude, objet déplacé) apparaissent aussi pour des actions honnêtes. Missions : livrer une enveloppe, consulter le registre, réparer la pompe à deux. Événement : panne d'éclairage (la vue des témoins tombe à 2,5 cases). Chaque indice a une origine vérifiée par le serveur ; le carnet est privé, et un indice présenté à la palabre devient public.

**Victoire** : le village gagne si le voleur est désigné (majorité stricte des votes) ou s'il n'a pas atteint son objectif ; sinon le voleur gagne.

**Testé automatiquement** : `npm test` lance trois suites (jeu de base, village, partie complète avec 3 à 6 joueurs simulés : rôles privés, détournement, témoins, registre, Sage, Griot, Commère, fausse piste, interruption, palabre, accusation, indice présenté, vote, résultat, reconnexion). Un test navigateur à 3 joueurs a été joué de bout en bout (captures vérifiées). Les joueurs sont de vrais clients WebSocket, pas de faux joueurs dans le jeu.

**Limites connues** : équilibre jamais testé avec de vrais joueurs ; une seule palabre par partie (pas de seconde manche) ; pas de chuchotements ni de messages privés ; pas de PNJ ; pas d'ambiance sonore (quelques sons seulement) ; débriefing textuel (pas de récit illustré, pas de partage) ; rendu dessiné par code, loin des illustrations de référence ; pas de comptes (profil dans le navigateur) ; hébergement Render gratuit : se met en veille après 15 min.
