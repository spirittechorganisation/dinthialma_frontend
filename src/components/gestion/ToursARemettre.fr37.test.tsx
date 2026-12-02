/**
 * FR37 — « Tours à remettre » ne concerne que les rotatives (remise du jackpot) : une épargne n'y figure jamais,
 * même si `toursARemettre` en contenait (vocabulaire « tour / remettre » réservé aux rotatives, FR25).
 */
import { describe, it, expect } from 'vitest'
import { screen, within } from '@testing-library/react'
import { renderWithProviders } from '@/test/render'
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

const TOUR = [{ cycleId: 'c2', numeroCycle: 2, dateFin: '2026-11-21' }]

describe('FR37 ToursARemettre — épargne exclue', () => {
  it('épargne seule : rien n’est affiché', () => {
    renderWithProviders(<ToursARemettre lignes={[ligne({ tontineId: 't9', nom: 'Tabaski', tontineType: 'EVENEMENTIELLE' as GestionTontineSummary['tontineType'], toursARemettre: TOUR })]} />)

    expect(screen.queryByRole('region', { name: 'Tours à remettre' })).not.toBeInTheDocument()
  })

  it('rotative et épargne : seule la rotative est listée', () => {
    renderWithProviders(<ToursARemettre lignes={[
      ligne({ tontineId: 't1', nom: 'Famille', toursARemettre: TOUR }),
      ligne({ tontineId: 't9', nom: 'Tabaski', tontineType: 'EVENEMENTIELLE' as GestionTontineSummary['tontineType'], toursARemettre: [{ cycleId: 'c5', numeroCycle: 5, dateFin: '2026-11-20' }] }),
    ]} />)

    const items = within(screen.getByRole('region', { name: 'Tours à remettre' })).getAllByRole('listitem')
    expect(items).toHaveLength(1)
    expect(items[0]).toHaveTextContent('Tour 2 · Famille')
  })
})
