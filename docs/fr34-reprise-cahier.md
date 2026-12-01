# FR34 — Reprise du cahier (B41 lots 1-2)

Branche : `feature/fr34-reprise-cahier` (depuis `develop`, sans FR33 : voir « Fusion » plus bas).
Références : `BESOINS_BACKEND.md` du backend, B41 « Lot 1 » et « Lot 2 » ; `api-docs.json` régénéré (`RepriseRequest`, `RepriseResponse`, `Solde`, `SoldeDepart`, `CotisationResponse.origine`, `TontineResponse.dateDebutReelle` / `repriseFigee`, `TontineCotisant.soldeReprise`, paramètre `type=REPRISE` de `/me/activite`).

## Ce qui est fait

| Besoin | Réalisation |
|---|---|
| Écran « Reprise du cahier » | Nouvelle route `/tontine/:id/reprise` (`RepriseCahierPage`) : gestionnaire d'une épargne, dès le BROUILLON. Date « Début du cahier », puis une ligne par membre : solde de départ (chiffres seulement, francs entiers) et note facultative ; total « Total : 44.000F · 1 membre ». |
| `GET` / `PUT /reprise` | Soldes déjà saisis préremplis ; « Enregistrer » envoie `{ dateDebutReelle, soldes }` en entier (le PUT remplace l'ensemble) ; un membre sans solde (vide ou 0) n'est pas envoyé, donc perd son solde de départ. Bouton inactif sans modification. |
| Statut AUCUNE / OUVERTE / FIGEE | AUCUNE : écran d'accueil avec l'avertissement, puis « J’ai compris, saisir le cahier ». OUVERTE : formulaire, « Elle sera figée automatiquement au premier retrait ou à la répartition finale. ». FIGEE (ou `repriseFigee`) : lecture seule « Reprise figée le JJ/MM/AAAA : les soldes ne sont plus modifiables. », soldes, notes et total. |
| « Figer la reprise » | Confirmation « Figer la reprise ? » avec le texte imposé « Chaque membre recevra son solde de départ par WhatsApp. Les soldes ne seront plus modifiables. » ; `POST …/reprise/figer` ; l'écran passe en lecture seule. Inactif tant que rien n'est enregistré, ou s'il reste des modifications (« Enregistrez d’abord vos modifications. »). |
| Gel automatique | Relu au chargement (statut FIGEE) ; si le gel survient pendant la saisie, `REPRISE_FIGEE` affiche le message et relit la reprise (lecture seule). |
| Avertissement obligatoire | Texte imposé affiché avant la première saisie. Si l'épargne a des paiements dont la note commence par « Report du cahier » (hors soldes de départ et paiements refusés), il est affiché **en évidence** (alerte rouge, « Des paiements notés « Report du cahier » existent déjà dans cette épargne. »), avant et pendant la saisie. |
| Accès | Lien « Reprise du cahier » dans les Réglages (gestionnaire, épargne, non terminée ou déjà reprise) : « Votre épargne a commencé sur un cahier ? Reportez le solde de chacun. », ou « Commencée sur cahier le 01/11/2026 · figée ». Rotative : aucun lien, et l'écran affiche « La reprise du cahier n’existe que pour une épargne. » sans appeler l'API. Membre : « Seul le gestionnaire peut reprendre le cahier. ». |
| Codes d'erreur | Table centrale : `REPRISE_NON_AUTORISEE`, `REPRISE_FIGEE`, `REPRISE_DATE_INVALIDE`, `TOUR_DE_REPRISE`. Contrôle avant l'envoi : date obligatoire et antérieure au début de l'épargne (« Le début du cahier doit précéder le début de l’épargne (22/11). »). |
| `dateDebutReelle` | Fiche de l'épargne : « Commencée sur cahier le 01/11/2026 » (gestionnaire et membre). |
| `cotisation.origine` | Reçu : origine « Reprise du cahier » (REPRISE), « Déclaré par le membre » (DECLARATION) ; sans `origine` (anciennes réponses), règle d'avant inchangée. Fiche, tableau des paiements : colonne « Saisi par » = « Reprise du cahier ». |
| Tour de reprise n° 0 | Nommé « Reprise du cahier » partout (`nomPeriode`) au lieu de « Période 0 » ; retiré de la liste des tours / périodes. Il n'est jamais proposé au paiement (Payer suit `/me/summary`, qui l'exclut ; Encaisser depuis un tour n'est offert qu'aux rotatives). |
| Activité `REPRISE` | « Solde de départ (cahier) · Tabaski », pastille « Cahier », sans « + ». |
| `soldeReprise` (`/me/summary`) | Repris par `meService` (avec `dateDebutReelle`) ; fiche, vue du membre : « dont 44.000F du cahier ». |
| Notification `SOLDE_DEPART` | Nouveau type ; ouvre la fiche de l'épargne. |

## Fichiers touchés

- Nouveaux : `src/pages/tontine/RepriseCahierPage.tsx`, `src/types/reprise.ts`, `src/services/repriseService.ts`, `src/hooks/useReprise.ts` (reprise, enregistrement, gel, détection « Report du cahier »), `src/lib/reprise.ts` (textes imposés, contrôle de date, saisie en chiffres).
- Types : `src/types/cotisation.ts` (`OrigineCotisation`, `Ponctualite` + `REPRISE`), `src/types/tontine.ts`, `src/types/me.ts`, `src/types/notification.ts`.
- `src/lib/apiError.ts` (4 codes), `src/lib/periodes.ts` (`jourMoisAnnee`, `estTourDeReprise`, `nomPeriode`), `src/services/meService.ts`, `src/router/index.tsx`.
- Écrans : `ReglagesTontinePage.tsx`, `FicheTontinePage.tsx`, `RecuPage.tsx`, `ToursPage.tsx`, `ActivityFeed.tsx`.

## Tests ajoutés (28)

- `RepriseCahierPage.fr34.test.tsx` (16) : avertissement avant la saisie ; enregistrement (corps exact, francs entiers, membres sans solde absents) ; date absente ou pas antérieure (rien n'est envoyé) ; `REPRISE_DATE_INVALIDE` ; alerte « Report du cahier » présente / absente ; préremplissage et retrait d'un solde ; « Figer » bloqué par des modifications ; gel avec confirmation, puis lecture seule ; annulation ; `REPRISE_FIGEE` avec relecture ; lecture seule (figée, terminée) ; rotative ; membre.
- `ReglagesTontinePage.fr34.test.tsx` (4), `FicheTontinePage.fr34.test.tsx` (3), `RecuPage.fr34.test.tsx` (2), `ToursPage.fr34.test.tsx` (1), `ActivityFeed.fr34.test.tsx` (1), `NotificationsPage.fr34.test.tsx` (1).

Aucun test existant modifié (dont les `[caractérisation]`). `npm run build`, `npm run lint` et `npx vitest run` : 69 fichiers, 653 tests verts.

## Écarts avec l'API

- `ActiviteResponse.type` (schéma de réponse) ne liste pas `REPRISE` (ni `DISTRIBUTION_RECUE`), alors que le paramètre de filtre `type` les liste. Le front suit le paramètre et `BESOINS_BACKEND.md`.
- `CycleRecapCotisationResponse.ponctualite` ne contient pas `REPRISE` (la ponctualité n'est affichée nulle part côté front : sans effet).
- Détection « Report du cahier » : `q` ne cherche pas dans la note ; le front lit les paiements par pages de 200 (au plus 10 pages) et s'arrête au premier trouvé.
- Un solde à 0 n'est pas envoyé (même effet qu'un membre absent) : à confirmer si le backend préfère recevoir `montant: 0`.
- Vérification visuelle dans l'application réelle non faite (seulement les tests).

## Points à demander au backend

1. Corriger l'enum `ActiviteResponse.type` dans `api-docs.json` (`REPRISE`, `DISTRIBUTION_RECUE`).
2. Proposer un filtre ou un compteur des paiements dont la note commence par « Report du cahier » (ex. `GET …/reprise` → `paiementsReportCahier`), pour éviter de lire toutes les pages.
3. Confirmer que `GET /cycles` renvoie le tour n° 0 (le front le masque dans la liste) et qu'il n'apparaît pas dans `/me/summary` (`toursTotal`, `cycleEnCours`).
4. Confirmer qu'un membre SORTI peut recevoir un solde de départ (le front le propose, avec la mention « Sorti »).

## Fusion avec FR33

FR33 n'étant pas encore dans `develop`, cette branche part de `develop` sans lui. Les deux branches ajoutent des lignes aux mêmes endroits : `src/lib/apiError.ts`, `src/types/notification.ts`, `src/types/tontine.ts`, `src/types/me.ts`, `src/services/meService.ts`, `src/pages/tontine/ReglagesTontinePage.tsx`. Conflits attendus, à résoudre en gardant les deux ajouts. `api-docs.json` régénéré arrive avec le commit FR33.

## Message de commit proposé

```
feat(reprise): reprise d'une épargne commencée sur un cahier (FR34, B41 lots 1-2)

- écran « Reprise du cahier » : date du cahier, solde de départ par membre
  (PUT de l'ensemble), « Figer la reprise » avec confirmation, lecture seule
  une fois figée (à la demande, au premier retrait, à la répartition finale)
- avertissement obligatoire avant la première saisie, en évidence si des
  paiements « Report du cahier » existent
- affichage : « Commencée sur cahier le … », origine « Reprise du cahier »,
  activité REPRISE, soldeReprise côté membre ; tour n° 0 masqué des tours
- codes REPRISE_NON_AUTORISEE, REPRISE_FIGEE, REPRISE_DATE_INVALIDE,
  TOUR_DE_REPRISE ; notification SOLDE_DEPART

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```
