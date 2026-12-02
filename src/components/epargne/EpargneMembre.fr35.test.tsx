/**
 * FR35 — Fiche d'un membre d'une épargne (écran FR29, gestionnaire) : les demandes du membre apparaissent
 * dans l'historique des retraits avec leur état (demandée, acceptée, refusée, retirée) et, tant qu'elles
 * sont en cours, les mêmes actions que dans « À valider ».
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { screen, within, waitFor } from '@testing-library/react'
import { Routes, Route } from 'react-router-dom'
import { http } from 'msw'
import { Toaster, toast } from 'sonner'
import { API, ok, page } from '@/test/msw/api'
import { server } from '@/test/msw/server'
import { renderWithProviders } from '@/test/render'
import { uneTontine } from '@/test/factories/tontine'
import { unMembre } from '@/test/factories/membre'
import { unCycle } from '@/test/factories/cycle'
import { AccountStatus, CycleStatut, TontineStatut } from '@/types/common'
import { TontineType } from '@/types/tontine'
import type { Retrait } from '@/types/retrait'
import { MembreFichePage } from '@/pages/tontine/MembreFichePage'

const retrait = (surcharge: Partial<Retrait>): Retrait => ({
  id: 'r1', tontineId: 't1', membreId: 'm-awa', firstName: 'Awa', lastName: 'Test', nature: 'PARTIEL', montant: 10000, frais: 0,
  statut: 'DEMANDE', origine: 'MEMBRE', methodePaiement: '', dateRemise: null, createdAt: '2026-11-24T09:00:00', ...surcharge,
})

function afficher(retraits: Retrait[]) {
  const envois: { action: string; rid: string }[] = []
  server.use(
    http.get(`${API}/v1/tontines/t1`, () => ok(uneTontine({
      id: 't1', nom: 'Tabaski', tontineType: TontineType.EVENEMENTIELLE, statut: TontineStatut.ACTIVE, monRole: 'GESTIONNAIRE',
      rythmeIntervalle: 1, rythmeUnite: 'JOUR', dateDebut: '2026-11-01', regleRetrait: 'LIBRE',
    }))),
    http.get(`${API}/v1/tontines/t1/membres`, () => page([
      unMembre({ id: 'm-awa', user: { id: 'u-awa', firstName: 'Awa', lastName: 'Test', phone: '+221700000000', accountStatus: AccountStatus.ACTIVE } }),
    ])),
    http.get(`${API}/v1/tontines/t1/cycles`, () => page([unCycle({ id: 'c24', numeroCycle: 24, statut: CycleStatut.EN_COURS, dateDebut: '2026-11-25', dateFin: '2026-11-25' })])),
    http.get(`${API}/v1/tontines/t1/membres/m-awa/solde`, () => ok({ membreId: 'm-awa', totalCotiseValide: 44000, totalRetire: 0, solde: 44000, soldeLe: null })),
    http.get(`${API}/v1/tontines/t1/retraits`, () => page(retraits)),
    http.put(`${API}/v1/tontines/t1/retraits/:rid/accepter`, ({ params }) => {
      envois.push({ action: 'accepter', rid: String(params.rid) })
      return ok(retrait({ id: String(params.rid), statut: 'ACCEPTE' }))
    }),
  )
  const rendu = renderWithProviders(
    <>
      <Routes><Route path="/tontine/:id/membres/:membreId" element={<MembreFichePage />} /></Routes>
      <Toaster />
    </>,
    { route: '/tontine/t1/membres/m-awa', auth: 'gestionnaire' },
  )
  return { ...rendu, envois }
}

const historique = async () => within((await screen.findByRole('heading', { name: 'Retraits' })).closest('section')!)

beforeEach(() => {
  Object.defineProperty(navigator, 'onLine', { configurable: true, value: true })
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-11-25T10:00:00Z'))
})

afterEach(() => {
  toast.dismiss()
  vi.useRealTimers()
})

describe('FR35 EpargneMembre — demandes du membre', () => {
  it('demande en cours : « demandé le 24/11 par Awa », actions Accepter, Remettre, Refuser', async () => {
    const { user, envois } = afficher([retrait({ motif: 'Rentrée scolaire' })])

    const h = await historique()
    const li = h.getByText(/Demande de retrait/).closest('li')!
    expect(li).toHaveTextContent('Demande de retrait · 10.000F')
    expect(li).toHaveTextContent('demandé le 24/11 par Awa')
    expect(li).toHaveTextContent('Rentrée scolaire')
    expect(within(li).getByRole('button', { name: 'Remettre' })).toBeInTheDocument()
    expect(within(li).getByRole('button', { name: 'Refuser' })).toBeInTheDocument()
    expect(within(li).queryByRole('button', { name: /^Annuler/ })).not.toBeInTheDocument()

    await user.click(within(li).getByRole('button', { name: 'Accepter' }))

    await waitFor(() => expect(envois).toEqual([{ action: 'accepter', rid: 'r1' }]))
  })

  it('demande acceptée : « acceptée », sans bouton Accepter', async () => {
    afficher([retrait({ statut: 'ACCEPTE', dateAcceptation: '2026-11-24T15:00:00' })])

    const li = (await historique()).getByText(/Demande de retrait/).closest('li')!
    expect(li).toHaveTextContent('acceptée le 24/11')
    expect(within(li).queryByRole('button', { name: 'Accepter' })).not.toBeInTheDocument()
    expect(within(li).getByRole('button', { name: 'Remettre' })).toBeInTheDocument()
  })

  it('demande refusée : « refusée » et le motif ; retirée : « retirée par le membre »', async () => {
    afficher([
      retrait({ id: 'r1', statut: 'REFUSE', motifRefus: 'Caisse vide', dateRefus: '2026-11-24T16:00:00' }),
      retrait({ id: 'r2', montant: 5000, statut: 'ANNULE', dateAnnulation: '2026-11-23T08:00:00' }),
    ])

    const h = await historique()
    const [refusee, retiree] = h.getAllByRole('listitem')
    expect(refusee).toHaveTextContent('refusée le 24/11')
    expect(refusee).toHaveTextContent('Caisse vide')
    expect(retiree).toHaveTextContent('retirée par le membre')
    expect(within(refusee).queryByRole('button')).not.toBeInTheDocument()
    expect(within(retiree).queryByRole('button')).not.toBeInTheDocument()
  })

  it('retrait remis à la suite d’une demande : inchangé (« remis le », Annuler)', async () => {
    afficher([retrait({ statut: 'REMIS', methodePaiement: 'WAVE', dateRemise: '2026-11-24T18:00:00' })])

    const li = (await historique()).getByText(/^Retrait ·/).closest('li')!
    expect(li).toHaveTextContent('Wave · remis le 24 nov.')
    expect(within(li).getByRole('button', { name: 'Annuler le retrait de 10.000F' })).toBeInTheDocument()
  })
})
