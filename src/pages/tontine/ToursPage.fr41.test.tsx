/**
 * FR41 — Démarrer un tour : le champ « Fin » s'appelle « Fin », même quand le bouton « Reprendre la date
 * proposée » est affiché (un <label> englobant les deux nommait le bouton et laissait le champ sans nom) ;
 * la date proposée et l'erreur « fin avant le début » sont reliées au champ.
 */
import { describe, it, expect } from 'vitest'
import { screen, fireEvent } from '@testing-library/react'
import { http } from 'msw'
import { API, ok } from '@/test/msw/api'
import { server } from '@/test/msw/server'
import { renderWithProviders } from '@/test/render'
import { DemarrerTourSheet } from './ToursPage'

function afficher() {
  server.use(http.get(`${API}/v1/tontines/t1/cycles/proposition`, () => ok({ dateDebut: '2026-12-14', dateFin: '2027-01-14', echeances: [] })))
  return renderWithProviders(<DemarrerTourSheet tontineId="t1" onClose={() => {}} />, { auth: 'gestionnaire' })
}

describe('FR41 DemarrerTourSheet — libellés des dates', () => {
  it('Début et Fin se trouvent par leur libellé ; la date proposée décrit la fin', async () => {
    afficher()
    expect(screen.getByLabelText('Début')).toBeInTheDocument()
    const fin = screen.getByLabelText('Fin')
    expect(await screen.findByText(/Date proposée selon le rythme/)).toBeInTheDocument()
    expect(fin).toHaveAccessibleDescription('Date proposée selon le rythme de la tontine.')
  })

  it('date choisie : le nom reste « Fin » malgré le bouton « Reprendre la date proposée »', async () => {
    afficher()
    await screen.findByText(/Date proposée selon le rythme/)
    fireEvent.change(screen.getByLabelText('Fin'), { target: { value: '2027-02-01' } })
    expect(screen.getByRole('button', { name: 'Reprendre la date proposée' })).toBeInTheDocument()
    expect(screen.getByLabelText('Fin')).toHaveAccessibleName('Fin')
    // le bouton garde son propre nom (un <label> englobant le lui prenait)
    expect(screen.getByRole('button', { name: 'Reprendre la date proposée' })).toHaveAccessibleName('Reprendre la date proposée')
  })

  it('fin avant le début : erreur reliée et annoncée', async () => {
    afficher()
    fireEvent.change(screen.getByLabelText('Fin'), { target: { value: '2000-01-01' } })
    const fin = screen.getByLabelText('Fin')
    expect(screen.getByRole('alert')).toHaveTextContent('La fin doit être après le début.')
    expect(fin).toHaveAttribute('aria-invalid', 'true')
    expect(fin).toHaveAccessibleDescription('La fin doit être après le début.')
  })
})
