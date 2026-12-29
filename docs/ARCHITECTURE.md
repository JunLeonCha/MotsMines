# Architecture réalisée

Le contexte métier « partie privée » possède un agrégat `Game`. Cet agrégat est l'unique propriétaire des participants, de la rotation, des vies, des mots utilisés et de la résolution des tours. Les identifiants de joueurs proviennent des sessions Colyseus ; un client ne choisit jamais l'identité d'une commande. Il n'existe pas de dépôt de persistance : le cycle de vie du salon suffit au besoin du MVP.

```mermaid
flowchart LR
  UI[Composants Angular] --> Client[GameClient / SDK Colyseus]
  Client --> Room[GameRoom : adaptateur WebSocket]
  Room --> Session[GameSession : cas d'usage et débit]
  Session --> Game[Game : agrégat métier]
  Game --> Ports[Ports Clock / Lexicon / Random]
  Lexicon[IndexedLexicon / disque au démarrage] -. implémente .-> Ports
  Clock[performance.now / Date.now] -. implémente .-> Ports
  Random[xorshift32 / seed crypto] -. implémente .-> Ports
```

`scripts/check-architecture.mjs` contrôle les imports : le domaine ne dépend ni de l'application ni de l'infrastructure ; les contrats partagés ne dépendent d'aucun framework ; le navigateur n'importe ni le serveur ni les données lexicales. Les tests d'architecture tournent dans `npm run check`.

Chaque composant et page Angular possède un fichier TypeScript, un template HTML référencé par `templateUrl` et un fichier CSS référencé par `styleUrl`. Les styles de l'accueil, du cadre de l'application et du salon sont encapsulés dans leurs composants ; `src/styles.css` conserve les styles communs et l'accessibilité transversale. Le contrôle d'architecture refuse les propriétés `template` et `styles` intégrées au TypeScript. Le générateur Angular crée des fichiers HTML et CSS externes par défaut.

Pendant les phases `countdown`, `playing` et `resolving`, la route du salon active un cadre de jeu de `100dvh` (repli `100vh`), avec en-tête, zone centrale flexible et pied de page. Le conteneur de l'arène contraint la table par les deux dimensions disponibles via les unités `cqw` et `cqh`. Le panneau compact conserve les commandes, les règles et les retours de jeu ; les erreurs réseau ou de saisie participent à la mise en page. L'accueil, le salon d'attente et les résultats gardent leur disposition propre. Les E2E contrôlent les limites du viewport et les chevauchements à dix joueurs, ainsi que la saisie, les erreurs et le dernier mot validé.

## Machine à états et temps

`lobby → countdown (3 s) → playing → resolving → playing … → finished`. Une réussite reste visible 600 ms ; une explosion 1 600 ms. Ces transitions sont gérées par l'horloge serveur. Un scheduler Colyseus interroge le domaine toutes les 25 ms. L'instant monotone est vérifié aussi lors de chaque soumission : un scheduler tardif ne donne pas de délai supplémentaire. À l'échéance exacte, l'expiration prime. Le client estime le temps serveur à partir des snapshots et de `performance.now()` uniquement pour animer la bombe ; aucune valeur temporelle ni progression n'est affichée. La latence peut décaler légèrement l'effet sans modifier l'arbitrage.

Le domaine ferme le tour synchroniquement avant tout autre effet. Une ancienne soumission et un ancien callback ne peuvent plus lui retirer une deuxième vie. L'identifiant de tour reste monotone après une revanche.

Le hasard de jeu utilise xorshift32, une seed de 32 bits fournie par `crypto.randomBytes` au salon, avec un poids double pour les fragments de deux lettres. La seed n'est pas publiée ; les tests injectent une seed connue. Les codes d'invitation utilisent `crypto.randomInt`. Les jetons de reconnexion sont créés par Colyseus, indépendamment de ce générateur de jeu.

Le temps appartient à la bombe, pas au tour. `GameView.bomb` contient `{number,deadline}` ; `TurnView` ne porte plus d'échéance. Le premier budget est de 12 secondes. Une réponse acceptée ajoute exactement 3 secondes à l'échéance monotone et à sa projection civile, même au-dessus de 12 secondes. Les 600 ms de passage consomment ce budget. Seule une explosion prépare une nouvelle bombe, démarrée à 12 secondes après l'animation. Un abandon, un changement de cible ou une reconnexion ne réinitialisent rien. Le réglage de temps par tour, son champ `seconds` et sa variable d'environnement sont supprimés ; les messages obsolètes sont refusés.

## Bombe animée sans texte ni indicateur de temps

La fonction pure `bombMotion` convertit le délai caché en vitesse et amplitude de tremblement, pulsations rouges et niveau qualitatif. Les valeurs de temps et de bonus disparaissent de tous les parcours utilisateur, y compris le salon, les règles et les messages de réussite. Le DOM ne porte plus d'échéance de bombe, de rôle timer ni de jauge. La bombe est constituée de formes CSS décoratives sans texte ; le fragment et les messages sont dans le panneau à côté. La fréquence lumineuse reste limitée ; avec mouvements réduits, la teinte devient statique et le statut qualitatif externe préserve l'information. Les tests navigateur observent l'accélération réelle et les deux options de réduction des mouvements.

## Arène circulaire et mots consommés

`PartyTableComponent` reçoit uniquement la projection publique. `arena-layout.ts` calcule des places fixes depuis midi, dans le sens horaire, et des angles cumulés pour que la flèche ne reparte jamais en sens inverse au passage de 360°. Les éliminés gardent leur siège mais sont sautés par l'agrégat. Les spectateurs tardifs ne déplacent pas les sièges. La saisie ne se réinitialise qu'à l'ouverture d'un nouveau tour personnel, jamais lors d'une mise à jour de présence.

Le générateur choisit une syllabe différente de la précédente et tire huit pièges distincts par Fisher–Yates partiel. Il exclut tous les mots déjà proposés et conserve vingt réponses alternatives. Toute proposition bien formée, même inconnue ou refusée, est consommée pour l'ensemble du salon. Les formats invalides et commandes non autorisées ne le sont pas. L'absence de fragment admissible termine la manche sans retirer de vie.

Le serveur Angular exclut `@mots-mines/shared` du prébundling Vite : les exports du workspace sont reconstruits lorsque les contrats changent, sans cache de package obsolète.

## Transport et contrats

Colyseus **0.18** gère matchmaking, salons privés, sessions et reconnexion. La petite projection `GameView` est envoyée par message `game:state` après mutation ; elle ne contient ni lexique, ni liste des mots utilisés, ni token, **ni les huit mots piégés secrets**. Les pièges sont un champ privé de l'agrégat, distinct de sa projection publique. Le résultat d'une explosion omet aussi le mot piégé. Le navigateur montre seulement le nombre huit et huit marqueurs anonymes. Des tests contrôlent cette absence sur tous les snapshots et après reconnexion. Ce MVP utilise les messages Colyseus pour ses snapshots JSON plutôt que les schemas différentiels : l'état public reste borné à dix participants par manche. Une optimisation par schemas pourra être mesurée si les usages la justifient.

Messages entrants : `state:request`, `lobby:ready`, `lobby:configure`, `lobby:kick`, `game:start`, `turn:submit`, `game:rematch`. Réponses privées : `turn:rejected` et `command:error`. Une demande de snapshot explicite évite de dépendre de l'ordre d'abonnement au premier message.

Le domaine impose ici un état prêt pour **tous les connectés**, hôte compris. Les invités d'une partie en cours sont spectateurs jusqu'à la revanche. Un départ définitif vaut abandon et élimination ; une simple coupure laisse le chrono avancer et réserve la session 30 secondes. L'hôte passe au plus ancien connecté. Les résultats gardent les participants partis jusqu'au lancement suivant.

## Préférences, protection et exploitation

`localStorage` contient seulement les préférences ; `sessionStorage` contient le token de reconnexion de l'onglet. Tout accès au stockage peut échouer sans bloquer une nouvelle partie. Les réglages du système pour les mouvements réduits s'appliquent en plus de l'option du jeu. Le son n'est initialisé qu'après un geste utilisateur. Le dialogue de règles utilise le dialogue HTML natif avec confinement du focus et fermeture par Échap.

Le serveur limite les essais à 5/s et les commandes de salon à 20/s par session, les requêtes de matchmaking à 60/minute par adresse de connexion, les messages WebSocket à 2 Kio, les personnes à 10/salon, les salons à 100 par défaut et l'inactivité à 30 minutes. Les origines HTTP/WebSocket sont explicitement autorisées. Les chaînes sont affichées par interpolation Angular. Le reverse proxy borne aussi les corps HTTP à 4 Kio. L'IP sert uniquement à une fenêtre en RAM, sans journal de parties. Derrière Nginx, la limite HTTP est partagée par les requêtes issues du proxy ; ajuster le dispositif avant une ouverture publique importante.

`/health` donne l'état du processus ; `/metrics` expose des compteurs agrégés en RAM (salons, connexions, reprises, résultats et rejets), sans noms ni mots soumis. Aucune promesse de montée en charge n'est faite : une seule instance, sans Redis ni base de données. Le redémarrage perd les salons. Une publication nécessite un hébergement Node/WebSocket, HTTPS/WSS et `PUBLIC_ORIGIN` configuré.

## Validation

Vitest couvre les règles, l'échéance, les anciennes soumissions, les permissions, la fin, la revanche, la reconnexion au niveau métier, le lexique et les préférences. Les tests d'intégration utilisent le vrai serveur Colyseus et des clients SDK indépendants. Playwright parcourt les écrans avec deux puis quatre contextes indépendants et dix clients réels, recharge un joueur actif, vérifie mobile/stockage indisponible et produit les captures réelles.

Les spécifications initiales restent conservées comme sources de conception. Les différences de réalisation (source lexicale Grammalecte et snapshots JSON) sont explicitées ici et dans `data/sources/NOTICE.md`.
