# MOTS MINÉS — Fais passer la bombe

Jeu de mots multijoueur en français, pour **2 à 10 personnes**, sans inscription. Trouve un mot contenant le fragment imposé et passe la bombe. À chaque tour, **huit mots secrets sont piégés** : si tu en proposes un, ou si le temps expire, tu perds une vie. Le dernier en vie gagne.

**Le MVP est implémenté et testé.** Angular 21, Colyseus 0.18, TypeScript strict, domaine indépendant des frameworks, lexique local et Docker Compose. Aucun compte, aucune base de données, aucun appel linguistique externe pendant les parties.

## Démarrer en local

Installer **Node.js 24 LTS** et npm, puis ouvrir un terminal à la racine du projet :

```bash
npm ci
npm run dev
```

Ouvrir **http://localhost:4200**. La commande lance ensemble Angular (port `4200`) et Colyseus (port `2567`). Le proxy Angular transmet `/game` au serveur. Arrêter avec `Ctrl+C`.

Sous Windows, si PowerShell bloque `npm.ps1`, utiliser :

```powershell
npm.cmd ci
npm.cmd run dev
```

Le lexique compilé est fourni dans `data/generated/` : aucun téléchargement de dictionnaire n'est nécessaire pour jouer. Le premier `npm ci` nécessite Internet pour les dépendances.

Pour simuler plusieurs joueurs sur le même ordinateur, ouvrir un deuxième onglet, une fenêtre privée ou un autre navigateur. Chaque onglet possède sa propre session de salon.

## Utilisation, étape par étape

L'arène place les participants en cercle et fait tourner une flèche dans le sens horaire. Un mot valide transmet la bombe, un piège ou une expiration la fait exploser sur le joueur ciblé. Les éliminés restent visibles et sont sautés jusqu'au dernier survivant. À chaque tour, la syllabe change obligatoirement et huit nouveaux pièges sont tirés au hasard sans remise.

Les captures ci-dessous proviennent des tests Playwright de l'application réelle, avec deux, quatre et dix joueurs. Certaines parties utilisent une vie pour raccourcir les tests ; les réglages par défaut conservent deux vies. Le délai global et le bonus ne sont jamais chiffrés dans l'interface : seule l'animation de la bombe indique la tension. Les codes visibles sont des exemples de salons temporaires.

### 1. Choisir son pseudo et son avatar

Saisir un pseudo de 2 à 20 caractères, choisir un avatar, puis cliquer sur **Créer mon salon**. Pour rejoindre un ami, choisir **J'ai un code**, saisir les six caractères du salon et cliquer sur **Rejoindre le salon**. Un lien d'invitation préremplit ce code.

![Accueil : pseudo, avatar et création ou entrée dans un salon](docs/screenshots/01-accueil.png)

### 2. Inviter ses amis et préparer la partie

Cliquer sur **Copier le lien d'invitation**, puis partager le lien avec ses amis. Le code affiché permet aussi de rejoindre manuellement. Il faut au moins deux personnes connectées.

L'hôte choisit les vies entre **1 et 3**. **Il n'existe plus de temps configurable par tour** : la bombe possède son propre chronomètre, commun à tous les joueurs. Chaque personne, **hôte compris**, clique sur **Je suis prêt**. L'hôte peut alors cliquer sur **Lancer la partie**. Une courte préparation précède le premier tour.

![Salon : invitation, participants prêts, description de la bombe, vies et lancement](docs/screenshots/02-salon.png)

### 3. Trouver un mot et transmettre la bombe

Pendant la préparation et la partie, l'écran occupe la hauteur disponible (`100dvh`, avec repli `100vh`). L'arène s'adapte à la largeur et à la hauteur restantes ; joueurs, vies, scores, syllabe, saisie, retours de jeu, pièges et préférences restent visibles ensemble sans faire défiler la page. Sur téléphone, le panneau se place sous l'arène dans une disposition compacte. Les tests vérifient l'absence de débordement et de chevauchement avec dix joueurs, de 320 px de large jusqu'au bureau, notamment en 1280 × 720 et 1024 × 600.

![Partie complète sur une seule hauteur de fenêtre, avec dix joueurs en 1366 × 768](docs/screenshots/11-partie-100vh.png)

Le chrono global et le bonus restent gérés par le serveur, mais **le temps restant, le montant ajouté et toute progression temporelle sont invisibles**. Observe la bombe : son tremblement, son amplitude et ses pulsations rouges s'accélèrent à l'approche de l'explosion. Un bon mot redonne du répit et calme son rythme. Après une explosion, une nouvelle bombe prend le relais. La bombe elle-même ne contient aucun texte, chiffre, syllabe ou message.

La syllabe s'affiche dans le panneau de saisie, entièrement à l'extérieur de la bombe. Quand c'est ton tour, le champ reçoit automatiquement le focus. Propose un mot français de **3 à 28 lettres** contenant le fragment affiché, puis presse **Entrée** ou clique sur la flèche. Les lettres du fragment doivent se suivre : `AN` se trouve dans `ORANGE`.

Le compteur **8 MOTS PIÉGÉS** et ses huit marqueurs anonymes indiquent seulement leur présence : **les mots correspondants ne sont jamais affichés ni envoyés au navigateur**, même aux spectateurs ou après reconnexion. Un mot français correct peut donc faire BOUM s'il est secrètement piégé. Huit pièges rendent ce mode plus tendu, avec une part de hasard assumée ; l'équilibrage reste à éprouver en partie réelle.

| Proposition | Conséquence |
| --- | --- |
| Mot admis, contenant le fragment, inédit et non piégé | +1 point, un peu de répit ; la bombe passe au suivant |
| Un des huit mots secrètement piégés | Explosion immédiate ; −1 vie |
| Temps écoulé | Explosion ; −1 vie |
| Mot inconnu, déjà joué, mal formé ou sans le fragment | Message de rejet ; le temps continue |

Les accents et la casse ne distinguent pas les mots ; `œ` et `oe` sont équivalents. Les espaces internes, chiffres, apostrophes et tirets sont exclus. **Aucune proposition bien formée ne peut être réutilisée par aucun joueur avant la revanche**, même si elle a été refusée, inconnue ou piégée. La règle ignore la casse et les accents. Un format invalide ou une commande hors de son tour ne consomme aucun mot. Le serveur décide du temps et du résultat ; un tour ne peut exploser qu'une seule fois.

![Arène circulaire : bombe sans texte ni jauge, syllabe dans le panneau de saisie](docs/screenshots/06-arene-circulaire.png)

![Bombe en danger : rougeur et agitation accrues, sans temps affiché](docs/screenshots/10-bombe-en-danger.png)

Autres vues réelles : [deux joueurs](docs/screenshots/03-partie.png), [quatre joueurs sur mobile](docs/screenshots/07-arene-mobile.png), [dix joueurs sur ordinateur](docs/screenshots/08-arene-dix-joueurs.png), [dix joueurs sur mobile](docs/screenshots/09-arene-dix-mobile.png). Les tests vérifient les places, les cibles partagées, le bouclage horaire, les éliminations et l'absence de chevauchement jusqu'à 320 px.

### 4. Consulter les résultats et rejouer

À zéro vie, tu deviens spectateur. Quand il ne reste qu'un survivant, le classement présente le gagnant, les mots validés, les explosions et la durée. Chaque personne clique sur **Prêt pour la revanche**, puis l'hôte sur **C'est reparti !** Les vies, points et mots utilisés sont réinitialisés.

Une personne qui rejoint en cours de partie observe jusqu'à la revanche. L'hôte est transféré au plus ancien connecté s'il part. Les résultats restent dans le salon jusqu'à la partie suivante ou sa fermeture.

![Résultats : gagnant, statistiques, classement et revanche](docs/screenshots/04-resultats.png)

### 5. Jouer sur mobile et régler le confort

L'interface s'adapte à un téléphone. Les commandes en bas de page permettent de couper le son, réduire les animations et réinitialiser les préférences. La réduction des mouvements définie dans le système est également respectée : la bombe garde une teinte fixe et un statut qualitatif externe, sans tremblement ni clignotement. Le bouton **?** ouvre les règles ; **Échap** ferme le dialogue.

Pseudo, avatar et préférences restent sur cet appareil. Si le stockage du navigateur est bloqué, une nouvelle partie reste jouable avec des préférences temporaires. Après rafraîchissement, la session peut être récupérée pendant **30 secondes**, dans le même onglet, tant que le serveur fonctionne. Le chronomètre continue pendant une coupure.

![Version mobile : salon, invitation, réglages et options de confort](docs/screenshots/05-mobile.png)

## Démarrer avec Docker

Avec le moteur Docker démarré et Docker Compose disponible :

```bash
cp .env.example .env
docker compose up --build
```

Équivalent PowerShell pour la copie : `Copy-Item .env.example .env`. Ouvrir ensuite **http://localhost:8080**. Nginx sert le frontend et transmet HTTP/WebSocket vers le serveur de jeu interne. Aucun service de base de données ni volume de parties n'est créé.

```bash
docker compose down
```

Le fichier `.env` est lu par Compose. Pour `npm run dev`, les valeurs par défaut suffisent en local ; exporter les variables dans le terminal pour les modifier.

| Variable | Valeur / usage |
| --- | --- |
| `PUBLIC_ORIGIN` | Origines frontend autorisées, séparées par des virgules, sans slash final |
| `MAX_ROOMS` | `100` ; plafond de salons en mémoire |
| `WEB_PORT` | `8080` ; port public de Nginx dans Compose |
| `PORT` | `2567` en lancement Node ; port interne fixé à 2567 dans Compose |

Pour jouer sur le réseau local, utiliser l'adresse IP du PC hébergeur à la place de `localhost` sur les autres appareils et l'ajouter à `PUBLIC_ORIGIN` avec le bon port. Le bouton d'invitation reprend l'origine utilisée pour ouvrir l'application. Le presse-papiers peut être indisponible en HTTP sur le réseau local : partager alors le code manuellement. Pour un accès public, prévoir HTTPS/WSS et une origine explicitement autorisée.

## Architecture et données

```text
apps/
  game-server/src/
    domain/          Game, validation, ports métier ; aucun framework
    application/     Cas d'usage et limites par session
    infrastructure/  Colyseus, HTTP, lexique et hasard
  web/src/app/
    core/            Client temps réel, son et préférences
    pages/           Accueil, salon, arène et résultats
packages/shared/     Contrats publics, normalisation, constantes
data/sources/        Curation, exclusions, provenance et licences
data/generated/      Lexique figé, manifeste et SHA-256
tests/               Tests unitaires, intégration et E2E
scripts/             Pipeline lexical, contrôle architectural, test de production
docs/                Architecture et captures
```

Le contexte métier est organisé autour de l'agrégat `Game`. L'application dépend du domaine ; Colyseus est un adaptateur. L'horloge monotone, le lexique et le hasard sont injectés par des ports. Les imports sont contrôlés automatiquement. Les pièges restent des données privées de l'agrégat, distinctes de sa projection publique. Voir [l'architecture réalisée](docs/ARCHITECTURE.md) et les [instructions Claude.md](Claude.md).

Les composants et pages Angular séparent systématiquement les fichiers `.component.ts`, `.component.html` et `.component.css`, reliés par `templateUrl` et `styleUrl`. Les styles globaux restent dans `apps/web/src/styles.css`. `npm run check` refuse les templates et styles intégrés au TypeScript ; le générateur Angular utilise des fichiers externes par défaut.

- **Serveur, en RAM :** salons, vies, scores, mots utilisés, pièges, échéances et sessions temporaires. Un redémarrage efface les salons. Le temps appartient à `GameView.bomb{number,deadline}`, jamais au tour individuel ; aucun ancien réglage de temps n'est accepté.
- **Navigateur, localStorage :** pseudo, avatar, son et mouvements réduits. Aucun compte ni synchronisation entre appareils.
- **Onglet, sessionStorage :** token technique de reconnexion, absent du lien d'invitation et du localStorage.

Le lexique contient **412 974 formes canoniques**, **672 mots usuels pour les pièges** et **39 fragments**. Il est compilé depuis Grammalecte 7.5 via `dictionary-fr 3.0.0`, avec suffixes vérifiés par `nspell 2.1.5`. Chaque fragment conserve au moins vingt réponses disponibles après exclusion des mots utilisés et de ses huit pièges. Si aucun fragment équitable ne reste, la partie se termine sans pénalité.

Les données lexicales sont sous **MPL-2.0** : voir [provenance et politique](data/sources/NOTICE.md), [notice originale](data/sources/GRAMMALECTE-LICENSE.txt) et [texte de licence](data/sources/MPL-2.0.txt). Le manifeste contient la version et les checksums. Pour réviser le lexique, modifier les listes de source, ajouter les tests appropriés puis exécuter `npm run lexicon:build`. Ne pas modifier le lexique d'une partie active. Des formes légitimes peuvent rester absentes ; le rejet reste déterministe.

## Tests et build

```bash
npm run check
npm test
npm run test:integration
npm run build
npm run test:production
npx playwright install chromium
npm run test:e2e
```

Sous Windows, les E2E utilisent Chrome installé ; ailleurs ils utilisent Chromium de Playwright. Pour imposer un canal, définir `PLAYWRIGHT_CHANNEL`. En CI Linux, l'installation utilise `npx playwright install --with-deps chromium`.

| Vérification exécutée sur la version livrée | Résultat |
| --- | --- |
| TypeScript strict, templates Angular externes, séparation HTML/CSS/TS et frontières d'architecture | Réussi |
| Vitest : règles, permissions, temps, concurrence, confidentialité, lexique et préférences | **128 tests réussis** |
| Intégration : vrais clients Colyseus, pièges secrets, reconnexion, timeout, spectateurs, hôte et expulsion | **6 tests réussis** |
| Playwright : deux puis quatre contextes, dix clients réels, chrono caché, animation progressive, bombe sans texte, mouvements réduits, invitation, mots, timeout, résultats, revanche, reconnexion, rotation horaire, éliminations, mobile, stockage et clavier | **6 tests réussis** |
| Lexique et checksum reproductible | Réussi |
| Build de production serveur + Angular | Réussi |
| Serveur JavaScript compilé : HTTP/WebSocket, arrêt, redémarrage, anciens salons perdus, nouveau salon | Réussi |
| Configuration Docker Compose | Valide |
| Build et exécution des conteneurs Docker | **Non exécutés : moteur Docker arrêté dans l'environnement de réalisation** |

Couverture Vitest du périmètre sélectionné (domaine, cas d'usage, lexique, hasard, normalisation, géométrie circulaire, animation et préférences) : **99,62 % des lignes**, **97,34 % des branches**, **100 % des fonctions**. Elle ne représente pas une couverture unitaire de tous les composants Angular ou du transport, vérifiés par les tests d'intégration et E2E. Les rapports sont générés dans `coverage/` et `playwright-report/`. Les E2E régénèrent les dix captures de ce guide.

Le build Angular réussit avec un avertissement CommonJS pour le fallback Node `ws` du SDK Colyseus. Les parcours Chrome testés ne présentent pas d'erreur JavaScript. Le workflow [CI](.github/workflows/ci.yml) reprend les vérifications et prévoit également le build des images Docker.

Après `npm run build`, le serveur compilé peut être lancé avec `npm run start:server`. Le frontend compilé se trouve dans `dist/web/browser/` et doit être servi avec le proxy `/game` et le repli SPA, comme le fait le Nginx fourni.

## Limites d'exploitation

Une seule instance de serveur est prévue. Les salons sont privés, plafonnés et nettoyés après trente minutes d'inactivité. Les essais sont limités à cinq par seconde ; les commandes du salon disposent d'une limite distincte. `/health` et `/metrics` exposent la disponibilité et des compteurs agrégés, sans noms, réponses ni tokens. La version n'a pas fait l'objet d'un test de charge public.

En cas de salon indisponible, vérifier le code, le serveur et la fenêtre de reconnexion. Après un redémarrage, créer un nouveau salon. Les ports 4200/2567 doivent être libres en développement ; `WEB_PORT` peut être modifié pour Docker.

## Documents de référence

- [Spécification fonctionnelle — pièges secrets](FUNCTIONAL_SPEC.md)
- [Spécification technique](TECHNICAL_SPEC.md)
- [Politique de validation des mots](WORD_VALIDATION.md)
- [Architecture réalisée](docs/ARCHITECTURE.md)
- [Consignes de maintenance](Claude.md)
- [Documentation Angular](https://angular.dev/) et [Colyseus](https://docs.colyseus.io/)

