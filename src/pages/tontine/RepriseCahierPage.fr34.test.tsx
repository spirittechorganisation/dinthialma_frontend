/**
 * FR34 — Écran « Reprise du cahier » (B41 lots 1-2) : épargne commencée sur un cahier papier.
 * Gestionnaire, dès le BROUILLON tant que la reprise n'est pas figée : date du cahier et solde de départ
 * par membre (PUT remplace l'ensemble), puis « Figer la reprise » (POST …/figer). Reprise figée (à la
 * demande, au premier retrait ou à la répartition finale) : lecture seule.
 * Avertissement obligatoire avant la première saisie ; mis en évidence si des paiements « Report du cahier » existent.
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { screen, waitFor, within, fireEvent } from '@testing-library/react'
import { Routes, Route } from 'react-router-dom'
import { Toaster, toast } from 'sonner'
import { http } from 'msw'
import { API, ok, page, erreur } from '@/test/msw/api'
import { server } from '@/test/msw/server'
import { renderWithProviders } from '@/test/render'
import { uneTontine } from '@/test/factories/tontine'
import { unMembre } from '@/test/factories/membre'
import { uneCotisation } from '@/test/factories/cotisation'
import { AccountStatus, MembreStatut, TontineStatut } from '@/types/common'
import { TontineType, type Tontine } from '@/types/tontine'
import type { Reprise } from '@/types/reprise'
import type { Cotisation } from '@/types/cotisation'
import { RepriseCahierPage } from './RepriseCahierPage'

const AVERTISSEMENT = 'Si vous avez déjà enregistré le cahier sous forme de paiements (note « Report du cahier »), n’utilisez pas cet écran : l’épargne serait comptée deux fois.'
const CONFIRMATION = 'Chaque membre recevra son solde de départ par WhatsApp. Les soldes ne seront plus modifiables.'

const membre = (id: string, prenom: string, statut = MembreStatut.ACTIF) => unMembre({
  id, statut, user: { id: `u-${id}`, firstName: prenom, lastName: 'Test', phone: '+221700000000', accountStatus: AccountStatus.ACTIVE },
})

const repriseVide: Reprise = { statut: 'AUCUNE', dateDebutReelle: null, figeeLe: null, cycleId: null, total: 0, nombreMembres: 0, soldes: [] }

function repriseOuverte(surcharge: Partial<Reprise> = {}): Reprise {
  return {
    statut: 'OUVERTE', dateDebutReelle: '2026-11-01', figeeLe: null, cycleId: 'c0', total: 44000, nombreMembres: 1,
    soldes: [{ cotisationId: 'k1', membreId: 'm-awa', firstName: 'Awa', lastName: 'Test', montant: 44000, note: 'cahier p. 3' }],
    ...surcharge,
  }
}

interface Options {
  tontine?: Partial<Tontine>
  reprise?: Reprise
  cotisations?: Cotisation[]
  put?: (corps: Record<string, unknown>) => Response
  auth?: 'gestionnaire' | 'membre'
}

function afficher({ tontine = {}, reprise = repriseVide, cotisations = [], put, auth = 'gestionnaire' }: Options = {}) {
  let actuelle = reprise
  const envois: Record<string, unknown>[] = []
  const gels: number[] = []
  const lectures: number[] = []
  server.use(
    http.get(`${API}/v1/tontines/t1`, () => ok(uneTontine({
      id: 't1', nom: 'Tabaski', tontineType: TontineType.EVENEMENTIELLE, statut: TontineStatut.ACTIVE, dateDebut: '2026-11-22',
      monRole: auth === 'gestionnaire' ? 'GESTIONNAIRE' : 'MEMBRE', ...tontine,
    }))),
    http.get(`${API}/v1/tontines/t1/membres`, () => page([membre('m-awa', 'Awa'), membre('m-binta', 'Binta')])),
    http.get(`${API}/v1/tontines/t1/cotisations`, () => page(cotisations)),
    http.get(`${API}/v1/tontines/t1/reprise`, () => { lectures.push(1); return ok(actuelle) }),
    http.put(`${API}/v1/tontines/t1/reprise`, async ({ request }) => {
      const corps = (await request.json()) as { dateDebutReelle: string; soldes: { membreId: string; montant: number; note?: string }[] }
      envois.push(corps)
      if (put) return put(corps)
      actuelle = {
        statut: 'OUVERTE', dateDebutReelle: corps.dateDebutReelle, figeeLe: null, cycleId: 'c0',
        total: corps.soldes.reduce((s, x) => s + x.montant, 0), nombreMembres: corps.soldes.length,
        soldes: corps.soldes.map((x, i) => ({ cotisationId: `k${i}`, membreId: x.membreId, firstName: x.membreId === 'm-awa' ? 'Awa' : 'Binta', lastName: 'Test', montant: x.montant, note: x.note })),
      }
      return ok(actuelle)
    }),
    http.post(`${API}/v1/tontines/t1/reprise/figer`, () => {
      gels.push(1)
      actuelle = { ...actuelle, statut: 'FIGEE', figeeLe: '2026-11-25T10:00:00Z' }
      return ok(actuelle)
    }),
  )
  const rendu = renderWithProviders(
    <>
      <Routes><Route path="/tontine/:id/reprise" element={<RepriseCahierPage />} /></Routes>
      <Toaster />
    </>,
    { route: '/tontine/t1/reprise', auth },
  )
  return { ...rendu, envois, gels, lectures }
}

type User = ReturnType<typeof afficher>['user']

const champSolde = (prenom: string) => screen.getByRole('textbox', { name: `Solde de départ de ${prenom} Test` })
const champNote = (prenom: string) => screen.getByRole('textbox', { name: `Note pour ${prenom} Test` })
const champDate = () => screen.getByLabelText('Début du cahier') as HTMLInputElement

async function saisir(user: User, champ: HTMLElement, valeur: string) {
  await user.clear(champ)
  if (valeur) await user.type(champ, valeur)
}

beforeEach(() => {
  Object.defineProperty(navigator, 'onLine', { configurable: true, value: true })
})

afterEach(() => { toast.dismiss() })

describe('FR34 RepriseCahierPage — première saisie', () => {
  it('avertissement obligatoire avant la saisie, puis formulaire', async () => {
    const { user } = afficher({ tontine: { statut: TontineStatut.BROUILLON } })

    expect(await screen.findByText(AVERTISSEMENT)).toBeInTheDocument()
    expect(screen.queryByRole('textbox', { name: /Solde de départ de/ })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'J’ai compris, saisir le cahier' }))

    expect(champSolde('Awa')).toBeInTheDocument()
    expect(champSolde('Binta')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Figer la reprise' })).toBeDisabled()
  })

  it('enregistre la date et les soldes en francs entiers (membres sans solde non envoyés)', async () => {
    const { user, envois } = afficher()
    await user.click(await screen.findByRole('button', { name: 'J’ai compris, saisir le cahier' }))

    fireEvent.change(champDate(), { target: { value: '2026-11-01' } })
    await saisir(user, champSolde('Awa'), '44 000 F')
    await saisir(user, champNote('Awa'), 'cahier p. 3')
    expect(champSolde('Awa')).toHaveValue('44000')
    expect(screen.getByText('Total : 44.000F · 1 membre')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Enregistrer' }))

    await waitFor(() => expect(envois).toEqual([{ dateDebutReelle: '2026-11-01', soldes: [{ membreId: 'm-awa', montant: 44000, note: 'cahier p. 3' }] }]))
    expect(await screen.findByText('Reprise enregistrée')).toBeInTheDocument()
  })

  it('date du cahier pas antérieure au début : message, rien n’est envoyé', async () => {
    const { user, envois } = afficher()
    await user.click(await screen.findByRole('button', { name: 'J’ai compris, saisir le cahier' }))

    fireEvent.change(champDate(), { target: { value: '2026-11-22' } })
    await saisir(user, champSolde('Awa'), '1000')
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }))

    expect(await screen.findByText('Le début du cahier doit précéder le début de l’épargne (22/11).')).toBeInTheDocument()
    expect(envois).toHaveLength(0)
  })

  it('sans date : message, rien n’est envoyé', async () => {
    const { user, envois } = afficher()
    await user.click(await screen.findByRole('button', { name: 'J’ai compris, saisir le cahier' }))

    await saisir(user, champSolde('Awa'), '1000')
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }))

    expect(await screen.findByText('Indiquez la date de début du cahier.')).toBeInTheDocument()
    expect(envois).toHaveLength(0)
  })

  it('refus REPRISE_DATE_INVALIDE : texte de la table des codes', async () => {
    const { user } = afficher({ put: () => erreur(400, 'REPRISE_DATE_INVALIDE', 'message serveur') })
    await user.click(await screen.findByRole('button', { name: 'J’ai compris, saisir le cahier' }))
    fireEvent.change(champDate(), { target: { value: '2026-11-01' } })
    await saisir(user, champSolde('Awa'), '1000')
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }))

    expect(await screen.findByText('La date du cahier doit être antérieure à la date de début de l’épargne.')).toBeInTheDocument()
    expect(screen.queryByText('message serveur')).not.toBeInTheDocument()
  })
})

describe('FR34 RepriseCahierPage — paiements « Report du cahier »', () => {
  it('des paiements notés « Report du cahier » existent : avertissement mis en évidence', async () => {
    afficher({
      reprise: repriseOuverte(),
      cotisations: [uneCotisation({ id: 'p1', note: 'Report du cahier du 01/11 au 21/11', montant: 44000 })],
    })

    const alerte = await screen.findByRole('alert')
    expect(alerte).toHaveTextContent(AVERTISSEMENT)
    expect(alerte).toHaveTextContent('Des paiements notés « Report du cahier » existent déjà dans cette épargne.')
  })

  it('aucun paiement de ce genre : pas d’alerte une fois la reprise commencée', async () => {
    afficher({ reprise: repriseOuverte(), cotisations: [uneCotisation({ id: 'p1', note: 'Wave du matin' })] })

    await screen.findByRole('textbox', { name: 'Solde de départ de Awa Test' })
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})

describe('FR34 RepriseCahierPage — reprise ouverte', () => {
  it('soldes déjà saisis préremplis ; vider un solde le retire de l’envoi (le PUT remplace l’ensemble)', async () => {
    const { user, envois } = afficher({ reprise: repriseOuverte() })

    expect(await screen.findByRole('textbox', { name: 'Solde de départ de Awa Test' })).toHaveValue('44000')
    expect(champNote('Awa')).toHaveValue('cahier p. 3')
    expect(champDate()).toHaveValue('2026-11-01')
    expect(screen.getByText('Elle sera figée automatiquement au premier retrait ou à la répartition finale.')).toBeInTheDocument()

    await saisir(user, champSolde('Awa'), '')
    await saisir(user, champSolde('Binta'), '12500')
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }))

    await waitFor(() => expect(envois).toEqual([{ dateDebutReelle: '2026-11-01', soldes: [{ membreId: 'm-binta', montant: 12500 }] }]))
  })

  it('modifications non enregistrées : « Figer » attend l’enregistrement', async () => {
    const { user } = afficher({ reprise: repriseOuverte() })

    await saisir(user, await screen.findByRole('textbox', { name: 'Solde de départ de Binta Test' }), '500')

    expect(screen.getByRole('button', { name: 'Figer la reprise' })).toBeDisabled()
    expect(screen.getByText('Enregistrez d’abord vos modifications.')).toBeInTheDocument()
  })

  it('figer : confirmation, POST …/figer, puis lecture seule', async () => {
    const { user, gels } = afficher({ reprise: repriseOuverte() })

    await user.click(await screen.findByRole('button', { name: 'Figer la reprise' }))
    const dialogue = await screen.findByRole('dialog', { name: 'Figer la reprise ?' })
    expect(dialogue).toHaveTextContent(CONFIRMATION)
    await user.click(within(dialogue).getByRole('button', { name: 'Figer' }))

    await waitFor(() => expect(gels).toHaveLength(1))
    expect(await screen.findByText('Reprise figée le 25/11/2026 : les soldes ne sont plus modifiables.')).toBeInTheDocument()
    expect(screen.queryByRole('textbox', { name: /Solde de départ de/ })).not.toBeInTheDocument()
  })

  it('annuler la confirmation : rien n’est figé', async () => {
    const { user, gels } = afficher({ reprise: repriseOuverte() })

    await user.click(await screen.findByRole('button', { name: 'Figer la reprise' }))
    await user.click(within(await screen.findByRole('dialog', { name: 'Figer la reprise ?' })).getByRole('button', { name: 'Annuler' }))

    expect(gels).toHaveLength(0)
    expect(champSolde('Awa')).toBeInTheDocument()
  })

  it('REPRISE_FIGEE à l’enregistrement (gel automatique entre-temps) : message et relecture', async () => {
    const { user, lectures } = afficher({ reprise: repriseOuverte(), put: () => erreur(409, 'REPRISE_FIGEE', 'message serveur') })

    await saisir(user, await screen.findByRole('textbox', { name: 'Solde de départ de Binta Test' }), '500')
    const avant = lectures.length
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }))

    expect(await screen.findByText('La reprise du cahier est figée : les soldes ne sont plus modifiables.')).toBeInTheDocument()
    await waitFor(() => expect(lectures.length).toBeGreaterThan(avant))
  })
})

describe('FR34 RepriseCahierPage — lecture seule', () => {
  it('reprise figée : date, soldes, total, aucun champ', async () => {
    afficher({ reprise: repriseOuverte({ statut: 'FIGEE', figeeLe: '2026-11-24T08:00:00Z' }) })

    expect(await screen.findByText('Reprise figée le 24/11/2026 : les soldes ne sont plus modifiables.')).toBeInTheDocument()
    expect(screen.getByText('Commencée sur cahier le 01/11/2026')).toBeInTheDocument()
    const ligne = screen.getByText('Awa Test').closest('li')!
    expect(ligne).toHaveTextContent('44.000F')
    expect(ligne).toHaveTextContent('cahier p. 3')
    expect(screen.getByText('Total : 44.000F · 1 membre')).toBeInTheDocument()
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Enregistrer' })).not.toBeInTheDocument()
    expect(screen.queryByText(AVERTISSEMENT)).not.toBeInTheDocument()
  })

  it('épargne terminée : lecture seule', async () => {
    afficher({ tontine: { statut: TontineStatut.TERMINEE }, reprise: repriseOuverte() })

    expect(await screen.findByText('Awa Test')).toBeInTheDocument()
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
  })
})

describe('FR34 RepriseCahierPage — accès', () => {
  it('rotative : écran non proposé, aucune lecture de la reprise', async () => {
    const { lectures } = afficher({ tontine: { tontineType: TontineType.ROTATIVE } })

    expect(await screen.findByText('La reprise du cahier n’existe que pour une épargne.')).toBeInTheDocument()
    expect(lectures).toHaveLength(0)
  })

  it('membre : réservé au gestionnaire', async () => {
    afficher({ auth: 'membre' })

    expect(await screen.findByText('Seul le gestionnaire peut reprendre le cahier.')).toBeInTheDocument()
  })
})
