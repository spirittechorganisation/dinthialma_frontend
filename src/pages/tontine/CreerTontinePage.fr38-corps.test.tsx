/**
 * FR38 — Preuve que le nouvel assistant (une question par écran) envoie exactement le même corps à
 * POST /v1/tontines que l'assistant d'avant FR38 pour les mêmes choix.
 * Les corps attendus (creation/corpsAvantFR38.json) ont été relevés le 02/12/2026 en pilotant l'ancien assistant
 * avec les mêmes scénarios (creation/scenariosCreation.ts), avant toute modification de l'écran.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { screen, waitFor } from '@testing-library/react'
import { Routes, Route } from 'react-router-dom'
import { http } from 'msw'
import { API, ok } from '@/test/msw/api'
import { server } from '@/test/msw/server'
import { renderWithProviders } from '@/test/render'
import { creerJwt } from '@/test/auth'
import { uneTontine } from '@/test/factories/tontine'
import { piloterCreation } from '@/test/pilotes/creation'
import { UserRole } from '@/types/common'
import { CreerTontinePage } from './CreerTontinePage'
import { SCENARIOS } from './creation/scenariosCreation'
import CORPS_AVANT_FR38 from './creation/corpsAvantFR38.json'

function afficher() {
  const envois: Record<string, unknown>[] = []
  server.use(
    http.post(`${API}/v1/tontines`, async ({ request }) => { envois.push((await request.json()) as Record<string, unknown>); return ok(uneTontine({ id: 't-new' })) }),
    http.post(`${API}/v1/auth/refresh`, () => ok({ access_token: creerJwt([UserRole.ADMIN, UserRole.MEMBER]), refresh_token: 'r2' })),
    // La liste des ordres du backend contient HYBRIDE (affiché « Mixte »)
    http.get(`${API}/v1/code-list/type/ORDRE_BENEFICIAIRE`, () => ok(['ROTATION', 'ALEATOIRE', 'MANUEL', 'HYBRIDE']
      .map((value, i) => ({ id: `o${i}`, type: 'ORDRE_BENEFICIAIRE', value, description: value, systemAssign: true })))),
  )
  const rendu = renderWithProviders(<Routes><Route path="/creer" element={<CreerTontinePage />} /></Routes>, { route: '/creer', auth: 'membre' })
  return { ...rendu, envois }
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-11-20T10:00:00Z'))
  Object.defineProperty(navigator, 'onLine', { configurable: true, value: true })
})

afterEach(() => { vi.useRealTimers() })

describe('FR38 CreerTontinePage — corps identique à celui d’avant FR38', () => {
  it('chaque scénario a son corps de référence', () => {
    expect(Object.keys(CORPS_AVANT_FR38).sort()).toEqual(SCENARIOS.map((s) => s.nom).sort())
  })

  for (const s of SCENARIOS) {
    it(s.nom, async () => {
      const { user, envois } = afficher()

      await piloterCreation(user, s)

      await waitFor(() => expect(envois).toHaveLength(1))
      expect(envois[0]).toStrictEqual((CORPS_AVANT_FR38 as Record<string, unknown>)[s.nom])
      expect(await screen.findByText('Tontine créée ✓')).toBeInTheDocument()
    }, 30000)
  }
})
