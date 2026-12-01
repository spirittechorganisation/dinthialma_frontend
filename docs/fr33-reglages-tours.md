# FR33 — Réglages des tours (B33 lot 3)

Branche : `feature/fr33-reglages-tours` (depuis `develop`).
Références : `BESOINS_BACKEND.md` du backend, B33 « Livré (2026-11-27), lot 3 » ; `api-docs.json` régénéré (`CreateTontineRequest`, `ModifierReglagesRequest`, `TontineResponse`, `TontineStats.toursARemettre`, `TontineCotisant.echeancesARegulariser`, `NotificationResponse.type`).

## Ce qui est fait

| Besoin | Réalisation |
|---|---|
| Ouverture des tours à la création | Rotative : étape 3, « Plus d'options » ; épargne : étape 2, nouveau bloc « Plus d'options ». Choix « Chaque tour s’ouvre à sa date, même si le précédent n’est pas remis » (par défaut) / « Le tour suivant s’ouvre quand le précédent est remis ». |
| Précision pour une épargne en `A_LA_DATE` | « L’app ouvre chaque jour (ou chaque période) toute seule ; la répartition finale reste manuelle », à la création et dans les Réglages. |
| Remise automatique à la création | Rotative seulement : interrupteur « Remettre le jackpot automatiquement à l’échéance, avec l’option de remise par défaut » (désactivé par défaut). Jamais proposé pour une épargne. |
| Corps de `POST /v1/tontines` | `ouvertureTours` n'est envoyé que s'il vaut `A_LA_REMISE`, `remiseAutomatique` que s'il vaut `true` (rotative). Les défauts du backend ne partent pas : le corps des créations par défaut est inchangé (tests `[caractérisation]` intacts). |
| Réglages (`PATCH /v1/tontines/{id}/reglages`) | Gestionnaire, tontine non terminée : section « Ouverture et remise des tours » (rotative) ou « Ouverture des périodes » (épargne). Modifiable dans les deux sens, affichage immédiat du choix, toast de confirmation. Sous l'interrupteur : « Option utilisée : <option de remise par défaut>. » ou « Sinon, vous appuyez sur « Remettre » vous-même. ». Sans valeur du backend : `A_LA_REMISE` (fonctionnement historique). |
| `REMISE_AUTOMATIQUE_NON_DISPONIBLE` | Ajouté à la table centrale des codes (`lib/apiError.ts`) : « La remise automatique n’existe que pour une tontine « chacun son tour ». » ; l'interrupteur revient à sa valeur. |
| « Tours à remettre » (gestionnaire) | `toursARemettre[]` de `my-dashboard` repris par `meService.getGestionSummary` ; nouveau bloc `ToursARemettre` sur l'accueil (mobile et grand écran, filtre de tontine respecté) : « Tour N · Tontine », « Fini le JJ/MM », plus ancien d'abord, bouton « Remettre » vers `/tontine/:id/tours/:cycleId?remise=1`. |
| Accès direct à la remise | `TourPage` : `?remise=1` ouvre l'aperçu de remise une fois, seulement pour le gestionnaire d'une rotative dont le tour est `EN_COURS` (rien pour un tour remis, une épargne ou un membre). |
| Côté membre : `echeancesARegulariser` | Déjà affiché par Accueil et Payer (B33 lot 2) : aucun changement d'écran. Les commentaires disent maintenant « tour précédent, remis ou resté ouvert » (au lieu de « tour déjà remis »). |
| Notification `REMISE_AUTO_IMPOSSIBLE` | Nouveau type ; icône « jackpot » ; lien vers `/tontine/:id/tours/:cycleId?remise=1` (l'aperçu de remise du tour), ou vers la liste des tours si `cycleId` est absent. |

## Fichiers touchés

- Nouveaux : `src/components/tontine/ReglagesTours.tsx` (choix d'ouverture + interrupteur de remise automatique, partagés par la création et les réglages), `src/components/gestion/ToursARemettre.tsx`.
- Types : `src/types/tontine.ts` (`OuvertureTours`, `ModifierReglagesRequest`, champs de `Tontine` et `CreateTontineRequest`), `src/types/dashboard.ts` (`TourARemettre`), `src/types/me.ts`, `src/types/notification.ts`.
- Services / hooks : `src/services/tontineService.ts`, `src/hooks/useTontines.ts` (`useModifierReglages` accepte tous les champs de `/reglages`), `src/services/meService.ts`.
- Libellés et codes : `src/lib/tontineLabels.ts`, `src/lib/apiError.ts`.
- Écrans : `CreerTontinePage.tsx`, `ReglagesTontinePage.tsx`, `TourPage.tsx`, `NotificationsPage.tsx`, `HomePage.tsx`, `HomeDesktop.tsx`, `PayerPage.tsx` (commentaire seulement).

## Tests ajoutés (24)

- `ReglagesTontinePage.fr33.test.tsx` (10) : choix affiché et PATCH dans les deux sens ; précision épargne ; rien pour une tontine terminée ou un membre ; interrupteur `true` / `false` ; pas d'interrupteur en épargne ; refus `REMISE_AUTOMATIQUE_NON_DISPONIBLE` (texte de la table, pas celui du serveur).
- `CreerTontinePage.fr33.test.tsx` (4) : défauts non envoyés ; `A_LA_REMISE` + `remiseAutomatique` envoyés ; épargne : précision, pas de remise automatique, `A_LA_REMISE` envoyé.
- `ToursARemettre.fr33.test.tsx` (3) : tri, texte, lien direct ; rien quand la liste est vide ; mapping `my-dashboard` (liste absente = vide).
- `TourPage.fr33.test.tsx` (5) : ouverture automatique de l'aperçu ; pas sans le paramètre, ni pour un tour remis, une épargne ou un membre.
- `NotificationsPage.fr33.test.tsx` (2) : lien vers l'aperçu de remise ; repli sur la liste des tours.

Aucun test existant modifié (dont les `[caractérisation]`). `npm run build`, `npm run lint` et `npx vitest run` : 67 fichiers, 649 tests verts.

## Écarts avec l'API

- `api-docs.json`, `TontineCotisant.echeancesARegulariser` : la description parle encore d'« échéances de tours déjà remis », alors que le lot 3 y met aussi les échéances impayées des tours précédents restés ouverts (`toursARemettre`). Le front suit `BESOINS_BACKEND.md`.
- `TontineStats.toursARemettre` ne porte ni le bénéficiaire ni le montant prévu : le bloc affiche le numéro du tour, la tontine et la date de fin ; les montants sont dans l'aperçu de remise.
- Vérification visuelle dans l'application réelle non faite (seulement les tests) : à faire sur l'environnement de recette.

## Points à demander au backend

1. Corriger la description de `echeancesARegulariser` dans `api-docs.json`.
2. Confirmer que `REMISE_AUTO_IMPOSSIBLE` porte toujours `tontineId` et `cycleId` (le lien vers l'aperçu en dépend ; sans `cycleId`, le front ouvre la liste des tours).
3. Facultatif : ajouter `beneficiaireNom` et `montantCollecte` à `TourARemettre`, pour afficher « Tour 3 · Awa · 45.000F » sans ouvrir l'aperçu.

## Message de commit proposé

```
feat(tours): ouverture des tours et remise automatique (FR33, B33 lot 3)

- création et réglages : ouvertureTours (A_LA_DATE / A_LA_REMISE) et
  remiseAutomatique (rotative), modifiables dans les deux sens ; défauts du
  backend non envoyés à la création
- accueil gestionnaire : « Tours à remettre » (toursARemettre de my-dashboard)
  avec accès direct à l'aperçu de remise (?remise=1)
- notification REMISE_AUTO_IMPOSSIBLE vers l'aperçu de remise du tour
- code REMISE_AUTOMATIQUE_NON_DISPONIBLE dans la table centrale

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```
