# FR40 — Mise à jour automatique et installation fiables (PWA)

Branche : `fix/fr40-pwa-mise-a-jour-installation`, fusionnée dans `develop` (PR #111).
Commits : `effa4b7` (correctif PWA) et `f70dd8c` (correctif annexe : minuteurs des écrans PIN).
Aucune capture : les comportements sont décrits ci-dessous.

## Le problème

Après un déploiement, des utilisateurs Android ne voyaient pas la nouvelle version, ni l'option
« Installer », tant qu'ils n'avaient pas vidé le cache et le stockage de l'application.

Causes relevées :

- le nouveau service worker (SW) restait « en attente » : l'ancien gardait la main tant qu'un onglet ou
  l'application installée restait ouvert, ce qui est le cas courant sur un téléphone ;
- plusieurs `useRegisterSW` montés à des endroits différents, et un bandeau PWA monté seulement dans
  l'espace connecté ;
- l'événement `beforeinstallprompt` pouvait arriver avant le montage de React et être perdu : plus de
  bouton « Installer » ;
- un cache d'exécution sur `/v1/tontines` et `/v1/notifications`, avec une clé qui ne contenait pas
  l'utilisateur ;
- côté serveur, rien ne permettait de savoir quelle version tournait sur le téléphone.

## Ce qui change

### A. Mise à jour automatique

- `registerType: 'autoUpdate'`, `skipWaiting`, `clientsClaim`, `cleanupOutdatedCaches`,
  `navigateFallback` : le nouveau SW prend la main dès son installation. Il remplace aussi un ancien SW
  resté « en attente » sur le téléphone.
- La page se recharge **une seule fois** quand le nouveau SW prend la main :
  - garde anti-boucle : un horodatage en `sessionStorage` (`dinthialma_maj_rechargement`, 30 s) plus un
    drapeau en mémoire ;
  - pas de rechargement à la première visite (page qui n'était pas encore contrôlée par un SW).
- Vérification d'une nouvelle version :
  - au démarrage ;
  - au retour au premier plan ;
  - au retour du réseau ;
  - toutes les 30 minutes, avec un seul minuteur, nettoyé au démontage.

### B. Pas de rechargement pendant une saisie

Pendant une saisie, la mise à jour attend la fin de l'écran.

- Écrans concernés :
  - création de tontine ;
  - modification, reprise du cahier, priorités ;
  - inscription, mot de passe oublié ;
  - création et réinitialisation du PIN.
- Pendant ce temps, un petit bandeau non bloquant s'affiche en haut : « Nouvelle version prête — elle
  s'appliquera à la fin de votre saisie ».
- La mise à jour s'applique dès que l'utilisateur quitte l'écran.

### C. Installation

- **Un seul `PWAProvider`**, au-dessus du routeur, et un seul `useRegisterSW`. `usePWA()` lit le contexte
  et garde la même API pour les écrans.
- `beforeinstallprompt` et `appinstalled` sont captés **avant** le rendu React : `src/pwa/installPrompt.ts`
  est importé en tête de `main.tsx`.
- Le bandeau PWA est monté à la racine du routeur, donc aussi sur les écrans publics (connexion, invitation).
- Le ✕ du bandeau Android a sa propre fermeture :
  - le choix est mémorisé 7 jours (`dinthialma-install-banner-dismissed`) ;
  - « Installer » reste proposé dans Paramètres ;
  - le bandeau ne s'affiche pas pendant une saisie.

### D. Cache et données

- Les caches d'exécution `/v1/tontines` et `/v1/notifications` sont supprimés : les données d'un utilisateur
  ne peuvent plus être servies à un autre. Les anciens caches (`api-tontines`, `api-notifications`) sont
  effacés au démarrage.
- À la déconnexion, les caches d'exécution sont vidés. Le précache de l'application et les polices restent.

### E. Serveur et build

- nginx :
  - `index.html`, `sw.js`, le manifeste et `version.json` sont servis en `no-cache, no-store` ;
  - le manifeste est servi en `application/manifest+json`.
- La version, la date et le commit du build sont injectés au build (`define`) et affichés dans Paramètres :
  « Dinthialma · version … — build du … (commit) ».
- La CI transmet `GIT_SHA` au build Docker.

Les images restent en cache immuable d'un an : pour changer une image, il faut changer son nom de fichier.

### F. Filet de sécurité `version.json`

Au build, l'application génère `/version.json`, lu sans cache et absent du précache.

Si ce fichier annonce un autre build que celui qui tourne, et que rien ne change dans les 10 secondes :

1. désinstallation des SW ;
2. suppression des caches ;
3. rechargement.

Ce filet ne joue qu'une fois par build et par session (`dinthialma_maj_purge`). Le bouton « Mise à jour
requise » (écran de démarrage) déclenche la même récupération de la dernière version.

## Limite connue : la première transition

Un téléphone qui a encore l'**ancienne** version exécute l'ancien code. Il ne connaît donc ni le filet
`version.json` ni le rechargement automatique.

Il passe à la nouvelle version :

- au prochain démarrage à froid de l'application ;
- ou à la première erreur de chargement d'un fichier de l'application.

À partir de cette version, les déploiements suivants s'appliquent automatiquement.

## Tests

- `src/pwa/PWAProvider.fr40.test.tsx` (13 tests) :
  - provider unique ;
  - installation captée avant le montage ;
  - ✕ mémorisé 7 jours ;
  - rechargement immédiat, différé pendant une saisie, sans boucle ;
  - vérification au retour au premier plan ;
  - filet `version.json` (purge, pas de purge si la mise à jour est déjà demandée, une seule fois).
- `src/components/shared/PWABanner.fr38.test.tsx` réécrit (3 tests) : le libellé « Nouvelle version
  disponible » n'existe plus.
- Correctif annexe (`f70dd8c`) : les minuteurs des écrans PIN (connexion, création, réinitialisation) sont
  annulés au démontage. Ils mettaient à jour l'état après la fin des tests (« window is not defined » en CI).

## Vérifications faites

- **Production, avant fusion** (`curl -I`) :
  - `sw.js`, `/` et `index.html` sont servis en `no-cache, no-store` par nginx, sans CDN devant ;
  - le manifeste était servi en `octet-stream` : c'est corrigé dans `nginx.conf` ;
  - `version.json` renvoyait `index.html`, ce qui est normal avant le déploiement.
- **`nginx -t` dans Docker** : configuration valide.
- **nginx local sur `dist`** :
  - `sw.js` en `application/javascript` ;
  - `version.json` en `application/json` ;
  - manifeste en `application/manifest+json` ;
  - `index.html` en `no-cache, no-store`.
- **Build** :
  - `sw.js` contient `skipWaiting`, `clientsClaim`, `cleanupOutdatedCaches` et la route de navigation ;
  - `version.json` n'est pas précaché.

## À vérifier après déploiement

1. `curl -I https://www.dinthialma.com/version.json` répond en `application/json` et `no-store`, et son
   contenu donne le build et le commit déployés.
2. Paramètres affiche la même date de build et le même commit.
3. Sur Android, application installée et ouverte :
   - au déploiement suivant, la nouvelle version s'applique au retour au premier plan, avec un seul
     rechargement ;
   - pendant la création d'une tontine, le petit bandeau s'affiche et la mise à jour attend la fin de la
     saisie.
4. Android, navigateur, application non installée : le bandeau « Installer » apparaît. Après un appui sur ✕,
   il ne revient pas avant 7 jours ; « Installer » reste disponible dans Paramètres.
5. Après une déconnexion puis une connexion avec un autre compte, aucune donnée du compte précédent ne
   s'affiche.

## Retour arrière

Sur le VPS, il suffit de reprendre l'image précédente : `FRONTEND_TAG=sha-…`.

Attention avant de revenir à une image **antérieure à FR40** :

- elle ne publie pas `version.json`, donc le filet de sécurité ne peut pas jouer ;
- son SW ne prend pas la main tout seul.

Les téléphones déjà passés à FR40 peuvent donc garder FR40 jusqu'à un démarrage à froid. Il vaut mieux
revenir à une image FR40 ou plus récente.
