import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'
import { usePWA } from '@/hooks/usePWA'
import { estSaisieEnCours } from '@/pwa/miseAJour'
import { X, Download, Share, RefreshCw } from 'lucide-react'

/**
 * Bandeau PWA, monté une fois à la racine du routeur (écrans publics compris : login, PIN, inscription).
 *
 * FR40 : la mise à jour est automatique (rechargement dès que le nouveau SW prend la main). Ce bandeau
 * ne sert plus qu'à informer pendant une saisie en cours, où le rechargement est différé : il
 * s'applique dès que l'utilisateur quitte l'écran.
 */
export function PWABanner() {
  const {
    showInstallBanner, isIOS, showIOSBanner, triggerInstall, dismissIOSBanner, dismissInstallBanner,
    miseAJourDisponible, appliquerMiseAJour,
  } = usePWA()
  const { pathname } = useLocation()
  const saisie = estSaisieEnCours(pathname)

  // Rechargement différé : appliqué à la sortie de la saisie
  useEffect(() => {
    if (miseAJourDisponible && !saisie) appliquerMiseAJour()
  }, [miseAJourDisponible, saisie, appliquerMiseAJour])

  // ─── Mise à jour en attente pendant une saisie : petit bandeau non bloquant ──
  // En haut et transparent aux appuis : l'assistant de création (FR38) tient sur un écran sans
  // défilement, ses boutons sont en bas.
  if (miseAJourDisponible) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="fixed top-2 inset-x-0 z-50 flex justify-center px-4 pointer-events-none pt-[env(safe-area-inset-top)]"
      >
        <p className="max-w-sm bg-primary-800/95 text-white text-xs font-medium rounded-full shadow-lg px-3 py-1.5 inline-flex items-center gap-1.5">
          <RefreshCw size={12} className="flex-shrink-0" />
          Nouvelle version prête — elle s'appliquera à la fin de votre saisie
        </p>
      </div>
    )
  }

  // FR38 : pas de bandeau d'installation pendant une saisie (écrans sans défilement)
  if (saisie) return null

  // ─── Installation Android / Chrome / Edge ────────────────────────────────
  if (showInstallBanner) {
    return (
      <div className="fixed bottom-20 md:bottom-4 left-4 right-4 md:left-auto md:right-4 md:w-80 z-50 bg-white rounded-2xl shadow-xl border border-neutral-100 p-4 flex items-center gap-3 animate-slideUp">
        <div className="w-10 h-10 rounded-xl bg-primary-600 flex items-center justify-center flex-shrink-0">
          <Download size={18} className="text-white" />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold text-neutral-900">Installer Dinthialma</p>
          <p className="text-xs text-neutral-500 truncate">Accès rapide depuis votre écran d'accueil</p>
        </div>
        <div className="flex items-center gap-1.5 flex-shrink-0">
          <button
            onClick={triggerInstall}
            className="px-3 py-1.5 bg-primary-600 text-white text-xs font-bold rounded-lg hover:bg-primary-700 transition-colors"
          >
            Installer
          </button>
          <button
            onClick={dismissInstallBanner}
            aria-label="Fermer le bandeau d'installation"
            className="w-7 h-7 rounded-lg text-neutral-400 hover:text-neutral-600 hover:bg-neutral-100 flex items-center justify-center transition-colors"
          >
            <X size={14} />
          </button>
        </div>
      </div>
    )
  }

  // ─── Instructions iOS ────────────────────────────────────────────────────
  if (isIOS && showIOSBanner) {
    return (
      <div className="fixed bottom-20 md:bottom-4 left-4 right-4 md:left-auto md:right-4 md:w-80 z-50 bg-white rounded-2xl shadow-xl border border-neutral-100 p-4 animate-slideUp">
        <div className="flex items-start justify-between mb-3">
          <p className="text-sm font-semibold text-neutral-900">Installer Dinthialma</p>
          <button
            onClick={dismissIOSBanner}
            aria-label="Fermer"
            className="w-6 h-6 rounded-lg text-neutral-400 hover:text-neutral-600 flex items-center justify-center"
          >
            <X size={13} />
          </button>
        </div>
        <p className="text-xs text-neutral-500 mb-3">
          Ajoutez l'app à votre écran d'accueil pour un accès rapide.
        </p>
        <div className="flex items-center gap-2 text-xs text-neutral-700">
          <span className="flex items-center gap-1">
            <span>1.</span>
            <Share size={13} className="text-blue-500" />
            <span>Appuyez sur</span>
            <span className="font-semibold text-blue-500">Partager</span>
          </span>
        </div>
        <p className="text-xs text-neutral-700 mt-1">
          2. Puis <span className="font-semibold">"Sur l'écran d'accueil"</span>
        </p>
      </div>
    )
  }

  return null
}
