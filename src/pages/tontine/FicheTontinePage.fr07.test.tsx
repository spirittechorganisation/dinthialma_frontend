/**
 * FR07 — Rubrique « Caisse » de la fiche (B29) : solde de la caisse, lien vers la page Caisse ;
 * membre sans le droit (403 CAISSE_NON_VISIBLE) : rubrique masquée, aucune erreur affichée.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { screen } from '@testing-library/react'
import { Routes, Route } from 'react-router-dom'
import { http } from 'msw'
import { API, ok, page, erreur } from '@/test/msw/api'
import { server } from '@/test/msw/server'
import { renderWithProviders } from '@/test/render'
import { uneTontine } from '@/test/factories/tontine'
import { TontineStatut } from '@/types/common'
import { FicheTontinePage } from './FicheTontinePage'

function afficher(caisse: () => Response) {
  server.use(
    http.get(`${API}/v1/tontines/t1`, () => ok(uneTontine({ id: 't1', nom: 'Famille', statut: TontineStatut.ACTIVE, monRole: 'MEMBRE' }))),
    http.get(`${API}/v1/tontines/t1/cycles`, () => page([])),
    http.get(`${API}/v1/tontines/t1/caisse`, caisse),
    http.get(`${API}/v1/me/summary`, () => ok({
      tontines: [{ tontineId: 't1', nom: 'Famille', tontineType: 'ROTATIVE', statut: 'ACTIVE', monMembreId: 'm1', monStatutMembre: 'ACTIF', totalCotiseValide: 0, totalEnAttente: 0 }],
    })),
  )
  return renderWithProviders(
    <Routes><Route path="/tontine/:id" element={<FicheTontinePage />} /></Routes>,
    { route: '/tontine/t1', auth: 'membre' },
  )
}

beforeEach(() => {
  Element.prototype.scrollTo = vi.fn() as unknown as typeof Element.prototype.scrollTo
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-23T10:00:00Z'))
})
afterEach(() => { vi.useRealTimers() })

describe('FR07 FicheTontinePage — rubrique Caisse', () => {
  it('caisse ouverte aux membres : rubrique avec le solde, vers la page Caisse', async () => {
    afficher(() => ok({ commune: { solde: 45000, totalEntrees: 120000, totalSorties: 75000 }, repriseEnCours: false, visibilite: 'MEMBRES' }))
    const lien = await screen.findByRole('link', { name: /Caisse/ })
    expect(lien).toHaveAttribute('href', '/tontine/t1/caisse')
    expect(lien).toHaveTextContent('45.000F')
  })

  it('403 CAISSE_NON_VISIBLE : rubrique masquée, pas d’erreur', async () => {
    afficher(() => erreur(403, 'CAISSE_NON_VISIBLE', 'Caisse non visible'))
    expect(await screen.findByRole('link', { name: /Membres/ })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Caisse/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.queryByText(/Caisse non visible|n’est visible que/)).not.toBeInTheDocument()
  })
})
