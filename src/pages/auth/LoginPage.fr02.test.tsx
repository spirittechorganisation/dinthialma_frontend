/**
 * FR02 — Compte pré-inscrit (B02) : reconnu par le code `ACCOUNT_PRE_ENROLLED`, jamais par le texte du message.
 */
import { describe, it, expect, beforeEach } from 'vitest'
import { screen } from '@testing-library/react'
import { Routes, Route } from 'react-router-dom'
import { http } from 'msw'
import { API, erreur } from '@/test/msw/api'
import { server } from '@/test/msw/server'
import { renderWithProviders } from '@/test/render'
import { setUserPhone } from '@/lib/tokenStorage'
import { LoginPage } from './LoginPage'

beforeEach(() => {
  localStorage.clear()
  setUserPhone('221770000001')
})

async function seConnecter(reponse: () => Response) {
  server.use(http.post(`${API}/v1/auth/login`, reponse))
  const r = renderWithProviders(
    <Routes><Route path="/login" element={<LoginPage />} /></Routes>,
    { route: '/login', auth: null },
  )
  await r.user.type(await screen.findByLabelText('Mot de passe'), 'Secret123!')
  await r.user.click(screen.getByRole('button', { name: /Se connecter/ }))
  return r
}

describe('FR02 LoginPage — compte pré-inscrit', () => {
  it('code ACCOUNT_PRE_ENROLLED, quel que soit le texte : écran « Compte non activé »', async () => {
    await seConnecter(() => erreur(403, 'ACCOUNT_PRE_ENROLLED', 'Accès refusé'))
    expect(await screen.findByText('Compte non activé')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /S'inscrire maintenant/ })).toBeInTheDocument()
  })

  it('texte « pré-inscrit » sans le code : erreur ordinaire, pas l’écran du compte pré-inscrit', async () => {
    await seConnecter(() => erreur(403, 'FORBIDDEN', 'Compte pré-inscrit par votre gestionnaire, pas encore inscrit'))
    expect(await screen.findByText('Accès refusé.')).toBeInTheDocument()
    expect(screen.queryByText('Compte non activé')).not.toBeInTheDocument()
  })
})
