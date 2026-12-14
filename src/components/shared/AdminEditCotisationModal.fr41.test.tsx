/**
 * FR41 — « Modifier la cotisation » : chaque champ a un nom lisible par un lecteur d'écran
 * (libellé visible relié au champ) et les erreurs de saisie sont reliées au champ et annoncées.
 */
import { describe, it, expect } from 'vitest'
import { screen } from '@testing-library/react'
import { http } from 'msw'
import { API, ok } from '@/test/msw/api'
import { server } from '@/test/msw/server'
import { renderWithProviders } from '@/test/render'
import { uneTontine } from '@/test/factories/tontine'
import { AdminEditCotisationModal } from './AdminEditCotisationModal'

function afficher() {
  server.use(
    http.get(`${API}/v1/tontines/t1`, () => ok(uneTontine({ id: 't1', monRole: 'GESTIONNAIRE', moyensPaiement: ['CASH', 'WAVE'] }))),
  )
  return renderWithProviders(
    <AdminEditCotisationModal isOpen onClose={() => {}} tontineId="t1" cotisationId="cot1" membreNom="Awa"
      initialValues={{ montant: 5000, methodePaiement: 'CASH', referenceTransaction: 'REF-1', note: 'Cahier p. 2' }} />,
    { auth: 'gestionnaire' },
  )
}

describe('FR41 Modifier la cotisation — libellés des champs', () => {
  it('chaque champ se trouve par son libellé', async () => {
    afficher()
    await screen.findByRole('option', { name: 'Wave' })

    expect(screen.getByLabelText('Montant (FCFA)')).toHaveValue(5000)
    expect(screen.getByLabelText('Méthode de paiement')).toHaveValue('CASH')
    expect(screen.getByLabelText('Référence transaction (optionnel)')).toHaveValue('REF-1')
    expect(screen.getByLabelText('Note (optionnel)')).toHaveValue('Cahier p. 2')
  })

  it('les champs ont le bon rôle et le bon nom', async () => {
    afficher()
    await screen.findByRole('option', { name: 'Wave' })

    expect(screen.getByRole('spinbutton', { name: 'Montant (FCFA)' })).toBeInTheDocument()
    expect(screen.getByRole('combobox', { name: 'Méthode de paiement' })).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'Référence transaction (optionnel)' })).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'Note (optionnel)' })).toBeInTheDocument()
  })

  it('montant invalide : l’erreur est reliée au champ et annoncée', async () => {
    const { user } = afficher()
    await screen.findByRole('option', { name: 'Wave' })
    const montant = screen.getByLabelText('Montant (FCFA)')
    expect(montant).not.toHaveAttribute('aria-invalid')

    await user.clear(montant)
    await user.click(screen.getByRole('button', { name: 'Enregistrer les modifications' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Montant invalide')
    expect(montant).toHaveAttribute('aria-invalid', 'true')
    expect(montant).toHaveAccessibleDescription('Montant invalide')
  })
})
