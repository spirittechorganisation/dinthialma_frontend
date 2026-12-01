/**
 * FR34 — Accès à « Reprise du cahier » depuis les Réglages : gestionnaire d'une épargne, dès le BROUILLON ;
 * jamais pour une rotative (REPRISE_NON_AUTORISEE) ni pour un membre.
 */
import { describe, it, expect } from 'vitest'
import { screen } from '@testing-library/react'
import { Routes, Route } from 'react-router-dom'
import { http } from 'msw'
import { API, ok, page } from '@/test/msw/api'
import { server } from '@/test/msw/server'
import { renderWithProviders } from '@/test/render'
import { uneTontine } from '@/test/factories/tontine'
import { TontineStatut } from '@/types/common'
import { TontineType, type Tontine } from '@/types/tontine'
import { ReglagesTontinePage } from './ReglagesTontinePage'

function afficher(surcharge: Partial<Tontine>, auth: 'gestionnaire' | 'membre' = 'gestionnaire') {
  server.use(
    http.get(`${API}/v1/tontines/t1`, () => ok(uneTontine({
      id: 't1', nom: 'Tabaski', tontineType: TontineType.EVENEMENTIELLE, monRole: auth === 'gestionnaire' ? 'GESTIONNAIRE' : 'MEMBRE', ...surcharge,
    }))),
    http.get(`${API}/v1/tontines/t1/commissions`, () => page([])),
  )
  return renderWithProviders(
    <Routes>
      <Route path="/tontine/:id/reglages" element={<ReglagesTontinePage />} />
      <Route path="/tontine/:id/reprise" element={<p>Écran reprise</p>} />
    </Routes>,
    { route: '/tontine/t1/reglages', auth },
  )
}

describe('FR34 ReglagesTontinePage — reprise du cahier', () => {
  it('épargne en brouillon : lien vers l’écran de reprise', async () => {
    const { user } = afficher({ statut: TontineStatut.BROUILLON })

    const lien = await screen.findByRole('link', { name: /Reprise du cahier/ })
    expect(lien).toHaveTextContent('Votre épargne a commencé sur un cahier ? Reportez le solde de chacun.')
    await user.click(lien)

    expect(await screen.findByText('Écran reprise')).toBeInTheDocument()
  })

  it('reprise commencée : date du cahier ; figée : le dit', async () => {
    afficher({ statut: TontineStatut.ACTIVE, dateDebutReelle: '2026-11-01', repriseFigee: true })

    expect(await screen.findByRole('link', { name: /Reprise du cahier/ })).toHaveTextContent('Commencée sur cahier le 01/11/2026 · figée')
  })

  it('rotative : pas de lien', async () => {
    afficher({ tontineType: TontineType.ROTATIVE })

    await screen.findByText('Commissions')
    expect(screen.queryByRole('link', { name: /Reprise du cahier/ })).not.toBeInTheDocument()
  })

  it('membre : pas de lien', async () => {
    afficher({}, 'membre')

    await screen.findByText('Commissions')
    expect(screen.queryByRole('link', { name: /Reprise du cahier/ })).not.toBeInTheDocument()
  })
})
