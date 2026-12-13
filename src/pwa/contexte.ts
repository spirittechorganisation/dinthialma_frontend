import { createContext } from 'react'

export type ModeInstall = 'prompt' | 'ios' | 'installed' | 'unsupported'

/** État PWA partagé par toute l'app (FR40) : un seul PWAProvider, lu par usePWA() */
export interface ValeurPWA {
  // ─── Installation ──────────────────────────────────────────────────────────
  /**
   * - 'prompt'      : API native disponible → triggerInstall()
   * - 'ios'         : iOS Safari → instructions manuelles
   * - 'installed'   : déjà installée
   * - 'unsupported' : navigateur sans support (Firefox, Safari desktop…)
   */
  modeInstall: ModeInstall
  canInstall: boolean
  isInstalled: boolean
  isIOS: boolean
  showIOSBanner: boolean
  triggerInstall: () => Promise<void>
  dismissIOSBanner: () => void
  /** Bandeau d'installation Android / Chrome : visible si l'installation est possible et non refusée depuis 7 jours */
  showInstallBanner: boolean
  dismissInstallBanner: () => void

  // ─── Mise à jour (automatique) ─────────────────────────────────────────────
  /** Une nouvelle version est prête mais attend la fin d'une saisie pour s'appliquer */
  miseAJourDisponible: boolean
  /** Applique tout de suite la mise à jour en attente (rechargement) */
  appliquerMiseAJour: () => void
  /** Force la récupération de la dernière version (vérification, puis purge des caches et rechargement) */
  forcerMiseAJour: () => Promise<void>
}

export const PWAContext = createContext<ValeurPWA | null>(null)
