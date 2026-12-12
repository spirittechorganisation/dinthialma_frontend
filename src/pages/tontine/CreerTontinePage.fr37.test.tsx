/**
 * FR37 — Création d'une épargne : plus de choix d'ouverture des périodes (le défaut du backend, ouverture
 * automatique, s'applique) et jamais d'`ouvertureTours` dans le corps, même après un choix fait en rotative
 * avant de changer de type. La rotative garde son choix (CreerTontinePage.fr33.test.tsx).
 * FR38 : navigation adaptée à l'assistant sans défilement.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { screen, waitFor, fireEvent } from '@testing-library/react'
import { Routes, Route } from 'react-router-dom'
import { http } from 'msw'
import { API, ok } from '@/test/msw/api'
import { server } from '@/test/msw/server'
import { renderWithProviders } from '@/test/render'
import { creerJwt } from '@/test/auth'
import { uneTontine } from '@/test/factories/tontine'
import { choisir, choisirObjectif, continuer, passerMoyens, principal, titreEcran } from '@/test/pilotes/creation'
import { UserRole } from '@/types/common'
import { CreerTontinePage } from './CreerTontinePage'

type Corps = Record<string, unknown>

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

/** De « Jusqu'à quand ? » (date de l'événement saisie) à la création */
async function creerEpargne(user: User) {
  fireEvent.change(screen.getByLabelText('Événement'), { target: { value: '2027-06-15' } })
  await continuer(user) // jusqu'à quand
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

afterEach(() => { vi.useRealTimers() })

describe('FR37 CreerTontinePage — épargne', () => {
  it('aucun choix d’ouverture des tours ; ouvertureTours absent du corps', async () => {
    const { envois } = creation()
    const { user } = afficher()
    await choisirObjectif(user, 'Mariage')
    await continuer(user)

    expect(titreEcran()).toBe('Jusqu’à quand ?')
    expect(screen.queryByRole('radiogroup', { name: 'Comment s’ouvrent les tours ?' })).not.toBeInTheDocument()
    expect(screen.queryByRole('radiogroup', { name: 'Réglages des tours' })).not.toBeInTheDocument()
    expect(screen.queryByText(/après la remise/)).not.toBeInTheDocument()
    await creerEpargne(user)

    await waitFor(() => expect(envois).toHaveLength(1))
    expect(envois[0]).toMatchObject({ tontineType: 'EVENEMENTIELLE' })
    expect(envois[0]).not.toHaveProperty('ouvertureTours')
  })

  it('choix « après la remise » fait en rotative puis passage en épargne : ouvertureTours toujours absent', async () => {
    const { envois } = creation()
    const { user } = afficher()
    await choisirObjectif(user, 'Autre chose', 'Chacun son tour')
    await continuer(user) // montant et rythme
    await continuer(user) // membres et calendrier
    await choisir(user, 'Réglages des tours', 'Personnaliser')
    await continuer(user) // jackpot
    await continuer(user) // gagnants
    await user.click(screen.getByRole('radio', { name: 'Tout seuls, après la remise' }))

    // Retour jusqu'à l'écran du type : ouverture → gagnants → jackpot → calendrier → montant → type
    for (let i = 0; i < 5; i++) await user.click(screen.getByRole('button', { name: 'Retour' }))
    await choisir(user, 'Type', 'Pour un événement')
    await continuer(user)
    await continuer(user)
    await creerEpargne(user)

    await waitFor(() => expect(envois).toHaveLength(1))
    expect(envois[0]).toMatchObject({ tontineType: 'EVENEMENTIELLE' })
    expect(envois[0]).not.toHaveProperty('ouvertureTours')
    expect(envois[0]).not.toHaveProperty('remiseAutomatique')
  })
})
