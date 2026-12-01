/**
 * FR34 — Fiche d'une épargne reprise d'un cahier : « Commencée sur cahier le JJ/MM/AAAA » (TontineResponse.dateDebutReelle) ;
 * vue du membre : son solde de départ repris du cahier (`soldeReprise` de /me/summary, déjà inclus dans le cotisé).
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { screen } from '@testing-library/react'
import { Routes, Route } from 'react-router-dom'
import { http } from 'msw'
import { API, ok, page } from '@/test/msw/api'
import { server } from '@/test/msw/server'
import { renderWithProviders } from '@/test/render'
import { uneTontine } from '@/test/factories/tontine'
import { TontineStatut } from '@/types/common'
import { TontineType, type Tontine } from '@/types/tontine'
import { FicheTontinePage } from './FicheTontinePage'

function afficher(monRole: 'GESTIONNAIRE' | 'MEMBRE', tontine: Partial<Tontine> = {}, soldeReprise?: number) {
  server.use(
    http.get(`${API}/v1/tontines/t1`, () => ok(uneTontine({
      id: 't1', nom: 'Tabaski', tontineType: TontineType.EVENEMENTIELLE, statut: TontineStatut.ACTIVE, monRole,
      montant: 2000, montantLibre: true, rythmeIntervalle: 1, rythmeUnite: 'JOUR', dateEcheance: '2026-12-31', ...tontine,
    }))),
    http.get(`${API}/v1/tontines/t1/cycles`, () => page([])),
    http.get(`${API}/v1/me/summary`, () => ok({
      tontines: [{
        tontineId: 't1', nom: 'Tabaski', tontineType: 'EVENEMENTIELLE', statut: 'ACTIVE', monMembreId: 'm1', monStatutMembre: 'ACTIF',
        totalCotiseValide: 50000, totalEnAttente: 0, totalRetire: 0, solde: 50000, soldeLe: null,
        ...(soldeReprise != null ? { soldeReprise, dateDebutReelle: '2026-11-01' } : {}),
      }],
    })),
  )
  return renderWithProviders(
    <Routes><Route path="/tontine/:id" element={<FicheTontinePage />} /></Routes>,
    { route: '/tontine/t1', auth: monRole === 'GESTIONNAIRE' ? 'gestionnaire' : 'membre' },
  )
}

beforeEach(() => {
  Element.prototype.scrollTo = vi.fn() as unknown as typeof Element.prototype.scrollTo
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-11-25T10:00:00Z'))
})

afterEach(() => { vi.useRealTimers() })

describe('FR34 FicheTontinePage — reprise du cahier', () => {
  it('gestionnaire : « Commencée sur cahier le 01/11/2026 »', async () => {
    afficher('GESTIONNAIRE', { dateDebutReelle: '2026-11-01' })

    expect(await screen.findByText('Commencée sur cahier le 01/11/2026')).toBeInTheDocument()
  })

  it('sans reprise : rien de plus', async () => {
    afficher('GESTIONNAIRE')

    await screen.findByText(/Tabaski/)
    expect(screen.queryByText(/Commencée sur cahier/)).not.toBeInTheDocument()
  })

  it('membre : cotisé avec la part reprise du cahier', async () => {
    afficher('MEMBRE', { dateDebutReelle: '2026-11-01' }, 44000)

    expect(await screen.findByText(/dont 44\.000F du cahier/)).toBeInTheDocument()
    expect(screen.getByText('Commencée sur cahier le 01/11/2026')).toBeInTheDocument()
  })
})
