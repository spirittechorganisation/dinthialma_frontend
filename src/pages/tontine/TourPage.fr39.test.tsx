/**
 * FR39 — Remise du jackpot par moyen (B57) : aperçu par moyen avant la remise (frais, versé) ; après la remise,
 * moyen, frais et versé de chaque gagnant, avec « Changer » pour le gestionnaire
 * (PATCH …/cycles/{cycleId}/gagnants/{membreId}/moyen-remise). Remise d'avant B57 : rien de nouveau.
 */
import { describe, it, expect } from 'vitest'
import { screen, within, waitFor } from '@testing-library/react'
import { Routes, Route } from 'react-router-dom'
import { http } from 'msw'
import { API, ok, page } from '@/test/msw/api'
import { server } from '@/test/msw/server'
import { renderWithProviders } from '@/test/render'
import { uneTontine } from '@/test/factories/tontine'
import { unCycle } from '@/test/factories/cycle'
import { CycleStatut } from '@/types/common'
import type { Cycle, GagnantInfo, RemiseApercu } from '@/types/cycle'
import type { RemiseParMoyen } from '@/types/paiement'
import { TourPage } from './TourPage'

const moyens: RemiseParMoyen[] = [
  { moyen: 'CASH', montantBrut: 50000, frais: 0, montantVerse: 50000, fraisRetraitMembre: 0 },
  { moyen: 'WAVE', montantBrut: 50000, frais: 500, montantVerse: 49500, fraisRetraitMembre: 0 },
  { moyen: 'ORANGE_MONEY', montantBrut: 50000, frais: 0, montantVerse: 50000, fraisRetraitMembre: 400 },
]

const apercu = (extra: Partial<RemiseApercu> = {}): RemiseApercu => ({
  cycleId: 'c3', numeroCycle: 3, jackpotPrevu: 50000, collecte: 50000, manquant: 0, modeRemiseParDefaut: 'DISPONIBLE',
  retardataires: [],
  options: [{ modeRemise: 'DISPONIBLE', possible: true, montantNet: 50000, montantBeneficiaire: 50000, commission: 0, resteARecevoir: 0 }],
  ...extra,
})

const gagnant = (extra: Partial<GagnantInfo> = {}): GagnantInfo => ({
  membreId: 'm-awa', userId: 'u-awa', firstName: 'Awa', lastName: 'Fall', phone: '+221770000003', ordreJackpot: 3,
  montantRecu: 50000, dateJackpot: '2026-11-21', ...extra,
})

function afficher({ cycle, ap = apercu(), auth = 'gestionnaire' as 'gestionnaire' | 'membre', moyensRemise = ['CASH', 'WAVE', 'ORANGE_MONEY'] as string[] | undefined }: { cycle: Partial<Cycle>; ap?: RemiseApercu; auth?: 'gestionnaire' | 'membre'; moyensRemise?: string[] }) {
  let c = unCycle({ id: 'c3', tontineId: 't1', numeroCycle: 3, dateDebut: '2026-11-01', dateFin: '2026-11-21', ...cycle })
  const corps: unknown[] = []
  server.use(
    http.get(`${API}/v1/tontines/t1`, () => ok(uneTontine({ id: 't1', nom: 'Famille', monRole: auth === 'gestionnaire' ? 'GESTIONNAIRE' : 'MEMBRE', moyensRemise: moyensRemise as never }))),
    http.get(`${API}/v1/tontines/t1/cycles/c3`, () => ok(c)),
    http.get(`${API}/v1/tontines/t1/cycles`, () => page([c])),
    http.get(`${API}/v1/tontines/t1/cycles/c3/remise/apercu`, () => ok(ap)),
    http.patch(`${API}/v1/tontines/t1/cycles/c3/gagnants/m-awa/moyen-remise`, async ({ request }) => {
      corps.push(await request.json())
      c = { ...c, gagnants: [gagnant({ moyenRemise: 'CASH', fraisRemise: 0, montantVerse: 50000 })] }
      return ok(c)
    }),
  )
  const rendu = renderWithProviders(
    <Routes><Route path="/tontine/:id/tours/:cycleId" element={<TourPage />} /></Routes>,
    { route: cycle.statut === CycleStatut.EN_COURS ? '/tontine/t1/tours/c3?remise=1' : '/tontine/t1/tours/c3', auth },
  )
  return { ...rendu, corps }
}

describe('FR39 TourPage — aperçu de remise par moyen', () => {
  it('versé selon le moyen : frais Wave retenus, retrait Orange Money à la charge du membre', async () => {
    afficher({ cycle: { statut: CycleStatut.EN_COURS }, ap: apercu({ moyensRemise: moyens }) })

    const fenetre = await screen.findByRole('dialog', { name: 'Remettre le jackpot · Tour 3' })
    const parMoyen = within(fenetre).getByRole('region', { name: 'Selon le moyen de réception' })
    expect(within(parMoyen).getByRole('listitem', { name: 'Espèces' })).toHaveTextContent('Sans frais50.000F')
    expect(within(parMoyen).getByRole('listitem', { name: 'Wave' })).toHaveTextContent('500F de frais retenus49.500F')
    expect(within(parMoyen).getByRole('listitem', { name: 'Orange Money' })).toHaveTextContent('Retrait de 400F à sa charge50.000F')
  })

  it('aperçu d’avant B57 : rien de nouveau', async () => {
    afficher({ cycle: { statut: CycleStatut.EN_COURS } })

    const fenetre = await screen.findByRole('dialog', { name: 'Remettre le jackpot · Tour 3' })
    await within(fenetre).findByText('Tout est collecté')
    expect(within(fenetre).queryByRole('region', { name: 'Selon le moyen de réception' })).not.toBeInTheDocument()
  })
})

describe('FR39 TourPage — gagnants après la remise', () => {
  it('moyen, frais et versé ; le gestionnaire change le moyen', async () => {
    const { user, corps } = afficher({ cycle: { statut: CycleStatut.TERMINE, gagnants: [gagnant({ moyenRemise: 'WAVE', fraisRemise: 500, montantVerse: 49500 })] } })

    const ligne = (await screen.findByText('Awa Fall')).closest('li')!
    expect(ligne).toHaveTextContent('Wave · 500F de frais · 49.500F versés')
    await user.click(within(ligne).getByRole('button', { name: 'Changer le moyen de Awa' }))
    await user.click(within(await screen.findByRole('radiogroup', { name: 'Moyen de réception' })).getByRole('radio', { name: 'Espèces' }))

    await waitFor(() => expect(corps).toEqual([{ moyen: 'CASH' }]))
    expect(await screen.findByText('Espèces · sans frais · 50.000F versés')).toBeInTheDocument()
  })

  it('membre : moyen affiché, pas de « Changer »', async () => {
    afficher({ auth: 'membre', cycle: { statut: CycleStatut.TERMINE, gagnants: [gagnant({ moyenRemise: 'WAVE', fraisRemise: 500, montantVerse: 49500 })] } })

    const ligne = (await screen.findByText('Awa Fall')).closest('li')!
    expect(ligne).toHaveTextContent('Wave · 500F de frais · 49.500F versés')
    expect(within(ligne).queryByRole('button')).not.toBeInTheDocument()
  })

  it('remise d’avant B57 : rien de nouveau', async () => {
    afficher({ moyensRemise: undefined, cycle: { statut: CycleStatut.TERMINE, gagnants: [gagnant()] } })

    const ligne = (await screen.findByText('Awa Fall')).closest('li')!
    expect(ligne).toHaveTextContent('+50.000F')
    expect(within(ligne).queryByRole('button')).not.toBeInTheDocument()
  })
})
