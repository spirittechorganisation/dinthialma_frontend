/**
 * FR36 — Règle de retrait choisie à la création (B56, `CreateTontineRequest.regleRetrait`) :
 * épargne, à l'étape des règles, « Les membres peuvent-ils retirer leur argent avant la fin ? » Oui (LIBRE, défaut) / Non (INTERDIT).
 * Le défaut du backend (LIBRE) n'est pas envoyé (corps inchangé, voir les tests [caractérisation]) ; jamais en rotative.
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
const principal = (nom: string) => screen.getAllByRole('button', { name: nom })[0]

async function epargne(user: User) {
  await user.click(screen.getByRole('radio', { name: 'Mariage' }))
  await user.click(principal('Continuer'))
  fireEvent.change(screen.getByLabelText('Événement'), { target: { value: '2027-06-15' } })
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

afterEach(() => { vi.useRealTimers() })

describe('FR36 CreerTontinePage — règle de retrait', () => {
  it('épargne : question posée, « Oui » par défaut, rien de plus dans le corps', async () => {
    const { envois } = creation()
    const { user } = afficher()
    await epargne(user)

    const groupe = screen.getByRole('radiogroup', { name: QUESTION })
    expect(within(groupe).getByRole('radio', { name: 'Oui' })).toHaveAttribute('aria-checked', 'true')
    expect(screen.getByText('Convenue avec les membres : elle ne pourra plus changer une fois l’épargne démarrée.')).toBeInTheDocument()
    await creer(user)

    await waitFor(() => expect(envois).toHaveLength(1))
    expect(envois[0]).not.toHaveProperty('regleRetrait')
  })

  it('« Non » : regleRetrait INTERDIT envoyé, avec l’explication', async () => {
    const { envois } = creation()
    const { user } = afficher()
    await epargne(user)

    await user.click(within(screen.getByRole('radiogroup', { name: QUESTION })).getByRole('radio', { name: 'Non' }))
    expect(screen.getByText('Personne ne retire avant la fin : chacun récupère tout ce qu’il a cotisé à la répartition finale.')).toBeInTheDocument()
    await creer(user)

    await waitFor(() => expect(envois).toHaveLength(1))
    expect(envois[0]).toMatchObject({ tontineType: 'EVENEMENTIELLE', regleRetrait: 'INTERDIT' })
  })

  it('rotative : question non posée', async () => {
    const { user } = afficher()
    await user.click(screen.getByRole('radio', { name: 'Tontine classique' }))
    await user.click(principal('Continuer'))

    expect(screen.queryByRole('radiogroup', { name: QUESTION })).not.toBeInTheDocument()
    await user.click(principal('Continuer'))
    expect(screen.queryByRole('radiogroup', { name: QUESTION })).not.toBeInTheDocument()
  })
})
