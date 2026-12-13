/**
 * FR39 — « Modifier le brouillon » : moyens de paiement et de réception (B57), mêmes écrans que la création,
 * présentés en tuiles. Rien n'est envoyé tant que les moyens et les numéros ne changent pas.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import { Routes, Route } from 'react-router-dom'
import { http } from 'msw'
import { API, ok } from '@/test/msw/api'
import { server } from '@/test/msw/server'
import { renderWithProviders } from '@/test/render'
import { uneTontine } from '@/test/factories/tontine'
import { TontineStatut } from '@/types/common'
import type { Tontine } from '@/types/tontine'
import { ModifierTontinePage } from './ModifierTontinePage'

function brouillon(surcharge: Partial<Tontine> = {}) {
  const envois: Record<string, unknown>[] = []
  server.use(
    http.get(`${API}/v1/tontines/t1`, () => ok(uneTontine({
      id: 't1', nom: 'Famille', statut: TontineStatut.BROUILLON, monRole: 'GESTIONNAIRE', montant: 5000,
      rythmeIntervalle: 1, rythmeUnite: 'MOIS', dateDebut: '2026-12-01', nombreMembres: 10, nombreMembresActuels: 3,
      nombreGagnants: 1, ordreBeneficiaire: 'ROTATION', cotisationsParTour: 1, declenchementJackpot: 'FIN_DU_TOUR',
      moyensPaiement: ['CASH', 'WAVE', 'ORANGE_MONEY'], moyensRemise: ['CASH', 'WAVE', 'ORANGE_MONEY'],
      numeroWave: '221700000001', numeroOrangeMoney: '221700000001', ...surcharge,
    }))),
    http.get(`${API}/v1/code-list/type/ORDRE_BENEFICIAIRE`, () => ok([])),
    http.put(`${API}/v1/tontines/t1`, async ({ request }) => {
      envois.push((await request.json()) as Record<string, unknown>)
      return ok(uneTontine({ id: 't1' }))
    }),
  )
  return { envois }
}

function afficher() {
  return renderWithProviders(
    <Routes>
      <Route path="/tontine/:id/modifier" element={<ModifierTontinePage />} />
      <Route path="/tontine/:id/reglages" element={<p>Réglages</p>} />
    </Routes>,
    { route: '/tontine/t1/modifier', auth: 'gestionnaire' },
  )
}

const tuile = (label: string) => screen.getByRole('button', { name: `Modifier : ${label}` })

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-11-22T10:00:00Z'))
  Object.defineProperty(navigator, 'onLine', { configurable: true, value: true })
})
afterEach(() => { vi.useRealTimers() })

describe('FR39 ModifierTontinePage — moyens de paiement', () => {
  it('deux tuiles : moyens pour payer et pour recevoir', async () => {
    brouillon({ moyensPaiement: ['CASH', 'WAVE'] })
    afficher()

    expect(await screen.findByRole('button', { name: 'Modifier : Paiement' })).toHaveTextContent('Espèces et Wave')
    expect(tuile('Réception')).toHaveTextContent('Espèces, Wave et Orange Money')
  })

  it('aucun changement : aucun champ de moyen envoyé', async () => {
    const { envois } = brouillon()
    const { user } = afficher()
    await user.click(await screen.findByRole('button', { name: 'Enregistrer' }))

    await waitFor(() => expect(envois).toHaveLength(1))
    for (const champ of ['moyensPaiement', 'moyensRemise', 'numeroWave', 'numeroOrangeMoney']) expect(envois[0]).not.toHaveProperty(champ)
  })

  it('moyens et numéro modifiés : envoyés', async () => {
    const { envois } = brouillon()
    const { user } = afficher()

    await user.click(await screen.findByRole('button', { name: 'Modifier : Paiement' }))
    expect(screen.getByRole('heading', { name: 'Comment les membres paient ?' })).toBeInTheDocument()
    await user.click(within(screen.getByRole('group', { name: 'Moyens acceptés pour les cotisations' })).getByRole('checkbox', { name: 'Espèces' }))
    await user.click(screen.getByRole('button', { name: /^Numéro Wave/ }))
    const dialogue = within(await screen.findByRole('dialog', { name: 'Numéro Wave' }))
    await user.clear(dialogue.getByRole('textbox', { name: 'Numéro Wave' }))
    await user.type(dialogue.getByRole('textbox', { name: 'Numéro Wave' }), '780000003')
    await user.click(dialogue.getByRole('button', { name: 'Valider' }))
    await user.click(screen.getByRole('button', { name: 'Valider' }))

    await user.click(tuile('Réception'))
    await user.click(within(screen.getByRole('group', { name: 'Moyens proposés pour recevoir l’argent' })).getByRole('checkbox', { name: 'Wave' }))
    await user.click(screen.getByRole('button', { name: 'Valider' }))
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }))

    await waitFor(() => expect(envois).toHaveLength(1))
    expect(envois[0]).toMatchObject({ moyensPaiement: ['WAVE', 'ORANGE_MONEY'], moyensRemise: ['CASH', 'ORANGE_MONEY'], numeroWave: '780000003' })
    expect(envois[0]).not.toHaveProperty('numeroOrangeMoney')
  })

  it('au moins un moyen', async () => {
    brouillon({ moyensRemise: ['CASH'] })
    const { user } = afficher()

    await user.click(await screen.findByRole('button', { name: 'Modifier : Réception' }))
    await user.click(within(screen.getByRole('group', { name: 'Moyens proposés pour recevoir l’argent' })).getByRole('checkbox', { name: 'Espèces' }))
    await user.click(screen.getByRole('button', { name: 'Valider' }))

    expect(screen.getByRole('alert')).toHaveTextContent('Choisissez au moins un moyen.')
  })
})
