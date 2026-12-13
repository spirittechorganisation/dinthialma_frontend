/**
 * FR33 — Création : ouverture des tours (défaut A_LA_DATE) et remise automatique (rotative, défaut non).
 * Les valeurs par défaut du backend ne sont pas envoyées (corps inchangé, voir les tests [caractérisation]) ;
 * seul un choix différent part dans `POST /v1/tontines`.
 * Épargne : plus de choix depuis FR37, `ouvertureTours` n'est jamais envoyé ; voir CreerTontinePage.fr37.test.tsx.
 * FR38 : les deux réglages sont sur les écrans « Personnaliser » (« Comment s'ouvrent les tours ? », puis
 * « Quand remettre le jackpot ? »).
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
import { choisir, choisirObjectif, continuer, passerMoyens, principal } from '@/test/pilotes/creation'
import { UserRole } from '@/types/common'
import { CreerTontinePage } from './CreerTontinePage'

type Corps = Record<string, unknown>

const A_LA_DATE = 'Tout seuls, à leur date'
const A_LA_REMISE = 'Tout seuls, après la remise'
const REMISE_AUTO = 'Remettre le jackpot automatiquement à l’échéance, avec l’option de remise par défaut'

function creation() {
  const envois: Corps[] = []
  server.use(
    http.post(`${API}/v1/tontines`, async ({ request }) => {
      envois.push((await request.json()) as Corps)
      return ok(uneTontine({ id: 't-new' }))
    }),
    http.post(`${API}/v1/auth/refresh`, () => ok({ access_token: creerJwt([UserRole.ADMIN, UserRole.MEMBER]), refresh_token: 'r2' })),
  )
  return { envois }
}

function afficher() {
  return renderWithProviders(
    <Routes><Route path="/creer" element={<CreerTontinePage />} /></Routes>,
    { route: '/creer', auth: 'membre' },
  )
}

type User = ReturnType<typeof afficher>['user']

/** Rotative jusqu'à « Comment s'ouvrent les tours ? » (« Personnaliser ») */
async function ouvertureRotative(user: User) {
  await choisirObjectif(user, 'Tontine classique')
  await continuer(user) // montant et rythme
  await continuer(user) // membres et calendrier
  await choisir(user, 'Réglages des tours', 'Personnaliser')
  await continuer(user) // jackpot
  await continuer(user) // gagnants
}

/** De « Quand remettre le jackpot ? » à la création */
async function creer(user: User) {
  await continuer(user) // remise
  await continuer(user) // commission
  await passerMoyens(user) // FR39 : moyens de paiement et de réception
  await user.click(principal('Créer la tontine'))
  await screen.findByText('Tontine créée ✓')
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-11-20T10:00:00Z'))
  Object.defineProperty(navigator, 'onLine', { configurable: true, value: true })
})

afterEach(() => {
  vi.useRealTimers()
})

describe('FR33 CreerTontinePage — rotative', () => {
  it('par défaut : chaque tour s’ouvre à sa date, pas de remise automatique, rien de plus dans le corps', async () => {
    const { envois } = creation()
    const { user } = afficher()
    await ouvertureRotative(user)

    expect(screen.getByRole('radio', { name: A_LA_DATE })).toHaveAttribute('aria-checked', 'true')
    await continuer(user)
    expect(screen.getByRole('switch', { name: REMISE_AUTO })).toHaveAttribute('aria-checked', 'false')
    await creer(user)

    await waitFor(() => expect(envois).toHaveLength(1))
    expect(envois[0]).not.toHaveProperty('ouvertureTours')
    expect(envois[0]).not.toHaveProperty('remiseAutomatique')
  })

  it('choix différents : ouvertureTours A_LA_REMISE et remiseAutomatique true envoyés', async () => {
    const { envois } = creation()
    const { user } = afficher()
    await ouvertureRotative(user)

    await user.click(screen.getByRole('radio', { name: A_LA_REMISE }))
    await continuer(user)
    await user.click(screen.getByRole('switch', { name: REMISE_AUTO }))
    expect(screen.getByRole('switch', { name: REMISE_AUTO })).toHaveAttribute('aria-checked', 'true')
    await creer(user)

    await waitFor(() => expect(envois).toHaveLength(1))
    expect(envois[0]).toMatchObject({ tontineType: 'ROTATIVE', ouvertureTours: 'A_LA_REMISE', remiseAutomatique: true })
  })
})
