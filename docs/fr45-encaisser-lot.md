# FR45 — Saisie groupée dans Encaisser (B49)

Statut : **fait** (2026-12-23), maquette validée avec les trois propositions du § 4.

## 1. Contrat (backend develop, commit `27221f3` ; `api-docs.json` à jour)

`POST /v1/tontines/{tontineId}/cotisations/admin/lot` (créateur de la tontine, SUPER_ADMIN)

```jsonc
// Requête — SaisieGroupeeRequest
{
  "cycleId": "uuid",              // obligatoire
  "echeanceId": "uuid",           // facultatif : échéance en cours par défaut ; retard → celle de l'URL
  "methodePaiement": "CASH",      // moyen du lot, parmi les moyens acceptés
  "datePaiement": null,           // facultatif : maintenant
  "lignes": [                     // 1 à 100
    { "membreId": "uuid", "montant": 2000, "methodePaiement": null, "referenceTransaction": null, "note": null }
  ]
}
// Réponse — toujours 200 si le lot est accepté
{
  "total": 5, "enregistrees": 4, "echecs": 1, "montantTotal": 8000,
  "resultats": [
    { "ligne": 1, "membreId": "…", "succes": true,  "cotisationId": "…", "statut": "VALIDE", "montant": 2000 },
    { "ligne": 5, "membreId": "…", "succes": false, "code": "MEMBRE_INACTIF", "message": "…" }
  ]
}
```

- Chaque ligne est enregistrée comme `POST /cotisations/admin` (cotisation VALIDE, membre prévenu, remise
  TOUS_PAYES…), **dans sa propre transaction** : une ligne refusée n'annule pas les autres.
- Erreurs du lot entier : 400 `VALIDATION_ERROR` (lot vide, > 100 lignes, montant ≤ 0), 403, 404.
- Codes d'échec par ligne : `COTISATION_ALREADY_EXISTS` (doublon), `MEMBRE_INACTIF`, `ECHEANCE_NON_OUVERTE`,
  `TOUR_NON_COMMENCE`, `METHODE_NON_ACCEPTEE`, `AMOUNT_BELOW_MINIMUM`, `NOT_FOUND`, `VALIDATION_ERROR`,
  `INTERNAL_ERROR`.

## 2. Diagnostic de l'écran actuel

- `EncaisserPage.tsx` (mobile) : « De qui ? » (`DeQuiContenu`) → « Combien ? » (`MontantForm`) → retour à la
  liste (FR24). Desktop : `EncaisserDesktop.tsx`, liste à gauche et formulaire à droite (liste à part).
- **Déjà réutilisable** : `montantPrerempli` (montant fixe, ou minimum en montant libre),
  `avecEncaissementsRecents` (membres encaissés pendant la séance affichés « Déjà payé » sans attendre le
  récapitulatif), `useMethodeEncaissement` (moyens acceptés + dernier moyen utilisé), `AmountPad`, minimum
  vérifié avant l'envoi, invalidations de `useAdminRecordCotisation`.
- **À adapter** : `erreurTontine` lit une erreur Axios. Pour les lignes du lot (code + message), il faut une
  variante qui part du code (`MEMBRE_INACTIF`, `ECHEANCE_NON_OUVERTE`… gardent leurs textes actuels).
- **Manque** : type, service et hook du lot (`retry: 0`) ; mode de sélection dans « De qui ? ».
- **Gestes pour 20 membres au montant prérempli** : FR24 = 2 gestes par membre, soit 40. FR45 = « Plusieurs »
  (1) + 20 cases (20) + Enregistrer (1) + Confirmer (1) = **23**, en un seul envoi (moins de réseau sur 3G).
- **Tests** : `EncaisserPage.fr23/fr24/fr25/fr29` ne sont pas des tests [caractérisation] ; la saisie en série
  reste telle quelle, ils ne devraient pas bouger.

## 3. Maquette (mobile 360 × 640)

### 3.1 « De qui ? » — la saisie en série reste le geste par défaut

```
┌──────────────────────────────────────┐
│ ←  Encaisser · Famille               │
│ ┌──────────────────────────────────┐ │
│ │ 🔍 De qui ? Nom ou numéro        │ │
│ └──────────────────────────────────┘ │
│ Jour du 23/12          3 / 20 payés  │
│ Pas encore payé (17)  [Plusieurs ☑] │  ← nouveau bouton, 44 px
│ ┌──────────────────────────────────┐ │
│ │ (AN) Awa Ndiaye                › │ │  ← toucher = « Combien ? » (FR24)
│ │ (BS) Binta Sow                 › │ │
│ │ …                                │ │
```

### 3.2 Mode « Plusieurs » — cocher, montant prérempli et modifiable

```
┌──────────────────────────────────────┐
│ ✕  5 sélectionnés                    │  ← ✕ = quitter le mode, sélection oubliée
│ ┌──────────────────────────────────┐ │
│ │ 🔍 Nom ou numéro                 │ │
│ └──────────────────────────────────┘ │
│ Jour du 23/12   [Tout cocher (17)]   │
│ ┌──────────────────────────────────┐ │
│ │ ☑ (AN) Awa Ndiaye     [2.000F ✎] │ │  ← case 48 px ; toucher la ligne = cocher
│ │ ☑ (BS) Binta Sow      [5.000F ✎] │ │  ← montant modifié (feuille + AmountPad)
│ │ ☐ (CF) Coumba Fall               │ │
│ │ …                                │ │
│ └──────────────────────────────────┘ │
│▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓│
│ [ Enregistrer 5 paiements · 13.000F ]│  ← barre fixe en bas
└──────────────────────────────────────┘
```

- Les « Déjà payé » ne sont pas cochables (inchangés, en bas).
- Toucher le montant ouvre une feuille « Montant · Awa Ndiaye » avec `AmountPad` et le minimum
  (montant libre) ; « Valider ». Le montant est vérifié avant l'envoi, comme aujourd'hui.
- Libellés reliés : chaque case a pour nom « Awa Ndiaye, 2.000F » ; le bouton du montant
  « Modifier le montant d'Awa Ndiaye ».

### 3.3 Confirmation (feuille du bas)

```
│ ┌──────────────────────────────────┐ │
│ │ Enregistrer 5 paiements          │ │
│ │ Jour du 23/12 · total 13.000F    │ │
│ │ Reçu par : [Espèces][Wave][OM]   │ │  ← moyens acceptés, dernier utilisé coché
│ │ Les paiements seront validés et  │ │
│ │ les 5 membres prévenus.          │ │
│ │ [        Confirmer          ]    │ │
│ │ [         Annuler           ]    │ │
│ └──────────────────────────────────┘ │
```

Un seul moyen pour le lot (le champ `methodePaiement` du lot). Référence et note : pas en saisie groupée
(on garde le formulaire d'un seul membre pour ces cas).

### 3.4 Résultat — réussis en « Déjà payé », échecs à corriger

```
┌──────────────────────────────────────┐
│ ✕  1 à corriger                      │
│ ┌──────────────────────────────────┐ │
│ │ ✓ 4 paiements enregistrés ·      │ │  ← role="status"
│ │   11.000F                        │ │
│ │ ⚠ 1 n'a pas pu être enregistré   │ │
│ └──────────────────────────────────┘ │
│ ┌──────────────────────────────────┐ │
│ │ ☑ (CF) Coumba Fall    [2.000F ✎] │ │
│ │   La participation de ce membre  │ │  ← message relié à la case (aria-describedby)
│ │   est suspendue… [Réactiver]     │ │
│ └──────────────────────────────────┘ │
│ Déjà payé (7)                        │
│ │ (AN) Awa Ndiaye   2.000F  Payé ✓ │ │  ← lien vers le reçu, comme FR24
│▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓│
│ [  Renvoyer 1 paiement · 2.000F    ] │
└──────────────────────────────────────┘
```

- Réussis : décochés, en « Déjà payé » avec leur reçu (même mécanisme que FR24), récapitulatif relu.
- Échecs : restent cochés avec leur message ; on peut changer le montant, décocher, puis
  « Renvoyer N paiements » : **seules les lignes en échec cochées** partent.
- Doublon (`COTISATION_ALREADY_EXISTS`) : décoché d'office, message « Déjà enregistré pour cette période »,
  passe en « Déjà payé » quand le récapitulatif est relu (renvoyer ne servirait à rien).
- Aucun nouvel essai automatique (`retry: 0`). Erreur du lot entier (réseau, 400, 403) : message au-dessus de
  la barre, sélection gardée, rien n'est marqué payé. Hors ligne : bouton « Connexion requise ».

## 4. Décisions (2026-12-23)

1. **Desktop** : même mode « Plusieurs » ; cases dans la liste de gauche (Entrée coche la ligne active),
   total, moyen, envoi et résultat dans le panneau de droite, sans feuille de confirmation.
2. **Plus de 100 membres** : envois de 100 l'un après l'autre, résultats réunis ; si un envoi suivant échoue,
   ses lignes et les suivantes sont en échec, les précédentes restent enregistrées.
3. **Référence et note** : pas en saisie groupée (formulaire d'un seul membre pour ces cas).

## 5. Fichiers

`src/types/cotisation.ts` (types du lot), `src/services/cotisationService.ts` + `src/hooks/useCotisations.ts`
(`useSaisieGroupee`, `retry: 0`, mêmes invalidations), `src/lib/periodes.ts` (texte d'erreur à partir d'un code),
`src/lib/apiError.ts` (`texteCode`), `src/lib/encaissement.ts` (découpage par 100), `src/pages/gestion/EncaisserPage.tsx`
(mode « Plusieurs »), `src/pages/gestion/EncaisserDesktop.tsx` (mode « Plusieurs »),
`src/hooks/useLot.ts` (état de la sélection), `src/components/encaisser/SaisieGroupee.tsx` (ligne cochable,
feuille du montant, confirmation, bilan). Tests : `EncaisserPage.fr45.test.tsx` (mobile et desktop, 6),
`useCotisations.fr45.test.tsx` (envois par 100, 3).
