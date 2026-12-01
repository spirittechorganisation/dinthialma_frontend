/**
 * FR35 — Demande de retrait par le membre (B42 lot 2), sur la fiche de son épargne :
 * épargne ouverte, règle LIBRE, membre non soldé → « Demander un retrait » (partiel ≤ solde ou tout le solde) ;
 * une seule demande en cours (`retraitEnCours` de /me/summary), que le membre peut retirer (motif facultatif).
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { screen, within, waitFor } from '@testing-library/react'
import { Routes, Route } from 'react-router-dom'
import { http } from 'msw'
import { Toaster, toast } from 'sonner'
import { API, ok, page, erreur } from '@/test/msw/api'
import { server } from '@/test/msw/server'
import { renderWithProviders } from '@/test/render'
import { uneTontine } from '@/test/factories/tontine'
import { TontineStatut } from '@/types/common'
import { TontineType, type Tontine } from '@/types/tontine'
import type { RetraitEnCours } from '@/types/me'
import { FicheTontinePage } from '@/pages/tontine/FicheTontinePage'

type Corps = Record<string, unknown>

interface Options {
  tontine?: Partial<Tontine>
  solde?: number
  soldeLe?: string | null
  retraitEnCours?: RetraitEnCours | null
  demande?: () => Response
}

function afficher({ tontine = {}, solde = 44000, soldeLe = null, retraitEnCours = null, demande }: Options = {}) {
  const demandes: Corps[] = []
  const retraits: Corps[] = []
  const resumes: number[] = []
  let enCours = retraitEnCours
  server.use(
    http.get(`${API}/v1/tontines/t1`, () => ok(uneTontine({
      id: 't1', nom: 'Tabaski', tontineType: TontineType.EVENEMENTIELLE, statut: TontineStatut.ACTIVE, monRole: 'MEMBRE',
      montant: 2000, montantLibre: true, rythmeIntervalle: 1, rythmeUnite: 'JOUR', dateEcheance: '2026-12-31', regleRetrait: 'LIBRE', ...tontine,
    }))),
    http.get(`${API}/v1/tontines/t1/cycles`, () => page([])),
    http.get(`${API}/v1/me/summary`, () => {
      resumes.push(1)
      return ok({
        tontines: [{
          tontineId: 't1', nom: 'Tabaski', tontineType: 'EVENEMENTIELLE', statut: 'ACTIVE', monMembreId: 'm1', monStatutMembre: 'ACTIF',
          totalCotiseValide: solde, totalEnAttente: 0, totalRetire: 0, solde, soldeLe, ...(enCours ? { retraitEnCours: enCours } : {}),
        }],
      })
    }),
    http.post(`${API}/v1/tontines/t1/retraits`, async ({ request }) => {
      const corps = (await request.json()) as Corps
      demandes.push(corps)
      if (demande) return demande()
      enCours = { retraitId: 'r-new', statut: 'DEMANDE', nature: corps.nature as 'PARTIEL', montant: (corps.montant as number) ?? solde, demandeLe: '2026-11-25T10:00:00' }
      return ok({ id: 'r-new', statut: 'DEMANDE' })
    }),
    http.delete(`${API}/v1/tontines/t1/retraits/:rid`, async ({ request, params }) => {
      retraits.push({ rid: params.rid, ...((await request.json().catch(() => ({}))) as Corps) })
      enCours = null
      return ok({ id: params.rid, statut: 'ANNULE' })
    }),
  )
  const rendu = renderWithProviders(
    <>
      <Routes><Route path="/tontine/:id" element={<FicheTontinePage />} /></Routes>
      <Toaster />
    </>,
    { route: '/tontine/t1', auth: 'membre' },
  )
  return { ...rendu, demandes, retraits, resumes }
}

type User = ReturnType<typeof afficher>['user']

async function ouvrirDemande(user: User) {
  await user.click(await screen.findByRole('button', { name: 'Demander un retrait' }))
  return screen.findByRole('dialog', { name: 'Demander un retrait' })
}

beforeEach(() => {
  Element.prototype.scrollTo = vi.fn() as unknown as typeof Element.prototype.scrollTo
  Object.defineProperty(navigator, 'onLine', { configurable: true, value: true })
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-11-25T10:00:00Z'))
})

afterEach(() => {
  toast.dismiss()
  vi.useRealTimers()
})

describe('FR35 — demander un retrait', () => {
  it('partiel : récapitulatif puis POST { nature: PARTIEL, montant }', async () => {
    const { user, demandes } = afficher()
    const dialogue = within(await ouvrirDemande(user))

    expect(dialogue.getByText(/Votre solde :/)).toHaveTextContent('Votre solde : 44.000F')
    await user.type(dialogue.getByRole('textbox', { name: 'Montant demandé en francs CFA' }), '10000')
    await user.type(dialogue.getByRole('textbox', { name: 'Motif (facultatif)' }), 'Rentrée scolaire')
    await user.click(dialogue.getByRole('button', { name: 'Continuer' }))

    expect(await screen.findByText('Demander 10.000F sur votre solde de 44.000F. Il vous restera 34.000F.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Envoyer la demande' }))

    await waitFor(() => expect(demandes).toEqual([{ nature: 'PARTIEL', montant: 10000, motif: 'Rentrée scolaire' }]))
    expect(await screen.findByText('Demande envoyée au gestionnaire')).toBeInTheDocument()
    expect(await screen.findByText('Demande de retrait en cours')).toBeInTheDocument()
  })

  it('tout retirer : POST { nature: TOTAL } sans montant, avec l’avertissement', async () => {
    const { user, demandes } = afficher()
    const dialogue = within(await ouvrirDemande(user))

    await user.click(dialogue.getByRole('radio', { name: 'Tout retirer' }))
    expect(dialogue.getByRole('textbox', { name: 'Montant demandé en francs CFA' })).toHaveValue('44.000')
    await user.click(dialogue.getByRole('button', { name: 'Continuer' }))

    expect(await screen.findByText('Demander tout votre solde (44.000F). Une fois remis, vous serez soldé(e) : plus de cotisation, et rien à recevoir à la fin.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Envoyer la demande' }))

    await waitFor(() => expect(demandes).toEqual([{ nature: 'TOTAL' }]))
  })

  it('montant supérieur au solde : message, rien n’est envoyé', async () => {
    const { user, demandes } = afficher()
    const dialogue = within(await ouvrirDemande(user))

    await user.type(dialogue.getByRole('textbox', { name: 'Montant demandé en francs CFA' }), '50000')
    await user.click(dialogue.getByRole('button', { name: 'Continuer' }))

    expect(dialogue.getByRole('alert')).toHaveTextContent('Votre solde est de 44.000F : la demande ne peut pas le dépasser.')
    expect(demandes).toHaveLength(0)
  })

  it('RETRAIT_DEJA_EN_COURS : texte de la table des codes, résumé relu', async () => {
    const { user, resumes } = afficher({ demande: () => erreur(409, 'RETRAIT_DEJA_EN_COURS', 'message serveur') })
    const dialogue = within(await ouvrirDemande(user))
    await user.type(dialogue.getByRole('textbox', { name: 'Montant demandé en francs CFA' }), '1000')
    await user.click(dialogue.getByRole('button', { name: 'Continuer' }))
    const avant = resumes.length
    await user.click(await screen.findByRole('button', { name: 'Envoyer la demande' }))

    expect(await screen.findByText('Vous avez déjà une demande de retrait en cours.')).toBeInTheDocument()
    expect(screen.queryByText('message serveur')).not.toBeInTheDocument()
    await waitFor(() => expect(resumes.length).toBeGreaterThan(avant))
  })
})

describe('FR35 — demande en cours', () => {
  it('DEMANDE : montant, date, « Retirer ma demande » sans motif → DELETE', async () => {
    const { user, retraits } = afficher({
      retraitEnCours: { retraitId: 'r7', statut: 'DEMANDE', nature: 'PARTIEL', montant: 10000, demandeLe: '2026-11-24T09:00:00' },
    })

    const bloc = (await screen.findByText('Demande de retrait en cours')).closest('section')!
    expect(bloc).toHaveTextContent('10.000F demandés le 24/11 · en attente du gestionnaire')
    expect(screen.queryByRole('button', { name: 'Demander un retrait' })).not.toBeInTheDocument()

    await user.click(within(bloc).getByRole('button', { name: 'Retirer ma demande' }))
    const dialogue = within(await screen.findByRole('dialog', { name: 'Retirer votre demande ?' }))
    await user.click(dialogue.getByRole('button', { name: 'Retirer la demande' }))

    await waitFor(() => expect(retraits).toEqual([{ rid: 'r7' }]))
    expect(await screen.findByText('Demande retirée')).toBeInTheDocument()
  })

  it('retirer avec un motif : envoyé', async () => {
    const { user, retraits } = afficher({
      retraitEnCours: { retraitId: 'r7', statut: 'DEMANDE', nature: 'TOTAL', montant: 44000, demandeLe: '2026-11-24T09:00:00' },
    })

    await user.click(await screen.findByRole('button', { name: 'Retirer ma demande' }))
    const dialogue = within(await screen.findByRole('dialog', { name: 'Retirer votre demande ?' }))
    await user.type(dialogue.getByRole('textbox', { name: 'Motif (facultatif)' }), 'Plus besoin')
    await user.click(dialogue.getByRole('button', { name: 'Retirer la demande' }))

    await waitFor(() => expect(retraits).toEqual([{ rid: 'r7', motif: 'Plus besoin' }]))
  })

  it('ACCEPTE : « acceptée, le gestionnaire va vous remettre l’argent »', async () => {
    afficher({ retraitEnCours: { retraitId: 'r7', statut: 'ACCEPTE', nature: 'TOTAL', montant: 44000, demandeLe: '2026-11-24T09:00:00' } })

    const bloc = (await screen.findByText('Demande de retrait en cours')).closest('section')!
    expect(bloc).toHaveTextContent('Tout votre solde (44.000F) demandé le 24/11 · acceptée, le gestionnaire va vous remettre l’argent')
  })
})

describe('FR35 — bouton non proposé', () => {
  it('règle INTERDIT : pas de bouton, la règle est rappelée', async () => {
    afficher({ tontine: { regleRetrait: 'INTERDIT' } })

    expect(await screen.findByText('Pas de retrait avant la fin dans cette épargne : vous récupérez tout à la répartition finale.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Demander un retrait' })).not.toBeInTheDocument()
  })

  it('membre soldé : pas de bouton', async () => {
    afficher({ soldeLe: '2026-11-20T12:00:00', solde: 0 })

    await screen.findByText('Tabaski')
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Demander un retrait' })).not.toBeInTheDocument())
  })

  it('épargne terminée : pas de bouton', async () => {
    afficher({ tontine: { statut: TontineStatut.TERMINEE } })

    await screen.findByText('Tabaski')
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Demander un retrait' })).not.toBeInTheDocument())
  })
})
