/**
 * FR41 — Mes tontines : la recherche (affichée au-delà de 6 tontines, texte indicatif seul) a un nom.
 */
import { describe, it, expect } from 'vitest'
import { screen } from '@testing-library/react'
import { Routes, Route } from 'react-router-dom'
import { http } from 'msw'
import { API, page } from '@/test/msw/api'
import { server } from '@/test/msw/server'
import { renderWithProviders } from '@/test/render'
import { uneTontine } from '@/test/factories/tontine'
import { MesTontinesPage } from './MesTontinesPage'

describe('FR41 MesTontinesPage — recherche', () => {
  it('le champ de recherche se trouve par son nom', async () => {
    server.use(http.get(`${API}/v1/tontines`, () =>
      page(Array.from({ length: 7 }, (_, i) => uneTontine({ id: `t${i}`, nom: `Tontine ${i}` })))))
    renderWithProviders(<Routes><Route path="/tontines" element={<MesTontinesPage />} /></Routes>, { route: '/tontines' })

    expect(await screen.findByRole('textbox', { name: 'Chercher une tontine' })).toBeInTheDocument()
  })
})
