# FR41 — Accessibilité : libellés des champs de formulaire

Branche : `fix/fr41-libelles-formulaires`, créée depuis `develop`.

Aucune capture n'a été faite : le rendu à l'écran est inchangé et les changements sont décrits ci-dessous.

## Pourquoi

Le rapport FR39 a relevé que les champs de « Modifier la cotisation » n'avaient pas de libellé associé. Un
lecteur d'écran (TalkBack sur Android, VoiceOver sur iPhone) annonçait seulement « zone de texte » ou
« liste », sans dire de quel champ il s'agissait.

La cause était commune à toute l'app. Les composants `Input` et `Select` affichaient un `<label>` qui
n'était relié à aucun champ. Leur message d'erreur n'était ni relié au champ ni annoncé.

## Règles appliquées

Pour nommer un champ, dans cet ordre de préférence :

1. un libellé visible relié au champ (`htmlFor` + `id`, ou le champ placé à l'intérieur du `<label>`) ;
2. à défaut, quand il n'y a pas de libellé visible : `aria-label` ou `aria-labelledby` ;
3. pour les groupes de boutons de choix : `role="radiogroup"` avec un nom, et l'état sélectionné annoncé par
   `aria-checked` ;
4. pour les messages d'erreur : `aria-describedby` sur le champ, `aria-invalid`, et `role="alert"` pour que
   l'erreur soit annoncée.

Aucun changement visuel. Seul effet perceptible : toucher un libellé place maintenant le curseur dans son
champ.

## Champs corrigés, par écran

### Composants partagés `Input` et `Select`

- Le libellé est relié au champ par un `id` généré avec `useId`. Un `id` fourni par l'écran reste prioritaire.
- Avec une erreur :
  - le champ porte `aria-invalid="true"` ;
  - l'erreur a un `id`, `role="alert"`, et elle est reliée par `aria-describedby` ;
  - une description déjà fournie par l'écran est conservée.

Effet sur tous les écrans qui utilisent ces composants (`PhoneInput` s'appuie sur `Input`) :

| Écran | Champs |
|---|---|
| Inscription | numéro, code, prénom, nom, email, mot de passe, confirmation |
| Mot de passe oublié | numéro, code, nouveau mot de passe, confirmation |
| Réinitialisation du PIN | numéro, code |
| Ajouter un membre | numéro, prénom, nom, position jackpot |
| Super-admin › Codes | valeur technique, description |

### « Modifier la cotisation » (`AdminEditCotisationModal`)

Montant (FCFA), Méthode de paiement, Référence transaction (optionnel) et Note (optionnel) ont maintenant un
nom. La Note est reliée à son libellé par `htmlFor` et `id`. Les erreurs « Montant invalide » et « Méthode
requise » sont reliées au champ et annoncées.

### Payer et Encaisser (mobile et bureau)

- `PaymentMethodTiles` :
  - le groupe de choix est nommé « Moyen de paiement », grâce à `aria-labelledby` qui pointe vers la légende ;
  - son erreur lui est reliée et elle est annoncée ;
  - une espace invisible sépare le nom du moyen de sa mention, pour que le nom annoncé soit « Wave Non
    accepté » et non « WaveNon accepté ».
- `AmountPad` : le pavé numérique avait un `aria-label` sur une `div` sans rôle, que les lecteurs d'écran
  ignorent. Il porte maintenant `role="group"` et il est annoncé comme « Pavé numérique ».

### Création de tontine, Modifier la tontine, Réglages

- `NumeroModal` (numéro Wave ou Orange Money) : l'erreur « Le numéro doit avoir 8 à 15 chiffres. » et la
  note sous le champ sont reliées au champ.
- Création › « Jusqu'à quand ? » : l'erreur « La date de début est passée… » est reliée au champ Début par
  `aria-describedby`. Le champ portait déjà `aria-invalid`, et l'erreur était déjà annoncée.

Correction du diagnostic : j'avais rangé `NumeroModal` dans Payer et Encaisser, mais il sert en réalité à la
création, à « Modifier la tontine » et aux Réglages.

### Étape 3 : les autres formulaires

| Écran | Champ | Correction |
|---|---|---|
| À valider › Demandes d'adhésion | motif du refus (texte indicatif seul) | `aria-label` « Motif du refus (facultatif) » |
| Accueil › Choix de tontine (`TontinePickerSheet`) | recherche | `aria-label` « Chercher une tontine » |
| Mes tontines | recherche | `aria-label` « Chercher une tontine » |
| Invitation (`/q/t/…`) | message au gestionnaire | `aria-label` « Message pour le gestionnaire (facultatif) » |
| Paramètres › Mes informations | Prénom, Nom, Email | erreurs sorties du libellé (le nom annoncé devenait « Prénom Au moins 2 caractères ») et reliées au champ, avec `aria-invalid`. Même rendu : l'erreur reste juste sous le champ |
| Paramètres › Changer de numéro | nouveau numéro ; code SMS | `aria-label` « Nouveau numéro de téléphone » ; erreur reliée au champ de l'étape affichée, avec `aria-invalid` |
| Paramètres › Modifier mon mot de passe | mot de passe actuel, nouveau | l'erreur est reliée au champ qu'elle concerne (« Indiquez votre mot de passe actuel. » ou « Au moins 8 caractères. ») ; un refus du serveur reste annoncé, sans désigner de champ |
| Tours › Démarrer un tour | Fin | voir ci-dessous ; la date proposée et l'erreur « La fin doit être après le début. » (désormais annoncée) sont reliées au champ |
| Super-admin › Utilisateurs | recherche | `aria-label` « Chercher un utilisateur » |
| Super-admin › Référentiel | filtre par type (mobile) ; « Type * » | `aria-label` « Filtrer par type » ; `htmlFor` + `id`, erreur reliée et annoncée |

**Démarrer un tour, champ Fin.** Le libellé englobait le texte « Fin », le bouton « Reprendre la date
proposée » et le champ. Un `<label>` se rattache au premier élément de formulaire qu'il contient. Dès que le
bouton apparaissait (date de fin modifiée) :

- le champ Fin perdait son libellé ;
- le bouton était annoncé « Fin Reprendre la date proposée ».

L'enveloppe est maintenant une `div` (même rendu), et le texte « Fin » est un `<label htmlFor>` relié au
champ.

## Tests ajoutés

Tous les champs y sont cherchés par leur nom (`getByLabelText`, ou `getByRole` avec `name`). Aucun test
`[caractérisation]` n'a été modifié.

| Fichier | Tests | Ce qu'il vérifie |
|---|---|---|
| `src/components/ui/ChampsLibelles.fr41.test.tsx` | 11 | `Input` et `Select` : libellé relié, `id` unique ou fourni, erreur reliée et annoncée, description de l'écran conservée, `aria-label` sans libellé |
| `src/components/shared/AdminEditCotisationModal.fr41.test.tsx` | 3 | les 4 champs par leur libellé et par rôle + nom ; « Montant invalide » relié et annoncé |
| `src/components/pay/SaisiePaiement.fr41.test.tsx` | 8 | groupe « Moyen de paiement » et état sélectionné, moyen « Non accepté », erreur du groupe, pavé numérique, numéro de réception (libellé, note, erreur) |
| `src/pages/tontine/CreerTontinePage.fr41.test.tsx` | 2 | dates par leur libellé ; erreur de date passée reliée au champ Début |
| `src/components/gestion/DemandesAdhesion.fr41.test.tsx` | 1 | motif du refus par son nom |
| `src/components/home/HomeSheets.fr41.test.tsx` | 1 | recherche du choix de tontine |
| `src/pages/tontine/MesTontinesPage.fr41.test.tsx` | 1 | recherche de Mes tontines (7 tontines) |
| `src/pages/qr/InvitationPage.fr41.test.tsx` | 1 | message au gestionnaire |
| `src/pages/parametres/ParametresPage.fr41.test.tsx` | 3 | Mes informations (erreur reliée, nom inchangé), Changer de numéro, mot de passe (erreur sur le bon champ) |
| `src/pages/tontine/ToursPage.fr41.test.tsx` | 3 | Début et Fin par leur libellé, date proposée reliée, nom « Fin » quand le bouton est affiché, erreur reliée et annoncée |
| `src/pages/superadmin/Superadmin.fr41.test.tsx` | 2 | recherche d'utilisateurs, filtre par type, type de la nouvelle entrée |

Tous ces tests échouaient avant la correction. Aucun test `[caractérisation]` n'a été modifié.

Contrôles à la fin de l'étape 3 :

- `npm run typecheck` : 0 erreur ;
- `npm run lint` : 0 erreur, 0 avertissement ;
- `vite build` : OK ;
- suite complète : 118 fichiers, 901 tests verts.

## Points restants (hors champs de formulaire)

- `Stepper` (création › Membres, Réglages › rappels) : les boutons sont annoncés « Moins » et « Plus », sans
  dire ce qu'ils changent. Il faudrait les nommer, par exemple « Moins de membres ».
- Retraits (`RetraitModal`, `RetraitMembre`, `EpargneMembre`) : les erreurs sont annoncées (`role="alert"`)
  mais ne sont pas reliées au champ.
- Il n'y a pas d'outil automatique : un champ ajouté plus tard sans nom passerait inaperçu (voir ci-dessous).

## Outillage proposé (non installé)

- **`eslint-plugin-jsx-a11y`** (dépendance de développement, config `flatConfigs.recommended`). Sa règle
  `label-has-associated-control` aurait signalé `Input`, `Select`, la Note et `CodeListPage`. En revanche, la
  config recommandée ne signale pas les champs qui n'ont qu'un texte indicatif.
- **`vitest-axe`** : la règle `label` d'axe vérifie dans les tests que chaque champ affiché a bien un nom.
