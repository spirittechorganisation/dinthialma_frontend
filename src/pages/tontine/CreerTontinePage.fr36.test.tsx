/**
 * FR36 — Règle de retrait choisie à la création (B56, `CreateTontineRequest.regleRetrait`) :
 * épargne, « Retirer avant la fin ? » Oui (LIBRE, défaut) / Non (INTERDIT).
 * Le défaut du backend (LIBRE) n'est pas envoyé (corps inchangé, voir les tests [caractérisation]) ; jamais en rotative.
 * FR38 : la question est sur l'écran « Jusqu'à quand ? » (dates et limite de paiement), texte raccourci.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { screen, waitFor, within, fireEvent } from '@testing-library/react'
import { Routes, Route } from 'react-router-dom'
import { http } from 'msw'
import { API, ok } from '@/test/msw/api'
import { server } from '@/test/msw/server'
import { renderWithProviders } from '@/test/render'
import { creerJwt } from '@/test/auth'
import { uneTontine } from '@/test/factories/tontine'
import { choisirObjectif, continuer, passerMoyens, principal } from '@/test/pilotes/creation'
import { UserRole } from '@/types/common'
import { CreerTontinePage } from './CreerTontinePage'

type Corps = Record<string, unknown>
const QUESTION = 'Les membres peuvent-ils retirer leur argent avant la fin ?'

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

/** Épargne « Mariage » jusqu'à l'écran « Jusqu'à quand ? », date de l'événement saisie */
async function epargne(user: User) {
  await choisirObjectif(user, 'Mariage')
  await continuer(user)
  fireEvent.change(screen.getByLabelText('Événement'), { target: { value: '2027-06-15' } })
}

/** De « Jusqu'à quand ? » à la création */
async function creer(user: User) {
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

describe('FR36 CreerTontinePage — règle de retrait', () => {
  it('épargne : question posée, « Oui » par défaut, rien de plus dans le corps', async () => {
    const { envois } = creation()
    const { user } = afficher()
    await epargne(user)

    const groupe = screen.getByRole('radiogroup', { name: QUESTION })
    expect(within(groupe).getByRole('radio', { name: 'Oui' })).toHaveAttribute('aria-checked', 'true')
    expect(screen.getByText(/Fixée au démarrage\./)).toBeInTheDocument()
    await creer(user)

    await waitFor(() => expect(envois).toHaveLength(1))
    expect(envois[0]).not.toHaveProperty('regleRetrait')
  })

  it('« Non » : regleRetrait INTERDIT envoyé, avec l’explication', async () => {
    const { envois } = creation()
    const { user } = afficher()
    await epargne(user)

    await user.click(within(screen.getByRole('radiogroup', { name: QUESTION })).getByRole('radio', { name: 'Non' }))
    expect(screen.getByText(/Chacun récupère tout à la répartition finale\./)).toBeInTheDocument()
    await creer(user)

    await waitFor(() => expect(envois).toHaveLength(1))
    expect(envois[0]).toMatchObject({ tontineType: 'EVENEMENTIELLE', regleRetrait: 'INTERDIT' })
  })

  it('rotative : question non posée', async () => {
    const { user } = afficher()
    await choisirObjectif(user, 'Tontine classique')

    expect(screen.queryByRole('radiogroup', { name: QUESTION })).not.toBeInTheDocument()
    await continuer(user)
    expect(screen.queryByRole('radiogroup', { name: QUESTION })).not.toBeInTheDocument()
    await continuer(user)
    expect(screen.queryByRole('radiogroup', { name: QUESTION })).not.toBeInTheDocument()
  })
})
