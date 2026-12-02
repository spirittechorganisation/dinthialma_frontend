# FR35 — Demande de retrait par le membre (B42 lot 2)

Branche : `feature/fr35-demande-retrait` (depuis `develop`, sans FR33 ni FR34 : voir « Fusion » plus bas).
Références : `BESOINS_BACKEND.md` du backend, B42 « Lot 2 » ; `api-docs.json` régénéré (`Demander`, `Remettre`, `Refuser`, `Annuler`, `RetraitEpargneResponse`, `TontineCotisant.retraitEnCours`, `TontineStats.retraitsEnAttente`, `NotificationResponse.type`).

## Ce qui est fait

| Besoin | Réalisation |
|---|---|
| « Demander un retrait » (membre) | Fiche de l'épargne, vue « Je cotise » : épargne ACTIVE ou SUSPENDUE, règle `LIBRE`, membre non soldé, solde > 0. Formulaire « Une partie » / « Tout retirer » (tout le solde, non modifiable), motif facultatif ; contrôle avant l'envoi (partiel ≤ solde, francs entiers) ; récapitulatif « Demander 10.000F sur votre solde de 44.000F. Il vous restera 34.000F. » ou, pour un total, « … Une fois remis, vous serez soldé(e) … » ; `POST /v1/tontines/{id}/retraits` (`{ nature, montant? , motif? }`). |
| Une seule demande en cours | `retraitEnCours` de `/me/summary` (DEMANDE ou ACCEPTE) remplace le bouton par « Demande de retrait en cours » : « 10.000F demandés le 24/11 · en attente du gestionnaire » / « … acceptée, le gestionnaire va vous remettre l’argent ». `RETRAIT_DEJA_EN_COURS` : texte de la table des codes et résumé relu. |
| Retirer sa demande | « Retirer ma demande » → confirmation, motif facultatif → `DELETE …/retraits/{rid}` (corps vide sans motif). |
| Règle INTERDIT | Pas de bouton ; rappel « Pas de retrait avant la fin dans cette épargne : vous récupérez tout à la répartition finale. ». |
| File des demandes (gestionnaire) | Nouveau bloc « Demandes de retrait (N) » en tête d'« À valider » (après les demandes d'adhésion), filtre de tontine respecté. `retraitsEnAttente` étant un **compteur par tontine**, seules les tontines concernées sont lues (`GET …/retraits?statut=DEMANDE&statut=ACCEPTE`). Ligne : nom, « Retrait de 10.000F » ou « Tout le solde », tontine, « Demandé le 24/11 », motif, pastille « Acceptée ». |
| Accepter | Demandes `DEMANDE` seulement : `PUT …/accepter` ; « Demande d’Awa acceptée ». |
| Remettre | Depuis `DEMANDE` ou `ACCEPTE` : **formulaire FR29 réutilisé** (`RetraitModal`, nouveau mode `demande`) : titre « Remettre le retrait », montant de la demande non modifiable (un total = tout le solde lu à l'ouverture), moyen, référence, date ; pas de motif ; même récapitulatif FR29 ; `PUT …/remettre { methodePaiement, referenceTransaction?, dateRemise? }` ; « Retrait de 10.000F remis ». |
| Refuser | Motif obligatoire (bouton inactif sans motif) : `PUT …/refuser { motif }` ; « Demande d’Awa refusée ». |
| `RETRAIT_NOT_PENDING` | Après toute action (réussie ou non), la liste est relue ; texte de la table des codes : « Cette demande a déjà été traitée : la liste est à jour. ». |
| Fiche du membre (FR29) | L'historique des retraits montre aussi les demandes : « demandé le 24/11 par Awa », « acceptée le … », « refusée le … » + motif, « retirée par le membre » ; tant qu'elles sont en cours, mêmes actions qu'« À valider » (composant partagé `ActionsDemandeRetrait`). Les retraits remis restent inchangés (« remis le », « Annuler »). |
| Compteurs | « À valider » de l'accueil (pastille mobile, carte grand écran) compte aussi les demandes de retrait ; carte d'action mobile « N demandes de retrait » quand il n'y a ni paiement ni adhésion à valider. |
| Notifications | `RETRAIT_DEMANDE` → `/a-valider?tontine=…` ; `RETRAIT_ACCEPTE` et `RETRAIT_REFUSE` → fiche de l'épargne ; icône « paiement ». `RETRAIT_REMIS` inchangé. |
| Codes | Table centrale : `RETRAIT_DEJA_EN_COURS`, `RETRAIT_NOT_PENDING`. |

## Fichiers touchés

- Nouveaux : `src/components/epargne/RetraitMembre.tsx` (demande et demande en cours, côté membre), `src/components/epargne/ActionsDemandeRetrait.tsx` (Accepter / Remettre / Refuser), `src/components/gestion/DemandesRetrait.tsx` (file d'« À valider »), `src/lib/gestion.ts` (compteurs « À valider »).
- `src/components/epargne/RetraitModal.tsx` (mode `demande`), `src/components/epargne/EpargneMembre.tsx` (états des demandes).
- `src/services/retraitService.ts` (`demander`, `accepter`, `remettre`, `refuser`, `annuler` à motif facultatif), `src/hooks/useRetraits.ts` (`useDemandesRetrait`, `useDemanderRetrait`, `useTraiterDemandeRetrait`), `src/lib/retraits.ts` (`verifierDemande`, `phraseDemande`, `libelleDemande`, `deMembre`).
- Types : `src/types/retrait.ts` (`DemanderRetraitRequest`, `RemettreRetraitRequest`, `dateAcceptation`, `motifRefus`, `dateRefus`, `dateRemise` / `methodePaiement` nuls pour une demande), `src/types/me.ts` (`RetraitEnCours`), `src/types/dashboard.ts`, `src/types/notification.ts` ; `src/services/meService.ts`.
- Écrans : `AValiderPage.tsx`, `FicheTontinePage.tsx`, `NotificationsPage.tsx`, `HomePage.tsx`, `HomeDesktop.tsx` ; `src/lib/apiError.ts`.

## Tests ajoutés (27)

- `RetraitMembre.fr35.test.tsx` (10) : partiel et total (corps exacts, récapitulatifs) ; montant > solde ; `RETRAIT_DEJA_EN_COURS` ; demande en cours (DEMANDE, ACCEPTE) ; retirer sans / avec motif ; pas de bouton (INTERDIT, soldé, terminée).
- `DemandesRetrait.fr35.test.tsx` (8) : affichage, statuts lus, aucune demande, filtre de tontine ; Accepter ; Remettre partiel (formulaire FR29, PUT) et total ; Refuser (motif obligatoire) ; `RETRAIT_NOT_PENDING` (message et relecture).
- `EpargneMembre.fr35.test.tsx` (4) : demande en cours avec actions, acceptée, refusée / retirée, retrait remis inchangé.
- `NotificationsPage.fr35.test.tsx` (3), `lib/gestion.fr35.test.ts` (2).

Aucun test existant modifié (dont les `[caractérisation]` d'« À valider » : sans `retraitsEnAttente`, aucune lecture supplémentaire). `npm run build`, `npm run lint` et `npx vitest run` : 67 fichiers, 652 tests verts.

## Écarts avec l'API

- `my-dashboard.retraitsEnAttente` est un nombre par tontine, pas une liste : une lecture `GET …/retraits` par tontine concernée.
- `NotificationResponse` n'a pas de `retraitId` : les liens mènent à la file (gestionnaire) ou à la fiche de l'épargne (membre), pas à la demande elle-même.
- Les réponses de `PUT …/accepter|remettre|refuser` sont typées `CustomResponse` génériques dans `api-docs.json` : le front lit `RetraitEpargneResponse` (montant, `soldeRestant`) quand il est présent, sinon s'appuie sur la demande affichée.
- `RetraitEnCours.statut` liste aussi `REMIS`, `REFUSE`, `ANNULE` : le front n'affiche la demande en cours que pour `DEMANDE` et `ACCEPTE`.
- La file n'a pas la date de début de la tontine (`GestionTontineSummary`) : la date de remise n'y est bornée que par « aujourd'hui » ; le backend refait le contrôle (la fiche du membre, elle, borne aussi par le début).
- Vérification visuelle dans l'application réelle non faite (seulement les tests).

## Points à demander au backend

1. Ajouter `retraitId` à `NotificationResponse` (`RETRAIT_DEMANDE`, `RETRAIT_ACCEPTE`, `RETRAIT_REFUSE`, `RETRAIT_REMIS`) pour ouvrir directement la demande.
2. Typer les réponses de `accepter`, `remettre`, `refuser` en `CustomResponseRetraitEpargneResponse` dans `api-docs.json`.
3. Confirmer que le membre peut retirer une demande **acceptée** (le front le propose pour `DEMANDE` et `ACCEPTE`).
4. Facultatif : un point d'entrée « demandes de retrait de toutes mes tontines gérées » (comme `/me/gestion/demandes`), pour éviter une lecture par tontine.

## Fusion avec FR33 / FR34

Cette branche part de `develop` sans FR33 ni FR34. Ajouts aux mêmes endroits : `src/lib/apiError.ts`, `src/types/notification.ts`, `src/types/me.ts`, `src/types/dashboard.ts` (FR33), `src/services/meService.ts`, `src/pages/NotificationsPage.tsx`, `src/pages/home/HomePage.tsx`, `src/components/home/HomeDesktop.tsx` (FR33), `src/pages/tontine/FicheTontinePage.tsx` (FR34). Conflits attendus, à résoudre en gardant les deux ajouts. À noter : `invaliderRetraits` relit aussi `reprise` et `tontine` (le premier retrait fige la reprise FR34).

## Message de commit proposé

```
feat(retraits): demande de retrait par le membre (FR35, B42 lot 2)

- membre : « Demander un retrait » (partiel ou tout le solde) sur la fiche de
  l'épargne, demande en cours affichée, « Retirer ma demande »
- gestionnaire : file « Demandes de retrait » dans À valider avec Accepter,
  Remettre (formulaire FR29 réutilisé) et Refuser (motif obligatoire) ;
  mêmes actions dans l'historique de la fiche du membre
- RETRAIT_NOT_PENDING : liste relue ; codes RETRAIT_DEJA_EN_COURS et
  RETRAIT_NOT_PENDING dans la table centrale
- notifications RETRAIT_DEMANDE, RETRAIT_ACCEPTE, RETRAIT_REFUSE ; compteurs
  « À valider » avec les demandes de retrait

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```
