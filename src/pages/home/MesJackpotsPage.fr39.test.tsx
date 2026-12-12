/**
 * FR39 — Mes jackpots : pour un jackpot remis avec B57, le moyen, les frais et la somme versée.
 * Jackpot d'avant B57 : rien de nouveau.
 */
import { describe, it, expect } from 'vitest'
import { screen } from '@testing-library/react'
import { http } from 'msw'
import { API, ok } from '@/test/msw/api'
import { server } from '@/test/msw/server'
import { renderWithProviders } from '@/test/render'
import { MesJackpotsPage } from './MesJackpotsPage'

describe('FR39 MesJackpotsPage — somme versée', () => {
  it('moyen, frais et versé ; rien pour un jackpot d’avant B57', async () => {
    server.use(http.get(`${API}/v1/me/jackpots`, () => ok({
      totalRecu: 100000,
      recus: [
        { tontineId: 't1', tontineNom: 'Famille', nature: 'JACKPOT', cycleId: 'c3', numeroCycle: 3, dateRemise: '2026-11-21', montantRecu: 50000,
          moyenRemise: 'WAVE', fraisRemise: 500, montantVerse: 49500 },
        { tontineId: 't2', tontineNom: 'Bureau', nature: 'JACKPOT', cycleId: 'c1', numeroCycle: 1, dateRemise: '2026-10-01', montantRecu: 50000 },
      ],
      aVenir: [],
    })))
    renderWithProviders(<MesJackpotsPage />, { auth: 'membre' })

    expect(await screen.findByRole('button', { name: /Famille/ })).toHaveTextContent('49.500F versés par Wave')
    expect(screen.getByRole('button', { name: /Famille/ })).toHaveTextContent('500F de frais')
    expect(screen.getByRole('button', { name: /Bureau/ })).not.toHaveTextContent('versés')
  })
})
