/**
 * FR38 → FR40 — Assistant de création (/creer) : écrans sans défilement, boutons en bas.
 * La mise à jour est automatique (FR40) ; pendant l'assistant elle est différée et seul un petit
 * bandeau en haut l'annonce. Pas de bandeau d'installation sur ces écrans.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { act, screen } from '@testing-library/react'
import { renderWithProviders } from '@/test/render'
import { reinitialiserInstallation } from '@/pwa/installPrompt'
import { reinitialiserMiseAJour } from '@/pwa/miseAJour'
import { PWABanner } from './PWABanner'

function nouveauServiceWorker() {
  const sw = new EventTarget() as EventTarget & { controller: object | null }
  sw.controller = {}
  Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: sw })
  return sw
}

beforeEach(() => {
  vi.mocked(window.location.reload).mockClear()
  reinitialiserInstallation()
  reinitialiserMiseAJour()
  localStorage.clear()
})

afterEach(() => {
  Reflect.deleteProperty(navigator, 'serviceWorker')
  window.location.pathname = '/'
})

describe('FR38 PWABanner — assistant de création', () => {
  it('nouvelle version pendant /creer : pas de rechargement, petit bandeau d’information', () => {
    const sw = nouveauServiceWorker()
    window.location.pathname = '/creer'
    renderWithProviders(<PWABanner />, { route: '/creer' })

    act(() => { sw.dispatchEvent(new Event('controllerchange')) })

    expect(window.location.reload).not.toHaveBeenCalled()
    expect(screen.getByText(/Nouvelle version prête/)).toBeInTheDocument()
    expect(screen.queryByText('Nouvelle version disponible')).not.toBeInTheDocument()
  })

  it('installation possible pendant /creer : pas de bandeau d’installation', () => {
    act(() => { window.dispatchEvent(new Event('beforeinstallprompt', { cancelable: true })) })
    renderWithProviders(<PWABanner />, { route: '/creer' })

    expect(screen.queryByText('Installer Dinthialma')).not.toBeInTheDocument()
  })

  it('ailleurs : le bandeau d’installation s’affiche', () => {
    act(() => { window.dispatchEvent(new Event('beforeinstallprompt', { cancelable: true })) })
    renderWithProviders(<PWABanner />, { route: '/accueil' })

    expect(screen.getByText('Installer Dinthialma')).toBeInTheDocument()
  })
})
