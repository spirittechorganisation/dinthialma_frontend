/**
 * FR35 — File des demandes de retrait (gestionnaire, B42 lot 2), intégrée à « À valider » :
 * tontines dont `retraitsEnAttente` > 0 (my-dashboard) → GET …/retraits?statut=DEMANDE&statut=ACCEPTE.
 * Trois actions : Accepter (facultatif), Remettre (depuis DEMANDE ou ACCEPTE, formulaire FR29), Refuser (motif obligatoire).
 * RETRAIT_NOT_PENDING : la liste est relue et l'écran le dit simplement.
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { screen, within, waitFor } from '@testing-library/react'
import { Routes, Route } from 'react-router-dom'
import { http } from 'msw'
import { Toaster, toast } from 'sonner'
import { API, ok, page, erreur } from '@/test/msw/api'
import { server } from '@/test/msw/server'
import { renderWithProviders } from '@/test/render'
import type { Retrait } from '@/types/retrait'
import { AValiderPage } from '@/pages/gestion/AValiderPage'

type Corps = Record<string, unknown>

const demande = (surcharge: Partial<Retrait> = {}): Retrait => ({
  id: 'r1', tontineId: 't1', membreId: 'm-awa', firstName: 'Awa', lastName: 'Test', nature: 'PARTIEL', montant: 10000, frais: 0,
  statut: 'DEMANDE', origine: 'MEMBRE', methodePaiement: '', dateRemise: null, motif: 'Rentrée scolaire',
  createdAt: '2026-11-24T09:00:00', ...surcharge,
})

interface Options {
  retraits?: Retrait[]
  action?: (nom: string) => Response | undefined
}

function afficher({ retraits = [demande(), demande({ id: 'r2', membreId: 'm-binta', firstName: 'Binta', nature: 'TOTAL', montant: 20000, statut: 'ACCEPTE', motif: null })], action }: Options = {}, route = '/a-valider') {
  const lectures: URL[] = []
  const envois: { action: string; rid: string; corps: Corps }[] = []
  let liste = retraits
  server.use(
    http.get(`${API}/v1/admin/my-dashboard`, () => ok({
      nombreTontinesGerees: 1, totalCotisationsEnAttente: 0, totalCotisationsEnRetard: 0, totalDemandesEnAttente: 0,
      tontines: {
        content: [{ tontineId: 't1', nom: 'Tabaski', tontineType: 'EVENEMENTIELLE', retraitsEnAttente: liste.length }],
        page: { number: 0, size: 100, totalElements: 1, totalPages: 1 },
      },
    })),
    http.get(`${API}/v1/me/gestion/cotisations`, () => page([])),
    http.get(`${API}/v1/me/gestion/demandes`, () => page([])),
    http.get(`${API}/v1/tontines/t1/retraits`, ({ request }) => { lectures.push(new URL(request.url)); return page(liste) }),
    http.get(`${API}/v1/tontines/t1/membres/m-awa/solde`, () => ok({ membreId: 'm-awa', totalCotiseValide: 44000, totalRetire: 0, solde: 44000, soldeLe: null })),
    http.get(`${API}/v1/tontines/t1/membres/m-binta/solde`, () => ok({ membreId: 'm-binta', totalCotiseValide: 20000, totalRetire: 0, solde: 20000, soldeLe: null })),
    ...(['accepter', 'remettre', 'refuser'] as const).map((nom) =>
      http.put(`${API}/v1/tontines/t1/retraits/:rid/${nom}`, async ({ request, params }) => {
        const corps = (await request.json().catch(() => ({}))) as Corps
        envois.push({ action: nom, rid: String(params.rid), corps })
        const reponse = action?.(nom)
        if (reponse) return reponse
        const r = liste.find((x) => x.id === params.rid)!
        liste = nom === 'accepter' ? liste.map((x) => (x.id === r.id ? { ...x, statut: 'ACCEPTE' } : x)) : liste.filter((x) => x.id !== r.id)
        return ok({ ...r, statut: nom === 'accepter' ? 'ACCEPTE' : nom === 'remettre' ? 'REMIS' : 'REFUSE', soldeRestant: 34000 })
      })),
  )
  const rendu = renderWithProviders(
    <>
      <Routes><Route path="/a-valider" element={<AValiderPage />} /></Routes>
      <Toaster />
    </>,
    { route, auth: 'gestionnaire' },
  )
  return { ...rendu, lectures, envois }
}

const section = async () => within((await screen.findByRole('heading', { name: /^Demandes de retrait/ })).closest('section')!)
const ligne = (s: Awaited<ReturnType<typeof section>>, prenom: string) => s.getByText(`${prenom} Test`).closest('li')!

beforeEach(() => {
  Object.defineProperty(navigator, 'onLine', { configurable: true, value: true })
})

afterEach(() => { toast.dismiss() })

describe('FR35 DemandesRetrait — affichage', () => {
  it('liste les demandes à traiter de chaque tontine concernée', async () => {
    const { lectures } = afficher()

    const s = await section()
    expect(s.getByRole('heading', { name: 'Demandes de retrait (2)' })).toBeInTheDocument()
    expect(ligne(s, 'Awa')).toHaveTextContent('Retrait de 10.000F · Tabaski')
    expect(ligne(s, 'Awa')).toHaveTextContent('Demandé le 24/11')
    expect(ligne(s, 'Awa')).toHaveTextContent('« Rentrée scolaire »')
    expect(ligne(s, 'Binta')).toHaveTextContent('Tout le solde · Tabaski')
    expect(ligne(s, 'Binta')).toHaveTextContent('Acceptée')
    expect(within(ligne(s, 'Binta')).queryByRole('button', { name: 'Accepter' })).not.toBeInTheDocument()
    expect(lectures[0].searchParams.getAll('statut')).toEqual(['DEMANDE', 'ACCEPTE'])
  })

  it('aucune demande : rien n’est affiché, aucune lecture des retraits', async () => {
    const { lectures } = afficher({ retraits: [] })

    expect(await screen.findByText('Rien à valider ✓')).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: /^Demandes de retrait/ })).not.toBeInTheDocument()
    expect(lectures).toHaveLength(0)
  })

  it('filtre sur une autre tontine : la tontine n’est pas lue', async () => {
    const { lectures } = afficher({}, '/a-valider?tontine=t2')

    expect(await screen.findByText('Rien à valider ✓')).toBeInTheDocument()
    expect(lectures).toHaveLength(0)
  })
})

describe('FR35 DemandesRetrait — actions', () => {
  it('Accepter : PUT …/accepter, la demande reste à remettre', async () => {
    const { user, envois } = afficher()
    const s = await section()

    await user.click(within(ligne(s, 'Awa')).getByRole('button', { name: 'Accepter' }))

    await waitFor(() => expect(envois).toEqual([{ action: 'accepter', rid: 'r1', corps: {} }]))
    expect(await screen.findByText('Demande d’Awa acceptée')).toBeInTheDocument()
    await waitFor(() => expect(ligne(s, 'Awa')).toHaveTextContent('Acceptée'))
  })

  it('Remettre (partiel) : formulaire FR29 au montant demandé, PUT …/remettre', async () => {
    const { user, envois } = afficher()
    const s = await section()

    await user.click(within(ligne(s, 'Awa')).getByRole('button', { name: 'Remettre' }))
    const dialogue = within(await screen.findByRole('dialog', { name: 'Remettre le retrait' }))
    expect(dialogue.queryByRole('radiogroup', { name: 'Type de retrait' })).not.toBeInTheDocument()
    expect(dialogue.getByRole('textbox', { name: 'Montant remis en francs CFA' })).toHaveValue('10.000')
    expect(dialogue.getByRole('textbox', { name: 'Montant remis en francs CFA' })).toHaveAttribute('readonly')
    expect(dialogue.queryByRole('textbox', { name: 'Motif (facultatif)' })).not.toBeInTheDocument()
    await user.click(dialogue.getByRole('button', { name: 'Wave' }))
    await user.type(dialogue.getByRole('textbox', { name: 'Référence de la transaction' }), 'ABC123')
    await user.click(dialogue.getByRole('button', { name: 'Continuer' }))

    expect(await screen.findByText('Remettre 10.000F par Wave à Awa. Il lui restera 34.000F.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Confirmer le retrait' }))

    await waitFor(() => expect(envois).toEqual([{ action: 'remettre', rid: 'r1', corps: { methodePaiement: 'WAVE', referenceTransaction: 'ABC123' } }]))
    expect(await screen.findByText('Retrait de 10.000F remis')).toBeInTheDocument()
  })

  it('Remettre (total, acceptée) : tout le solde', async () => {
    const { user, envois } = afficher()
    const s = await section()

    await user.click(within(ligne(s, 'Binta')).getByRole('button', { name: 'Remettre' }))
    const dialogue = within(await screen.findByRole('dialog', { name: 'Remettre le retrait' }))
    await waitFor(() => expect(dialogue.getByRole('textbox', { name: 'Montant remis en francs CFA' })).toHaveValue('20.000'))
    await user.click(dialogue.getByRole('button', { name: 'Continuer' }))
    expect(await screen.findByText(/Remettre 20\.000F en espèces à Binta\. Binta sera soldé\(e\)/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Confirmer le retrait' }))

    await waitFor(() => expect(envois).toEqual([{ action: 'remettre', rid: 'r2', corps: { methodePaiement: 'CASH' } }]))
  })

  it('Refuser : motif obligatoire, PUT …/refuser { motif }', async () => {
    const { user, envois } = afficher()
    const s = await section()

    await user.click(within(ligne(s, 'Awa')).getByRole('button', { name: 'Refuser' }))
    const dialogue = within(await screen.findByRole('dialog', { name: 'Refuser la demande d’Awa ?' }))
    expect(dialogue.getByRole('button', { name: 'Refuser la demande' })).toBeDisabled()
    await user.type(dialogue.getByRole('textbox', { name: 'Motif du refus' }), 'Caisse vide cette semaine')
    await user.click(dialogue.getByRole('button', { name: 'Refuser la demande' }))

    await waitFor(() => expect(envois).toEqual([{ action: 'refuser', rid: 'r1', corps: { motif: 'Caisse vide cette semaine' } }]))
    expect(await screen.findByText('Demande d’Awa refusée')).toBeInTheDocument()
  })

  it('RETRAIT_NOT_PENDING : message simple et liste relue', async () => {
    const { user, lectures } = afficher({ action: () => erreur(409, 'RETRAIT_NOT_PENDING', 'message serveur') })
    const s = await section()
    const avant = lectures.length

    await user.click(within(ligne(s, 'Awa')).getByRole('button', { name: 'Accepter' }))

    expect(await screen.findByText('Cette demande a déjà été traitée : la liste est à jour.')).toBeInTheDocument()
    expect(screen.queryByText('message serveur')).not.toBeInTheDocument()
    await waitFor(() => expect(lectures.length).toBeGreaterThan(avant))
  })
})
