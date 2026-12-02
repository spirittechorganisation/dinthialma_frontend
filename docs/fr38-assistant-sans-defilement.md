# FR38 — Assistant « Créer une tontine » sans défilement

Branche : `feature/fr38-assistant-sans-defilement` (depuis `develop`, après la fusion de FR37).
Écrans validés par le porteur du projet dans le navigateur le 02/12/2026, après trois séries de retours.

## Objectif

Un parcours façon Wave : une question par écran, de gros boutons, aucun défilement vertical à 360 × 640 (bouton « Continuer » compris), le moins d'écrans possible, la même forme pour tous les types de tontine. Le corps envoyé à `POST /v1/tontines` reste exactement celui d'avant pour les mêmes choix.

## Mesures de l'assistant d'avant (360 × 640)

| Écran d'avant | Hauteur | Débordement |
|---|---|---|
| 1. Objectif (13 objectifs + « Autre chose ») | 1 168 px | +528 px |
| 2. Montant, rythme, jour et heure limites (rotative) | 1 133 px | +493 px |
| 2. Montant, rythme, limites, dates (épargne) | 1 675 px | +1 035 px |
| 3. Membres et jackpot, « Plus d'options » ouvert (6 réglages) | 1 833 px | +1 193 px |
| 4. Récapitulatif, commission (pastilles grises), nom | 914 px | +274 px |

Mesures faites dans Chrome sans interface, sur l'application de `develop` avec une API simulée (captures « avant » prises pour le diagnostic, non copiées dans `docs/`).

## Le parcours livré

| # | Rotative | Épargne |
|---|---|---|
| 1 | **Pour quoi cotisez-vous ?** 4 grandes cartes qui remplissent la hauteur : Entre proches, Pour un événement, Pour un projet, Autre chose | idem |
| 2 | **Objectif** de la catégorie (ou **type** pour « Autre chose ») ; description au-dessus de « Continuer » | idem |
| 3 | **Combien et à quel rythme ?** Pavé (touches de 48 à 64 px selon la hauteur de l'écran) ; rythme dans un bloc séparé : le rythme en gros, boutons **Jour · Semaine · Mois · Autre** (« Autre » : « Tous les [N] jours / semaines / mois », bornes du backend 1-90 / 1-26 / 1-12) | idem, avec **Montant fixe / Montant libre** en haut, hors du pavé |
| 4 | **Membres et calendrier** : membres, date de début, limite de paiement, en blocs séparés | **Jusqu'à quand ?** : début et événement, limite de paiement, **Retirer avant la fin ? Oui / Non** (FR36) |
| 5 | **Le jackpot** : montant, cotisations par tour, calendrier ; **Recommandés / Personnaliser** l'un sous l'autre | — |
| 5a-c | « Personnaliser » : **Qui reçoit le jackpot ?** (nombre, ordre en cartes dont **Mixte** = HYBRIDE avec son explication) ; **Comment s'ouvrent les tours ?** (4 cartes = les 4 combinaisons démarrage × ouverture, explication détaillée de l'option choisie en bas) ; **Quand remettre le jackpot ?** (+ remise automatique) | — |
| 6 | **Votre commission** : 4 grandes cartes colorées avec un exemple calculé ; dès qu'un type est choisi, tuiles compactes et valeur au pavé sur le même écran (virgule pour un pourcentage) | idem |
| 7 | **Récapitulatif** en tuiles (cotisation, à payer avant, début et 1ʳᵉ cotisation, durée, jackpot, ordre et ouverture, remise, commission) + total versé par membre ; nom et « + Description » | idem (cotisation, à payer avant, début, jusqu'au et nombre de cotisations, retraits, commission) + total |

Nombre d'écrans : épargne **6** (avant 3, mais chacun débordait) ; rotative **7** ; rotative personnalisée **10**.

Limite de paiement (écrans 4) : **jour limite** = un champ qui ouvre une grille colorée (calendrier 1 à 31 + « Le dernier jour du mois », ou les 7 jours ; rien pour un rythme en jours) ; **heure limite** = grandes tuiles colorées 12h, 18h, 20h, Minuit, et « Autre heure » qui ouvre une grille d'heures (colorées par moment de la journée) et de minutes.

## Usage en PWA

- **Brouillon** : les réponses sont gardées 24 h sur l'appareil, pour le compte connecté (le téléphone ferme souvent une PWA en arrière-plan). Au retour : « Reprendre la création ? » (Reprendre / Recommencer). Effacé à la création, sur « Recommencer » ou en quittant depuis le premier écran.
- **Bandeau « Nouvelle version disponible »** masqué pendant l'assistant (il couvrait le bas de l'écran et le toucher recharge l'app).
- Zones du geste et clavier : barre « Continuer » au-dessus de la zone du geste ; le seul clavier système est celui du nom, en bas du récapitulatif.

## « Modifier le brouillon »

Même présentation : l'écran principal montre les règles en tuiles (Nom ; Cotisation ; Calendrier ; rotative : Membres et jackpot, Gagnants et remise), chaque tuile ouvre l'écran correspondant de la création (mêmes composants), « Valider » revient aux tuiles, « Enregistrer » envoie la même requête qu'avant (contrôles et messages inchangés). Une date de début refusée rouvre directement le calendrier.

## Fichiers touchés

- Nouveaux (`src/pages/tontine/creation/`) : `etapesCreation.ts` (liste des écrans selon le type et « Personnaliser »), `brouillonCreation.ts`, `CartesChoix.tsx` (grandes cartes, tuiles compactes, cartes pleine hauteur), `ChoixRythme.tsx`, `LimitePaiement.tsx`, `PaveSaisie.tsx` (pavé de la commission), `scenariosCreation.ts` et `corpsAvantFR38.json` (preuve du corps).
- `src/pages/tontine/CreerTontinePage.tsx` (assistant réécrit ; construction du corps inchangée), `src/pages/tontine/ModifierTontinePage.tsx`.
- `src/components/pay/AmountPad.tsx` (option `compact`), `src/components/shared/PWABanner.tsx`, `src/lib/tontineLabels.ts` (« Mixte » et explications des ordres).
- Tests : `src/test/pilotes/creation.ts` (pilote partagé).

## Tests

Ajoutés :
- `CreerTontinePage.fr38-corps.test.tsx` (9) : **preuve du corps identique**. Avant toute modification, l'ancien assistant a été piloté sur 8 scénarios (défauts, rotative entièrement personnalisée, ordre mixte et tours manuels, « je choisis » avec jour du mois, épargne fixe avec retraits interdits, épargne journalière libre, « Autre chose » dans les deux types) ; les corps envoyés ont été figés dans `corpsAvantFR38.json`. Le nouvel assistant renvoie exactement les mêmes (`toStrictEqual`).
- `CreerTontinePage.fr38-etapes.test.tsx` (23) : chaque écran (affichage, navigation, retour avec valeurs conservées, écrans sautés selon le type et « Recommandés », progression), rythme « Autre », grilles du jour et de l'heure, commission avec pavé, récapitulatif.
- `CreerTontinePage.fr38-brouillon.test.tsx` (7), `PWABanner.fr38.test.tsx` (2), `ModifierTontinePage.fr38.test.tsx` (4).

Tests `[caractérisation]` (`CreerTontinePage.test.tsx`, 31) : navigation et vérifications de structure adaptées (validé le 02/12/2026), chacune marquée « FR38 » ; 3 assertions de texte remplacées **avec l'accord explicite du porteur du projet** (ancienne phrase du récapitulatif → tuiles du récapitulatif ; « Chacun paie au plus tard le dimanche. » → champ « Jour limite de paiement : Le dimanche »), l'ancienne assertion étant citée en commentaire. Tous les corps envoyés vérifiés sont inchangés.

Autres tests adaptés (pas de caractérisation) : `CreerTontinePage.fr23`, `fr33`, `fr36`, `fr37`, `ModifierTontinePage.fr23` (navigation, et textes FR36 raccourcis) ; `tontineLabels.test.ts` (« Mixte » pour HYBRIDE).

`npx tsc --noEmit`, `npm run lint`, `npm run build` et `npx vitest run` : 89 fichiers, 765 tests verts.

Correction en passant : l'étiquette du champ « Minimum par cotisation » contenait sa phrase d'aide (nom accessible trop long) ; la phrase est sortie de l'étiquette.

## Écarts et points ouverts

- `RythmeSlider` (curseur à crans) n'est plus utilisé par aucun écran : à supprimer dans une prochaine tâche si vous le confirmez.
- Tontine groupée : pas encore dans le front ni dans `api-docs.json` (`COMMISSION_NON_APPLICABLE` absent) ; rien à masquer aujourd'hui.
- Captures « après » : non prises par l'assistant (validation faite par le porteur du projet dans son navigateur).
- Recensement des autres écrans qui défilent à 360 × 640 : à faire (demandé dans la tâche, voir message de livraison).

## Message de commit proposé

```
feat(creation): assistant de création sans défilement (FR38)

- un écran par question, la même forme pour tous les types : 7 écrans
  (rotative), 6 (épargne), 10 avec « Personnaliser »
- grandes cartes (catégories, réglages, gagnants « Mixte », ouverture des
  tours avec explication, commission colorée avec pavé sur le même écran)
- rythme Jour / Semaine / Mois / Autre (« tous les 9 jours »), jour limite
  en grille colorée, heure limite en tuiles et grille
- récapitulatif en tuiles avec le total versé par membre ; nom sur le même
  écran
- brouillon gardé 24 h (PWA fermée en arrière-plan), bandeau de mise à jour
  masqué pendant l'assistant
- « Modifier le brouillon » : mêmes écrans, présentés en tuiles
- corps envoyé inchangé (preuve sur 8 scénarios relevés avant FR38) ;
  caractérisation adaptée avec l'accord du porteur du projet

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```
