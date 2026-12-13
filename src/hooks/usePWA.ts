import { useContext } from 'react'
import { PWAContext, type ValeurPWA } from '@/pwa/contexte'

/**
 * État PWA (installation, mise à jour) — lecteur du PWAProvider unique (FR40).
 * Même API qu'avant : modeInstall, canInstall, isInstalled, isIOS, showIOSBanner, triggerInstall,
 * dismissIOSBanner, miseAJourDisponible, appliquerMiseAJour (+ bandeau d'installation et forcerMiseAJour).
 */
export function usePWA(): ValeurPWA {
  const valeur = useContext(PWAContext)
  if (!valeur) throw new Error('usePWA doit être utilisé sous <PWAProvider>')
  return valeur
}
