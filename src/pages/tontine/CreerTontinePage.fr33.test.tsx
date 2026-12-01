/**
 * FR33 — Création : ouverture des tours (défaut A_LA_DATE) et remise automatique (rotative, défaut non).
 * Les valeurs par défaut du backend ne sont pas envoyées (corps inchangé, voir les tests [caractérisation]) ;
 * seul un choix différent part dans `POST /v1/tontines`.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { screen, within, waitFor, fireEvent } from '@testing-library/react'
import { Routes, Route } from 'react-router-dom'
import { http } from 'msw'
import { API, ok } from '@/test/msw/api'
import { server } from '@/test/msw/server'
import { renderWithProviders } from '@/test/render'
import { creerJwt } from '@/test/auth'
import { uneTontine } from '@/test/factories/tontine'
import { UserRole } from '@/types/common'
import { CreerTontinePage } from './CreerTontinePage'

type Corps = Record<string, unknown>

const A_LA_DATE = 'Chaque tour s’ouvre à sa date, même si le précédent n’est pas remis'
const A_LA_REMISE = 'Le tour suivant s’ouvre quand le précédent est remis'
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
const principal = (nom: string) => screen.getAllByRole('button', { name: nom })[0]

/** Rotative jusqu'à l'étape 3, options ouvertes */
async function optionsRotative(user: User) {
  await user.click(screen.getByRole('radio', { name: 'Tontine classique' }))
  await user.click(principal('Continuer'))
  await user.click(principal('Continuer'))
  await user.click(screen.getByRole('button', { name: 'Plus d\'options' }))
}

/** Épargne (Mariage) à l'étape 2, date de l'événement saisie, options ouvertes */
async function optionsEpargne(user: User) {
  await user.click(screen.getByRole('radio', { name: 'Mariage' }))
  await user.click(principal('Continuer'))
  fireEvent.change(screen.getByLabelText('Événement'), { target: { value: '2027-06-15' } })
  await user.click(screen.getByRole('button', { name: 'Plus d\'options' }))
}

async function creer(user: User) {
  while (!screen.queryByRole('heading', { name: 'Récapitulatif' })) await user.click(principal('Continuer'))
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
    await optionsRotative(user)

    const groupe = screen.getByRole('radiogroup', { name: 'Ouverture des tours' })
    expect(within(groupe).getByRole('radio', { name: A_LA_DATE })).toHaveAttribute('aria-checked', 'true')
    expect(screen.getByRole('switch', { name: REMISE_AUTO })).toHaveAttribute('aria-checked', 'false')
    await creer(user)

    await waitFor(() => expect(envois).toHaveLength(1))
    expect(envois[0]).not.toHaveProperty('ouvertureTours')
    expect(envois[0]).not.toHaveProperty('remiseAutomatique')
  })

  it('choix différents : ouvertureTours A_LA_REMISE et remiseAutomatique true envoyés', async () => {
    const { envois } = creation()
    const { user } = afficher()
    await optionsRotative(user)

    await user.click(screen.getByRole('radio', { name: A_LA_REMISE }))
    await user.click(screen.getByRole('switch', { name: REMISE_AUTO }))
    expect(screen.getByRole('switch', { name: REMISE_AUTO })).toHaveAttribute('aria-checked', 'true')
    await creer(user)

    await waitFor(() => expect(envois).toHaveLength(1))
    expect(envois[0]).toMatchObject({ tontineType: 'ROTATIVE', ouvertureTours: 'A_LA_REMISE', remiseAutomatique: true })
  })
})

describe('FR33 CreerTontinePage — épargne', () => {
  it('ouverture proposée avec la précision sur la répartition, sans remise automatique', async () => {
    creation()
    const { user } = afficher()
    await optionsEpargne(user)

    expect(screen.getByRole('radio', { name: A_LA_DATE })).toHaveAttribute('aria-checked', 'true')
    expect(screen.getByText('L’app ouvre chaque jour (ou chaque période) toute seule ; la répartition finale reste manuelle')).toBeInTheDocument()
    expect(screen.queryByRole('switch', { name: REMISE_AUTO })).not.toBeInTheDocument()
  })

  it('A_LA_REMISE choisi : envoyé, sans remiseAutomatique', async () => {
    const { envois } = creation()
    const { user } = afficher()
    await optionsEpargne(user)

    await user.click(screen.getByRole('radio', { name: A_LA_REMISE }))
    expect(screen.queryByText(/la répartition finale reste manuelle/)).not.toBeInTheDocument()
    await creer(user)

    await waitFor(() => expect(envois).toHaveLength(1))
    expect(envois[0]).toMatchObject({ tontineType: 'EVENEMENTIELLE', ouvertureTours: 'A_LA_REMISE' })
    expect(envois[0]).not.toHaveProperty('remiseAutomatique')
  })
})
