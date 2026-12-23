/**
 * FR07 — Caisse de la tontine (B29 lot 1) : solde, entrées et sorties du backend, mouvements avec des libellés
 * lisibles, filtres type et période (`type`, `du`, `au`), pagination, export CSV ; reprise ouverte :
 * « Soldes de départ pas encore figés » ; membre sans le droit (403 CAISSE_NON_VISIBLE) : retour à la fiche.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import { Routes, Route } from 'react-router-dom'
import { http, HttpResponse } from 'msw'
import { API, ok, page, erreur } from '@/test/msw/api'
import { server } from '@/test/msw/server'
import { renderWithProviders } from '@/test/render'
import { uneTontine } from '@/test/factories/tontine'
import { TontineStatut } from '@/types/common'
import type { Caisse, MouvementCaisse } from '@/types/caisse'
import { CaissePage } from './CaissePage'

const CAISSE: Caisse = { commune: { solde: 45000, totalEntrees: 120000, totalSorties: 75000 }, repriseEnCours: false, visibilite: 'MEMBRES' }

const mvt = (id: string, m: Partial<MouvementCaisse>): MouvementCaisse => ({
  id, tontineId: 't1', sens: 'ENTREE', type: 'COTISATION', montant: 5000, date: '2026-12-20T10:00:00Z', reconstitue: false, ...m,
})
const MOUVEMENTS = [
  mvt('a', { firstName: 'Awa', lastName: 'Ndiaye', libelle: 'Cotisation validée · tour 3' }),
  mvt('b', { sens: 'SORTIE', type: 'JACKPOT', montant: 50000, firstName: 'Binta', lastName: 'Sow', libelle: 'Jackpot du tour 2' }),
  mvt('c', { sens: 'SORTIE', type: 'COTISATION', montant: 5000, inverseDe: 'x', libelle: 'Correction du montant' }),
]

function afficher(opts: { role?: 'GESTIONNAIRE' | 'MEMBRE'; caisse?: () => Response; totalPages?: number } = {}) {
  const lectures: URLSearchParams[] = []
  const exports: URLSearchParams[] = []
  server.use(
    http.get(`${API}/v1/tontines/t1`, () => ok(uneTontine({ id: 't1', nom: 'Famille', statut: TontineStatut.ACTIVE, monRole: opts.role ?? 'GESTIONNAIRE' }))),
    http.get(`${API}/v1/tontines/t1/caisse`, opts.caisse ?? (() => ok(CAISSE))),
    http.get(`${API}/v1/tontines/t1/caisse/mouvements`, ({ request }) => {
      const p = new URL(request.url).searchParams
      lectures.push(p)
      const total = opts.totalPages ?? 1
      return page(MOUVEMENTS, { page: Number(p.get('page') ?? 0), size: 20, total: total * 20 })
    }),
    http.get(`${API}/v1/tontines/t1/caisse/mouvements/export`, ({ request }) => {
      exports.push(new URL(request.url).searchParams)
      return new HttpResponse('date;type;montant\n', { headers: { 'Content-Type': 'text/csv', 'Content-Disposition': 'attachment; filename="caisse.csv"' } })
    }),
  )
  const rendu = renderWithProviders(
    <Routes>
      <Route path="/tontine/:id/caisse" element={<CaissePage />} />
      <Route path="/tontine/:id" element={<p>Fiche de la tontine</p>} />
    </Routes>,
    { route: '/tontine/t1/caisse', auth: opts.role === 'MEMBRE' ? 'membre' : 'gestionnaire' },
  )
  return { ...rendu, lectures, exports }
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-23T10:00:00Z'))
  Object.defineProperty(navigator, 'onLine', { configurable: true, value: true })
})
afterEach(() => { vi.useRealTimers() })

describe('FR07 CaissePage', () => {
  it('solde, entrées et sorties tels que renvoyés ; mouvements avec libellé lisible, membre et signe', async () => {
    afficher()

    const solde = await screen.findByRole('region', { name: 'Solde de la caisse' })
    expect(solde).toHaveTextContent('45.000F')
    expect(solde).toHaveTextContent('Entrées120.000F')
    expect(solde).toHaveTextContent('Sorties75.000F')
    const lignes = within(await screen.findByRole('list', { name: 'Mouvements de la caisse' })).getAllByRole('listitem')
    expect(lignes[0]).toHaveTextContent('Cotisation')
    expect(lignes[0]).toHaveTextContent('Awa Ndiaye · Cotisation validée · tour 3')
    expect(lignes[0]).toHaveTextContent('Entrée de +5.000F')
    expect(lignes[1]).toHaveTextContent('Jackpot remis')
    expect(lignes[1]).toHaveTextContent('Sortie de −50.000F')
    expect(lignes[2]).toHaveTextContent('Correction · cotisation')
    expect(screen.queryByText(/Soldes de départ pas encore figés/)).not.toBeInTheDocument()
  })

  it('reprise du cahier ouverte : « Soldes de départ pas encore figés »', async () => {
    afficher({ caisse: () => ok({ ...CAISSE, repriseEnCours: true }) })
    expect(await screen.findByText(/Soldes de départ pas encore figés/)).toBeInTheDocument()
  })

  it('caisse réservée au gestionnaire : il le voit, avec le lien pour l’ouvrir aux membres', async () => {
    afficher({ caisse: () => ok({ ...CAISSE, visibilite: 'GESTIONNAIRE' }) })
    expect(await screen.findByText(/Vous seul voyez cette caisse/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'L’ouvrir aux membres' })).toHaveAttribute('href', '/tontine/t1/reglages')
  })

  it('filtres : type et période envoyés au backend, retour à la première page', async () => {
    const { user, lectures } = afficher({ totalPages: 3 })
    const derniere = () => lectures[lectures.length - 1]
    await screen.findByRole('list', { name: 'Mouvements de la caisse' })
    expect(lectures[0].get('page')).toBe('0')
    expect(lectures[0].has('type')).toBe(false)

    await user.click(screen.getByRole('button', { name: /suivante/i }))
    await waitFor(() => expect(derniere().get('page')).toBe('1'))

    await user.selectOptions(screen.getByLabelText('Type'), 'Jackpot remis')
    await waitFor(() => expect(derniere().getAll('type')).toEqual(['JACKPOT']))
    expect(derniere().get('page')).toBe('0')

    await user.selectOptions(screen.getByLabelText('Période'), 'Ce mois-ci')
    await waitFor(() => expect(derniere().get('du')).toBe('2026-12-01'))
    expect(derniere().get('au')).toBe('2026-12-23')

    await user.selectOptions(screen.getByLabelText('Période'), 'Choisir les dates')
    expect(screen.getByLabelText('Du')).toBeInTheDocument()
    expect(screen.getByLabelText('Au')).toBeInTheDocument()
  })

  it('export CSV avec les filtres en cours', async () => {
    const clic = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    URL.createObjectURL = vi.fn(() => 'blob:caisse')
    URL.revokeObjectURL = vi.fn()
    const { user, exports } = afficher()
    await screen.findByRole('list', { name: 'Mouvements de la caisse' })
    await user.selectOptions(screen.getByLabelText('Type'), 'Retrait')

    await user.click(screen.getByRole('button', { name: 'Exporter (CSV)' }))
    await waitFor(() => expect(exports).toHaveLength(1))
    expect(exports[0].get('format')).toBe('csv')
    expect(exports[0].getAll('type')).toEqual(['RETRAIT'])
    await waitFor(() => expect(clic).toHaveBeenCalled())
    clic.mockRestore()
  })

  it('membre sans le droit (403 CAISSE_NON_VISIBLE) : retour à la fiche, sans message d’erreur', async () => {
    afficher({ role: 'MEMBRE', caisse: () => erreur(403, 'CAISSE_NON_VISIBLE', 'Caisse non visible') })
    expect(await screen.findByText('Fiche de la tontine')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})
