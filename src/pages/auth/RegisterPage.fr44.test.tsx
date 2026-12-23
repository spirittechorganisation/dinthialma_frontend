/**
 * FR44 — Jetons de `pin/setup` (B55) : inscription → création du PIN avec le mot de passe → accueil,
 * sans écran de connexion ni appel à `login-pin` ; les jetons renvoyés remplacent ceux de l'inscription.
 */
import { describe, it, expect } from 'vitest'
import { screen } from '@testing-library/react'
import { Routes, Route } from 'react-router-dom'
import { http } from 'msw'
import { API, ok } from '@/test/msw/api'
import { server } from '@/test/msw/server'
import { renderWithProviders } from '@/test/render'
import { creerJwt } from '@/test/auth'
import { getRefreshToken, getPinConfigured } from '@/lib/tokenStorage'
import { UserRole } from '@/types/common'
import { RegisterPage } from './RegisterPage'
import { PinSetupPage } from './PinSetupPage'

describe('FR44 inscription → code secret', () => {
  it('les jetons de pin/setup sont pris : ni écran de connexion, ni login-pin', async () => {
    let loginsPin = 0
    let logins = 0
    server.use(
      http.post(`${API}/v1/auth/register/complete`, () => ok({
        keycloakId: 'kc-1', phone: '+221700000001', firstName: 'Aïcha', lastName: 'Ndiaye', role: 'USER',
        access_token: creerJwt([UserRole.USER]), refresh_token: 'refresh-inscription', pin_configured: false,
      })),
      http.post(`${API}/v1/auth/pin/setup`, () => ok({
        confiance: true, access_token: creerJwt([UserRole.USER]), refresh_token: 'refresh-du-setup',
        expires_in: 300, refresh_expires_in: 0, token_type: 'Bearer',
      })),
      http.post(`${API}/v1/auth/login-pin`, () => { loginsPin++; return ok({}) }),
      http.post(`${API}/v1/auth/login`, () => { logins++; return ok({}) }),
    )
    const { user } = renderWithProviders(
      <Routes>
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/pin/setup" element={<PinSetupPage />} />
        <Route path="/login" element={<p>Écran de connexion</p>} />
        <Route path="/accueil" element={<p>Accueil</p>} />
      </Routes>,
      { route: '/register', auth: null },
    )

    await user.type(screen.getByLabelText('Numéro de téléphone'), '700000001')
    await user.click(screen.getByRole('button', { name: 'Recevoir le code SMS' }))
    await user.type(await screen.findByLabelText('Code de vérification'), '123456')
    await user.click(screen.getByRole('button', { name: 'Vérifier le code' }))
    await user.type(await screen.findByLabelText('Prénom'), 'Aïcha')
    await user.type(screen.getByLabelText('Nom'), 'Ndiaye')
    await user.type(screen.getByLabelText('Mot de passe'), 'Secret123!')
    await user.type(screen.getByLabelText('Confirmer'), 'Secret123!')
    await user.click(screen.getByRole('button', { name: 'Créer mon compte' }))

    // Écran du code secret : PIN, confirmation, mot de passe
    await screen.findByText('Créez votre PIN')
    expect(getRefreshToken()).toBe('refresh-inscription')
    await user.keyboard('482913')
    await user.keyboard('482913')
    await user.type(await screen.findByLabelText('Mot de passe'), 'Secret123!')
    await user.click(screen.getByRole('button', { name: 'Créer mon code secret' }))

    expect(await screen.findByText('Accueil')).toBeInTheDocument()
    expect(screen.queryByText('Écran de connexion')).not.toBeInTheDocument()
    expect(loginsPin).toBe(0)
    expect(logins).toBe(0)
    expect(getRefreshToken()).toBe('refresh-du-setup')
    expect(getPinConfigured()).toBe(true)
  })
})
