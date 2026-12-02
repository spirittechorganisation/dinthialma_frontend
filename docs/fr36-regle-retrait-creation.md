# FR36 — Règle de retrait choisie à la création (B56)

Branche : `feature/fr36-regle-retrait-creation` (depuis `develop`, sans FR33 à FR35 : voir « Fusion » plus bas).
Références : `BESOINS_BACKEND.md` du backend, 7.4 B56 (décision 1 et « Écarts avec les spécifications antérieures ») ; `api-docs.json` régénéré (`CreateTontineRequest.regleRetrait`, `ModifierReglagesRequest.regleRetrait`).

## Ce qui est fait

| Besoin | Réalisation |
|---|---|
| Question à la création | Épargne, étape 2 (étape des règles d'une événementielle) : « Les membres peuvent-ils retirer leur argent avant la fin ? » **Oui** (LIBRE, par défaut) / **Non** (INTERDIT), avec l'explication de chaque choix et « Convenue avec les membres : elle ne pourra plus changer une fois l’épargne démarrée. ». Jamais posée en rotative. |
| `CreateTontineRequest.regleRetrait` | `INTERDIT` envoyé seulement si « Non » est choisi ; « Oui » = défaut du backend (LIBRE), non envoyé : le corps des créations par défaut est inchangé (tests `[caractérisation]` intacts). |
| Réglages, BROUILLON | Interrupteur « Retraits avant la fin autorisés » comme FR29 (PATCH `/reglages`), avec la même mention. |
| Réglages, épargne démarrée | ACTIVE ou SUSPENDUE : bloc « Retraits avant la fin » en **lecture seule** : « Autorisés » / « Non autorisés », explication, « Fixée au démarrage, convenue avec les membres. ». Plus d'interrupteur, donc **aucun PATCH** envoyé. |
| `REGLE_RETRAIT_NON_MODIFIABLE` | Table centrale : « La règle de retrait est fixée au démarrage de l’épargne : elle ne peut plus changer. » ; la tontine est relue même en échec (épargne démarrée entre-temps → lecture seule) ; l'interrupteur revient à sa valeur. |
| Liens « autoriser les retraits » (FR29) | Sur une épargne en cours, ils promettaient une action devenue impossible : fiche du membre « Les retraits avant la fin ne sont pas autorisés : règle fixée au démarrage. **Voir la règle** » ; formulaire de retrait (`RETRAIT_INTERDIT`) « Voir la règle dans les Réglages ». Mêmes liens, vers les Réglages. |

## Fichiers touchés

- `src/components/epargne/RegleRetrait.tsx` (prop `modifiable`, lecture seule, interrupteur nommé par `aria-label`), `src/pages/tontine/ReglagesTontinePage.tsx` (`modifiable={brouillon}`).
- `src/pages/tontine/CreerTontinePage.tsx` (question et envoi), `src/types/tontine.ts` (`CreateTontineRequest.regleRetrait`).
- `src/lib/apiError.ts` (code), `src/hooks/useRetraits.ts` (`useModifierRegleRetrait` relit la tontine même en échec).
- `src/components/epargne/EpargneMembre.tsx`, `src/components/epargne/RetraitModal.tsx`, `src/lib/retraits.ts` (libellés des liens, commentaire).

## Tests

Ajoutés (8) :
- `CreerTontinePage.fr36.test.tsx` (3) : « Oui » par défaut, rien envoyé ; « Non » → `regleRetrait: 'INTERDIT'` ; rotative sans question.
- `ReglagesTontinePage.fr36.test.tsx` (5) : lecture seule en ACTIVE et SUSPENDUE (aucun interrupteur, aucun PATCH) ; « Non autorisés » ; interrupteur en BROUILLON ; `REGLE_RETRAIT_NON_MODIFIABLE`.

Tests FR29 adaptés (ce ne sont pas des tests `[caractérisation]`) :
- `ReglagesTontinePage.fr29.test.tsx` : le test de l'interrupteur passe d'une épargne ACTIVE à une épargne en BROUILLON (adaptation validée au diagnostic du 01/12/2026) ; commentaire d'en-tête ajouté.
- `MembreFichePage.fr29.test.tsx` : le lien attendu s'appelle « Voir la règle » au lieu de « Les autoriser » (même cible `/tontine/t1/reglages`) ; commentaire ajouté. **Non annoncé au diagnostic** : à valider.

Aucun test `[caractérisation]` modifié. `npm run build`, `npm run lint` et `npx vitest run` : 64 fichiers, 633 tests verts.

## Écarts avec l'API

- Aucun sur `regleRetrait` : contrat suivi tel quel (LIBRE / INTERDIT ; BROUILLON seulement ; même valeur acceptée).
- B56 annonce, pour plus tard (lot 1), un réglage unique `remboursementAbandon` (`IMMEDIAT` ⇔ LIBRE, `A_LA_CLOTURE` ⇔ INTERDIT) et une commission de retrait : pas encore dans `api-docs.json`, donc rien côté front ; la question posée à la création est déjà formulée pour ce futur réglage.
- Vérification visuelle dans l'application réelle non faite (seulement les tests).

## Points à demander au backend

1. Quand B56 lot 1 arrivera : `regleRetrait` restera-t-il exposé à côté de `remboursementAbandon`, ou sera-t-il remplacé (le front devra alors changer le champ envoyé à la création) ?
2. Afficher la règle dans l'aperçu d'invitation (B16, décision 1 de B56) : champ `regleRetrait` à ajouter à l'aperçu public, pour que les membres la voient avant de rejoindre.

## Fusion avec FR33 à FR35

Ajouts aux mêmes endroits que les branches précédentes : `src/lib/apiError.ts`, `src/types/tontine.ts`, `src/pages/tontine/CreerTontinePage.tsx` (FR33 : bloc « Plus d'options » de l'épargne à l'étape 2), `src/pages/tontine/ReglagesTontinePage.tsx` (FR33, FR34), `src/hooks/useRetraits.ts`, `src/components/epargne/RetraitModal.tsx` et `EpargneMembre.tsx` (FR35). Conflits attendus, à résoudre en gardant les deux ajouts.

## Message de commit proposé

```
feat(retraits): règle de retrait choisie à la création (FR36, B56)

- création d'une épargne : « Les membres peuvent-ils retirer leur argent
  avant la fin ? » Oui (LIBRE, défaut non envoyé) / Non (INTERDIT)
- réglages : interrupteur en brouillon seulement ; épargne démarrée : règle
  en lecture seule « Fixée au démarrage, convenue avec les membres », plus
  aucun PATCH
- code REGLE_RETRAIT_NON_MODIFIABLE ; liens FR29 « Voir la règle »
- tests FR29 de l'interrupteur et du lien adaptés (brouillon, libellé)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```
