# MOTS MINÉS — Instructions de travail

## Sources et périmètre

Lire `FUNCTIONAL_SPEC.md`, `TECHNICAL_SPEC.md` et `WORD_VALIDATION.md` avant de modifier les règles. Le MVP est un jeu privé de 2 à 10 personnes, Angular 21 et Colyseus, en français. Pas de compte, de base de données, d'ORM ou d'API linguistique pendant les tours. État des salons en RAM ; préférences dans localStorage ; reconnexion dans sessionStorage pendant 30 secondes.

## Architecture et langage métier

- `apps/game-server/src/domain` : agrégat `Game`, joueurs, tours, validation et sélection des fragments. TypeScript pur, sans dépendance Angular, Colyseus, HTTP ou disque.
- `apps/game-server/src/application` : cas d'usage et ports (horloge monotone, lexique, hasard). Les dépendances pointent vers le domaine.
- `apps/game-server/src/infrastructure` : chargement lexical, hasard, transport Colyseus, limitations et HTTP.
- `apps/web/src/app` : présentation Angular standalone avec Signals, adaptateur temps réel et préférences derrière des services.
- Tous les composants et pages Angular séparent le TypeScript (`.component.ts`), le template (`.component.html`, via `templateUrl`) et les styles (`.component.css`, via `styleUrl`). Aucun `template` ou `styles` intégré au TypeScript. Les styles propres à une page ou un composant restent dans son CSS ; `src/styles.css` contient uniquement les styles communs, les variables et les règles d'accessibilité transversales. Le générateur Angular et `npm run check` appliquent cette convention dans tout le dépôt.
- `packages/shared` : contrats publics sérialisables, constantes et normalisation partagée ; aucune donnée privée ni dictionnaire complet dans le bundle web.
- Vocabulaire : salon, hôte, participant, spectateur, fragment, pièges, tour, explosion, revanche. « Syllabe » désigne une suite contiguë de lettres écrites.

## Invariants

1. Le serveur arbitre l'identité, le tour et le temps. Un tour a un identifiant monotone et une seule issue terminale.
2. Vérifier accès et échéance avant la saisie, puis format, doublon global, piège exact, fragment et lexique. L'égalité à l'échéance est un timeout.
3. Un rejet conserve le chronomètre. Un piège ou timeout retire exactement une vie. Les éliminés deviennent spectateurs.
4. Huit pièges distincts tirés au hasard sans remise **secrets, uniquement côté serveur**, issus du lexique ; au moins 20 autres réponses encore inutilisées pour chaque fragment. Ne jamais inclure leurs valeurs dans les contrats partagés, snapshots, HTML ou résultats d'explosion. L'interface montre un compteur huit et huit marqueurs anonymes. Terminer sans pénalité si le lexique est épuisé.
5. Horloge monotone pour les décisions ; heure civile uniquement pour estimer l'animation côté client. Aucun await dans une résolution de tour.
6. Lexique figé avec provenance, licence, version et SHA-256. Ne jamais modifier le lexique d'une partie active.
7. La syllabe change obligatoirement à chaque tour. La rotation suit l'ordre horaire des places fixes, saute les éliminés et continue jusqu'au dernier survivant. Les spectateurs tardifs ne déplacent pas les places. Toute proposition bien formée est consommée globalement, même refusée ou piégée ; la revanche réinitialise cette mémoire.
8. Le chrono appartient à la bombe : 12 secondes au départ, +3 secondes par bonne réponse sur l'échéance existante, sans remise à 12 lors d'un passage. Il continue pendant les animations et reconnexions. Seul un BOOM crée une bombe neuve de 12 secondes. Supprimer tout réglage de temps par tour du contrat, de l'interface et de l'environnement.
9. Ne jamais afficher le temps restant, le montant du bonus ou une progression temporelle, ni dans l'arène ni dans le salon, les règles ou les retours de réussite. La bombe est un dessin sans aucun texte ; syllabe, messages et informations restent à l'extérieur. Le tremblement et les pulsations rouges accélèrent progressivement selon le délai caché. Le mode réduit supprime les mouvements et le clignotement, en gardant une teinte et un statut qualitatif.
10. Valider tous les messages, limiter les tailles et le débit, transférer l'hôte et nettoyer salons/timers.

## Qualité et vérification

- TypeScript strict ; petits modules, responsabilités explicites, pas d'abstraction sans usage concret.
- Tests Vitest déterministes sur les règles, les limites temporelles, les autorisations, l'épuisement, la reconnexion et les préférences.
- Tests d'intégration avec de vrais clients Colyseus ; Playwright avec des contextes indépendants sur le parcours complet et mobile.
- Vérifier le build de production, les dépendances architecturales et le lexique ; CI reproductible via npm ci.
- Interface arcade accessible au clavier, contrastes lisibles, focus à son tour, mute et animations réduites, erreurs utiles et modes réseau explicites.
- Pendant la préparation et la partie, garder tout l'écran de jeu dans la hauteur disponible (`100dvh`, repli `100vh`), sans défilement de page ni masquage des informations de partie. Adapter l'arène aux deux dimensions et vérifier les dix places, la saisie, les retours de jeu et les préférences sur bureau et mobile.
- Mettre à jour les captures réelles de l'application et réécrire README.md après la validation finale. Distinguer les vérifications exécutées de celles indisponibles.

## Commandes cibles

`npm ci`, `npm run dev`, `npm run check`, `npm test`, `npm run test:integration`, `npm run test:e2e`, `npm run build`, `npm run test:production`, `docker compose up --build`.

Sous PowerShell avec scripts désactivés, employer `npm.cmd` et `npx.cmd`.
