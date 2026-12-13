/**
 * FR39 — Notifications des moyens de paiement (B57) :
 * JACKPOT_DISTRIBUE → page du tour ; RETRAIT_REMIS → fiche de l'épargne (membre) ;
 * NUMERO_PAIEMENT_MODIFIE (catégorie paiement) → fiche de la tontine.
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
      <Route path="/tontine/:id/tours/:cycleId" element={<Lieu />} />
    </Routes>,
    { route: '/notifications', auth: 'membre' },
  )
}

describe('FR39 NotificationsPage — moyens de paiement', () => {
  it('JACKPOT_DISTRIBUE : page du tour', async () => {
    const { user } = afficher(NotificationType.JACKPOT_DISTRIBUE, 'Jackpot reçu')
    await user.click(await screen.findByText('Jackpot reçu'))
    expect(await screen.findByText('Lieu /tontine/t1/tours/c3')).toBeInTheDocument()
  })

  it('RETRAIT_REMIS : fiche de l’épargne', async () => {
    const { user } = afficher(NotificationType.RETRAIT_REMIS, 'Retrait remis', 'Retrait de 10000 FCFA remis par Wave : 9900 FCFA versés.')
    await user.click(await screen.findByText('Retrait de 10.000F enregistré'))
    expect(await screen.findByText('Lieu /tontine/t1')).toBeInTheDocument()
  })

  it('NUMERO_PAIEMENT_MODIFIE : rangée dans « Paiements », fiche de la tontine', async () => {
    const { user } = afficher(NotificationType.NUMERO_PAIEMENT_MODIFIE, 'Nouveau numéro Wave')
    const titre = await screen.findByText('Nouveau numéro Wave')
    expect(titre.closest('button, a')?.querySelector('.bg-primary-50')).not.toBeNull()
    await user.click(titre)
    expect(await screen.findByText('Lieu /tontine/t1')).toBeInTheDocument()
  })
})
