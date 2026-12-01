/**
 * FR35 — Notifications des demandes de retrait (B42 lot 2) :
 * RETRAIT_DEMANDE (gestionnaire) → « À valider » de la tontine ; RETRAIT_ACCEPTE / RETRAIT_REFUSE (membre) → fiche de l'épargne.
 */
import { describe, it, expect } from 'vitest'
import { screen } from '@testing-library/react'
import { Routes, Route, useLocation } from 'react-router-dom'
import { http } from 'msw'
import { API, ok, page } from '@/test/msw/api'
import { server } from '@/test/msw/server'
import { renderWithProviders } from '@/test/render'
import { uneTontine } from '@/test/factories/tontine'
import { NotificationType, type NotificationItem } from '@/types/notification'
import { NotificationsPage } from './NotificationsPage'

function Lieu() {
  const { pathname, search } = useLocation()
  return <p>Lieu {pathname}{search}</p>
}

function afficher(type: NotificationType, monRole: 'GESTIONNAIRE' | 'MEMBRE') {
  const notif: NotificationItem = {
    id: 'n1', type, title: 'Retrait', body: 'Demande de retrait', read: false, tontineId: 't1', membreId: 'm-awa',
    createdAt: '2026-11-25T10:00:00Z',
  }
  server.use(
    http.get(`${API}/v1/notifications`, () => page([notif])),
    http.get(`${API}/v1/tontines`, () => page([uneTontine({ id: 't1', nom: 'Tabaski', monRole })])),
    http.patch(`${API}/v1/notifications/n1/read`, () => ok(null)),
  )
  return renderWithProviders(
    <Routes>
      <Route path="/notifications" element={<NotificationsPage />} />
      <Route path="/a-valider" element={<Lieu />} />
      <Route path="/tontine/:id" element={<Lieu />} />
      <Route path="/tontine/:id/membres/:membreId" element={<Lieu />} />
    </Routes>,
    { route: '/notifications', auth: monRole === 'GESTIONNAIRE' ? 'gestionnaire' : 'membre' },
  )
}

describe('FR35 NotificationsPage — retraits demandés', () => {
  it('RETRAIT_DEMANDE : « À valider » de la tontine', async () => {
    const { user } = afficher(NotificationType.RETRAIT_DEMANDE, 'GESTIONNAIRE')

    await user.click(await screen.findByText('Retrait'))

    expect(await screen.findByText('Lieu /a-valider?tontine=t1')).toBeInTheDocument()
  })

  it.each([NotificationType.RETRAIT_ACCEPTE, NotificationType.RETRAIT_REFUSE])('%s : fiche de l’épargne', async (type) => {
    const { user } = afficher(type, 'MEMBRE')

    await user.click(await screen.findByText('Retrait'))

    expect(await screen.findByText('Lieu /tontine/t1')).toBeInTheDocument()
  })
})
