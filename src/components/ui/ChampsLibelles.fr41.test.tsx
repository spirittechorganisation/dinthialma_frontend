/**
 * FR41 — Les composants de champ Input et Select relient leur libellé visible au champ (htmlFor + id)
 * et leur message d'erreur (aria-describedby, aria-invalid, role="alert") : un lecteur d'écran annonce
 * le nom du champ et l'erreur, et non plus seulement « zone de texte » ou « liste ».
 */
import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { Input } from './Input'
import { Select } from './Select'

const OPTIONS = [{ value: 'CASH', label: 'Espèces' }, { value: 'WAVE', label: 'Wave' }]

describe('FR41 Input — libellé et erreur reliés au champ', () => {
  it('le champ se trouve par son libellé visible', () => {
    render(<Input label="Prénom" />)
    expect(screen.getByLabelText('Prénom')).toBe(screen.getByRole('textbox', { name: 'Prénom' }))
  })

  it('deux champs de la même page ont chacun leur libellé', () => {
    render(<><Input label="Prénom" /><Input label="Nom" /></>)
    expect(screen.getByLabelText('Prénom')).not.toBe(screen.getByLabelText('Nom'))
    expect(screen.getByLabelText('Prénom').id).not.toBe(screen.getByLabelText('Nom').id)
  })

  it('respecte un id fourni par l’écran', () => {
    render(<Input id="champ-prenom" label="Prénom" />)
    expect(screen.getByLabelText('Prénom')).toHaveAttribute('id', 'champ-prenom')
  })

  it('sans erreur : ni aria-invalid ni description', () => {
    render(<Input label="Prénom" />)
    const champ = screen.getByLabelText('Prénom')
    expect(champ).not.toHaveAttribute('aria-invalid')
    expect(champ).not.toHaveAttribute('aria-describedby')
  })

  it('avec erreur : champ invalide, erreur reliée et annoncée', () => {
    render(<Input label="Prénom" error="Prénom requis" />)
    const champ = screen.getByRole('textbox', { name: 'Prénom' })
    expect(champ).toHaveAttribute('aria-invalid', 'true')
    expect(champ).toHaveAccessibleDescription('Prénom requis')
    expect(screen.getByRole('alert')).toHaveTextContent('Prénom requis')
  })

  it('garde la description fournie par l’écran en plus de l’erreur', () => {
    render(<><p id="aide">Aide</p><Input label="Code" aria-describedby="aide" error="Code invalide" /></>)
    expect(screen.getByLabelText('Code')).toHaveAccessibleDescription('Aide Code invalide')
  })

  it('sans libellé visible : le nom vient de aria-label', () => {
    render(<Input aria-label="Chercher" />)
    expect(screen.getByRole('textbox', { name: 'Chercher' })).toBeInTheDocument()
  })
})

describe('FR41 Select — libellé et erreur reliés à la liste', () => {
  it('la liste se trouve par son libellé visible', () => {
    render(<Select label="Méthode de paiement" options={OPTIONS} />)
    expect(screen.getByLabelText('Méthode de paiement')).toBe(screen.getByRole('combobox', { name: 'Méthode de paiement' }))
  })

  it('respecte un id fourni par l’écran', () => {
    render(<Select id="liste-moyen" label="Méthode de paiement" options={OPTIONS} />)
    expect(screen.getByLabelText('Méthode de paiement')).toHaveAttribute('id', 'liste-moyen')
  })

  it('avec erreur : liste invalide, erreur reliée et annoncée', () => {
    render(<Select label="Méthode de paiement" options={OPTIONS} error="Méthode requise" />)
    const liste = screen.getByRole('combobox', { name: 'Méthode de paiement' })
    expect(liste).toHaveAttribute('aria-invalid', 'true')
    expect(liste).toHaveAccessibleDescription('Méthode requise')
    expect(screen.getByRole('alert')).toHaveTextContent('Méthode requise')
  })

  it('sans libellé visible : le nom vient de aria-label', () => {
    render(<Select aria-label="Filtrer par tontine" options={OPTIONS} />)
    expect(screen.getByRole('combobox', { name: 'Filtrer par tontine' })).toBeInTheDocument()
  })
})
