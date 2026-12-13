/**
 * FR40 — Mise à jour automatique de la PWA : outils sans React.
 *
 * - écrans de saisie où un rechargement ferait perdre ce qui a été tapé (rechargement différé) ;
 * - rechargement unique, protégé contre les boucles ;
 * - caches : suppression des anciens caches d'API et purge complète (équivalent automatique de
 *   « vider le cache et le stockage » que les utilisateurs Android faisaient à la main) ;
 * - lecture de /version.json, généré au build et servi en no-store, hors précache workbox.
 */

/** Écrans de saisie en plusieurs étapes : on n'y recharge pas, on attend que l'utilisateur en sorte */
const SAISIES_EN_COURS: RegExp[] = [
  /^\/creer(\/|$)/,
  /^\/tontine\/[^/]+\/(modifier|reprise|priorites)(\/|$)/,
  /^\/register(\/|$)/,
  /^\/forgot-password(\/|$)/,
  /^\/pin\/(setup|reset)(\/|$)/,
]

export function estSaisieEnCours(pathname: string): boolean {
  return SAISIES_EN_COURS.some((motif) => motif.test(pathname))
}

// ─── Rechargement unique, sans boucle ────────────────────────────────────────

const CLE_DERNIER_RECHARGEMENT = 'dinthialma_maj_rechargement'
/** Un rechargement de mise à jour moins de 30 s après le précédent est ignoré (garde anti-boucle) */
const DELAI_ANTI_BOUCLE_MS = 30_000

let rechargementLance = false

function lireSession(cle: string): string | null {
  try { return sessionStorage.getItem(cle) } catch { return null }
}

function ecrireSession(cle: string, valeur: string): void {
  try { sessionStorage.setItem(cle, valeur) } catch { /* navigation privée : sans effet */ }
}

/**
 * Recharge la page une seule fois. Sans `force`, ne recharge pas si un rechargement de mise à jour
 * a eu lieu il y a moins de 30 s (le nouveau SW est déjà aux commandes : recharger encore bouclerait).
 * Retourne true si le rechargement est lancé.
 */
export function recharger(force = false): boolean {
  if (rechargementLance) return false
  const precedent = Number(lireSession(CLE_DERNIER_RECHARGEMENT) ?? 0)
  if (!force && precedent && Date.now() - precedent < DELAI_ANTI_BOUCLE_MS) return false
  rechargementLance = true
  ecrireSession(CLE_DERNIER_RECHARGEMENT, String(Date.now()))
  window.location.reload()
  return true
}

// ─── Caches ──────────────────────────────────────────────────────────────────

/** Caches d'API des versions précédentes (clé = URL seule, sans l'utilisateur) : à supprimer partout */
const CACHES_API_OBSOLETES = ['api-tontines', 'api-notifications']

async function supprimerCaches(garder: (nom: string) => boolean): Promise<void> {
  if (typeof caches === 'undefined') return
  try {
    const noms = await caches.keys()
    await Promise.all(noms.filter((nom) => !garder(nom)).map((nom) => caches.delete(nom)))
  } catch { /* stockage indisponible : sans effet */ }
}

/** Au démarrage : retire les caches d'API laissés par les anciens service workers */
export function supprimerCachesApiObsoletes(): Promise<void> {
  return supprimerCaches((nom) => !CACHES_API_OBSOLETES.includes(nom))
}

/** À la déconnexion : supprime les caches runtime (on garde le précache de l'app et les polices) */
export function viderCachesRuntime(): Promise<void> {
  return supprimerCaches((nom) => nom.startsWith('workbox-precache') || nom === 'google-fonts-cache')
}

/** Désinstalle tous les service workers et vide tous les caches, puis recharge */
export async function purgerEtRecharger(): Promise<void> {
  try {
    const registrations = (await navigator.serviceWorker?.getRegistrations()) ?? []
    await Promise.all(registrations.map((r) => r.unregister()))
  } catch { /* sans effet */ }
  await supprimerCaches(() => false)
  recharger(true)
}

// ─── Filet de sécurité : /version.json ───────────────────────────────────────

export interface VersionServeur {
  version: string
  build: string
  commit?: string
}

/** Version publiée sur le serveur ; null si illisible (hors ligne, développement, ancien serveur) */
export async function lireVersionServeur(): Promise<VersionServeur | null> {
  try {
    const reponse = await fetch('/version.json', { cache: 'no-store' })
    if (!reponse.ok) return null
    const donnees = (await reponse.json()) as Partial<VersionServeur>
    return typeof donnees?.build === 'string' && typeof donnees.version === 'string'
      ? (donnees as VersionServeur)
      : null
  } catch {
    return null
  }
}

const CLE_PURGE = 'dinthialma_maj_purge'

/** Une seule purge par build serveur et par session : si le serveur sert encore l'ancienne app, on ne boucle pas */
export function purgeDejaTentee(build: string): boolean {
  return lireSession(CLE_PURGE) === build
}

export function marquerPurge(build: string): void {
  ecrireSession(CLE_PURGE, build)
}

/** Tests uniquement */
export function reinitialiserMiseAJour(): void {
  rechargementLance = false
  try {
    sessionStorage.removeItem(CLE_DERNIER_RECHARGEMENT)
    sessionStorage.removeItem(CLE_PURGE)
  } catch { /* sans effet */ }
}
