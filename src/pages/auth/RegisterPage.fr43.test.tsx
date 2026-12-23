/**
 * FR43 — « Recevoir le code SMS » pendant OTP_RATE_LIMITED : grisé avec « Nouveau code dans mm:ss »
 * (`retryAfterSeconds`), puis réactivé ; début et fin de l'attente annoncés (aria-live poli).
 */
import { describe, it, expect } from 'vitest'
import { screen } from '@testing-library/react'
import { Routes, Route } from 'react-router-dom'
import { http } from 'msw'
import { API, ok, erreur } from '@/test/msw/api'
import { server } from '@/test/msw/server'
import { renderWithProviders } from '@/test/render'
import { minutesSecondes } from '@/lib/securite'
import { RegisterPage } from './RegisterPage'

function afficher() {
  return renderWithProviders(
    <Routes><Route path="/register" element={<RegisterPage />} /></Routes>,
    { route: '/register', auth: null },
  )
}

describe('FR43 bouton du code SMS', () => {
  it('minutesSecondes : mm:ss', () => {
    expect(minutesSecondes(1800)).toBe('30:00')
    expect(minutesSecondes(299)).toBe('04:59')
    expect(minutesSecondes(45)).toBe('00:45')
    expect(minutesSecondes(0)).toBe('00:00')
  })

  it('OTP_RATE_LIMITED : grisé avec le compte à rebours, annoncé, puis réactivé', async () => {
    let envois = 0
    server.use(http.post(`${API}/v1/auth/register/send-otp`, () => {
      envois++
      return envois === 1 ? erreur(429, 'OTP_RATE_LIMITED', 'Trop de demandes', { retryAfterSeconds: 2 }) : ok(null)
    }))
    const { user } = afficher()

    await user.type(screen.getByLabelText('Numéro de téléphone'), '700000001')
    await user.click(screen.getByRole('button', { name: 'Recevoir le code SMS' }))

    const bouton = await screen.findByRole('button', { name: /^Nouveau code dans 00:0[12]$/ })
    expect(bouton).toBeDisabled()
    expect(screen.getByText(/^Nouveau code possible dans \d s\.$/)).toHaveAttribute('aria-live', 'polite')

    expect(screen.getByText(/^Trop de codes demandés pour ce numéro/)).toBeInTheDocument()

    const reactive = await screen.findByRole('button', { name: 'Recevoir le code SMS' }, { timeout: 4000 })
    expect(reactive).toBeEnabled()
    expect(screen.getByText('Vous pouvez demander un nouveau code.')).toHaveAttribute('aria-live', 'polite')
    // Le message de la limite disparaît avec l'attente
    expect(screen.queryByText(/Trop de codes demandés/)).not.toBeInTheDocument()

    await user.click(reactive)
    expect(await screen.findByLabelText('Code de vérification')).toBeInTheDocument()
    expect(envois).toBe(2)
  })

  it('autre numéro : bouton réactivé, message effacé ; retour au numéro limité : de nouveau grisé', async () => {
    server.use(http.post(`${API}/v1/auth/register/send-otp`, () =>
      erreur(429, 'OTP_RATE_LIMITED', 'Trop de demandes', { retryAfterSeconds: 1800 })))
    const { user } = afficher()
    const champ = screen.getByLabelText('Numéro de téléphone')

    await user.type(champ, '700000001')
    await user.click(screen.getByRole('button', { name: 'Recevoir le code SMS' }))
    expect(await screen.findByRole('button', { name: /^Nouveau code dans (30:00|29:59)$/ })).toBeDisabled()
    expect(screen.getByText(/^Trop de codes demandés pour ce numéro/)).toBeInTheDocument()

    await user.type(champ, '{Backspace}2')
    expect(await screen.findByRole('button', { name: 'Recevoir le code SMS' })).toBeEnabled()
    expect(screen.queryByText(/Trop de codes demandés/)).not.toBeInTheDocument()

    await user.type(champ, '{Backspace}1')
    expect(await screen.findByRole('button', { name: /^Nouveau code dans (30:00|29:59)$/ })).toBeDisabled()
  })

  it('sans limite : le bouton reste « Recevoir le code SMS », rien n’est annoncé', async () => {
    afficher()
    expect(screen.getByRole('button', { name: 'Recevoir le code SMS' })).toBeEnabled()
    expect(screen.queryByText(/Nouveau code/)).not.toBeInTheDocument()
  })
})
