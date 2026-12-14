/**
 * FR41 — Payer et Encaisser : le choix du moyen de paiement est un groupe nommé (« Moyen de paiement »)
 * dont l'état sélectionné est annoncé, son erreur est reliée au groupe ; le pavé numérique est un groupe
 * nommé. Création, modification et Réglages : le numéro Wave / Orange Money (NumeroModal) a son libellé,
 * son erreur et sa note reliés au champ.
 */
import { describe, it, expect, vi } from 'vitest'
import { screen, within } from '@testing-library/react'
import { renderWithProviders } from '@/test/render'
import { PaymentMethodTiles } from './PaymentMethodTiles'
import { AmountPad } from './AmountPad'
import { NumeroModal } from './NumeroModal'

describe('FR41 PaymentMethodTiles — groupe « Moyen de paiement »', () => {
  it('le groupe porte le nom de sa légende et annonce le moyen choisi', () => {
    renderWithProviders(<PaymentMethodTiles value="CASH" onChange={() => {}} acceptes={['CASH', 'WAVE']} />)
    const groupe = screen.getByRole('radiogroup', { name: 'Moyen de paiement' })
    expect(within(groupe).getByRole('radio', { name: 'Espèces' })).toHaveAttribute('aria-checked', 'true')
    expect(within(groupe).getByRole('radio', { name: 'Wave' })).toHaveAttribute('aria-checked', 'false')
  })

  it('un moyen non accepté est annoncé comme tel', () => {
    renderWithProviders(<PaymentMethodTiles value="CASH" onChange={() => {}} acceptes={['CASH']} />)
    expect(screen.getByRole('radio', { name: 'Wave Non accepté' })).toBeDisabled()
  })

  it('sans erreur : pas de description', () => {
    renderWithProviders(<PaymentMethodTiles value="CASH" onChange={() => {}} />)
    expect(screen.getByRole('radiogroup', { name: 'Moyen de paiement' })).not.toHaveAttribute('aria-describedby')
  })

  it('avec erreur : reliée au groupe et annoncée', () => {
    renderWithProviders(<PaymentMethodTiles value="" onChange={() => {}} error="Choisissez un moyen" />)
    expect(screen.getByRole('radiogroup', { name: 'Moyen de paiement' })).toHaveAccessibleDescription('Choisissez un moyen')
    expect(screen.getByRole('alert')).toHaveTextContent('Choisissez un moyen')
  })
})

describe('FR41 AmountPad — pavé numérique', () => {
  it('le pavé est un groupe nommé, ses touches ont un nom', () => {
    renderWithProviders(<AmountPad value={0} onChange={() => {}} />)
    const pave = screen.getByRole('group', { name: 'Pavé numérique' })
    expect(within(pave).getByRole('button', { name: '5' })).toBeInTheDocument()
    expect(within(pave).getByRole('button', { name: 'Effacer' })).toBeInTheDocument()
  })
})

describe('FR41 NumeroModal — numéro de réception', () => {
  const afficher = (note?: string) => renderWithProviders(
    <NumeroModal titre="Numéro Wave" valeur="" onValider={vi.fn()} onClose={() => {}} note={note} />,
  )

  it('le champ se trouve par son libellé', () => {
    afficher()
    expect(screen.getByRole('textbox', { name: 'Numéro Wave' })).toBeInTheDocument()
  })

  it('la note sous le champ est reliée au champ', () => {
    afficher('Les membres actifs seront prévenus.')
    expect(screen.getByRole('textbox', { name: 'Numéro Wave' })).toHaveAccessibleDescription('Les membres actifs seront prévenus.')
  })

  it('numéro trop court : champ invalide, erreur reliée et annoncée', async () => {
    const { user } = afficher('Les membres actifs seront prévenus.')
    const champ = screen.getByRole('textbox', { name: 'Numéro Wave' })
    expect(champ).not.toHaveAttribute('aria-invalid', 'true')
    await user.type(champ, '123')
    await user.click(screen.getByRole('button', { name: 'Valider' }))

    expect(screen.getByRole('alert')).toHaveTextContent('Le numéro doit avoir 8 à 15 chiffres.')
    expect(champ).toHaveAttribute('aria-invalid', 'true')
    expect(champ).toHaveAccessibleDescription('Le numéro doit avoir 8 à 15 chiffres. Les membres actifs seront prévenus.')
  })
})
