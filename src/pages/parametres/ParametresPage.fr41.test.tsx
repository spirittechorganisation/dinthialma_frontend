/**
 * FR41 — Paramètres : chaque champ des fenêtres « Mes informations », « Changer de numéro » et
 * « Modifier mon mot de passe » a un nom, et ses erreurs lui sont reliées sans entrer dans son nom.
 */
import { describe, it, expect } from 'vitest'
import { screen, within } from '@testing-library/react'
import { Routes, Route } from 'react-router-dom'
import { renderWithProviders } from '@/test/render'
import { ParametresPage } from './ParametresPage'

function afficher() {
  return renderWithProviders(<Routes><Route path="/parametres" element={<ParametresPage />} /></Routes>, { route: '/parametres' })
}

describe('FR41 ParametresPage — libellés et erreurs', () => {
  it('Mes informations : l’erreur est reliée au champ et ne change pas son nom', async () => {
    const { user } = afficher()
    await user.click(await screen.findByRole('button', { name: /Mes informations/ }))
    const fenetre = await screen.findByRole('dialog', { name: 'Mes informations' })

    const prenom = within(fenetre).getByRole('textbox', { name: 'Prénom' })
    await user.clear(prenom)
    expect(prenom).toHaveAttribute('aria-invalid', 'true')
    expect(prenom).toHaveAccessibleDescription('Au moins 2 caractères')
    expect(within(fenetre).getByRole('textbox', { name: 'Nom' })).not.toHaveAttribute('aria-invalid', 'true')
    expect(within(fenetre).getByRole('textbox', { name: 'Email (facultatif)' })).toBeInTheDocument()
  })

  it('Changer de numéro : le champ a un nom, l’erreur lui est reliée', async () => {
    const { user } = afficher()
    await user.click(await screen.findByRole('button', { name: /Numéro de téléphone/ }))
    const fenetre = await screen.findByRole('dialog', { name: 'Changer de numéro' })

    const numero = within(fenetre).getByRole('textbox', { name: 'Nouveau numéro de téléphone' })
    await user.type(numero, '12')
    await user.click(within(fenetre).getByRole('button', { name: 'Recevoir le code' }))
    expect(within(fenetre).getByRole('alert')).toHaveTextContent('Numéro à 9 chiffres')
    expect(numero).toHaveAttribute('aria-invalid', 'true')
    expect(numero).toHaveAccessibleDescription('Numéro à 9 chiffres')
  })

  it('Modifier mon mot de passe : l’erreur est reliée au champ concerné', async () => {
    const { user } = afficher()
    await user.click(await screen.findByRole('button', { name: /Modifier mon mot de passe/ }))
    const fenetre = await screen.findByRole('dialog', { name: 'Modifier mon mot de passe' })
    const ancien = within(fenetre).getByLabelText('Mot de passe actuel')
    const nouveau = within(fenetre).getByLabelText('Nouveau mot de passe')

    await user.click(within(fenetre).getByRole('button', { name: 'Enregistrer' }))
    expect(ancien).toHaveAccessibleDescription('Indiquez votre mot de passe actuel.')
    expect(ancien).toHaveAttribute('aria-invalid', 'true')
    expect(nouveau).not.toHaveAttribute('aria-invalid', 'true')

    await user.type(ancien, 'ancien-test')
    await user.type(nouveau, 'court')
    await user.click(within(fenetre).getByRole('button', { name: 'Enregistrer' }))
    expect(nouveau).toHaveAccessibleDescription('Au moins 8 caractères.')
    expect(ancien).not.toHaveAttribute('aria-invalid', 'true')
  })
})
