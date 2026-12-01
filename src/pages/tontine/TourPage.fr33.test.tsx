/**
 * FR33 — Accès direct à la remise d'un tour (`?remise=1`), depuis « Tours à remettre » ou la notification
 * REMISE_AUTO_IMPOSSIBLE : l'aperçu de remise s'ouvre tout seul pour le gestionnaire d'une rotative,
 * tour en cours ; jamais pour un tour déjà remis, une épargne ou un membre.
 */
import { describe, it, expect } from 'vitest'
import { screen } from '@testing-library/react'
import { Routes, Route } from 'react-router-dom'
import { http } from 'msw'
import { API, ok, page } from '@/test/msw/api'
import { server } from '@/test/msw/server'
import { renderWithProviders } from '@/test/render'
import { uneTontine } from '@/test/factories/tontine'
import { unCycle } from '@/test/factories/cycle'
import { CycleStatut } from '@/types/common'
import { TontineType, type Tontine } from '@/types/tontine'
import type { RemiseApercu } from '@/types/cycle'
import { TourPage } from './TourPage'

const apercu: RemiseApercu = {
  cycleId: 'c3', numeroCycle: 3, jackpotPrevu: 50000, collecte: 45000, manquant: 5000, modeRemiseParDefaut: 'ATTENDRE',
  retardataires: [{ membreId: 'm2', firstName: 'Awa', lastName: 'Test', echeancesManquees: 1, montant: 5000 }],
  options: [
    { modeRemise: 'ATTENDRE', possible: false },
    { modeRemise: 'DISPONIBLE', possible: true, montantNet: 45000, montantBeneficiaire: 45000, commission: 0, resteARecevoir: 5000 },
  ],
}

function afficher({ statut = CycleStatut.EN_COURS, tontine = {} as Partial<Tontine>, auth = 'gestionnaire' as 'gestionnaire' | 'membre', route = '/tontine/t1/tours/c3?remise=1' } = {}) {
  const cycle = unCycle({ id: 'c3', tontineId: 't1', numeroCycle: 3, statut, dateDebut: '2026-11-01', dateFin: '2026-11-21' })
  server.use(
    http.get(`${API}/v1/tontines/t1`, () => ok(uneTontine({ id: 't1', nom: 'Famille', monRole: auth === 'gestionnaire' ? 'GESTIONNAIRE' : 'MEMBRE', ...tontine }))),
    http.get(`${API}/v1/tontines/t1/cycles/c3`, () => ok(cycle)),
    http.get(`${API}/v1/tontines/t1/cycles`, () => page([cycle])),
    http.get(`${API}/v1/tontines/t1/cycles/c3/remise/apercu`, () => ok(apercu)),
  )
  return renderWithProviders(
    <Routes><Route path="/tontine/:id/tours/:cycleId" element={<TourPage />} /></Routes>,
    { route, auth },
  )
}

describe('FR33 TourPage — ?remise=1', () => {
  it('gestionnaire, rotative, tour en cours : l’aperçu de remise s’ouvre directement', async () => {
    afficher()

    expect(await screen.findByRole('dialog', { name: 'Remettre le jackpot · Tour 3' })).toBeInTheDocument()
  })

  it('sans le paramètre : l’aperçu reste fermé', async () => {
    afficher({ route: '/tontine/t1/tours/c3' })

    expect(await screen.findByRole('button', { name: 'Remettre le jackpot' })).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('tour déjà remis : rien ne s’ouvre', async () => {
    afficher({ statut: CycleStatut.TERMINE })

    expect(await screen.findByText(/Tour 3/)).toBeInTheDocument()
    expect(screen.queryByRole('dialog', { name: /Remettre le jackpot/ })).not.toBeInTheDocument()
  })

  it('épargne : rien ne s’ouvre (pas de remise)', async () => {
    afficher({ tontine: { tontineType: TontineType.EVENEMENTIELLE } })

    expect(await screen.findByRole('button', { name: 'Clôturer la période' })).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('membre : rien ne s’ouvre', async () => {
    afficher({ auth: 'membre' })

    expect(await screen.findByText(/Tour 3/)).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})
