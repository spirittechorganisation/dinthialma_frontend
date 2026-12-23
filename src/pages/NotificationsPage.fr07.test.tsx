/**
 * FR07 — Notification CAISSE_OUVERTE (B29) : le gestionnaire a ouvert la caisse aux membres → la page Caisse.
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

function afficher(type: NotificationType, titre: string, body = 'Détail') {
  const notif: NotificationItem = {
    id: 'n1', type, title: titre, body, read: false, tontineId: 't1', cycleId: 'c3', membreId: 'm-awa',
    createdAt: '2026-11-25T10:00:00Z',
  }
  server.use(
    http.get(`${API}/v1/notifications`, () => page([notif])),
    http.get(`${API}/v1/tontines`, () => page([uneTontine({ id: 't1', nom: 'Famille', monRole: 'MEMBRE' })])),
    http.patch(`${API}/v1/notifications/n1/read`, () => ok(null)),
  )
  return renderWithProviders(
    <Routes>
      <Route path="/notifications" element={<NotificationsPage />} />
      <Route path="/tontine/:id" element={<Lieu />} />
      <Route path="/tontine/:id/caisse" element={<Lieu />} />
    </Routes>,
    { route: '/notifications', auth: 'membre' },
  )
}

describe('FR07 NotificationsPage — caisse ouverte', () => {
  it('CAISSE_OUVERTE : lien vers la rubrique Caisse', async () => {
    const { user } = afficher(NotificationType.CAISSE_OUVERTE, 'La caisse est ouverte')
    await user.click(await screen.findByText('La caisse est ouverte'))
    expect(await screen.findByText('Lieu /tontine/t1/caisse')).toBeInTheDocument()
  })
})
