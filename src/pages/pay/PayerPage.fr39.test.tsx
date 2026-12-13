/**
 * FR39 — Payer sa cotisation selon les moyens acceptés par le gestionnaire (B57, B58).
 * Seuls les moyens acceptés sont proposés (les autres grisés « Non accepté », PI-SPI « Bientôt »).
 * Wave / Orange Money : numéro du gestionnaire avec « Copier », somme exacte à envoyer (montantAEnvoyer de
 * /me/summary, ou simulation du backend pour un montant libre) ; seule la cotisation est enregistrée.
 * Une tontine sans moyens (avant B57) garde l'écran d'avant : espèces seules (PayerPage.test.tsx).
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { screen, waitFor } from '@testing-library/react'
import { Routes, Route } from 'react-router-dom'
import { http } from 'msw'
import { API, ok, erreur } from '@/test/msw/api'
import { server } from '@/test/msw/server'
import { renderWithProviders } from '@/test/render'
import { uneCotisation } from '@/test/factories/cotisation'
import { CotisationStatut } from '@/types/common'
import { LAST_METHOD_KEY } from '@/lib/paymentMethods'
import { PayerPage } from './PayerPage'

type Brut = Record<string, unknown>

function uneLigne(surcharge: Brut = {}, due: Brut = {}): Brut {
  return {
    tontineId: 't1', nom: 'Famille', tontineType: 'ROTATIVE', statut: 'ACTIVE',
    cotisationsParTour: 1, echeancesARegulariser: [],
    monMembreId: 'm-t1', monStatutMembre: 'ACTIF', ordreJackpot: 3, aRecuJackpot: false,
    totalCotiseValide: 25000, totalEnAttente: 0, toursPayes: 5, toursTotal: 12,
    cycleEnCours: { cycleId: 'c-t1', numeroCycle: 6, dateDebut: '2026-11-01', dateFin: '2026-11-30' },
    cotisationDue: {
      montant: 5000, montantLibre: false, montantMinimum: null, dateLimite: '2026-11-30',
      statut: 'A_PAYER', cotisationId: null, echeancesEnRetard: 0, ...due,
    },
    gestionnaire: { firstName: 'Moussa', lastName: 'Diop', phone: '+221770000009' },
    moyensPaiement: ['CASH', 'WAVE', 'ORANGE_MONEY'],
    moyensRemise: ['CASH', 'WAVE', 'ORANGE_MONEY'],
    numeroWave: '221770000001',
    numeroOrangeMoney: '221780000002',
    montantAEnvoyer: { CASH: 5000, WAVE: 5000, ORANGE_MONEY: 5040 },
    ...surcharge,
  }
}

function afficher(ligne: Brut) {
  const envois: Brut[] = []
  server.use(
    http.get(`${API}/v1/me/summary`, () => ok({ totalCotiseValide: 0, totalEnAttente: 0, tontines: [ligne] })),
    http.post(`${API}/v1/tontines/:tontineId/cotisations`, async ({ request }) => {
      envois.push((await request.json()) as Brut)
      return ok(uneCotisation({ id: 'cot-new', statut: CotisationStatut.EN_ATTENTE }))
    }),
  )
  const rendu = renderWithProviders(
    <Routes>
      <Route path="/payer/:tontineId" element={<PayerPage />} />
      <Route path="/recu/:tontineId/:cotisationId" element={<p>Écran du reçu</p>} />
    </Routes>,
    { route: '/payer/t1', auth: 'membre' },
  )
  return { ...rendu, envois }
}

const moyen = (nom: RegExp) => screen.getByRole('radio', { name: nom })
const consigne = () => screen.getByRole('region', { name: 'Envoyer au gestionnaire' })

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-11-20T10:00:00Z'))
  Object.defineProperty(navigator, 'onLine', { configurable: true, value: true })
  localStorage.removeItem(LAST_METHOD_KEY)
})
afterEach(() => { vi.useRealTimers() })

describe('FR39 PayerPage — moyens acceptés', () => {
  it('ne propose que les moyens acceptés ; les autres sont grisés « Non accepté »', async () => {
    afficher(uneLigne({ moyensPaiement: ['CASH', 'WAVE'], montantAEnvoyer: { CASH: 5000, WAVE: 5000 } }))

    expect(await screen.findByRole('radio', { name: /Espèces/ })).toBeEnabled()
    expect(moyen(/Wave/)).toBeEnabled()
    expect(moyen(/Orange Money/)).toBeDisabled()
    expect(moyen(/Orange Money/)).toHaveTextContent('Non accepté')
    expect(moyen(/PI-SPI/)).toHaveTextContent('Bientôt')
  })

  it('espèces non acceptées : Wave présélectionné (premier moyen accepté)', async () => {
    afficher(uneLigne({ moyensPaiement: ['WAVE'], montantAEnvoyer: { WAVE: 5000 } }))

    expect(await screen.findByRole('radio', { name: /Wave/ })).toHaveAttribute('aria-checked', 'true')
    expect(moyen(/Espèces/)).toBeDisabled()
  })

  it('le dernier moyen utilisé est repris s’il est accepté', async () => {
    localStorage.setItem(LAST_METHOD_KEY, 'ORANGE_MONEY')
    afficher(uneLigne())

    expect(await screen.findByRole('radio', { name: /Orange Money/ })).toHaveAttribute('aria-checked', 'true')
  })
})

describe('FR39 PayerPage — consignes Wave et Orange Money', () => {
  it('Wave : numéro du gestionnaire, somme exacte, frais à la charge du membre', async () => {
    const { user } = afficher(uneLigne())
    await user.click(await screen.findByRole('radio', { name: /Wave/ }))

    expect(consigne()).toHaveTextContent('Envoyez 5.000F par Wave au')
    expect(consigne()).toHaveTextContent('77 000 00 01')
    expect(consigne()).toHaveTextContent('Les frais Wave sont à votre charge.')
    expect(consigne()).toHaveTextContent('Seule la cotisation de 5.000F est enregistrée.')
    expect(screen.getByRole('button', { name: 'Copier le numéro' })).toBeInTheDocument()
  })

  it('Orange Money : 5.040F à envoyer pour une cotisation de 5.000F', async () => {
    const { user, envois } = afficher(uneLigne())
    await user.click(await screen.findByRole('radio', { name: /Orange Money/ }))

    expect(consigne()).toHaveTextContent('Envoyez 5.040F par Orange Money au')
    expect(consigne()).toHaveTextContent('78 000 00 02')
    expect(consigne()).toHaveTextContent('5.000F de cotisation et 40F pour les frais de retrait du gestionnaire.')
    expect(consigne()).toHaveTextContent('Seule la cotisation de 5.000F est enregistrée.')

    await user.click(screen.getByRole('button', { name: /Confirmer mon paiement de 5\.000F/ }))
    await waitFor(() => expect(envois).toHaveLength(1))
    expect(envois[0]).toMatchObject({ montant: 5000, methodePaiement: 'ORANGE_MONEY' })
  })

  it('espèces : pas de numéro à copier', async () => {
    afficher(uneLigne())

    expect(await screen.findByRole('radio', { name: /Espèces/ })).toHaveAttribute('aria-checked', 'true')
    expect(screen.queryByRole('region', { name: 'Envoyer au gestionnaire' })).not.toBeInTheDocument()
  })

  it('montant libre : somme à envoyer calculée par le backend', async () => {
    const { user } = afficher(uneLigne({ tontineType: 'EVENEMENTIELLE', montantAEnvoyer: null }, { montant: null, montantLibre: true }))
    await user.click(await screen.findByRole('radio', { name: /Orange Money/ }))
    for (const t of ['2', '000']) await user.click(screen.getByRole('button', { name: t }))

    await waitFor(() => expect(consigne()).toHaveTextContent('Envoyez 2.016F par Orange Money au'))
  })
})

describe('FR39 PayerPage — refus METHODE_NON_ACCEPTEE', () => {
  it('message avec les moyens acceptés', async () => {
    const { user } = afficher(uneLigne())
    server.use(http.post(`${API}/v1/tontines/:tontineId/cotisations`, () =>
      erreur(400, 'METHODE_NON_ACCEPTEE', 'Moyen non accepté', { moyensAcceptes: ['CASH'] })))
    await user.click(await screen.findByRole('radio', { name: /Wave/ }))
    await user.click(screen.getByRole('button', { name: /Confirmer mon paiement/ }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Ce moyen n’est pas accepté dans cette tontine. Moyens acceptés : Espèces.')
  })
})
