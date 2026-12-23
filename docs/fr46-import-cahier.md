# FR46 — Import du cahier dans « Reprise du cahier » (B41 lot 3)

Statut : **fait** (2026-12-23). L'affichage en 360 × 640 reste à vérifier dans le navigateur.

## 1. Contrat (backend develop, `api-docs.json`)

| Appel | Usage |
|---|---|
| `POST /v1/tontines/{id}/reprise/import` (multipart, champ `fichier`) | `?simulation=true` : rapport sans rien écrire ; sinon import, en tout ou rien |
| `DELETE /v1/tontines/{id}/reprise/import` | retire les versements importés tant que la reprise n'est pas figée |
| `GET /v1/tontines/{id}/reprise` | `mode` (`SOLDES` ou `IMPORT`), `nombreLignes` ; par solde : `nombreLignes`, `premiereDate`, `derniereDate` |

- **Rapport** `RepriseImportResponse` : `nombreLignes`, `lignesAcceptees`, `lignesRejetees`, `total`, `nombreMembres`, `premiereDate`, `derniereDate`, `lignes[]` (`numero`, `telephone`, `acceptee`, `motif`, `message`).
- **Schéma `Ligne` dans Swagger** : il est écrasé par celui de la distribution (collision de noms). Le type du front suit le DTO du backend, `RepriseImportResponse.Ligne`.
- **Erreurs** :
  - `REPRISE_IMPORT_REJETE` (400, le rapport dans `data`) ;
  - `REPRISE_FICHIER_INVALIDE` ;
  - `FICHIER_TROP_VOLUMINEUX` (413) ;
  - `REPRISE_DEJA_SAISIE` (409, `data.mode`).
- **Avec une simulation**, une ligne rejetée renvoie quand même un 200 : le rapport indique `lignesRejetees > 0`.

## 2. Écran

- **Avant la première saisie** : l'avertissement de FR34 sur le double comptage, puis deux choix, « Saisir les soldes » ou « Importer le cahier (CSV) ». Le bouton « J'ai compris, saisir le cahier » s'appelle désormais « Saisir les soldes ».
- **Import** :
  1. « Télécharger le modèle » donne le fichier `modele-cahier.csv`. Il commence par l'en-tête `telephone;date;montant;note` et contient des numéros fictifs.
  2. Le fichier choisi est d'abord vérifié par une simulation.
  3. Le rapport s'affiche :
     - si tout va bien : « N versements prêts à importer », le total, les membres et les dates (le début du cahier devient le premier versement) ;
     - sinon : la liste des lignes à corriger, avec le message du backend, et aucun bouton « Importer ».
  4. « Importer N versements » lance l'import. Si le backend le refuse (`REPRISE_IMPORT_REJETE`), le rapport reçu s'affiche.
  5. « Changer de méthode » ramène au choix.
- **Après l'import, tant que la reprise est ouverte** :
  - les soldes par membre (« 26 versements · du 01/09 au 18/12 ») ;
  - « Figer la reprise » ;
  - « Annuler l'import », avec une confirmation (« Garder » ou « Retirer ») qui envoie le `DELETE` et ramène au choix.
- **Saisie des soldes** :
  - tant qu'aucun solde n'est enregistré, le lien « Importer le cahier (CSV) à la place » reste proposé ;
  - un 409 `REPRISE_DEJA_SAISIE` affiche un message selon `data.mode`, puis la reprise est relue.
- **Reprise figée** : lecture seule. En mode import, le nombre de versements est indiqué, au total et pour chaque membre.

## 3. Tests

- **`RepriseCahierPage.fr46`** couvre :
  - le choix, le modèle, la simulation puis l'import ;
  - les lignes rejetées et `REPRISE_IMPORT_REJETE` ;
  - les codes 413 et 409 (dans les deux sens) ;
  - l'annulation de l'import et le gel.
- **`repriseService.fr46`** vérifie le corps envoyé : le `FormData` avec le fichier, `simulation=true` et l'en-tête multipart. jsdom perd le nom et le contenu du fichier en route vers MSW, d'où ce test séparé.
- **`RepriseCahierPage.fr34`** : seul le nom du bouton d'entrée change. Ce ne sont pas des tests de caractérisation.
