/**
 * FR07 — « Qui voit la caisse ? » dans l'assistant (B29) : un écran après « Comment reçoivent-ils l'argent ? »,
 * « Tous les membres » par défaut (non envoyé, défaut du backend) ; « Seulement moi » → visibiliteCaisse GESTIONNAIRE.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { screen, waitFor } from '@testing-library/react'
import { Routes, Route } from 'react-router-dom'
import { http } from 'msw'
import { API, ok } from '@/test/msw/api'
import { server } from '@/test/msw/server'
import { renderWithProviders } from '@/test/render'
import { creerJwt } from '@/test/auth'
import { uneTontine } from '@/test/factories/tontine'
import { choisir, choisirObjectif, continuer, principal, titreEcran } from '@/test/pilotes/creation'
import { UserRole } from '@/types/common'
import { CreerTontinePage } from './CreerTontinePage'

type Corps = Record<string, unknown>

function afficher() {
  const envois: Corps[] = []
  server.use(
    http.post(`${API}/v1/tontines`, async ({ request }) => {
      envois.push((await request.json()) as Corps)
      return ok(uneTontine({ id: 't-new' }))
    }),
    http.post(`${API}/v1/auth/refresh`, () => ok({ access_token: creerJwt([UserRole.ADMIN, UserRole.MEMBER]), refresh_token: 'r2' })),
  )
  const rendu = renderWithProviders(<Routes><Route path="/creer" element={<CreerTontinePage />} /></Routes>, { route: '/creer', auth: 'membre' })
  return { ...rendu, envois }
}

type User = ReturnType<typeof afficher>['user']

/** Rotative « Tontine classique », réglages recommandés, jusqu'à « Qui voit la caisse ? » */
async function jusquALaCaisse(user: User) {
  await choisirObjectif(user, 'Tontine classique')
  // montant, calendrier, jackpot, commission, paiement, réception
  for (let i = 0; i < 6; i++) await continuer(user)
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-23T10:00:00Z'))
  Object.defineProperty(navigator, 'onLine', { configurable: true, value: true })
})
afterEach(() => { vi.useRealTimers() })

describe('FR07 CreerTontinePage — qui voit la caisse', () => {
  it('écran après la réception, « Tous les membres » par défaut ; rien de plus dans le corps', async () => {
    const { user, envois } = afficher()
    await jusquALaCaisse(user)

    expect(titreEcran()).toBe('Qui voit la caisse ?')
    expect(screen.getByRole('radio', { name: /Tous les membres/ })).toHaveAttribute('aria-checked', 'true')
    await continuer(user)
    expect(titreEcran()).toBe('Récapitulatif')
    expect(screen.getByText('Caisse visible par tous les membres.')).toBeInTheDocument()
    await user.click(principal('Créer la tontine'))

    await waitFor(() => expect(envois).toHaveLength(1))
    expect(envois[0]).not.toHaveProperty('visibiliteCaisse')
  })

  it('« Seulement moi » : visibiliteCaisse GESTIONNAIRE envoyé, rappelé au récapitulatif', async () => {
    const { user, envois } = afficher()
    await jusquALaCaisse(user)

    await choisir(user, 'Qui voit la caisse ?', /Seulement moi/)
    await continuer(user)
    expect(screen.getByText('Caisse visible par vous seul.')).toBeInTheDocument()
    await user.click(principal('Créer la tontine'))

    await waitFor(() => expect(envois).toHaveLength(1))
    expect(envois[0].visibiliteCaisse).toBe('GESTIONNAIRE')
  })
})
