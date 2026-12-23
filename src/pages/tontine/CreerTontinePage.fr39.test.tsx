/**
 * FR39 — Assistant « Créer une tontine » : moyens de paiement des cotisations et de réception (B57, B58).
 * Deux écrans après la commission : « Comment les membres paient ? » (cartes à cocher, numéros du gestionnaire)
 * et « Comment reçoivent-ils l'argent ? ». Exemples chiffrés par GET /v1/public/frais-paiement/simulation
 * (aucun taux côté front). Choix par défaut (trois moyens, numéros du compte) : rien n'est envoyé, le corps
 * reste celui d'avant FR39 (CreerTontinePage.fr38-corps.test.tsx).
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { screen, within, waitFor, fireEvent } from '@testing-library/react'
import { Routes, Route } from 'react-router-dom'
import { http } from 'msw'
import { API, ok } from '@/test/msw/api'
import { server } from '@/test/msw/server'
import { renderWithProviders } from '@/test/render'
import { creerJwt } from '@/test/auth'
import { uneTontine } from '@/test/factories/tontine'
import { choisir, choisirObjectif, continuer, principal, titreEcran } from '@/test/pilotes/creation'
import { UserRole } from '@/types/common'
import { CreerTontinePage } from './CreerTontinePage'

function afficher() {
  const envois: Record<string, unknown>[] = []
  const simulations: string[] = []
  server.use(
    http.get(`${API}/v1/code-list/type/ORDRE_BENEFICIAIRE`, () => ok(['ROTATION', 'ALEATOIRE', 'MANUEL', 'HYBRIDE']
      .map((value, i) => ({ id: `o${i}`, type: 'ORDRE_BENEFICIAIRE', value, description: value, systemAssign: true })))),
    http.get(`${API}/v1/tontines/simulation`, () => ok({
      premiereEcheance: '2026-12-20T23:59:00Z', derniereEcheance: '2027-09-20T23:59:00Z', nombreTours: 10, cotisationsParTour: 1,
      echeances: Array.from({ length: 7 }, (_, i) => ({ numero: i + 1 })), tours: [],
    })),
    http.post(`${API}/v1/tontines`, async ({ request }) => { envois.push((await request.json()) as Record<string, unknown>); return ok(uneTontine({ id: 't-new' })) }),
    http.post(`${API}/v1/auth/refresh`, () => ok({ access_token: creerJwt([UserRole.ADMIN, UserRole.MEMBER]), refresh_token: 'r2' })),
  )
  server.events.on('request:start', ({ request }) => {
    if (request.url.includes('/frais-paiement/simulation')) simulations.push(new URL(request.url).searchParams.get('montant') ?? '')
  })
  const rendu = renderWithProviders(
    <Routes><Route path="/creer" element={<CreerTontinePage />} /></Routes>,
    { route: '/creer', auth: 'membre' },
  )
  return { ...rendu, envois, simulations }
}

type User = ReturnType<typeof afficher>['user']
const etape = () => screen.getByLabelText(/^Étape \d+ sur \d+$/).getAttribute('aria-label')
const groupe = (nom: string) => within(screen.getByRole('group', { name: nom }))
const COTISATIONS = 'Moyens acceptés pour les cotisations'
const RECEPTION = 'Moyens proposés pour recevoir l’argent'

/** Rotative « Tontine classique » (5.000F, 10 membres, jackpot 50.000F) jusqu'à l'écran des moyens de paiement */
async function jusquAuPaiement(user: User) {
  await choisirObjectif(user, 'Tontine classique')
  await continuer(user) // montant
  await continuer(user) // membres et calendrier
  await continuer(user) // jackpot
  await continuer(user) // commission
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-11-20T10:00:00Z'))
  Object.defineProperty(navigator, 'onLine', { configurable: true, value: true })
})
afterEach(() => {
  vi.useRealTimers()
  server.events.removeAllListeners()
})

describe('FR39 — « Comment les membres paient ? »', () => {
  it('vient après la commission : trois cartes cochées par défaut, rotative en 10 écrans (FR07 : écran de la caisse)', async () => {
    const { user } = afficher()
    await jusquAuPaiement(user)

    expect(titreEcran()).toBe('Comment les membres paient ?')
    expect(etape()).toBe('Étape 7 sur 10')
    const cartes = groupe(COTISATIONS)
    for (const nom of ['Espèces', 'Wave', 'Orange Money']) expect(cartes.getByRole('checkbox', { name: nom })).toBeChecked()
  })

  it('montre un exemple chiffré par le backend sous chaque carte', async () => {
    const { user, simulations } = afficher()
    await jusquAuPaiement(user)

    const cartes = groupe(COTISATIONS)
    expect(cartes.getByRole('checkbox', { name: 'Wave' })).toHaveTextContent('Les frais d’envoi sont à la charge du membre')
    await waitFor(() => expect(cartes.getByRole('checkbox', { name: 'Orange Money' }))
      .toHaveTextContent('Le membre envoie 5.040F pour une cotisation de 5.000F'))
    expect(simulations).toContain('5000')
  })

  it('demande au moins un moyen', async () => {
    const { user } = afficher()
    await jusquAuPaiement(user)

    const cartes = groupe(COTISATIONS)
    for (const nom of ['Espèces', 'Wave', 'Orange Money']) await user.click(cartes.getByRole('checkbox', { name: nom }))
    await continuer(user)

    expect((await screen.findAllByRole('alert'))[0]).toHaveTextContent('Choisissez au moins un moyen.')
    expect(titreEcran()).toBe('Comment les membres paient ?')
  })

  it('numéros : téléphone du compte par défaut, demandés seulement pour un moyen coché', async () => {
    const { user } = afficher()
    await jusquAuPaiement(user)

    expect(screen.getByRole('button', { name: 'Numéro Wave : 70 000 00 01' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Numéro Orange Money : 70 000 00 01' })).toBeInTheDocument()

    await user.click(groupe(COTISATIONS).getByRole('checkbox', { name: 'Wave' }))
    expect(screen.queryByRole('button', { name: /^Numéro Wave/ })).not.toBeInTheDocument()
  })

  it('un numéro modifié doit avoir 8 à 15 chiffres', async () => {
    const { user } = afficher()
    await jusquAuPaiement(user)

    await user.click(screen.getByRole('button', { name: /^Numéro Wave/ }))
    const dialogue = within(await screen.findByRole('dialog', { name: 'Numéro Wave' }))
    await user.clear(dialogue.getByRole('textbox', { name: 'Numéro Wave' }))
    await user.type(dialogue.getByRole('textbox', { name: 'Numéro Wave' }), '1234')
    await user.click(dialogue.getByRole('button', { name: 'Valider' }))
    expect(dialogue.getByRole('alert')).toHaveTextContent('Le numéro doit avoir 8 à 15 chiffres.')

    await user.clear(dialogue.getByRole('textbox', { name: 'Numéro Wave' }))
    await user.type(dialogue.getByRole('textbox', { name: 'Numéro Wave' }), '78 000 00 03')
    await user.click(dialogue.getByRole('button', { name: 'Valider' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Numéro Wave : 78 000 00 03' })).toBeInTheDocument()
  })
})

describe('FR39 — « Comment reçoivent-ils l’argent ? »', () => {
  it('trois cartes cochées, exemples calculés sur le jackpot (50.000F)', async () => {
    const { user } = afficher()
    await jusquAuPaiement(user)
    await continuer(user)

    expect(titreEcran()).toBe('Comment reçoivent-ils l’argent ?')
    expect(etape()).toBe('Étape 8 sur 10')
    const cartes = groupe(RECEPTION)
    for (const nom of ['Espèces', 'Wave', 'Orange Money']) expect(cartes.getByRole('checkbox', { name: nom })).toBeChecked()
    await waitFor(() => expect(cartes.getByRole('checkbox', { name: 'Wave' })).toHaveTextContent('500F retenus : 49.500F versés sur 50.000F'))
    expect(cartes.getByRole('checkbox', { name: 'Orange Money' })).toHaveTextContent('50.000F versés ; retrait de 400F à la charge du membre')
    expect(cartes.getByRole('checkbox', { name: 'Espèces' })).toHaveTextContent('50.000F remis en main propre')
  })

  it('demande au moins un moyen', async () => {
    const { user } = afficher()
    await jusquAuPaiement(user)
    await continuer(user)

    for (const nom of ['Espèces', 'Wave', 'Orange Money']) await user.click(groupe(RECEPTION).getByRole('checkbox', { name: nom }))
    await continuer(user)

    expect((await screen.findAllByRole('alert'))[0]).toHaveTextContent('Choisissez au moins un moyen.')
  })
})

describe('FR39 — récapitulatif et corps envoyé', () => {
  it('une tuile par moyen choisi, pour payer et pour recevoir', async () => {
    const { user } = afficher()
    await jusquAuPaiement(user)
    await user.click(groupe(COTISATIONS).getByRole('checkbox', { name: 'Orange Money' }))
    await continuer(user)
    await user.click(groupe(RECEPTION).getByRole('checkbox', { name: 'Espèces' }))
    await continuer(user)
    await continuer(user) // FR07 : qui voit la caisse

    expect(titreEcran()).toBe('Récapitulatif')
    const moyens = within(screen.getByRole('region', { name: 'Moyens de paiement' }))
    expect(within(moyens.getByRole('list', { name: 'Pour cotiser' })).getAllByRole('listitem').map((l) => l.textContent)).toEqual(['Espèces', 'Wave'])
    expect(within(moyens.getByRole('list', { name: 'Pour recevoir' })).getAllByRole('listitem').map((l) => l.textContent)).toEqual(['Wave', 'Orange Money'])
  })

  it('choix par défaut : aucun champ de moyen envoyé', async () => {
    const { user, envois } = afficher()
    await jusquAuPaiement(user)
    await continuer(user)
    await continuer(user)
    await continuer(user) // FR07 : qui voit la caisse
    await user.click(principal('Créer la tontine'))

    await waitFor(() => expect(envois).toHaveLength(1))
    for (const champ of ['moyensPaiement', 'moyensRemise', 'numeroWave', 'numeroOrangeMoney']) expect(envois[0]).not.toHaveProperty(champ)
  })

  it('choix modifiés : moyens et numéro envoyés', async () => {
    const { user, envois } = afficher()
    await jusquAuPaiement(user)
    await user.click(groupe(COTISATIONS).getByRole('checkbox', { name: 'Espèces' }))
    await user.click(screen.getByRole('button', { name: /^Numéro Orange Money/ }))
    const dialogue = within(await screen.findByRole('dialog', { name: 'Numéro Orange Money' }))
    await user.clear(dialogue.getByRole('textbox', { name: 'Numéro Orange Money' }))
    await user.type(dialogue.getByRole('textbox', { name: 'Numéro Orange Money' }), '78 000 00 03')
    await user.click(dialogue.getByRole('button', { name: 'Valider' }))
    await continuer(user)
    await user.click(groupe(RECEPTION).getByRole('checkbox', { name: 'Orange Money' }))
    await continuer(user)
    await continuer(user) // FR07 : qui voit la caisse
    await user.click(principal('Créer la tontine'))

    await waitFor(() => expect(envois).toHaveLength(1))
    expect(envois[0]).toMatchObject({ moyensPaiement: ['WAVE', 'ORANGE_MONEY'], moyensRemise: ['CASH', 'WAVE'], numeroOrangeMoney: '780000003' })
    expect(envois[0]).not.toHaveProperty('numeroWave')
  })
})

describe('FR39 — épargne', () => {
  it('9 écrans (FR07 : écran de la caisse) ; la réception s’applique aussi aux retraits et à la répartition finale', async () => {
    const { user } = afficher()
    await choisirObjectif(user, 'Tabaski')
    await continuer(user) // montant
    fireEvent.change(screen.getByLabelText('Événement'), { target: { value: '2027-06-01' } })
    await continuer(user) // jusqu'à quand
    await continuer(user) // commission

    expect(titreEcran()).toBe('Comment les membres paient ?')
    expect(etape()).toBe('Étape 6 sur 9')
    await continuer(user)
    expect(titreEcran()).toBe('Comment reçoivent-ils l’argent ?')
    expect(screen.getByText('Pour les retraits et la répartition finale.')).toBeInTheDocument()
  })

  it('montant libre : l’exemple porte sur 5.000F', async () => {
    const { user, simulations } = afficher()
    await choisirObjectif(user, 'Tabaski')
    await choisir(user, 'Montant', 'Montant libre')
    await continuer(user)
    fireEvent.change(screen.getByLabelText('Événement'), { target: { value: '2027-06-01' } })
    await continuer(user)
    await continuer(user)

    await waitFor(() => expect(groupe(COTISATIONS).getByRole('checkbox', { name: 'Orange Money' }))
      .toHaveTextContent('Le membre envoie 5.040F pour une cotisation de 5.000F'))
    expect(simulations).toContain('5000')
  })
})
