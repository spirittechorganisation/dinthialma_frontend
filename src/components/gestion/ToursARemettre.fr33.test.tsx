/**
 * FR33 — « Tours à remettre » (gestionnaire) : tours précédents encore ouverts (`toursARemettre[]` de
 * my-dashboard, ouverture A_LA_DATE), avec un accès direct à la remise du tour.
 */
import { describe, it, expect } from 'vitest'
import { screen, within } from '@testing-library/react'
import { Routes, Route, useLocation } from 'react-router-dom'
import { http } from 'msw'
import { API, ok } from '@/test/msw/api'
import { server } from '@/test/msw/server'
import { renderWithProviders } from '@/test/render'
import { meService } from '@/services/meService'
import type { GestionTontineSummary } from '@/types/me'
import { ToursARemettre } from './ToursARemettre'

function ligne(surcharge: Partial<GestionTontineSummary>): GestionTontineSummary {
  return {
    tontineId: 't1', nom: 'Famille', tontineType: 'ROTATIVE' as GestionTontineSummary['tontineType'],
    montant: 5000, montantLibre: false, cotisationsEnAttente: 0, cotisationsEnRetard: 0, demandesEnAttente: 0,
    prioritesEnAttente: 0, retraitsEnAttente: 0, montantTotalValide: 0, gagnantsADesigner: false, cycleEnCours: null, toursARemettre: [],
    ...surcharge,
  }
}

/** Page du tour : affiche l'URL complète (chemin + paramètres) */
function Tour() {
  const { pathname, search } = useLocation()
  return <p>Tour {pathname}{search}</p>
}

function afficher(lignes: GestionTontineSummary[]) {
  return renderWithProviders(
    <>
      <Routes>
        <Route path="/" element={<ToursARemettre lignes={lignes} />} />
        <Route path="/tontine/:id/tours/:cycleId" element={<Tour />} />
      </Routes>
    </>,
    { route: '/', auth: 'gestionnaire' },
  )
}

describe('FR33 ToursARemettre', () => {
  it('liste les tours à remettre, le plus ancien d’abord, et ouvre la remise du tour', async () => {
    const { user } = afficher([
      ligne({ tontineId: 't1', nom: 'Famille', toursARemettre: [{ cycleId: 'c4', numeroCycle: 4, dateFin: '2026-11-28' }] }),
      ligne({ tontineId: 't2', nom: 'Bureau', toursARemettre: [{ cycleId: 'c2', numeroCycle: 2, dateFin: '2026-11-21' }] }),
    ])

    const bloc = screen.getByRole('region', { name: 'Tours à remettre' })
    const items = within(bloc).getAllByRole('listitem')
    expect(items.map((li) => li.textContent)).toEqual([
      expect.stringContaining('Tour 2 · Bureau'),
      expect.stringContaining('Tour 4 · Famille'),
    ])
    expect(items[0]).toHaveTextContent('Fini le 21/11')

    await user.click(within(items[1]).getByRole('link', { name: 'Remettre le tour 4 de Famille' }))

    expect(await screen.findByText('Tour /tontine/t1/tours/c4?remise=1')).toBeInTheDocument()
  })

  it('aucun tour à remettre : rien n’est affiché', () => {
    afficher([ligne({ toursARemettre: [] })])

    expect(screen.queryByRole('region', { name: 'Tours à remettre' })).not.toBeInTheDocument()
  })
})

describe('FR33 meService.getGestionSummary — toursARemettre', () => {
  it('reprend toursARemettre de my-dashboard (vide quand absent)', async () => {
    server.use(http.get(`${API}/v1/admin/my-dashboard`, () => ok({
      nombreTontinesGerees: 2, totalCollecteToursEnCours: 0, totalAttenduToursEnCours: null,
      totalCotisationsEnAttente: 0, totalCotisationsEnRetard: 0, totalDemandesEnAttente: 0,
      tontines: {
        content: [
          { tontineId: 't1', nom: 'Famille', tontineType: 'ROTATIVE', toursARemettre: [{ cycleId: 'c4', numeroCycle: 4, dateFin: '2026-11-28' }] },
          { tontineId: 't2', nom: 'Bureau', tontineType: 'ROTATIVE' },
        ],
        page: { number: 0, size: 100, totalElements: 2, totalPages: 1 },
      },
    })))

    const resume = await meService.getGestionSummary()

    expect(resume.tontines[0].toursARemettre).toEqual([{ cycleId: 'c4', numeroCycle: 4, dateFin: '2026-11-28' }])
    expect(resume.tontines[1].toursARemettre).toEqual([])
  })
})
