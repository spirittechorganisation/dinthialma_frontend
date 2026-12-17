/**
 * FR41 — Choix d'une tontine : la recherche (texte indicatif seul à l'écran) a un nom.
 */
import { describe, it, expect } from 'vitest'
import { screen } from '@testing-library/react'
import { renderWithProviders } from '@/test/render'
import { TontinePickerSheet } from './HomeSheets'

const options = Array.from({ length: 7 }, (_, i) => ({ id: `t${i}`, nom: `Tontine ${i}` }))

describe('FR41 TontinePickerSheet — recherche', () => {
  it('le champ de recherche se trouve par son nom', () => {
    renderWithProviders(<TontinePickerSheet isOpen onClose={() => {}} options={options} onSelect={() => {}} />)
    expect(screen.getByRole('textbox', { name: 'Chercher une tontine' })).toBeInTheDocument()
  })
})
