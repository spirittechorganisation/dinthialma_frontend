# FR07 — Caisse de la tontine (B29 lot 1)

Statut : **fait** (2026-12-23). Il reste à vérifier l'affichage en 360 × 640 dans le navigateur.

## 1. Contrat (backend develop, `api-docs.json`)

| Appel | Usage |
|---|---|
| `GET /v1/tontines/{id}/caisse` | `{ commune: { solde, totalEntrees, totalSorties }, repriseEnCours, visibilite }` |
| `GET /v1/tontines/{id}/caisse/mouvements` | `type` (répétable), `du` / `au` (AAAA-MM-JJ, inclus), `page`, `size` ; les plus récents d'abord |
| `GET /v1/tontines/{id}/caisse/mouvements/export?format=csv` | mêmes filtres, téléchargement avec le jeton |
| `PATCH /v1/tontines/{id}/reglages` `{ visibiliteCaisse }` | `MEMBRES` ou `GESTIONNAIRE` ; hors brouillon, seulement `GESTIONNAIRE → MEMBRES` |
| `POST /v1/tontines/{id}/caisse/ajustements` | super-admin : **aucun écran** (hors périmètre) |

- `visibiliteCaisse` figure dans `TontineResponse`, `CreateTontineRequest` (défaut `MEMBRES`) et `ModifierReglagesRequest`.
- Erreurs : `403 CAISSE_NON_VISIBLE` et `VISIBILITE_CAISSE_NON_MODIFIABLE`.
- Notification : `CAISSE_OUVERTE`.
- Le front n'ajoute aucun calcul : le solde, les totaux et les montants sont affichés tels que le backend les renvoie.

## 2. Écrans

- **Fiche** : rubrique « Caisse » (solde) qui mène à `/tontine/:id/caisse`. Elle n'apparaît pas pour un brouillon, ni en lecture seule, ni sur un 403 (aucun message dans ce cas).
- **Page Caisse** (`CaissePage`) :
  - en haut, le solde avec les entrées et les sorties ;
  - pendant la reprise, la mention « Soldes de départ pas encore figés » ;
  - pour le gestionnaire seul à voir la caisse, un lien « L'ouvrir aux membres » ;
  - les filtres « Type » et « Période » (tout, ce mois-ci, le mois dernier, 30 derniers jours, dates choisies) ;
  - la liste paginée des mouvements, avec un libellé lisible par type ; une écriture inverse s'affiche « Correction · … » ;
  - le bouton « Exporter (CSV) », qui reprend les filtres en cours ;
  - sur un 403, retour à la fiche.
- **Assistant de création** : un écran « Qui voit la caisse ? » après « Comment reçoivent-ils l'argent ? ».
  - Choix : « Tous les membres » (par défaut, non envoyé) ou « Seulement moi » (`visibiliteCaisse: GESTIONNAIRE`).
  - Une ligne le rappelle au récapitulatif.
  - Nombre d'écrans : rotative 10 (13 avec « Personnaliser »), épargne 9.
- **Réglages** : section « Caisse », visible du gestionnaire quand le backend renvoie `visibiliteCaisse`.
  - En brouillon : choix libre entre les deux options.
  - Ensuite, si la caisse est réservée au gestionnaire : bouton « Ouvrir la caisse aux membres », puis une confirmation qui précise que le choix est définitif.
  - Une fois la caisse ouverte : un texte seul, sans retour possible.
- **Notifications** : `CAISSE_OUVERTE` est rangée dans « Paiements » et mène à la page Caisse.

## 3. Tests

- Nouveaux fichiers :
  - `CaissePage.fr07` ;
  - `FicheTontinePage.fr07` ;
  - `ReglagesTontinePage.fr07` ;
  - `CreerTontinePage.fr07` ;
  - `NotificationsPage.fr07`.
- Par défaut, le handler MSW de `GET /caisse` répond 403, ce qui masque la rubrique dans les autres tests.
- Les tests de création ont un écran de plus avant le récapitulatif :
  - dans `CreerTontinePage.test.tsx` [caractérisation], seuls les compteurs d'écrans changent (accord du 23/12/2026) ; aucune assertion sur le corps envoyé n'est modifiée ;
  - le pilote `passerMoyens` passe aussi l'écran de la caisse.
