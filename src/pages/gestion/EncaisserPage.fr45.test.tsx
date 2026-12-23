/**
 * FR45 — Saisie groupée dans Encaisser (B49), vue mobile : « Plusieurs » → cocher les membres (montant
 * prérempli, modifiable) → « Enregistrer N paiements » → confirmation (moyen commun) → un seul envoi à
 * `POST …/cotisations/admin/lot`. Réussis en « Déjà payé » ; échecs cochés avec leur message, renvoyés seuls ;
 * doublon décoché ; erreur du lot entier : rien n'est marqué payé ; aucun nouvel essai automatique.
 */
import { describe, it, expect, afterEach, vi } from 'vitest'
import { screen, within } from '@testing-library/react'
import { Routes, Route } from 'react-router-dom'
import { http } from 'msw'
import { API, ok, page, erreur } from '@/test/msw/api'
import { server } from '@/test/msw/server'
import { renderWithProviders } from '@/test/render'
import { uneTontine } from '@/test/factories/tontine'
import { unCycle } from '@/test/factories/cycle'
import { AccountStatus, CotisationStatut, CycleStatut, MembreStatut } from '@/types/common'
import { TontineType } from '@/types/tontine'
import type { CycleRecapLigne, SaisieGroupeeResultat } from '@/types/cotisation'
import { METHODE_ENCAISSEMENT_KEY } from '@/lib/encaissement'
import { EncaisserPage } from './EncaisserPage'

type Corps = { cycleId: string; echeanceId?: string; methodePaiement?: string; lignes: { membreId: string; montant: number }[] }

const membre = (id: string, prenom: string, paye?: number): CycleRecapLigne => ({
  membreId: id, userId: `u-${id}`, firstName: prenom, lastName: 'Ndiaye', phone: '+221770009100',
  accountStatus: AccountStatus.ACTIVE, statutMembre: MembreStatut.ACTIF, ordreJackpot: null,
  cotisationId: paye ? `cot-${id}` : null, montant: paye ?? null, methodePaiement: paye ? 'CASH' : null,
  statutCotisation: paye ? CotisationStatut.VALIDE : null, dateValidation: null,
})

const reussi = (ligne: number, membreId: string, montant: number): SaisieGroupeeResultat =>
  ({ ligne, membreId, succes: true, cotisationId: `cot-${membreId}`, statut: 'VALIDE', montant })
const refuse = (ligne: number, membreId: string, code: string, message = 'Refusé'): SaisieGroupeeResultat =>
  ({ ligne, membreId, succes: false, code, message })

/** Rotative à 5.000F : Binta a payé, Awa, Coumba et Fatou non */
function tontine(reponses: ((corps: Corps) => Response)[]) {
  const envois: Corps[] = []
  server.use(
    http.get(`${API}/v1/admin/my-dashboard`, () => ok({
      nombreTontinesGerees: 1, totalCollecteToursEnCours: 0, totalAttenduToursEnCours: null, totalCotisationsEnAttente: 0,
      tontines: {
        content: [{
          tontineId: 't1', nom: 'Famille', tontineType: 'ROTATIVE', montant: 5000, montantLibre: false,
          cotisationsEnAttente: 0, cotisationsEnRetard: 0, demandesEnAttente: 0, prioritesEnAttente: 0, montantTotalValide: 0,
          gagnantsADesigner: false,
          cycleEnCours: {
            cycleId: 'c1', numeroCycle: 3, dateFin: '2026-12-31', nombreEcheances: 1, numeroEcheanceCourante: 1, tousPayes: false,
            montantCollecte: 5000, montantEnAttente: 0, montantAttendu: null, membresAyantPaye: 1, membresEnAttente: 0, membresActifs: 4,
          },
        }],
        page: { number: 0, size: 100, totalElements: 1, totalPages: 1 },
      },
    })),
    http.get(`${API}/v1/tontines/t1`, () => ok(uneTontine({
      id: 't1', nom: 'Famille', monRole: 'GESTIONNAIRE', tontineType: TontineType.ROTATIVE, montant: 5000, montantLibre: false, montantMinimum: null,
    }))),
    http.get(`${API}/v1/tontines/t1/cycles/c1`, () => ok(unCycle({ id: 'c1', numeroCycle: 3, statut: CycleStatut.EN_COURS, dateDebut: '2026-12-01', dateFin: '2026-12-31' }))),
    // Récapitulatif figé : seuls les encaissements de la séance font passer les membres en « payé »
    http.get(`${API}/v1/tontines/t1/cotisations/recap/c1`, () => page([
      membre('m-binta', 'Binta', 5000), membre('m-awa', 'Awa'), membre('m-coumba', 'Coumba'), membre('m-fatou', 'Fatou'),
    ])),
    http.post(`${API}/v1/tontines/t1/cotisations/admin/lot`, async ({ request }) => {
      const corps = (await request.json()) as Corps
      envois.push(corps)
      return reponses[Math.min(envois.length - 1, reponses.length - 1)](corps)
    }),
  )
  return { envois }
}

function afficher() {
  return renderWithProviders(
    <Routes>
      <Route path="/encaisser/:tontineId" element={<EncaisserPage />} />
      <Route path="/recu/:tontineId/:cotisationId" element={<p>Reçu</p>} />
      <Route path="/tontine/:tontineId/membres/:membreId" element={<p>Fiche membre</p>} />
    </Routes>,
    { route: '/encaisser/t1', auth: 'gestionnaire' },
  )
}

type User = ReturnType<typeof afficher>['user']
const section = (titre: RegExp) => screen.getByRole('heading', { name: titre }).closest('section') as HTMLElement
const caseDe = (prenom: string) => screen.getByRole('checkbox', { name: new RegExp(`${prenom} Ndiaye`) })

async function passerEnModePlusieurs(user: User) {
  await user.click(await screen.findByRole('button', { name: 'Plusieurs' }))
  expect(await screen.findByText('Cochez les membres qui ont payé')).toBeInTheDocument()
}

async function confirmer(user: User, bouton: RegExp) {
  await user.click(screen.getByRole('button', { name: bouton }))
  const feuille = await screen.findByRole('dialog')
  await user.click(within(feuille).getByRole('button', { name: 'Confirmer' }))
}

afterEach(() => { localStorage.removeItem(METHODE_ENCAISSEMENT_KEY) })

describe('FR45 EncaisserPage — saisie groupée', () => {
  it('la saisie en série reste le geste par défaut : toucher un membre ouvre « Combien ? »', async () => {
    tontine([() => ok({})])
    const { user } = afficher()
    await user.click(await screen.findByRole('button', { name: /Awa Ndiaye/ }))
    expect(await screen.findByRole('button', { name: /Encaisser 5\.000F/ })).toBeInTheDocument()
  })

  it('cocher, modifier un montant, un seul envoi ; réussi en « Déjà payé », échec coché avec son message, renvoyé seul', async () => {
    const { envois } = tontine([
      () => ok({ total: 2, enregistrees: 1, echecs: 1, montantTotal: 5000, resultats: [reussi(1, 'm-awa', 5000), refuse(2, 'm-coumba', 'MEMBRE_INACTIF')] }),
      () => ok({ total: 1, enregistrees: 1, echecs: 0, montantTotal: 2000, resultats: [reussi(1, 'm-coumba', 2000)] }),
    ])
    const { user } = afficher()
    await passerEnModePlusieurs(user)

    await user.click(caseDe('Awa'))
    await user.click(caseDe('Coumba'))
    expect(caseDe('Awa')).toBeChecked()
    expect(screen.getByText('2 sélectionnés')).toBeInTheDocument()

    // Montant prérempli, modifiable dans la feuille « Montant »
    await user.click(screen.getByRole('button', { name: 'Modifier le montant de Coumba Ndiaye (5.000F)' }))
    const feuille = await screen.findByRole('dialog', { name: 'Montant · Coumba Ndiaye' })
    const pave = within(feuille).getByLabelText('Pavé numérique')
    await user.click(within(pave).getByRole('button', { name: '2' }))
    await user.click(within(pave).getByRole('button', { name: '000' }))
    await user.click(within(feuille).getByRole('button', { name: 'Valider' }))
    expect(await screen.findByRole('button', { name: 'Modifier le montant de Coumba Ndiaye (2.000F)' })).toBeInTheDocument()

    await confirmer(user, /Enregistrer 2 paiements · 7\.000F/)

    expect(await screen.findByText(/1 paiement enregistré · 5\.000F/)).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('1 n’a pas pu être enregistré')
    expect(envois).toHaveLength(1)
    expect(envois[0]).toEqual({ cycleId: 'c1', methodePaiement: 'CASH', lignes: [{ membreId: 'm-awa', montant: 5000 }, { membreId: 'm-coumba', montant: 2000 }] })

    // Awa passe en « Déjà payé » avec son reçu
    expect(within(section(/Déjà payé/)).getByText('Awa Ndiaye').closest('a')).toHaveAttribute('href', '/recu/t1/cot-m-awa')
    // Coumba reste cochée, message relié à sa case, lien pour la réactiver
    expect(caseDe('Coumba')).toBeChecked()
    expect(caseDe('Coumba')).toHaveAccessibleDescription(/suspendue ou terminée/)
    expect(screen.getByRole('link', { name: 'Réactiver' })).toHaveAttribute('href', '/tontine/t1/membres/m-coumba')

    await confirmer(user, /Renvoyer 1 paiement · 2\.000F/)
    expect(await screen.findByText(/1 paiement enregistré · 2\.000F/)).toBeInTheDocument()
    expect(envois).toHaveLength(2)
    expect(envois[1].lignes).toEqual([{ membreId: 'm-coumba', montant: 2000 }])
    expect(within(section(/Déjà payé/)).getByText('Coumba Ndiaye')).toBeInTheDocument()
  })

  it('doublon : décoché d’office, message affiché ; « Tout cocher » prend tous les non payés', async () => {
    const { envois } = tontine([
      () => ok({ total: 3, enregistrees: 2, echecs: 1, montantTotal: 10000, resultats: [reussi(1, 'm-awa', 5000), reussi(2, 'm-coumba', 5000), refuse(3, 'm-fatou', 'COTISATION_ALREADY_EXISTS')] }),
    ])
    const { user } = afficher()
    await passerEnModePlusieurs(user)

    await user.click(screen.getByRole('button', { name: 'Tout cocher' }))
    expect(screen.getByText('3 sélectionnés')).toBeInTheDocument()
    await confirmer(user, /Enregistrer 3 paiements · 15\.000F/)

    expect(await screen.findByText(/2 paiements enregistrés · 10\.000F/)).toBeInTheDocument()
    expect(envois[0].lignes.map((l) => l.membreId)).toEqual(['m-awa', 'm-coumba', 'm-fatou'])
    expect(caseDe('Fatou')).not.toBeChecked()
    expect(caseDe('Fatou')).toHaveAccessibleDescription('Un paiement existe déjà pour cette cotisation.')
    expect(screen.getByRole('button', { name: 'Enregistrer' })).toBeDisabled()
  })

  it('erreur du lot entier : rien n’est marqué payé, sélection gardée, aucun nouvel essai automatique', async () => {
    const { envois } = tontine([() => erreur(500, 'INTERNAL_ERROR', 'Erreur interne')])
    const { user } = afficher()
    await passerEnModePlusieurs(user)

    await user.click(caseDe('Awa'))
    await confirmer(user, /Enregistrer 1 paiement · 5\.000F/)

    expect(await screen.findByRole('alert')).toHaveTextContent('Service momentanément indisponible, réessayez.')
    expect(envois).toHaveLength(1)
    expect(caseDe('Awa')).toBeChecked()
    expect(within(section(/Pas encore payé/)).getByText('Awa Ndiaye')).toBeInTheDocument()
  })

  it('« Terminer » : retour à la saisie d’un membre, la sélection est oubliée', async () => {
    tontine([() => ok({})])
    const { user } = afficher()
    await passerEnModePlusieurs(user)
    await user.click(caseDe('Awa'))
    await user.click(screen.getByRole('button', { name: 'Terminer' }))

    expect(await screen.findByRole('button', { name: /Awa Ndiaye/ })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Plusieurs' }))
    expect(caseDe('Awa')).not.toBeChecked()
  })
})

describe('FR45 EncaisserDesktop — saisie groupée', () => {
  afterEach(() => { vi.mocked(window.matchMedia).mockImplementation((query: string) => ({
    matches: false, media: query, onchange: null, addListener: vi.fn(), removeListener: vi.fn(),
    addEventListener: vi.fn(), removeEventListener: vi.fn(), dispatchEvent: vi.fn(),
  })) })

  it('cases à gauche, Entrée coche la ligne active, total et envoi à droite', async () => {
    // jsdom n'implémente pas scrollIntoView (ligne active gardée visible pendant la navigation au clavier)
    Element.prototype.scrollIntoView = vi.fn()
    vi.mocked(window.matchMedia).mockImplementation((query: string) => ({
      matches: query === '(min-width: 1024px)', media: query, onchange: null, addListener: vi.fn(), removeListener: vi.fn(),
      addEventListener: vi.fn(), removeEventListener: vi.fn(), dispatchEvent: vi.fn(),
    }))
    const { envois } = tontine([
      () => ok({ total: 2, enregistrees: 2, echecs: 0, montantTotal: 10000, resultats: [reussi(1, 'm-awa', 5000), reussi(2, 'm-coumba', 5000)] }),
    ])
    const { user } = afficher()

    await user.click(await screen.findByRole('button', { name: 'Plusieurs' }))
    // Recherche : Entrée coche la première ligne au lieu d'ouvrir le formulaire
    await user.type(screen.getByRole('textbox', { name: /Chercher un membre/ }), '{Enter}')
    expect(caseDe('Awa')).toBeChecked()
    await user.click(caseDe('Coumba'))
    expect(screen.getByRole('heading', { name: 'Enregistrer 2 paiements' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Enregistrer 2 paiements' }))
    expect(await screen.findByText(/2 paiements enregistrés · 10\.000F/)).toBeInTheDocument()
    expect(envois[0].lignes).toEqual([{ membreId: 'm-awa', montant: 5000 }, { membreId: 'm-coumba', montant: 5000 }])
    await user.click(screen.getByRole('tab', { name: /Déjà payé/ }))
    expect(screen.getByRole('link', { name: /Awa Ndiaye/ })).toHaveAttribute('href', '/recu/t1/cot-m-awa')
  })
})
