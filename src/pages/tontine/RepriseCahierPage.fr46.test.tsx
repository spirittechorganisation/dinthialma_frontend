/**
 * FR46 — Import du cahier dans « Reprise du cahier » (B41 lot 3).
 * - Après l'avertissement : « Saisir les soldes » ou « Importer le cahier (CSV) » ; jamais les deux (409 REPRISE_DEJA_SAISIE,
 *   `data.mode`).
 * - Modèle à télécharger (telephone;date;montant;note, données fictives).
 * - Fichier choisi : vérification (`?simulation=true`), rapport ; « Importer » seulement sans ligne rejetée ;
 *   REPRISE_IMPORT_REJETE à l'import : le rapport du `data`.
 * - Cahier importé, reprise ouverte : soldes par membre, « Figer la reprise », « Annuler l'import » (DELETE).
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import { Routes, Route } from 'react-router-dom'
import { Toaster, toast } from 'sonner'
import { http } from 'msw'
import { API, ok, page, erreur } from '@/test/msw/api'
import { server } from '@/test/msw/server'
import { renderWithProviders } from '@/test/render'
import { uneTontine } from '@/test/factories/tontine'
import { unMembre } from '@/test/factories/membre'
import { AccountStatus, MembreStatut, TontineStatut } from '@/types/common'
import { TontineType } from '@/types/tontine'
import type { LigneCahier, RapportImportCahier, Reprise } from '@/types/reprise'
import { RepriseCahierPage } from './RepriseCahierPage'

const AVERTISSEMENT = 'Si vous avez déjà enregistré le cahier sous forme de paiements (note « Report du cahier »), n’utilisez pas cet écran : l’épargne serait comptée deux fois.'

const membre = (id: string, prenom: string) => unMembre({
  id, statut: MembreStatut.ACTIF, user: { id: `u-${id}`, firstName: prenom, lastName: 'Test', phone: '+221770000101', accountStatus: AccountStatus.ACTIVE },
})

const repriseVide: Reprise = { statut: 'AUCUNE', dateDebutReelle: null, figeeLe: null, cycleId: null, total: 0, nombreMembres: 0, mode: null, nombreLignes: 0, soldes: [] }

const repriseImportee: Reprise = {
  statut: 'OUVERTE', dateDebutReelle: '2026-11-01', figeeLe: null, cycleId: 'c0', total: 4500, nombreMembres: 2, mode: 'IMPORT', nombreLignes: 3,
  soldes: [
    { cotisationId: '', membreId: 'm-awa', firstName: 'Awa', lastName: 'Test', montant: 2000, note: null, nombreLignes: 2, premiereDate: '2026-11-01', derniereDate: '2026-11-02' },
    { cotisationId: 'k2', membreId: 'm-binta', firstName: 'Binta', lastName: 'Test', montant: 2500, note: 'payé en deux fois', nombreLignes: 1, premiereDate: '2026-11-01', derniereDate: '2026-11-01' },
  ],
}

const ligne = (numero: number, l: Partial<LigneCahier> = {}): LigneCahier => ({
  numero, telephone: '221770000101', membreId: 'm-awa', firstName: 'Awa', lastName: 'Test', date: '2026-11-01', montant: 1000, note: null,
  acceptee: true, motif: null, message: null, ...l,
})

const rapportOk = (simulation: boolean): RapportImportCahier => ({
  simulation, importe: !simulation, nombreLignes: 3, lignesAcceptees: 3, lignesRejetees: 0, total: 4500, nombreMembres: 2,
  premiereDate: '2026-11-01', derniereDate: '2026-11-02',
  lignes: [ligne(2), ligne(3, { date: '2026-11-02' }), ligne(4, { telephone: '221770000102', membreId: 'm-binta', firstName: 'Binta', montant: 2500 })],
})

const rapportRejete: RapportImportCahier = {
  simulation: true, importe: false, nombreLignes: 3, lignesAcceptees: 1, lignesRejetees: 2, total: 1000, nombreMembres: 1,
  premiereDate: '2026-11-01', derniereDate: '2026-11-01',
  lignes: [
    ligne(2),
    ligne(3, { telephone: '221770000199', membreId: null, firstName: null, lastName: null, acceptee: false, motif: 'MEMBRE_INCONNU', message: 'Ce numéro n’est pas membre de l’épargne' }),
    ligne(4, { acceptee: false, motif: 'DOUBLON', message: 'Même membre et même jour qu’à la ligne 2' }),
  ],
}

interface Options {
  reprise?: Reprise
  importer?: (simulation: boolean) => Response
  put?: () => Response
}

function afficher({ reprise = repriseVide, importer, put }: Options = {}) {
  let actuelle = reprise
  const imports: { simulation: boolean; fichier: boolean }[] = []
  const annulations: number[] = []
  const gels: number[] = []
  const lectures: number[] = []
  server.use(
    http.get(`${API}/v1/tontines/t1`, () => ok(uneTontine({
      id: 't1', nom: 'Tabaski', tontineType: TontineType.EVENEMENTIELLE, statut: TontineStatut.ACTIVE, dateDebut: '2026-11-22', monRole: 'GESTIONNAIRE',
    }))),
    http.get(`${API}/v1/tontines/t1/membres`, () => page([membre('m-awa', 'Awa'), membre('m-binta', 'Binta')])),
    http.get(`${API}/v1/tontines/t1/cotisations`, () => page([])),
    http.get(`${API}/v1/tontines/t1/reprise`, () => { lectures.push(1); return ok(actuelle) }),
    http.put(`${API}/v1/tontines/t1/reprise`, () => (put ? put() : ok(actuelle))),
    http.post(`${API}/v1/tontines/t1/reprise/import`, async ({ request }) => {
      const simulation = new URL(request.url).searchParams.get('simulation') === 'true'
      // jsdom + undici ne relisent pas un FormData de jsdom (nom et contenu du fichier perdus) : on vérifie le champ
      const corps = await request.text()
      imports.push({ simulation, fichier: /name="fichier"; filename=/.test(corps) })
      if (importer) return importer(simulation)
      if (!simulation) actuelle = repriseImportee
      return ok(rapportOk(simulation))
    }),
    http.delete(`${API}/v1/tontines/t1/reprise/import`, () => { annulations.push(1); actuelle = repriseVide; return ok(actuelle) }),
    http.post(`${API}/v1/tontines/t1/reprise/figer`, () => { gels.push(1); actuelle = { ...actuelle, statut: 'FIGEE', figeeLe: '2026-11-25T10:00:00Z' }; return ok(actuelle) }),
  )
  const rendu = renderWithProviders(
    <>
      <Routes><Route path="/tontine/:id/reprise" element={<RepriseCahierPage />} /></Routes>
      <Toaster />
    </>,
    { route: '/tontine/t1/reprise', auth: 'gestionnaire' },
  )
  return { ...rendu, imports, annulations, gels, lectures }
}

type User = ReturnType<typeof afficher>['user']

const cahier = () => new File(['telephone;date;montant;note\n221770000101;01/11/2026;1000;\n'], 'cahier.csv', { type: 'text/csv' })

async function versLImport(user: User) {
  await user.click(await screen.findByRole('button', { name: 'Importer le cahier (CSV)' }))
}

async function choisirFichier(user: User) {
  await user.upload(screen.getByLabelText('Choisir le fichier'), cahier())
}

beforeEach(() => {
  Object.defineProperty(navigator, 'onLine', { configurable: true, value: true })
})
afterEach(() => { toast.dismiss(); vi.restoreAllMocks() })

describe('FR46 RepriseCahierPage — choix de la méthode', () => {
  it('après l’avertissement : « Saisir les soldes » ou « Importer le cahier (CSV) » ; retour possible', async () => {
    const { user } = afficher()
    expect(await screen.findByText(AVERTISSEMENT)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Saisir les soldes' })).toHaveAccessibleDescription('Un total par membre, recopié du cahier.')

    await versLImport(user)
    expect(screen.getByRole('heading', { name: 'Importer le cahier (CSV)' })).toBeInTheDocument()
    expect(screen.queryByRole('textbox', { name: /Solde de départ de/ })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Changer de méthode' }))
    expect(screen.getByRole('button', { name: 'Saisir les soldes' })).toBeInTheDocument()
  })

  it('modèle du cahier : en-tête attendu et numéros fictifs', async () => {
    const blobs: Blob[] = []
    URL.createObjectURL = vi.fn((b: Blob) => { blobs.push(b); return 'blob:modele' })
    URL.revokeObjectURL = vi.fn()
    const clic = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      expect(this.download).toBe('modele-cahier.csv')
    })
    const { user } = afficher()
    await versLImport(user)

    await user.click(screen.getByRole('button', { name: 'Télécharger le modèle' }))
    expect(clic).toHaveBeenCalledTimes(1)
    const texte = await new Promise<string>((fin) => {
      const lecteur = new FileReader()
      lecteur.onload = () => fin(String(lecteur.result))
      lecteur.readAsText(blobs[0])
    })
    expect(texte.replace(/^\uFEFF/, '').split(/\r?\n/)[0]).toBe('telephone;date;montant;note')
    expect(texte).toMatch(/22177000010\d;/)
  })
})

describe('FR46 RepriseCahierPage — vérification puis import', () => {
  it('fichier vérifié d’abord (simulation), puis « Importer » : cahier importé, soldes par membre', async () => {
    const { user, imports } = afficher()
    await versLImport(user)
    await choisirFichier(user)

    const rapport = await screen.findByRole('region', { name: 'Vérification du fichier' })
    expect(imports).toEqual([{ simulation: true, fichier: true }])
    expect(rapport).toHaveTextContent('3 versements prêts à importer')
    expect(rapport).toHaveTextContent('Total : 4.500F · 2 membres')
    expect(rapport).toHaveTextContent('le début du cahier sera le')

    await user.click(screen.getByRole('button', { name: 'Importer 3 versements' }))
    await waitFor(() => expect(imports).toHaveLength(2))
    expect(imports[1]).toEqual({ simulation: false, fichier: true })
    expect(await screen.findByText('Cahier importé : 3 versements', { selector: '[data-sonner-toast] *' })).toBeInTheDocument()

    const soldes = await screen.findByRole('region', { name: 'Soldes de départ' })
    const lignes = within(soldes).getAllByRole('listitem')
    expect(lignes[0]).toHaveTextContent('Awa Test2 versements · du 01/11 au 02/112.000F')
    expect(lignes[1]).toHaveTextContent('Binta Test1 versement · le 01/112.500F')
    expect(soldes).toHaveTextContent('Total : 4.500F · 2 membres')
  })

  it('lignes rejetées à la vérification : liste à corriger, pas de bouton « Importer »', async () => {
    const { user, imports } = afficher({ importer: () => ok(rapportRejete) })
    await versLImport(user)
    await choisirFichier(user)

    const rapport = await screen.findByRole('region', { name: 'Lignes à corriger' })
    expect(rapport).toHaveTextContent('2 lignes à corriger sur 3 : rien ne sera importé.')
    const lignes = within(rapport).getAllByRole('listitem')
    expect(lignes.map((l) => l.textContent)).toEqual([
      'Ligne 3 · 221770000199 : Ce numéro n’est pas membre de l’épargne',
      'Ligne 4 · 221770000101 : Même membre et même jour qu’à la ligne 2',
    ])
    expect(screen.queryByRole('button', { name: /^Importer \d/ })).not.toBeInTheDocument()
    expect(imports).toHaveLength(1)
  })

  it('REPRISE_IMPORT_REJETE à l’import : le rapport renvoyé est affiché', async () => {
    const { user } = afficher({
      importer: (simulation) => (simulation ? ok(rapportOk(true)) : erreur(400, 'REPRISE_IMPORT_REJETE', '2 ligne(s) rejetée(s)', { ...rapportRejete, simulation: false })),
    })
    await versLImport(user)
    await choisirFichier(user)
    await user.click(await screen.findByRole('button', { name: 'Importer 3 versements' }))

    expect(await screen.findByRole('region', { name: 'Lignes à corriger' })).toHaveTextContent('2 lignes à corriger sur 3')
    expect(screen.queryByRole('button', { name: /^Importer \d/ })).not.toBeInTheDocument()
  })

  it('fichier trop gros ou illisible : message clair', async () => {
    const { user } = afficher({ importer: () => erreur(413, 'FICHIER_TROP_VOLUMINEUX', 'Too large') })
    await versLImport(user)
    await choisirFichier(user)
    expect(await screen.findByRole('alert')).toHaveTextContent('Fichier trop gros : 1 Mo et 10 000 lignes au plus.')
  })

  it('soldes déjà saisis (409 REPRISE_DEJA_SAISIE, mode SOLDES) : message et relecture', async () => {
    const { user, lectures } = afficher({ importer: () => erreur(409, 'REPRISE_DEJA_SAISIE', 'Déjà saisi', { mode: 'SOLDES' }) })
    await versLImport(user)
    const avant = lectures.length
    await choisirFichier(user)
    expect(await screen.findByText('Des soldes de départ sont déjà saisis : videz-les et enregistrez avant d’importer le cahier.')).toBeInTheDocument()
    await waitFor(() => expect(lectures.length).toBeGreaterThan(avant))
  })

  it('cahier importé ailleurs pendant la saisie des soldes (409, mode IMPORT) : message et relecture', async () => {
    const { user, lectures } = afficher({ put: () => erreur(409, 'REPRISE_DEJA_SAISIE', 'Déjà importé', { mode: 'IMPORT' }) })
    await user.click(await screen.findByRole('button', { name: 'Saisir les soldes' }))
    await user.type(screen.getByRole('textbox', { name: 'Solde de départ de Awa Test' }), '1000')
    const date = screen.getByLabelText('Début du cahier')
    await user.type(date, '2026-11-01')
    const avant = lectures.length
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }))
    expect(await screen.findByText('Un cahier est déjà importé : annulez cet import avant de saisir les soldes ou d’importer un autre fichier.')).toBeInTheDocument()
    await waitFor(() => expect(lectures.length).toBeGreaterThan(avant))
  })
})

describe('FR46 RepriseCahierPage — cahier importé', () => {
  it('« Annuler l’import » : confirmation, DELETE, retour au choix de la méthode', async () => {
    const { user, annulations } = afficher({ reprise: repriseImportee })
    expect(await screen.findByText('Cahier importé : 3 versements')).toBeInTheDocument()
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Annuler l’import' }))
    const dialogue = within(await screen.findByRole('dialog', { name: 'Annuler l’import ?' }))
    expect(annulations).toHaveLength(0)
    await user.click(dialogue.getByRole('button', { name: 'Retirer' }))

    await waitFor(() => expect(annulations).toHaveLength(1))
    expect(await screen.findByRole('button', { name: 'Importer le cahier (CSV)' })).toBeInTheDocument()
  })

  it('« Garder » : rien n’est retiré', async () => {
    const { user, annulations } = afficher({ reprise: repriseImportee })
    await user.click(await screen.findByRole('button', { name: 'Annuler l’import' }))
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Garder' }))
    expect(annulations).toHaveLength(0)
  })

  it('« Figer la reprise » : confirmation, puis lecture seule avec les versements', async () => {
    const { user, gels } = afficher({ reprise: repriseImportee })
    await user.click(await screen.findByRole('button', { name: 'Figer la reprise' }))
    await user.click(within(await screen.findByRole('dialog', { name: 'Figer la reprise ?' })).getByRole('button', { name: 'Figer' }))

    await waitFor(() => expect(gels).toHaveLength(1))
    expect(await screen.findByText(/Reprise figée le/)).toBeInTheDocument()
    expect(screen.getByText('Cahier importé : 3 versements')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Annuler l’import' })).not.toBeInTheDocument()
    expect(screen.getByText('2 versements · du 01/11 au 02/11')).toBeInTheDocument()
  })
})
