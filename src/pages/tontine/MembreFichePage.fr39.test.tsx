/**
 * FR39 — Fiche membre (gestionnaire) : « Reçoit son argent par … · Changer », choix fait à la place du membre (B57).
 */
import { describe, it, expect } from 'vitest'
import { screen, within, waitFor } from '@testing-library/react'
import { Routes, Route } from 'react-router-dom'
import { http } from 'msw'
import { API, ok, page } from '@/test/msw/api'
import { server } from '@/test/msw/server'
import { renderWithProviders } from '@/test/render'
import { uneTontine } from '@/test/factories/tontine'
import { unMembre } from '@/test/factories/membre'
import type { Tontine } from '@/types/tontine'
import { MembreFichePage } from './MembreFichePage'

function afficher(tontine: Partial<Tontine>) {
  const corps: unknown[] = []
  server.use(
    http.get(`${API}/v1/tontines/t1`, () => ok(uneTontine({ id: 't1', monRole: 'GESTIONNAIRE', ...tontine }))),
    http.get(`${API}/v1/tontines/t1/membres`, () => page([unMembre({ id: 'm-awa', moyenRemisePrefere: 'ORANGE_MONEY' })])),
    http.get(`${API}/v1/tontines/t1/cycles`, () => page([])),
    http.patch(`${API}/v1/tontines/t1/membres/m-awa/moyen-remise`, async ({ request }) => {
      corps.push(await request.json())
      return ok(unMembre({ id: 'm-awa', moyenRemisePrefere: 'CASH' }))
    }),
  )
  const rendu = renderWithProviders(
    <Routes><Route path="/tontine/:id/membres/:membreId" element={<MembreFichePage />} /></Routes>,
    { route: '/tontine/t1/membres/m-awa', auth: 'gestionnaire' },
  )
  return { ...rendu, corps }
}

describe('FR39 MembreFichePage — moyen de réception', () => {
  it('le gestionnaire change le moyen à la place du membre', async () => {
    const { user, corps } = afficher({ moyensRemise: ['CASH', 'ORANGE_MONEY'] })

    expect(await screen.findByRole('region', { name: 'Moyen de réception' })).toHaveTextContent('Reçoit son argent par Orange Money')
    await user.click(screen.getByRole('button', { name: 'Changer' }))
    await user.click(within(await screen.findByRole('radiogroup', { name: 'Moyen de réception' })).getByRole('radio', { name: 'Espèces' }))

    await waitFor(() => expect(corps).toEqual([{ moyen: 'CASH' }]))
  })

  it('tontine d’avant B57 : rien de nouveau', async () => {
    afficher({})

    await screen.findByText(/Position/)
    expect(screen.queryByRole('region', { name: 'Moyen de réception' })).not.toBeInTheDocument()
  })
})
