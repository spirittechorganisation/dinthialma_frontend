/**
 * FR39 — Retrait par le gestionnaire selon les moyens de réception (B57, B58) : seuls les moyens proposés,
 * moyen préféré du membre présélectionné (envoyé seulement s'il est changé), frais et somme versée
 * (simulation du backend pour un partiel, aperçu du solde pour un total), le solde baisse du montant brut.
 * Épargne d'avant B57 (solde sans moyens) : formulaire d'avant, espèces par défaut.
 */
import { describe, it, expect } from 'vitest'
import { screen, waitFor } from '@testing-library/react'
import { http } from 'msw'
import { API, ok, page } from '@/test/msw/api'
import { server } from '@/test/msw/server'
import { renderWithProviders } from '@/test/render'
import type { SoldeEpargne } from '@/types/retrait'
import { uneTontine } from '@/test/factories/tontine'
import { TontineType } from '@/types/tontine'
import { RetraitModal } from './RetraitModal'
import { EpargneMembre } from './EpargneMembre'

type Remise = Pick<SoldeEpargne, 'moyenRemise' | 'moyensRemise'>

const b57: Remise = {
  moyenRemise: 'WAVE',
  moyensRemise: [
    { moyen: 'CASH', montantBrut: 44000, frais: 0, montantVerse: 44000, fraisRetraitMembre: 0 },
    { moyen: 'WAVE', montantBrut: 44000, frais: 440, montantVerse: 43560, fraisRetraitMembre: 0 },
  ],
}

function afficher(remise?: Remise) {
  const envois: Record<string, unknown>[] = []
  server.use(http.post(`${API}/v1/tontines/t1/retraits/admin`, async ({ request }) => {
    const corps = (await request.json()) as Record<string, unknown>
    envois.push(corps)
    return ok({ id: 'r1', montant: corps.montant ?? 44000, soldeRestant: 34000, statut: 'REMIS' })
  }))
  const rendu = renderWithProviders(
    <RetraitModal isOpen onClose={() => {}} tontineId="t1" membreId="m1" prenom="Awa" solde={44000} remise={remise} />,
    { auth: 'gestionnaire' },
  )
  return { ...rendu, envois }
}

const moyens = () => screen.getByRole('group', { name: 'Moyen de remise' })

describe('FR39 RetraitModal — moyens de réception', () => {
  it('seuls les moyens proposés ; préféré du membre présélectionné', () => {
    afficher(b57)
    expect(screen.getByRole('button', { name: 'Wave' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Espèces' })).toHaveAttribute('aria-pressed', 'false')
    expect(screen.queryByRole('button', { name: 'Orange Money' })).not.toBeInTheDocument()
    expect(moyens()).toBeInTheDocument()
  })

  it('partiel par Wave : frais et versé calculés par le backend ; solde baisse du brut ; moyen préféré non envoyé', async () => {
    const { user, envois } = afficher(b57)
    await user.type(screen.getByRole('textbox', { name: 'Montant remis en francs CFA' }), '10000')

    expect(await screen.findByText('100F de frais Wave · 9.900F versés')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Continuer' }))
    expect(screen.getByText('Awa reçoit 9.900F (100F de frais Wave). Le solde baisse de 10.000F.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Confirmer le retrait' }))

    await waitFor(() => expect(envois).toHaveLength(1))
    expect(envois[0]).toMatchObject({ nature: 'PARTIEL', montant: 10000 })
    expect(envois[0]).not.toHaveProperty('methodePaiement')
  })

  it('tout retirer en espèces : sans frais, moyen envoyé car changé', async () => {
    const { user, envois } = afficher(b57)
    await user.click(screen.getByRole('radio', { name: 'Tout retirer' }))
    await user.click(screen.getByRole('button', { name: 'Espèces' }))

    expect(screen.getByText('Sans frais · 44.000F versés')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Continuer' }))
    await user.click(screen.getByRole('button', { name: 'Confirmer le retrait' }))

    await waitFor(() => expect(envois).toHaveLength(1))
    expect(envois[0]).toMatchObject({ nature: 'TOTAL', methodePaiement: 'CASH' })
  })

  it('épargne d’avant B57 : trois moyens, espèces par défaut, moyen envoyé, pas de frais affichés', async () => {
    const { user, envois } = afficher()
    expect(screen.getByRole('button', { name: 'Espèces' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Orange Money' })).toBeInTheDocument()
    await user.type(screen.getByRole('textbox', { name: 'Montant remis en francs CFA' }), '10000')
    expect(screen.queryByText(/versés/)).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Continuer' }))
    await user.click(screen.getByRole('button', { name: 'Confirmer le retrait' }))

    await waitFor(() => expect(envois).toHaveLength(1))
    expect(envois[0]).toMatchObject({ methodePaiement: 'CASH' })
  })
})

describe('FR39 EpargneMembre — retrait remis', () => {
  it('frais et somme versée sous le retrait', async () => {
    server.use(
      http.get(`${API}/v1/tontines/t1/membres/m1/solde`, () => ok({ membreId: 'm1', totalCotiseValide: 54000, totalRetire: 10000, solde: 44000, soldeLe: null, ...b57 })),
      http.get(`${API}/v1/tontines/t1/retraits`, () => page([{
        id: 'r1', tontineId: 't1', membreId: 'm1', firstName: 'Awa', lastName: 'Fall', nature: 'PARTIEL', montant: 10000, frais: 0,
        fraisRemise: 100, montantVerse: 9900, statut: 'REMIS', origine: 'GESTIONNAIRE', methodePaiement: 'WAVE', dateRemise: '2026-11-20T10:00:00', createdAt: '2026-11-20T10:00:00',
      }])),
    )
    renderWithProviders(<EpargneMembre tontine={uneTontine({ id: 't1', tontineType: TontineType.EVENEMENTIELLE, monRole: 'GESTIONNAIRE' })} membreId="m1" prenom="Awa" />, { auth: 'gestionnaire' })

    expect(await screen.findByText('100F de frais · 9.900F versés')).toBeInTheDocument()
  })
})
