# FR47 — Console super-admin : journal des envois WhatsApp / SMS (B59 R6)

Statut : **fait** (2026-12-23). L'affichage en 360 × 640 reste à vérifier dans le navigateur.

## 1. Contrat (backend develop, `api-docs.json`)

`GET /v1/admin/envois` est réservé au SUPER_ADMIN (403 `FORBIDDEN` sinon). La liste est paginée, des plus récents aux plus anciens.

**Filtres**, cumulables :
- `statut` : répétable, parmi `ENVOYE`, `ECHEC`, `IGNORE` et `SIMULE` ;
- `canal` : `WHATSAPP` ou `SMS` ;
- `famille` : `OTP`, `INVITATION`, `JACKPOT`, `COTISATION` ou `RAPPEL` ;
- `telephone` ou `userId` ;
- `du` et `au` : jours inclus, à l'heure de Dakar.

**Champs d'une ligne** (`EnvoiMessageResponse`) :
- `createdAt`, `canal`, `famille`, `type` ;
- `statut`, `erreur` (motif court), `dureeMs` ;
- `userId`, `nomComplet`, `telephone` (déjà masqué par le backend), `tontineId`.

Le texte du message n'est jamais renvoyé.

## 2. Écran `/superadmin/envois`

- **Accès** : depuis le menu « Envois » (barre latérale) et depuis la carte « Envois WhatsApp et SMS » du tableau de bord, qui ouvre la vue `?vue=echecs`.
- **« Échecs d'aujourd'hui »** : ce raccourci envoie `statut=ECHEC` avec `du` et `au` fixés à aujourd'hui (heure de Dakar). Un second appui revient à tout le journal. « Tout afficher » efface tous les filtres.
- **Filtres** :
  - pastilles de statut, plusieurs à la fois ;
  - canal et famille ;
  - période : tout le journal, aujourd'hui, hier, 7 derniers jours ou dates choisies ;
  - numéro du destinataire, envoyé quand on lance la recherche.

  Chaque changement de filtre ramène à la première page.
- **Une ligne affiche** :
  - la date ;
  - le destinataire : nom et numéro masqué tels que l'API les renvoie, ou « Destinataire inconnu » ;
  - le message : son type, avec le canal et la famille ;
  - le statut et l'erreur courte ;
  - la durée (sur grand écran seulement).
- **Données personnelles** : rien au-delà de ce que renvoie l'API.

## 3. Tests

`EnvoisPage.fr47` couvre :
- la liste et les libellés ;
- la pagination ;
- le refus 403 ;
- le raccourci « Échecs d'aujourd'hui » et la vue `?vue=echecs` ;
- les filtres cumulés, avec le retour à la première page ;
- les dates choisies ;
- la recherche par numéro ;
- le lien du tableau de bord.
