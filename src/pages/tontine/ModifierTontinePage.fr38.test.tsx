/**
 * FR38 — « Modifier le brouillon » sans défilement : les règles en tuiles ; chaque tuile ouvre l'écran correspondant
 * de la création (mêmes composants) ; « Valider » revient aux tuiles ; « Enregistrer » envoie la même requête qu'avant.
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
      nombreGagnants: 1, ordreBeneficiaire: 'ROTATION', cotisationsParTour: 1, declenchementJackpot: 'FIN_DU_TOUR', ...surcharge,
    }))),
    http.get(`${API}/v1/code-list/type/ORDRE_BENEFICIAIRE`, () => ok(['ROTATION', 'ALEATOIRE', 'MANUEL', 'HYBRIDE']
      .map((value, i) => ({ id: `o${i}`, type: 'ORDRE_BENEFICIAIRE', value, description: value, systemAssign: true })))),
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

describe('FR38 ModifierTontinePage — tuiles', () => {
  it('rotative : les règles en tuiles avec leurs valeurs', async () => {
    brouillon()
    afficher()

    expect(await screen.findByRole('heading', { level: 2, name: 'Vos réglages' })).toBeInTheDocument()
    expect(tuile('Nom')).toHaveTextContent('Famille')
    expect(tuile('Cotisation')).toHaveTextContent('5.000FChaque mois')
    expect(tuile('Calendrier')).toHaveTextContent('Début le 1 déc')
    expect(tuile('Membres et jackpot')).toHaveTextContent('10 membres · 50.000F')
    expect(tuile('Gagnants et remise')).toHaveTextContent('1 · Ordre fixeÀ la fin du tour')
  })

  it('épargne : nom, cotisation et calendrier seulement', async () => {
    brouillon({ tontineType: 'EVENEMENTIELLE' as Tontine['tontineType'], montantLibre: true, montantMinimum: 2000, dateEcheance: '2027-06-15' })
    afficher()

    expect(await screen.findByRole('button', { name: 'Modifier : Cotisation' })).toHaveTextContent('Libre, min. 2.000F')
    expect(screen.queryByRole('button', { name: 'Modifier : Membres et jackpot' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Modifier : Gagnants et remise' })).not.toBeInTheDocument()
  })

  it('une tuile ouvre l’écran de la création ; « Valider » revient aux tuiles ; « Enregistrer » envoie', async () => {
    const { envois } = brouillon()
    const { user } = afficher()

    await user.click(await screen.findByRole('button', { name: 'Modifier : Cotisation' }))
    expect(screen.getByLabelText('Pavé numérique')).toBeInTheDocument()
    await user.click(within(screen.getByRole('radiogroup', { name: 'Rythme des cotisations' })).getByRole('radio', { name: 'Semaine' }))
    await user.click(screen.getByRole('button', { name: 'Valider' }))
    expect(tuile('Cotisation')).toHaveTextContent('5.000FChaque semaine')

    await user.click(tuile('Gagnants et remise'))
    expect(within(screen.getByRole('radiogroup', { name: 'Ordre des gagnants' })).getByRole('radio', { name: 'Mixte' }))
      .toHaveTextContent('À chaque tour, vous choisissez : tirage ou votre choix.')
    await user.click(screen.getByRole('radio', { name: 'Mixte' }))
    await user.click(screen.getByRole('button', { name: 'Valider' }))

    await user.click(screen.getByRole('button', { name: /Enregistrer/ }))
    await waitFor(() => expect(envois).toHaveLength(1))
    expect(envois[0]).toMatchObject({ rythmeIntervalle: 1, rythmeUnite: 'SEMAINE', frequence: 'HEBDOMADAIRE', ordreBeneficiaire: 'HYBRIDE' })
    expect(await screen.findByText('Réglages')).toBeInTheDocument()
  })

  it('membres : impossible de descendre sous le nombre déjà ajoutés', async () => {
    brouillon({ nombreMembres: 3 })
    const { user } = afficher()

    await user.click(await screen.findByRole('button', { name: 'Modifier : Membres et jackpot' }))
    expect(screen.getAllByRole('button', { name: 'Moins' })[0]).toBeDisabled() // déjà 3 membres ajoutés
  })
})
