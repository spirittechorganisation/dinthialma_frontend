# FR39 — Moyens de paiement et de réception

Branche : `FR39-Moyens-de-paiement-et-de-réception` (front), suite des besoins backend B57 et B58.
Aucune capture, à la demande du porteur du projet : les écrans sont décrits ci-dessous.

## Objectif

Le gestionnaire choisit comment les membres paient (Espèces, Wave, Orange Money) et comment ils reçoivent
l'argent. Les montants (somme à envoyer, frais, somme versée) viennent tous du backend :

- `/me/summary` donne `montantAEnvoyer` pour une cotisation ;
- les aperçus donnent `moyensRemise` (remise du jackpot, solde) ;
- `GET /v1/public/frais-paiement/simulation` couvre tout autre montant (montant libre, retrait partiel, B58).

**Le front ne contient aucun taux.**

Une tontine d'avant B57 (réponse sans moyens) garde exactement son comportement : espèces seules à la
cotisation, rien de nouveau à l'écran.

## Le parcours livré

### Création (« Créer une tontine ») et « Modifier le brouillon »

Deux écrans s'ajoutent après la commission, un par question, sans défilement à 360 × 640.

1. **« Comment les membres paient ? »**
   - Trois grandes cartes à cocher, toutes cochées par défaut ; il en faut au moins une (« Choisissez au moins un moyen. »).
   - Sous chaque carte :
     - Espèces : « Remise en main propre » ;
     - Wave : « Les frais d'envoi sont à la charge du membre » ;
     - Orange Money : « Le membre envoie 5.040F pour une cotisation de 5.000F », chiffre donné par la simulation du backend.
   - Wave et Orange Money cochés : le numéro de réception (téléphone du compte par défaut) avec « Modifier » (8 à 15 chiffres).
2. **« Comment reçoivent-ils l'argent ? »** (jackpot ; retraits et répartition finale pour une épargne)
   - Mêmes cartes, avec un exemple chiffré sous chacune :
     - Espèces : « 50.000F remis en main propre » ;
     - Wave : « 500F retenus : 49.500F versés sur 50.000F » ;
     - Orange Money : « 50.000F versés ; retrait de 400F à la charge du membre ».

Les autres éléments du parcours :

- Récapitulatif : section « Moyens de paiement », avec une tuile par moyen pour payer et pour recevoir.
  Panneau latéral (desktop) : lignes Paiement et Réception.
- Écrans de l'assistant : rotative 9 (12 avec « Personnaliser »), épargne 8.
- Corps envoyé : le front n'envoie que ce qui diffère des défauts du backend (les trois moyens, numéros =
  téléphone du compte). Avec les choix par défaut, le corps est identique à celui d'avant : les 8 scénarios
  du test de corps FR38 restent verts, `corpsAvantFR38.json` est inchangé.
- « Modifier le brouillon » : mêmes écrans en tuiles ; seuls les champs changés sont envoyés.

### Réglages d'une tontine

- Section « Moyens de paiement » : « Pour payer », « Pour recevoir », numéros Wave et Orange Money du gestionnaire.
- Tontine démarrée : moyens en lecture seule (« Fixés au démarrage de la tontine. »).
- Numéros modifiables (crayon « Modifier le numéro Wave ») :
  - fenêtre avec « Les membres actifs seront prévenus. » ;
  - envoi par `PATCH …/reglages` ;
  - toast « Numéro enregistré. Les membres actifs sont prévenus. ».
- Brouillon : « Modifiables avec « Modifier » jusqu'au démarrage. ».

### Payer ma cotisation

- Seuls les moyens acceptés sont sélectionnables. Les autres moyens ouverts sont grisés « Non accepté » ;
  PI-SPI reste « Bientôt ».
- Présélection : le dernier moyen utilisé s'il est accepté, sinon Espèces si acceptées, sinon le premier accepté.
- Wave ou Orange Money : encadré « Envoyer au gestionnaire » :
  - « Envoyez 5.040F par Orange Money au 78 000 00 02 », nom du gestionnaire, bouton « Copier » ;
  - Orange Money : « 5.000F de cotisation et 40F pour les frais de retrait du gestionnaire. » ;
  - Wave : « Les frais Wave sont à votre charge. » ;
  - toujours : « Seule la cotisation de 5.000F est enregistrée. ».
- Montant libre ou retard d'un autre montant : somme à envoyer donnée par la simulation du backend.
- Refus `METHODE_NON_ACCEPTEE` : « Ce moyen n'est pas accepté dans cette tontine. Moyens acceptés : Espèces. »

### Encaisser (gestionnaire) et « Modifier la cotisation »

- Encaisser, mobile et desktop : seuls les moyens acceptés par la tontine ; dernier moyen utilisé sur
  l'appareil s'il est accepté. Hook commun : `useMethodeEncaissement`.
- « Modifier la cotisation » : liste réduite aux moyens acceptés, plus le moyen déjà enregistré.
  `METHODE_NON_ACCEPTEE` cite les moyens acceptés ; les autres refus gardent le message du backend (test de
  caractérisation du reçu).

### Moyen de réception préféré du membre

Tuile « Je reçois mon argent par Wave · Changer » : fenêtre de cartes radio, puis
`PATCH …/membres/{membreId}/moyen-remise`. Toast « Réception par Wave enregistrée ».

Où elle apparaît :

- fiche de la tontine (vue membre) ;
- « Je cotise » : panneau desktop et fenêtre « Mes montants par tontine », sous la forme d'une ligne « Je reçois par Wave » ;
- fiche membre (gestionnaire) : « Reçoit son argent par … », choix fait à la place d'un membre sans application.

Sans choix : espèces si proposées, sinon le premier moyen proposé (règle du backend). Rien ne s'affiche pour
une tontine d'avant B57, ni pour une tontine terminée.

### Remise du jackpot

- Aperçu (fenêtre « Remettre le jackpot ») : section « Selon le moyen de réception », avec une ligne par moyen
  proposé :
  - Espèces : « Sans frais » ;
  - Wave : « 500F de frais retenus » ;
  - Orange Money : « Retrait de 400F à sa charge » ;
  - et, pour chaque moyen, la somme versée.

  Pour une autre option que celle par défaut, les montants viennent de la simulation sur la part du gagnant.
- Après la remise : sous chaque gagnant, « Wave · 500F de frais · 49.500F versés ». Le gestionnaire a
  « Changer » (`PATCH …/gagnants/{membreId}/moyen-remise`) ; le tour relu remplace l'affichage.

### Retraits (épargne)

- Fenêtre « Enregistrer un retrait » et « Remettre le retrait » d'une demande :
  - seuls les moyens proposés, préféré du membre présélectionné ;
  - le moyen n'est envoyé que s'il est changé (le backend applique le préféré).
- Sous les moyens : « 100F de frais Wave · 9.900F versés » (simulation pour un partiel, aperçu du solde
  pour « Tout retirer »).
- Récapitulatif : « Awa reçoit 9.900F (100F de frais Wave). Le solde baisse de 10.000F. »
- Liste des retraits remis : « 100F de frais · 9.900F versés ».
- Épargne d'avant B57 : formulaire d'avant (trois moyens, espèces, moyen toujours envoyé).

### Répartition finale

- Sous chaque membre : « Wave · 500F de frais · 49.500F versés ». Le gestionnaire a « Changer »
  (`PATCH /v1/tontines/{id}/distribution/{membreId}/moyen-remise`).
- Pied du tableau : « Frais d'envoi retenus ».
- La même ligne apparaît dans la répartition de la page du tour.

### Mes jackpots

Jackpot remis avec B57 : « 49.500F versés par Wave » et « 500F de frais ».

### Notifications

| Type | Catégorie | Écran |
|---|---|---|
| `JACKPOT_DISTRIBUE` | Jackpot | page du tour (déjà en place, couvert par un test) |
| `RETRAIT_REMIS` | Paiement | fiche de l'épargne, ou fiche du membre pour le gestionnaire (déjà en place) |
| `NUMERO_PAIEMENT_MODIFIE` | Paiement | fiche de la tontine (nouveau) |

### Erreurs (table centrale `apiError`)

| Code | Texte |
|---|---|
| `METHODE_NON_ACCEPTEE` | « Ce moyen n'est pas accepté dans cette tontine. » + « Moyens acceptés : … » |
| `MOYEN_REMISE_NON_ACCEPTE` | « Ce moyen de réception n'est pas proposé dans cette tontine. » + « Moyens proposés : … » |
| `MOYENS_NON_MODIFIABLES` | « Les moyens de paiement sont fixés au démarrage de la tontine : ils ne peuvent plus changer. » |

## Fichiers touchés

**Nouveaux**

- Types et logique :
  - `types/paiement.ts` ;
  - `lib/moyensPaiement.ts` : moyens acceptés ou proposés, moyen effectif, numéro, somme à envoyer, `texteRemise`, champs de création ;
  - `services/paiementService.ts` ;
  - `hooks/useMoyensPaiement.ts` : simulation, trois PATCH, `useMethodeEncaissement`.
- Composants (`components/pay/`) :
  - `CartesMoyens` ;
  - `NumeroModal` ;
  - `BoutonNumero` ;
  - `MoyenRemiseMembre` ;
  - `RemiseMoyen` : `ChoixMoyenRemiseModal`, `ApercuMoyens`.
- Tests : `test/msw/handlers/paiement.ts`, faux serveur de simulation aux frais fictifs.

**Modifiés**

- Types : `tontine`, `me`, `cycle`, `membre`, `retrait`, `notification` ; `services/meService.ts` ; `lib/apiError.ts`.
- Assistant : `CreerTontinePage`, `creation/etapesCreation.ts`, `ModifierTontinePage`.
- Tontine :
  - `ReglagesTontinePage` ;
  - `FicheTontinePage` ;
  - `MembreFichePage` ;
  - `TourPage`.
- Paiement et encaissement :
  - `PayerPage` ;
  - `PaymentMethodTiles` (prop `acceptes`) ;
  - `EncaisserPage` ;
  - `EncaisserDesktop` ;
  - `AdminEditCotisationModal`.
- Épargne :
  - `RetraitModal` ;
  - `EpargneMembre` ;
  - `ActionsDemandeRetrait` ;
  - `TableauxEpargne`.
- Accueil et autres écrans :
  - `HomeTontinesPanel` ;
  - `HomeSheets` ;
  - `MesJackpotsPage` ;
  - `NotificationsPage`.
- `api-docs.json` : contrat B57/B58 mis à jour par le porteur du projet.

## Tests

Méthode : tests d'abord, puis code.

**Tests FR39 : 85**

- 81 dans 16 nouveaux fichiers `*.fr39.test.ts(x)` :
  - `lib/moyensPaiement` ;
  - `useMoyensPaiement` (encaissement) ;
  - `CreerTontinePage` ;
  - `ModifierTontinePage` ;
  - `ReglagesTontinePage` ;
  - `PayerPage` ;
  - `AdminEditCotisationModal` ;
  - `MoyenRemiseMembre` ;
  - `FicheTontinePage` ;
  - `MembreFichePage` ;
  - `HomeTontinesPanel` ;
  - `TourPage` ;
  - `RetraitModal` ;
  - `TableauxEpargne` ;
  - `MesJackpotsPage` ;
  - `NotificationsPage`.
- 4 dans `lib/apiError.test.ts`.

**Tests [caractérisation] dont seule la navigation a été adaptée** (accord du porteur du projet, chaque
ligne marquée `FR39 (accord du 12/12/2026)`). Deux écrans ont été insérés avant le récapitulatif, ce qui
change les numéros d'étape, les totaux et les clics « Continuer ». Aucun attendu métier n'a changé, aucun
titre de test non plus.

- `CreerTontinePage.test.tsx`
- `CreerTontinePage.fr38-etapes.test.tsx` et `CreerTontinePage.fr38-brouillon.test.tsx`
- `CreerTontinePage.fr23`, `fr33`, `fr36` et `fr37` `.test.tsx`
- `test/pilotes/creation.ts` : nouvelle étape `passerMoyens`

**Inchangés et verts**

- `PayerPage.test.tsx`, dont le test qui exige Wave et Orange Money désactivés sans moyens ;
- `RecuPage.test.tsx` (message du backend dans « Modifier la cotisation ») ;
- le test de corps FR38.

**Vérifications finales**

| Vérification | Résultat |
|---|---|
| `npx tsc --noEmit -p .` | 0 erreur |
| `npx eslint .` | 0 erreur, 0 avertissement |
| `npx vitest run` | 105 fichiers, 850 tests verts |
| `npm run build` | réussi (PWA : 147 entrées précachées) |

Données de test : numéros fictifs uniquement (`221770000001`, `221780000002`…), aucun secret ni code PIN.

## Écarts et points ouverts

1. **B57 et B58 ne sont pas en production.** La PWA appelle la simulation, les trois PATCH `moyen-remise`
   et lit les nouveaux champs. Il faut déployer le backend (branche `feature/b57-moyens-paiement`) avant
   ou avec ce front. Contre un backend sans B57, les réponses n'ont pas de moyens : tout reste comme avant,
   sauf l'exemple chiffré de l'assistant, qui ne s'affiche pas si la simulation échoue.
2. Moyens non acceptés dans Payer : affichés grisés « Non accepté » plutôt que masqués (choix validé).
3. Retrait : le moyen préféré n'est pas envoyé (le backend l'applique) ; un autre moyen choisi est envoyé.
4. « Modifier la cotisation » garde son ancien formulaire (liste déroulante) : seule la liste des moyens change.
   Ses champs n'ont pas de libellé associé (composants `Input` / `Select` existants), ce qui a été laissé
   hors du périmètre.
5. `NUMERO_PAIEMENT_MODIFIE` mène à la fiche de la tontine, pas à Payer : il peut ne rien y avoir à payer.

## Messages de commit proposés

Un seul commit :

```
feat(paiement): moyens de paiement et de réception (FR39)

- création : « Comment les membres paient ? » et « Comment reçoivent-ils
  l'argent ? », cartes à cocher, numéros Wave / Orange Money, exemple
  chiffré par le backend ; récapitulatif en tuiles ; corps inchangé avec
  les choix par défaut
- réglages : moyens en lecture seule une fois démarrée, numéros modifiables
  (les membres actifs sont prévenus)
- payer : moyens acceptés seulement, numéro du gestionnaire à copier, somme
  exacte à envoyer (montantAEnvoyer ou simulation), seule la cotisation est
  enregistrée ; encaisser et correction : moyens acceptés
- moyen de réception préféré : fiche, « Je cotise », fiche membre
  (le gestionnaire choisit pour un membre sans application)
- jackpot, retraits, répartition finale, mes jackpots : frais et somme
  versée par moyen, « Changer » pour le gestionnaire
- notifications NUMERO_PAIEMENT_MODIFIE ; codes METHODE_NON_ACCEPTEE,
  MOYEN_REMISE_NON_ACCEPTE, MOYENS_NON_MODIFIABLES
- navigation des tests de création adaptée (accord du porteur du projet)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

Ou en deux commits, si vous préférez séparer le contrat :

```
chore(api): contrat B57/B58 (moyens de paiement, simulation des frais)
```

(`api-docs.json` seul), puis le commit `feat(paiement)` ci-dessus sans ce fichier.
