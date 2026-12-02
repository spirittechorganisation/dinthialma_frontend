# FR37 — Ouverture des périodes d'une épargne (suite de FR33)

Branche : `feature/fr37-ouverture-epargne` (depuis `develop` à jour : FR33 à FR36 inclus).
Origine : essai de création d'une épargne le 02/12/2026. Le choix FR33 « Chaque tour s’ouvre à sa date… » / « Le tour suivant s’ouvre quand le précédent est remis » n'a pas de sens pour une épargne : rien n'est remis période par période, chacun récupère son dû à la répartition finale, à la date convenue. Décisions validées le 02/12/2026.
Références : `BESOINS_BACKEND.md` du backend, B33 « lot 3 » (événementielle `A_LA_DATE` : l'app ouvre la période suivante et clôture la précédente, sans argent ni notification ; répartition finale toujours manuelle). Aucune tâche backend.

## Ce qui est fait

| Besoin | Réalisation |
|---|---|
| Création d'une épargne | Plus de choix d'ouverture : le bloc « Plus d'options » de l'étape 2 disparaît (seule reste la question FR36 sur les retraits). Le défaut du backend (ouverture automatique) s'applique. |
| Jamais d'`ouvertureTours` pour une épargne | Le corps de `POST /v1/tontines` n'en contient jamais pour une événementielle, **y compris** si le gestionnaire avait choisi « à la remise » en rotative avant de changer de type (« Autre chose » → Type) : cette fuite existait dans FR33, elle est corrigée et testée. `remiseAutomatique` reste réservé aux rotatives. |
| Réglages, épargne automatique | Section « Ouverture des périodes » : « Chaque période s’ouvre toute seule à sa date ; la répartition finale reste manuelle. » Rien à régler, aucun envoi. |
| Réglages, épargne manuelle (ancienne) | Valeur `A_LA_REMISE` (épargnes créées avant B33 lot 3) ou absente : « Vous clôturez chaque période vous-même pour ouvrir la suivante. » + bouton « Ouvrir les périodes automatiquement ». |
| Confirmation obligatoire | « Ouvrir les périodes automatiquement ? » avec le texte imposé : « Les périodes passées encore ouvertes seront clôturées, et chaque nouvelle période s’ouvrira toute seule à sa date. Aucun argent n’est déplacé. La répartition finale reste manuelle. Ce choix est définitif. » ; « Confirmer » → `PATCH /reglages { ouvertureTours: 'A_LA_DATE' }`, toast « Les périodes s’ouvrent maintenant toutes seules », la section passe en information. « Annuler » : rien n'est envoyé. Échec : texte de la table des codes, le bouton reste. |
| Pas de retour au mode manuel | Aucun moyen dans l'écran de renvoyer `A_LA_REMISE` pour une épargne. |
| Rotative | Inchangée : choix d'ouverture et remise automatique (FR33), section « Ouverture et remise des tours ». |

## Revue des libellés FR33 visibles sur une épargne (vocabulaire FR25)

| Surface FR33 | Avant | Après |
|---|---|---|
| Création, « Plus d'options › Ouverture des périodes » | « Chaque tour s’ouvre à sa date, même si le précédent n’est pas remis » / « Le tour suivant s’ouvre quand le précédent est remis » | Retiré |
| Réglages, « Ouverture des périodes » | Mêmes libellés + toast « Ouverture des tours enregistrée » | « Chaque période s’ouvre toute seule… » ou bouton « Ouvrir les périodes automatiquement » ; toast « Les périodes s’ouvrent maintenant toutes seules » |
| Accueil, « Tours à remettre » (« Tour N · … », « Remettre ») | Une épargne y serait listée si `toursARemettre` en contenait | Réservé aux rotatives (le backend n'en met pas pour une épargne : un seul sous-cycle ouvert à la fois ; filtre de sécurité côté front) |
| Aperçu de remise `?remise=1` | Déjà jamais ouvert pour une épargne (test FR33) | Inchangé |
| Notification `REMISE_AUTO_IMPOSSIBLE` | Rotative seulement (remise automatique refusée en épargne, `REMISE_AUTOMATIQUE_NON_DISPONIBLE`) | Inchangé |
| Composant `ChoixOuvertureTours` | Paramètre `isEvent` + précision épargne | Réservé aux rotatives (paramètre et précision retirés) |

Hors FR33, déjà vus et laissés tels quels (pas dans le périmètre demandé) : la carte « Fin du tour N » du tableau de bord grand écran et le titre « Tours » de l'accueil ne distinguent pas encore l'épargne. À traiter dans une prochaine passe FR25 si vous le souhaitez.

## Fichiers touchés

- `src/pages/tontine/CreerTontinePage.tsx` (bloc retiré, envoi d'`ouvertureTours` limité aux rotatives).
- `src/pages/tontine/ReglagesTontinePage.tsx` (nouvelle `SectionOuvertureEpargne` ; `SectionTours` réservée aux rotatives).
- `src/components/tontine/ReglagesTours.tsx`, `src/lib/tontineLabels.ts` (textes épargne `OUVERTURE_EPARGNE_AUTO`, `OUVERTURE_EPARGNE_MANUELLE`, `CONFIRMATION_OUVERTURE_EPARGNE` ; `PRECISION_OUVERTURE_EPARGNE` retiré).
- `src/components/gestion/ToursARemettre.tsx` (rotatives seulement).

## Tests

Ajoutés (12) :
- `ReglagesTontinePage.fr37.test.tsx` (8) : épargne automatique (information, aucun choix, aucun « tour » ni « remis », aucun envoi) ; épargne manuelle (texte, bouton) ; **confirmation** (texte imposé exact, rien avant « Confirmer », puis `PATCH { ouvertureTours: 'A_LA_DATE' }`, toast, section en information) ; « Annuler » ; valeur absente = manuelle ; échec ; épargne terminée ; rotative inchangée.
- `CreerTontinePage.fr37.test.tsx` (2) : aucun choix ni « Plus d'options », `ouvertureTours` absent ; choix fait en rotative puis passage en épargne : toujours absent.
- `ToursARemettre.fr37.test.tsx` (2) : épargne exclue, seule la rotative listée.

Tests FR33 retirés car ils décrivaient le choix en épargne (ce ne sont pas des tests `[caractérisation]`), remplacés par les tests FR37 ci-dessus, avec un renvoi dans l'en-tête des fichiers :
- `CreerTontinePage.fr33.test.tsx` : « ouverture proposée avec la précision sur la répartition… », « A_LA_REMISE choisi : envoyé… » (et l'aide `optionsEpargne`).
- `ReglagesTontinePage.fr33.test.tsx` : « épargne en A_LA_DATE : précise… », « épargne : pas d’interrupteur de remise automatique » (import `TontineType` devenu inutile retiré).

Aucun test `[caractérisation]` modifié. `npx tsc --noEmit`, `npm run build`, `npm run lint` et `npx vitest run` : 84 fichiers, 720 tests verts.

## Écarts avec l'API

- Aucun : `ModifierReglagesRequest.ouvertureTours` reste utilisé tel quel (seule la valeur `A_LA_DATE` est envoyée pour une épargne, et seulement depuis les Réglages).
- Vérification visuelle dans l'application réelle non faite (seulement les tests).

## Points à demander au backend

1. Confirmer qu'une événementielle sans `ouvertureTours` à la création est bien créée en `A_LA_DATE` (défaut annoncé dans B33 lot 3), puisque le front ne l'envoie plus jamais.
2. Facultatif, pour verrouiller la décision côté serveur : refuser `ouvertureTours: 'A_LA_REMISE'` pour une événementielle (création et `PATCH /reglages`), le front ne le proposant plus.

## Message de commit proposé

```
feat(epargne): ouverture des périodes sans choix « tour / remise » (FR37)

- création d'une épargne : plus de choix d'ouverture, ouvertureTours jamais
  envoyé (y compris après un choix fait en rotative)
- réglages d'une épargne : information « chaque période s'ouvre toute seule »,
  ou bouton « Ouvrir les périodes automatiquement » pour les épargnes
  anciennes, avec confirmation obligatoire et sans retour possible
- libellés FR33 alignés sur le vocabulaire FR25 ; « Tours à remettre »
  réservé aux rotatives
- tests FR33 du choix en épargne remplacés par les tests FR37

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```
