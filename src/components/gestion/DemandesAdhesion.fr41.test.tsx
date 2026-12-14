/**
 * FR41 — Refuser une demande d'adhésion : le motif (texte indicatif seul à l'écran) a un nom
 * lisible par un lecteur d'écran.
 */
import { describe, it, expect } from 'vitest'
import { screen } from '@testing-library/react'
import { http } from 'msw'
import { API, page } from '@/test/msw/api'
import { server } from '@/test/msw/server'
import { renderWithProviders } from '@/test/render'
import { DemandesAdhesion } from './DemandesAdhesion'

describe('FR41 DemandesAdhesion — motif du refus', () => {
  it('le motif se trouve par son nom', async () => {
    server.use(http.get(`${API}/v1/me/gestion/demandes`, () => page([{
      id: 'dem-1', tontineId: 't1', tontineNom: 'Famille', statut: 'EN_ATTENTE', userId: 'u2', firstName: 'Awa', lastName: 'Test',
      phone: null, message: null, motifRefus: null, membreId: null, createdAt: '2026-12-01T10:00:00Z', dateTraitement: null,
    }])))
    const { user } = renderWithProviders(<DemandesAdhesion online />, { auth: 'gestionnaire' })

    await user.click(await screen.findByRole('button', { name: 'Refuser' }))
    expect(screen.getByRole('textbox', { name: 'Motif du refus (facultatif)' })).toBeInTheDocument()
  })
})
