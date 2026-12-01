/**
 * FR33 — Notification REMISE_AUTO_IMPOSSIBLE (gestionnaire) : la remise automatique n'a pas pu se faire ;
 * le lien ouvre l'aperçu de remise du tour (`?remise=1`).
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

function afficher(notif: NotificationItem) {
  server.use(
    http.get(`${API}/v1/notifications`, () => page([notif])),
    http.get(`${API}/v1/tontines`, () => page([uneTontine({ id: 't1', nom: 'Famille', monRole: 'GESTIONNAIRE' })])),
    http.patch(`${API}/v1/notifications/${notif.id}/read`, () => ok(null)),
  )
  return renderWithProviders(
    <Routes>
      <Route path="/notifications" element={<NotificationsPage />} />
      <Route path="/tontine/:id/tours/:cycleId" element={<Lieu />} />
      <Route path="/tontine/:id/tours" element={<Lieu />} />
    </Routes>,
    { route: '/notifications', auth: 'gestionnaire' },
  )
}

const base: NotificationItem = {
  id: 'n1', type: NotificationType.REMISE_AUTO_IMPOSSIBLE, title: 'Remise automatique impossible', read: false,
  body: 'Le tour 3 de Famille n’a pas pu être remis automatiquement.', tontineId: 't1', cycleId: 'c3',
  createdAt: '2026-11-28T10:00:00Z',
}

describe('FR33 NotificationsPage — REMISE_AUTO_IMPOSSIBLE', () => {
  it('ouvre l’aperçu de remise du tour', async () => {
    const { user } = afficher(base)

    await user.click(await screen.findByText('Remise automatique impossible'))

    expect(await screen.findByText('Lieu /tontine/t1/tours/c3?remise=1')).toBeInTheDocument()
  })

  it('sans tour indiqué : la liste des tours', async () => {
    const { user } = afficher({ ...base, cycleId: null })

    await user.click(await screen.findByText('Remise automatique impossible'))

    expect(await screen.findByText('Lieu /tontine/t1/tours')).toBeInTheDocument()
  })
})
