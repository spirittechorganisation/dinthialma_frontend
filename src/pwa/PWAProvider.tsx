/**
 * FR40 — Fournisseur PWA unique, monté une fois au-dessus du routeur (App.tsx).
 *
 * Avant : usePWA() était appelé dans 5 composants, chacun avec son useRegisterSW, son état et un
 * setInterval jamais nettoyé ; le nouveau SW restait « waiting » (registerType 'prompt') tant que
 * l'utilisateur ne touchait pas le bandeau, ce qu'il ne faisait jamais sur Android.
 *
 * Maintenant :
 * - un seul useRegisterSW (registerType 'autoUpdate', skipWaiting) ;
 * - rechargement automatique quand le nouveau SW prend le contrôle (onNeedReload / controllerchange),
 *   différé pendant une saisie (/creer…) jusqu'à la sortie de l'écran ;
 * - vérification au démarrage, au retour au premier plan, au retour du réseau et toutes les 30 min ;
 * - filet de sécurité indépendant du SW : /version.json ; s'il annonce un autre build et que rien ne
 *   change dans les 10 s, désinstallation des SW + vidage des caches + rechargement.
 */
import { ReactNode, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { PWAContext, type ModeInstall, type ValeurPWA } from './contexte'
import {
  abonnerInstallation, detecterPlateforme, lancerInstallation, lireEtatInstallation,
} from './installPrompt'
import {
  estSaisieEnCours, lireVersionServeur, marquerPurge, purgeDejaTentee, purgerEtRecharger, recharger,
  supprimerCachesApiObsoletes,
} from './miseAJour'

/** Vérification périodique : au plus toutes les 30 min (l'app reste ouverte des jours sur mobile) */
export const INTERVALLE_VERIFICATION_MS = 30 * 60_000
/** Délai laissé au SW pour se mettre à jour avant la purge complète */
export const DELAI_AVANT_PURGE_MS = 10_000

const CLE_IOS_FERME = 'dinthialma-ios-banner-dismissed'
const CLE_INSTALL_FERME = 'dinthialma-install-banner-dismissed'
const DUREE_FERMETURE_INSTALL_MS = 7 * 24 * 3600_000

function lireLocal(cle: string): string | null {
  try { return localStorage.getItem(cle) } catch { return null }
}

function ecrireLocal(cle: string, valeur: string): void {
  try { localStorage.setItem(cle, valeur) } catch { /* sans effet */ }
}

function installFermeRecemment(): boolean {
  const ferme = Number(lireLocal(CLE_INSTALL_FERME) ?? 0)
  return !!ferme && Date.now() - ferme < DUREE_FERMETURE_INSTALL_MS
}

const attendre = (ms: number) => new Promise<void>((resolve) => { setTimeout(resolve, ms) })

export function PWAProvider({ children }: { children: ReactNode }) {
  // ─── Installation ────────────────────────────────────────────────────────
  const installation = useSyncExternalStore(abonnerInstallation, lireEtatInstallation)
  const isIOS = useMemo(() => detecterPlateforme() === 'ios', [])
  const [iosFerme, setIosFerme] = useState(() => !!lireLocal(CLE_IOS_FERME))
  const [installFerme, setInstallFerme] = useState(installFermeRecemment)

  // ─── Mise à jour ─────────────────────────────────────────────────────────
  const [rechargementEnAttente, setRechargementEnAttente] = useState(false)
  const registrationRef = useRef<ServiceWorkerRegistration | null>(null)
  /** Action à lancer à la sortie de la saisie (simple rechargement ou purge) */
  const actionDiffereeRef = useRef<(() => void) | null>(null)
  /** Une mise à jour a déjà été demandée (rechargement en cours ou différé) : pas de purge */
  const miseAJourDemandeeRef = useRef(false)
  const verificationEnCoursRef = useRef(false)

  /** Recharge tout de suite, ou à la sortie de l'écran si une saisie est en cours */
  const demanderRechargement = useCallback((action: () => void = () => { recharger() }) => {
    miseAJourDemandeeRef.current = true
    if (estSaisieEnCours(window.location.pathname)) {
      actionDiffereeRef.current = action
      setRechargementEnAttente(true)
    } else {
      action()
    }
  }, [])

  const verifierMiseAJour = useCallback(async () => {
    const registration = registrationRef.current
    if (!registration || verificationEnCoursRef.current) return
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return
    verificationEnCoursRef.current = true
    try {
      try {
        if (!registration.installing) await registration.update()
      } catch { /* réseau coupé, serveur indisponible : on réessaiera */ }

      // Filet de sécurité : le serveur annonce-t-il un autre build que celui qui tourne ?
      const serveur = await lireVersionServeur()
      if (!serveur || serveur.build === __BUILD_ID__ || purgeDejaTentee(serveur.build)) return
      await attendre(DELAI_AVANT_PURGE_MS)
      if (miseAJourDemandeeRef.current) return // le nouveau SW a pris la main : le rechargement suit
      marquerPurge(serveur.build)
      demanderRechargement(() => { void purgerEtRecharger() })
    } finally {
      verificationEnCoursRef.current = false
    }
  }, [demanderRechargement])

  // Un seul enregistrement du SW pour toute l'app. Les rappels sont lus une fois (au montage) :
  // ils ne passent que par des refs et des fonctions stables.
  useRegisterSW({
    onRegisteredSW(_url, registration) {
      if (!registration) return
      registrationRef.current = registration
      void verifierMiseAJour()
    },
    onNeedReload() {
      demanderRechargement()
    },
  })

  useEffect(() => {
    void supprimerCachesApiObsoletes()

    // Nouveau SW aux commandes : recharger pour charger la nouvelle app. Seulement si la page était
    // déjà contrôlée (première visite : clientsClaim donne le contrôle sans changement de version).
    const sw = typeof navigator !== 'undefined' ? navigator.serviceWorker : undefined
    const controleeAuDemarrage = !!sw?.controller
    const surControllerChange = () => { if (controleeAuDemarrage) demanderRechargement() }
    sw?.addEventListener('controllerchange', surControllerChange)

    // Android : l'app est reprise depuis les récentes, pas relancée → vérifier au retour au premier plan
    const surVisibilite = () => { if (document.visibilityState === 'visible') void verifierMiseAJour() }
    const surEnLigne = () => { void verifierMiseAJour() }
    document.addEventListener('visibilitychange', surVisibilite)
    window.addEventListener('online', surEnLigne)
    const minuteur = window.setInterval(() => { void verifierMiseAJour() }, INTERVALLE_VERIFICATION_MS)

    return () => {
      sw?.removeEventListener('controllerchange', surControllerChange)
      document.removeEventListener('visibilitychange', surVisibilite)
      window.removeEventListener('online', surEnLigne)
      window.clearInterval(minuteur)
    }
  }, [demanderRechargement, verifierMiseAJour])

  const appliquerMiseAJour = useCallback(() => {
    const action = actionDiffereeRef.current ?? (() => { recharger() })
    actionDiffereeRef.current = null
    setRechargementEnAttente(false)
    action()
  }, [])

  const forcerMiseAJour = useCallback(async () => {
    try { await registrationRef.current?.update() } catch { /* sans effet */ }
    await purgerEtRecharger()
  }, [])

  const triggerInstall = useCallback(() => lancerInstallation(), [])

  const dismissIOSBanner = useCallback(() => {
    setIosFerme(true)
    ecrireLocal(CLE_IOS_FERME, '1')
  }, [])

  const dismissInstallBanner = useCallback(() => {
    setInstallFerme(true)
    ecrireLocal(CLE_INSTALL_FERME, String(Date.now()))
  }, [])

  const valeur = useMemo<ValeurPWA>(() => {
    const isInstalled = installation.installee
    const modeInstall: ModeInstall = isInstalled
      ? 'installed'
      : installation.evenement
        ? 'prompt'
        : isIOS ? 'ios' : 'unsupported'
    return {
      modeInstall,
      canInstall: modeInstall === 'prompt',
      isInstalled,
      isIOS,
      showIOSBanner: isIOS && !isInstalled && !iosFerme,
      triggerInstall,
      dismissIOSBanner,
      showInstallBanner: modeInstall === 'prompt' && !installFerme,
      dismissInstallBanner,
      miseAJourDisponible: rechargementEnAttente,
      appliquerMiseAJour,
      forcerMiseAJour,
    }
  }, [
    installation, isIOS, iosFerme, installFerme, rechargementEnAttente,
    triggerInstall, dismissIOSBanner, dismissInstallBanner, appliquerMiseAJour, forcerMiseAJour,
  ])

  return <PWAContext.Provider value={valeur}>{children}</PWAContext.Provider>
}
