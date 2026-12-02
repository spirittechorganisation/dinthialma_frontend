/**
 * FR38 — Bandeau « Nouvelle version disponible » masqué pendant l'assistant de création (/creer) : fixé en bas,
 * il couvrirait l'écran sans défilement, et le toucher recharge l'app (saisie perdue). Il revient dès la sortie.
 */
import { describe, it, expect, vi, afterEach } from 'vitest'
import { screen } from '@testing-library/react'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { renderWithProviders } from '@/test/render'
import { PWABanner } from './PWABanner'

function nouvelleVersionPrete() {
  vi.mocked(useRegisterSW).mockReturnValue({
    needRefresh: [true, vi.fn()],
    offlineReady: [false, vi.fn()],
    updateServiceWorker: vi.fn(),
  } as unknown as ReturnType<typeof useRegisterSW>)
}

afterEach(() => {
  vi.mocked(useRegisterSW).mockReturnValue({
    needRefresh: [false, vi.fn()],
    offlineReady: [false, vi.fn()],
    updateServiceWorker: vi.fn(),
  } as unknown as ReturnType<typeof useRegisterSW>)
})

describe('FR38 PWABanner — assistant de création', () => {
  it('nouvelle version prête, sur /creer : pas de bandeau', () => {
    nouvelleVersionPrete()
    renderWithProviders(<PWABanner />, { route: '/creer' })

    expect(screen.queryByText('Nouvelle version disponible')).not.toBeInTheDocument()
  })

  it('ailleurs : le bandeau s’affiche', () => {
    nouvelleVersionPrete()
    renderWithProviders(<PWABanner />, { route: '/accueil' })

    expect(screen.getByText('Nouvelle version disponible')).toBeInTheDocument()
  })
})
