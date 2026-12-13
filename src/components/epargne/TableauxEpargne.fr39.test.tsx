/**
 * FR39 — Répartition finale par moyen (B57) : moyen, frais et somme versée par membre, total des frais ;
 * le gestionnaire change le moyen d'un membre (PATCH /v1/tontines/{id}/distribution/{membreId}/moyen-remise).
 * Répartition d'avant B57 : rien de nouveau.
 */
import { describe, it, expect } from 'vitest'
import { screen, within, waitFor } from '@testing-library/react'
import { http } from 'msw'
import { API, ok } from '@/test/msw/api'
import { server } from '@/test/msw/server'
import { renderWithProviders } from '@/test/render'
import type { DistributionFinale, LigneDistribution } from '@/types/retrait'
import { RepartitionFinale } from './TableauxEpargne'

const ligne = (id: string, prenom: string, extra: Partial<LigneDistribution> = {}): LigneDistribution => ({
  membreId: id, firstName: prenom, lastName: 'Fall', montantCotise: 50000, montantCommission: 0, montantRetire: 0, montantNet: 50000, ...extra,
})

const distribution = (b57: boolean): DistributionFinale => ({
  tontineId: 't1', cycleId: 'c9', dateDistribution: '2026-12-01T10:00:00', nombreMembres: 2,
  totalCotise: 100000, totalCommission: 0, totalRetire: 0, totalNet: 100000,
  ...(b57 ? { totalFraisRemise: 500 } : {}),
  lignes: b57
    ? [ligne('m-awa', 'Awa', { moyenRemise: 'WAVE', fraisRemise: 500, montantVerse: 49500 }), ligne('m-binta', 'Binta', { moyenRemise: 'CASH', fraisRemise: 0, montantVerse: 50000 })]
    : [ligne('m-awa', 'Awa'), ligne('m-binta', 'Binta')],
})

function afficher(b57: boolean, gerant = true) {
  let d = distribution(b57)
  const corps: unknown[] = []
  server.use(
    http.get(`${API}/v1/tontines/t1/distribution`, () => ok(d)),
    http.patch(`${API}/v1/tontines/t1/distribution/m-awa/moyen-remise`, async ({ request }) => {
      corps.push(await request.json())
      d = { ...d, totalFraisRemise: 0, lignes: [ligne('m-awa', 'Awa', { moyenRemise: 'CASH', fraisRemise: 0, montantVerse: 50000 }), d.lignes[1]] }
      return ok(d)
    }),
  )
  const rendu = renderWithProviders(
    <RepartitionFinale tontineId="t1" gerant={gerant} proposes={b57 ? ['CASH', 'WAVE'] : undefined} />,
    { auth: gerant ? 'gestionnaire' : 'membre' },
  )
  return { ...rendu, corps }
}

describe('FR39 RepartitionFinale — moyens', () => {
  it('moyen, frais, versé par membre et total des frais', async () => {
    afficher(true)

    expect(await screen.findByRole('row', { name: /Versement de Awa/ })).toHaveTextContent('Wave · 500F de frais · 49.500F versés')
    expect(screen.getByRole('row', { name: /Versement de Binta/ })).toHaveTextContent('Espèces · sans frais · 50.000F versés')
    expect(screen.getByRole('row', { name: /Frais d’envoi/ })).toHaveTextContent('500F')
  })

  it('le gestionnaire change le moyen d’un membre', async () => {
    const { user, corps } = afficher(true)
    await user.click(await screen.findByRole('button', { name: 'Changer le moyen de Awa' }))
    await user.click(within(await screen.findByRole('radiogroup', { name: 'Moyen de réception' })).getByRole('radio', { name: 'Espèces' }))

    await waitFor(() => expect(corps).toEqual([{ moyen: 'CASH' }]))
    await waitFor(() => expect(screen.getByRole('row', { name: /Versement de Awa/ })).toHaveTextContent('Espèces · sans frais · 50.000F versés'))
  })

  it('membre : pas de « Changer »', async () => {
    afficher(true, false)

    await screen.findByRole('row', { name: /Versement de Awa/ })
    expect(screen.queryByRole('button', { name: /Changer/ })).not.toBeInTheDocument()
  })

  it('répartition d’avant B57 : rien de nouveau', async () => {
    afficher(false)

    await screen.findByText('Répartition finale')
    expect(screen.queryByRole('row', { name: /Versement de/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('row', { name: /Frais d’envoi/ })).not.toBeInTheDocument()
  })
})
