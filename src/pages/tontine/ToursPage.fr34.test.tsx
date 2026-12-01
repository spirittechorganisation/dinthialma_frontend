/** FR34 — Le tour de reprise n° 0 (soldes du cahier, TERMINE, sans échéance) n'apparaît pas dans la liste des périodes. */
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
import { TontineType } from '@/types/tontine'
import { ToursPage } from './ToursPage'

describe('FR34 ToursPage — tour de reprise', () => {
  it('n’affiche pas le tour n° 0', async () => {
    server.use(
      http.get(`${API}/v1/tontines/t1`, () => ok(uneTontine({ id: 't1', nom: 'Tabaski', tontineType: TontineType.EVENEMENTIELLE, rythmeUnite: 'SEMAINE', monRole: 'GESTIONNAIRE' }))),
      http.get(`${API}/v1/tontines/t1/cycles`, () => page([
        unCycle({ id: 'c0', numeroCycle: 0, statut: CycleStatut.TERMINE }),
        unCycle({ id: 'c1', numeroCycle: 1, statut: CycleStatut.EN_COURS }),
      ])),
    )
    renderWithProviders(
      <Routes><Route path="/tontine/:id/tours" element={<ToursPage />} /></Routes>,
      { route: '/tontine/t1/tours', auth: 'gestionnaire' },
    )

    expect(await screen.findByText('Période 1')).toBeInTheDocument()
    expect(screen.queryByText('Période 0')).not.toBeInTheDocument()
    expect(screen.queryByText('Reprise du cahier')).not.toBeInTheDocument()
  })
})
