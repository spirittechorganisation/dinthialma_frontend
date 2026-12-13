/**
 * FR39 — Fiche de la tontine, vue du membre : « Je reçois mon argent par … · Changer » (B57).
 * Tontine sans moyens de réception (avant B57) : rien de nouveau.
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
import { FicheTontinePage } from './FicheTontinePage'

function afficher(ligne: Record<string, unknown>) {
  server.use(
    http.get(`${API}/v1/tontines/t1`, () => ok(uneTontine({ id: 't1', nom: 'Famille', statut: TontineStatut.ACTIVE, monRole: 'MEMBRE' }))),
    http.get(`${API}/v1/tontines/t1/cycles`, () => page([])),
    http.get(`${API}/v1/me/summary`, () => ok({
      tontines: [{
        tontineId: 't1', nom: 'Famille', tontineType: 'ROTATIVE', statut: 'ACTIVE', monMembreId: 'm1', monStatutMembre: 'ACTIF',
        totalCotiseValide: 0, totalEnAttente: 0, ...ligne,
      }],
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
  vi.setSystemTime(new Date('2026-11-25T10:00:00Z'))
})
afterEach(() => { vi.useRealTimers() })

describe('FR39 FicheTontinePage — moyen de réception du membre', () => {
  it('affiche le moyen choisi, modifiable', async () => {
    afficher({ moyensRemise: ['CASH', 'WAVE'], moyenRemisePrefere: 'WAVE' })

    expect(await screen.findByRole('region', { name: 'Moyen de réception' })).toHaveTextContent('Je reçois mon argent par Wave')
    expect(screen.getByRole('button', { name: 'Changer' })).toBeInTheDocument()
  })

  it('tontine d’avant B57 : rien de nouveau', async () => {
    afficher({})

    await screen.findAllByText(/Famille/)
    expect(screen.queryByRole('region', { name: 'Moyen de réception' })).not.toBeInTheDocument()
  })
})
