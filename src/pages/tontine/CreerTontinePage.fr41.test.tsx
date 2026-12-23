/**
 * FR41 — Création d'une tontine : les champs de l'assistant se trouvent par leur nom, et l'erreur
 * « date de début passée » est reliée au champ Début (en plus d'être annoncée).
 * Parcours repris de CreerTontinePage.fr23.test.tsx ; les tests [caractérisation] ne sont pas modifiés.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { screen, within, fireEvent } from '@testing-library/react'
import { Routes, Route } from 'react-router-dom'
import { http } from 'msw'
import { API, ok } from '@/test/msw/api'
import { server } from '@/test/msw/server'
import { renderWithProviders } from '@/test/render'
import { uneTontine } from '@/test/factories/tontine'
import { CreerTontinePage } from './CreerTontinePage'

const MESSAGE = 'La date de début est passée : choisissez aujourd’hui ou une date future.'

function afficher() {
  server.use(http.post(`${API}/v1/tontines`, () => ok(uneTontine({ id: 't-new' }))))
  return renderWithProviders(
    <Routes>
      <Route path="/creer" element={<CreerTontinePage />} />
    </Routes>,
    { route: '/creer', auth: 'membre' },
  )
}

type User = ReturnType<typeof afficher>['user']

const principal = (nom: string) => screen.getAllByRole('button', { name: nom })[0]
const choisir = (user: User, groupe: string, option: string) =>
  user.click(within(screen.getByRole('radiogroup', { name: groupe })).getByRole('radio', { name: option }))

/** Épargne « Pour un événement », montant libre, chaque jour : s'arrête sur « Jusqu'à quand ? » */
async function jusquAuxDates(user: User) {
  await user.click(screen.getByRole('radio', { name: /^Autre chose/ }))
  await user.click(principal('Continuer'))
  await choisir(user, 'Type', 'Pour un événement')
  await user.click(principal('Continuer'))
  await choisir(user, 'Montant', 'Montant libre')
  await user.type(screen.getByRole('textbox', { name: 'Minimum par cotisation (facultatif)' }), '2000')
  await choisir(user, 'Rythme des cotisations', 'Jour')
  await user.click(principal('Continuer'))
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  Object.defineProperty(navigator, 'onLine', { configurable: true, value: true })
  vi.setSystemTime(new Date('2026-11-22T10:00:00Z'))
})

afterEach(() => {
  vi.useRealTimers()
})

describe('FR41 CreerTontinePage — noms des champs et erreur de date', () => {
  it('les dates se trouvent par leur libellé, sans description tant qu’il n’y a pas d’erreur', async () => {
    const { user } = afficher()
    await jusquAuxDates(user)
    expect(screen.getByLabelText('Début')).not.toHaveAttribute('aria-describedby')
    expect(screen.getByLabelText('Événement')).toBeInTheDocument()
  })

  it('date de début passée : l’erreur est reliée au champ Début et annoncée', async () => {
    const { user } = afficher()
    await jusquAuxDates(user)
    fireEvent.change(screen.getByLabelText('Événement'), { target: { value: '2026-12-31' } })
    fireEvent.change(screen.getByLabelText('Début'), { target: { value: '2026-11-21' } })
    // « Jusqu'à quand ? » → commission → moyens de paiement → moyens de réception → caisse (FR07) → récapitulatif
    for (let i = 0; i < 5; i++) await user.click(principal('Continuer'))
    await user.click(principal('Créer la tontine'))

    expect(await screen.findByRole('alert')).toHaveTextContent(MESSAGE)
    const debut = screen.getByLabelText('Début')
    expect(debut).toHaveAttribute('aria-invalid', 'true')
    expect(debut).toHaveAccessibleDescription(MESSAGE)
  })
})
