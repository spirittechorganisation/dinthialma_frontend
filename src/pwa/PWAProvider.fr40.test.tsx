/**
 * FR40 — Mise à jour automatique et installation fiables.
 * - un seul useRegisterSW pour toute l'app ;
 * - beforeinstallprompt capté avant le montage des écrans ;
 * - ✕ du bandeau Android mémorisé, Paramètres propose toujours l'installation ;
 * - rechargement immédiat, différé pendant une saisie, sans boucle ;
 * - vérification au retour au premier plan ; filet de sécurité /version.json.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { act, render, screen } from '@testing-library/react'
import { useNavigate } from 'react-router-dom'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { renderWithProviders } from '@/test/render'
import { usePWA } from '@/hooks/usePWA'
import { PWABanner } from '@/components/shared/PWABanner'
import { InstallSheet } from '@/components/shared/InstallSheet'
import { PWAProvider, DELAI_AVANT_PURGE_MS } from './PWAProvider'
import { reinitialiserInstallation } from './installPrompt'
import { reinitialiserMiseAJour } from './miseAJour'

type OptionsSW = NonNullable<Parameters<typeof useRegisterSW>[0]>

const valeurNeutre = {
  needRefresh: [false, vi.fn()],
  offlineReady: [false, vi.fn()],
  updateServiceWorker: vi.fn(),
} as unknown as ReturnType<typeof useRegisterSW>

/** Options passées à useRegisterSW au dernier appel (pour déclencher onRegisteredSW / onNeedReload) */
let optionsSW: OptionsSW = {}

/** Service worker simulé : EventTarget avec un contrôleur (page déjà contrôlée par l'ancien SW) */
function simulerServiceWorker(controleeAuDemarrage = true) {
  const sw = new EventTarget() as EventTarget & {
    controller: object | null
    getRegistrations: ReturnType<typeof vi.fn>
  }
  sw.controller = controleeAuDemarrage ? {} : null
  sw.getRegistrations = vi.fn().mockResolvedValue([])
  Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: sw })
  return sw
}

function emettreBeforeInstallPrompt() {
  const e = new Event('beforeinstallprompt', { cancelable: true }) as Event & {
    prompt: () => Promise<void>
    userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
  }
  e.prompt = vi.fn().mockResolvedValue(undefined)
  e.userChoice = Promise.resolve({ outcome: 'dismissed' })
  act(() => { window.dispatchEvent(e) })
  return e
}

function versionServeur(build: string) {
  return vi.spyOn(globalThis, 'fetch').mockResolvedValue(
    new Response(JSON.stringify({ version: '0.0.1', build }), { status: 200, headers: { 'Content-Type': 'application/json' } }),
  )
}

function Etat({ nom }: { nom: string }) {
  const { canInstall, modeInstall } = usePWA()
  return <p>{`${nom} : ${canInstall ? 'installable' : modeInstall}`}</p>
}

function BoutonSortir() {
  const navigate = useNavigate()
  return <button onClick={() => navigate('/accueil')}>Sortir</button>
}

beforeEach(() => {
  optionsSW = {}
  vi.mocked(useRegisterSW).mockImplementation((options) => {
    optionsSW = options ?? {}
    return valeurNeutre
  })
  vi.mocked(window.location.reload).mockClear()
  window.location.pathname = '/'
  reinitialiserInstallation()
  reinitialiserMiseAJour()
  localStorage.clear()
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.mocked(useRegisterSW).mockReset()
  vi.mocked(useRegisterSW).mockReturnValue(valeurNeutre)
  Reflect.deleteProperty(navigator, 'serviceWorker')
  window.location.pathname = '/'
})

describe('FR40 — un seul état PWA', () => {
  it('useRegisterSW n’est appelé qu’une fois, même avec plusieurs lecteurs de usePWA', () => {
    render(
      <PWAProvider>
        <Etat nom="Accueil" />
        <Etat nom="Paramètres" />
        <Etat nom="Feuille" />
      </PWAProvider>,
    )

    expect(screen.getAllByText(/ : /)).toHaveLength(3)
    expect(useRegisterSW).toHaveBeenCalledTimes(1)
  })

  it('beforeinstallprompt émis avant le montage : « Installer » disponible dans les écrans montés ensuite', () => {
    emettreBeforeInstallPrompt()

    render(<PWAProvider><Etat nom="Paramètres" /></PWAProvider>)

    expect(screen.getByText('Paramètres : installable')).toBeInTheDocument()
  })

  it('sans événement d’installation, hors iOS : non pris en charge', () => {
    render(<PWAProvider><Etat nom="Paramètres" /></PWAProvider>)

    expect(screen.getByText('Paramètres : unsupported')).toBeInTheDocument()
  })
})

describe('FR40 — bandeau d’installation Android', () => {
  it('✕ masque le bandeau, le mémorise ; l’installation reste proposée dans Paramètres', async () => {
    emettreBeforeInstallPrompt()
    const { user, unmount } = renderWithProviders(<PWABanner />, { route: '/accueil' })
    expect(screen.getByText('Installer Dinthialma')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Fermer le bandeau d\'installation' }))

    expect(screen.queryByText('Installer Dinthialma')).not.toBeInTheDocument()
    expect(localStorage.getItem('dinthialma-install-banner-dismissed')).not.toBeNull()

    // Réouverture de l'app : le bandeau reste fermé, la feuille de Paramètres propose toujours l'installation
    unmount()
    renderWithProviders(<><PWABanner /><InstallSheet isOpen onClose={() => {}} /></>, { route: '/accueil' })
    expect(screen.queryByText('Installer Dinthialma')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Installer maintenant/ })).toBeInTheDocument()
  })

  it('« Installer » ouvre la fenêtre native', async () => {
    const evenement = emettreBeforeInstallPrompt()
    const { user } = renderWithProviders(<PWABanner />, { route: '/accueil' })

    await user.click(screen.getByRole('button', { name: 'Installer' }))

    expect(evenement.prompt).toHaveBeenCalledTimes(1)
  })
})

describe('FR40 — rechargement automatique', () => {
  it('ailleurs qu’une saisie : rechargement immédiat, une seule fois (pas de boucle)', () => {
    const sw = simulerServiceWorker()
    window.location.pathname = '/accueil'
    renderWithProviders(<PWABanner />, { route: '/accueil' })

    act(() => {
      sw.dispatchEvent(new Event('controllerchange'))
      optionsSW.onNeedReload?.()
      sw.dispatchEvent(new Event('controllerchange'))
    })

    expect(window.location.reload).toHaveBeenCalledTimes(1)
  })

  it('première visite (page non contrôlée) : la prise de contrôle ne recharge pas', () => {
    const sw = simulerServiceWorker(false)
    window.location.pathname = '/accueil'
    renderWithProviders(<PWABanner />, { route: '/accueil' })

    act(() => { sw.dispatchEvent(new Event('controllerchange')) })

    expect(window.location.reload).not.toHaveBeenCalled()
  })

  it('sur /creer : rechargement différé, petit bandeau, appliqué à la sortie de la saisie', async () => {
    const sw = simulerServiceWorker()
    window.location.pathname = '/creer'
    const { user } = renderWithProviders(<><PWABanner /><BoutonSortir /></>, { route: '/creer' })

    act(() => { sw.dispatchEvent(new Event('controllerchange')) })

    expect(window.location.reload).not.toHaveBeenCalled()
    expect(screen.getByRole('status')).toHaveTextContent('Nouvelle version prête — elle s\'appliquera à la fin de votre saisie')

    window.location.pathname = '/accueil'
    await user.click(screen.getByRole('button', { name: 'Sortir' }))

    expect(window.location.reload).toHaveBeenCalledTimes(1)
  })

  it('anti-boucle : pas de nouveau rechargement juste après un rechargement de mise à jour', () => {
    sessionStorage.setItem('dinthialma_maj_rechargement', String(Date.now()))
    const sw = simulerServiceWorker()
    window.location.pathname = '/accueil'
    renderWithProviders(<PWABanner />, { route: '/accueil' })

    act(() => { sw.dispatchEvent(new Event('controllerchange')) })

    expect(window.location.reload).not.toHaveBeenCalled()
  })
})

describe('FR40 — vérification des mises à jour', () => {
  it('update() au démarrage et au retour au premier plan', async () => {
    simulerServiceWorker()
    versionServeur(__BUILD_ID__)
    const registration = { installing: null, update: vi.fn().mockResolvedValue(undefined) }
    render(<PWAProvider><Etat nom="Accueil" /></PWAProvider>)

    await act(async () => { optionsSW.onRegisteredSW?.('/sw.js', registration as unknown as ServiceWorkerRegistration) })
    expect(registration.update).toHaveBeenCalledTimes(1)

    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' })
    await act(async () => { document.dispatchEvent(new Event('visibilitychange')) })
    expect(registration.update).toHaveBeenCalledTimes(2)

    await act(async () => { window.dispatchEvent(new Event('online')) })
    expect(registration.update).toHaveBeenCalledTimes(3)
    Reflect.deleteProperty(document, 'visibilityState')
  })

  it('/version.json annonce un autre build et rien ne change en 10 s : désinstallation des SW, caches vidés, rechargement', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'setInterval', 'clearInterval', 'Date'] })
    const sw = simulerServiceWorker()
    const ancien = { unregister: vi.fn().mockResolvedValue(true) }
    sw.getRegistrations.mockResolvedValue([ancien])
    versionServeur('2099-01-01T00:00:00.000Z')
    window.location.pathname = '/accueil'
    const registration = { installing: null, update: vi.fn().mockResolvedValue(undefined) }
    render(<PWAProvider><Etat nom="Accueil" /></PWAProvider>)

    await act(async () => { optionsSW.onRegisteredSW?.('/sw.js', registration as unknown as ServiceWorkerRegistration) })
    expect(window.location.reload).not.toHaveBeenCalled()

    await act(async () => { await vi.advanceTimersByTimeAsync(DELAI_AVANT_PURGE_MS) })

    expect(ancien.unregister).toHaveBeenCalledTimes(1)
    expect(window.location.reload).toHaveBeenCalledTimes(1)
  })

  it('/version.json différent mais le nouveau SW prend la main entre-temps : pas de purge', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'setInterval', 'clearInterval', 'Date'] })
    const sw = simulerServiceWorker()
    versionServeur('2099-01-01T00:00:00.000Z')
    window.location.pathname = '/accueil'
    const registration = { installing: null, update: vi.fn().mockResolvedValue(undefined) }
    render(<PWAProvider><Etat nom="Accueil" /></PWAProvider>)

    await act(async () => { optionsSW.onRegisteredSW?.('/sw.js', registration as unknown as ServiceWorkerRegistration) })
    act(() => { optionsSW.onNeedReload?.() })
    await act(async () => { await vi.advanceTimersByTimeAsync(DELAI_AVANT_PURGE_MS) })

    expect(sw.getRegistrations).not.toHaveBeenCalled()
    expect(window.location.reload).toHaveBeenCalledTimes(1)
  })

  it('même build que le serveur : ni purge ni rechargement', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'setInterval', 'clearInterval', 'Date'] })
    const sw = simulerServiceWorker()
    versionServeur(__BUILD_ID__)
    const registration = { installing: null, update: vi.fn().mockResolvedValue(undefined) }
    render(<PWAProvider><Etat nom="Accueil" /></PWAProvider>)

    await act(async () => { optionsSW.onRegisteredSW?.('/sw.js', registration as unknown as ServiceWorkerRegistration) })
    await act(async () => { await vi.advanceTimersByTimeAsync(DELAI_AVANT_PURGE_MS) })

    expect(sw.getRegistrations).not.toHaveBeenCalled()
    expect(window.location.reload).not.toHaveBeenCalled()
  })
})
