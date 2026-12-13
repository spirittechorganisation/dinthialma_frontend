/**
 * PI-SPI dans les cartes des moyens (FR39) : annoncé « Bientôt disponible » dans ses couleurs officielles,
 * ni cochable ni cliquable, jamais ajouté aux moyens choisis.
 */
import { describe, it, expect, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { CartesMoyens } from './CartesMoyens'

describe('CartesMoyens — PI-SPI', () => {
  it('carte visible, non cochable, logo en couleur', async () => {
    const onChange = vi.fn()
    render(<CartesMoyens label="Moyens" value={['CASH']} onChange={onChange} />)
    const groupe = within(screen.getByRole('group', { name: 'Moyens' }))

    expect(groupe.queryByRole('checkbox', { name: 'PI-SPI' })).not.toBeInTheDocument()
    expect(groupe.getAllByRole('checkbox')).toHaveLength(3)

    const carte = groupe.getByText('PI-SPI').closest('[aria-disabled="true"]') as HTMLElement
    expect(carte).toHaveTextContent('Bientôt disponible')
    expect(carte.querySelector('img')?.getAttribute('src')).toBe('/moyens-paiement/pispi-officiel.png')
    expect(carte.querySelector('.grayscale')).toBeNull()

    await userEvent.click(carte)
    expect(onChange).not.toHaveBeenCalled()
  })
})
