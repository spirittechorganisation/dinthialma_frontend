/**
 * FR39 — « Je cotise » : moyen de réception de chaque tontine créée avec B57 (panneau desktop et
 * fenêtre « Mes montants par tontine ») ; rien pour une tontine d'avant B57.
 */
import { describe, it, expect } from 'vitest'
import { screen } from '@testing-library/react'
import { renderWithProviders } from '@/test/render'
import { HomeTontinesPanel } from './HomeTontinesPanel'
import { MontantsSheet } from './HomeSheets'
import type { CotisantSummary, MaTontine } from '@/types/me'

const ligne = (id: string, nom: string, extra: object = {}) => ({
  tontineId: id, nom, tontineType: 'ROTATIVE', statut: 'ACTIVE', toursPayes: 2, toursTotal: 10,
  totalCotiseValide: 10000, totalEnAttente: 0, cotisationDue: null, ...extra,
})
const cotisant = {
  totalCotiseValide: 0, totalEnAttente: 0,
  tontines: [ligne('t1', 'Famille', { moyensRemise: ['CASH', 'WAVE'], moyenRemisePrefere: 'WAVE' }), ligne('t2', 'Bureau')],
} as unknown as CotisantSummary
const tontines = [{ id: 't1', nom: 'Famille' }, { id: 't2', nom: 'Bureau' }] as unknown as MaTontine[]

describe('FR39 Je cotise — moyen de réception', () => {
  it('panneau desktop', () => {
    renderWithProviders(<HomeTontinesPanel mode="COTISE" tontines={tontines} cotisant={cotisant} gestion={undefined} isLoading={false} selectedId={null} hidden={false} />)
    expect(screen.getByRole('link', { name: /Famille/ })).toHaveTextContent('Je reçois par Wave')
    expect(screen.getByRole('link', { name: /Bureau/ })).not.toHaveTextContent('Je reçois')
  })

  it('fenêtre « Mes montants par tontine »', () => {
    renderWithProviders(<MontantsSheet isOpen onClose={() => {}} mode="COTISE" cotisant={cotisant} gestion={undefined} hidden={false} />)
    expect(screen.getByRole('link', { name: /Famille/ })).toHaveTextContent('Je reçois par Wave')
    expect(screen.getByRole('link', { name: /Bureau/ })).not.toHaveTextContent('Je reçois')
  })
})
