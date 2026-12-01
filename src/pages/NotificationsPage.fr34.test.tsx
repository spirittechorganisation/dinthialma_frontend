/** FR34 — Notification SOLDE_DEPART (membre, au gel de la reprise) : ouvre la fiche de l'épargne, avec son solde. */
import { describe, it, expect } from 'vitest'
import { screen } from '@testing-library/react'
import { Routes, Route } from 'react-router-dom'
import { http } from 'msw'
import { API, ok, page } from '@/test/msw/api'
import { server } from '@/test/msw/server'
import { renderWithProviders } from '@/test/render'
import { Emplacement, emplacement } from '@/test/router'
import { uneTontine } from '@/test/factories/tontine'
import { NotificationType, type NotificationItem } from '@/types/notification'
import { NotificationsPage } from './NotificationsPage'

const notif: NotificationItem = {
  id: 'n1', type: NotificationType.SOLDE_DEPART, title: 'Votre solde de départ', read: false,
  body: 'Votre solde de départ repris du cahier dans Tabaski : 44000 FCFA.', tontineId: 't1', membreId: 'm1',
  createdAt: '2026-11-25T10:00:00Z',
}

describe('FR34 NotificationsPage — SOLDE_DEPART', () => {
  it('ouvre la fiche de l’épargne', async () => {
    server.use(
      http.get(`${API}/v1/notifications`, () => page([notif])),
      http.get(`${API}/v1/tontines`, () => page([uneTontine({ id: 't1', nom: 'Tabaski', monRole: 'MEMBRE' })])),
      http.patch(`${API}/v1/notifications/n1/read`, () => ok(null)),
    )
    const { user } = renderWithProviders(
      <>
        <Routes>
          <Route path="/notifications" element={<NotificationsPage />} />
          <Route path="/tontine/:id" element={<p>Fiche</p>} />
        </Routes>
        <Emplacement />
      </>,
      { route: '/notifications', auth: 'membre' },
    )

    await user.click(await screen.findByText('Votre solde de départ'))

    expect(await screen.findByText('Fiche')).toBeInTheDocument()
    expect(emplacement()).toBe('/tontine/t1')
  })
})
