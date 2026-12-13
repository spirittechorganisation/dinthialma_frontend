/**
 * FR40 — Installation de la PWA : état unique, capturé AVANT le rendu React.
 *
 * Chrome n'émet `beforeinstallprompt` qu'une fois, tôt au chargement. Écouté dans un composant,
 * l'événement est perdu si le composant est monté après (ex. arrivée directe sur Paramètres) :
 * « Installer » n'apparaissait pas. Ce module est importé en tête de main.tsx : il écoute dès le
 * démarrage, garde l'événement et prévient ses abonnés (PWAProvider, via useSyncExternalStore).
 */

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

export interface EtatInstallation {
  /** Événement natif gardé pour plus tard ; null si le navigateur ne propose pas l'installation */
  evenement: BeforeInstallPromptEvent | null
  /** L'app tourne déjà en mode installé (standalone) ou vient d'être installée */
  installee: boolean
}

/** Plateforme, pour choisir le mode d'installation (iOS n'a pas l'API beforeinstallprompt) */
export function detecterPlateforme(): 'ios' | 'android' | 'desktop' {
  const ua = navigator.userAgent
  if (/iPad|iPhone|iPod/.test(ua) && !(window as Window & { MSStream?: unknown }).MSStream) return 'ios'
  if (/Android/i.test(ua)) return 'android'
  return 'desktop'
}

/** true si l'app tourne déjà en mode standalone (PWA installée) */
export function detecterInstallee(): boolean {
  try {
    return (
      window.matchMedia('(display-mode: standalone)').matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true
    )
  } catch {
    return false
  }
}

let etat: EtatInstallation = { evenement: null, installee: detecterInstallee() }
const abonnes = new Set<() => void>()
let ecoute = false

function publier(suivant: EtatInstallation) {
  etat = suivant
  abonnes.forEach((f) => f())
}

function surBeforeInstallPrompt(e: Event) {
  // Empêche la mini-barre native : l'app propose l'installation au bon moment (bandeau, Paramètres)
  e.preventDefault()
  publier({ ...etat, evenement: e as BeforeInstallPromptEvent })
}

function surAppInstallee() {
  publier({ evenement: null, installee: true })
}

/** Branche les écouteurs une seule fois (appelé au chargement du module) */
export function demarrerCaptureInstallation(): void {
  if (ecoute || typeof window === 'undefined') return
  ecoute = true
  window.addEventListener('beforeinstallprompt', surBeforeInstallPrompt)
  window.addEventListener('appinstalled', surAppInstallee)
}

demarrerCaptureInstallation()

/** Instantané courant (stable tant que rien ne change : compatible useSyncExternalStore) */
export function lireEtatInstallation(): EtatInstallation {
  return etat
}

export function abonnerInstallation(f: () => void): () => void {
  abonnes.add(f)
  return () => { abonnes.delete(f) }
}

/** Ouvre la fenêtre native d'installation (Android, Chrome / Edge desktop) */
export async function lancerInstallation(): Promise<void> {
  const evenement = etat.evenement
  if (!evenement) return
  await evenement.prompt()
  const { outcome } = await evenement.userChoice
  // L'événement ne sert qu'une fois : Chrome en émettra un nouveau s'il le juge utile
  publier({ evenement: null, installee: etat.installee || outcome === 'accepted' })
}

/** Tests uniquement : repart d'un état vierge */
export function reinitialiserInstallation(): void {
  publier({ evenement: null, installee: detecterInstallee() })
}
