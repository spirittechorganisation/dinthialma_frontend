/** FR34 — Fil d'activité : un solde de départ (type REPRISE de /me/activite) s'affiche « Solde de départ (cahier) ». */
import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import type { ActiviteItem } from '@/types/me'
import { ActiviteRow, affichageActivite } from './ActivityFeed'

const reprise: ActiviteItem = {
  id: 'a1', type: 'REPRISE', date: '2026-11-01T00:00:00Z', montant: 44000, sens: 'EPARGNE', statut: null,
  tontineId: 't1', tontineNom: 'Tabaski', cycleId: 'c0', numeroCycle: 0, cotisationId: 'k1', membreId: 'm1', membreNom: null,
  libelle: 'Solde de départ (cahier) Tabaski',
}

describe('FR34 ActivityFeed — REPRISE', () => {
  it('libellé « Solde de départ (cahier) » et pastille « Cahier »', () => {
    expect(affichageActivite(reprise).libelle).toBe('Solde de départ (cahier)')
    expect(affichageActivite(reprise).gain).toBe(false)

    render(<ul><ActiviteRow mode="COTISE" it={reprise} onOpen={() => {}} /></ul>)

    expect(screen.getByText('Solde de départ (cahier) · Tabaski')).toBeInTheDocument()
    expect(screen.getByText('Cahier')).toBeInTheDocument()
    expect(screen.getByText('44.000F')).toBeInTheDocument()
  })
})
