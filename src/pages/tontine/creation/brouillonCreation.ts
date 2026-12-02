/**
 * FR38 — Brouillon de l'assistant de création, gardé sur l'appareil : en PWA, le téléphone ferme souvent l'app
 * en arrière-plan (le gestionnaire va chercher des numéros dans WhatsApp, par exemple) et la saisie serait perdue.
 * Gardé 24 h, pour le compte connecté seulement ; effacé à la création, sur « Recommencer » ou à l'abandon.
 */
export const CLE_BROUILLON = 'dinthialma_creation_brouillon'
const DUREE_MS = 24 * 60 * 60 * 1000

export interface Brouillon<T> {
  compte: string
  enregistreLe: number
  valeurs: T
}

export function lireBrouillon<T>(compte: string, maintenant = Date.now()): T | null {
  try {
    const brut = localStorage.getItem(CLE_BROUILLON)
    if (!brut) return null
    const b = JSON.parse(brut) as Brouillon<T>
    if (!b || b.compte !== compte || typeof b.enregistreLe !== 'number' || maintenant - b.enregistreLe > DUREE_MS) {
      localStorage.removeItem(CLE_BROUILLON)
      return null
    }
    return b.valeurs
  } catch {
    localStorage.removeItem(CLE_BROUILLON)
    return null
  }
}

export function enregistrerBrouillon<T>(compte: string, valeurs: T, maintenant = Date.now()) {
  try {
    localStorage.setItem(CLE_BROUILLON, JSON.stringify({ compte, enregistreLe: maintenant, valeurs } satisfies Brouillon<T>))
  } catch {
    // Stockage plein ou indisponible : la création continue, sans brouillon
  }
}

export function effacerBrouillon() {
  try { localStorage.removeItem(CLE_BROUILLON) } catch { /* indisponible */ }
}
