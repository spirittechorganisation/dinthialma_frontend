/**
 * FR33 — Réglages des tours (B33 lot 3) : ouverture des tours (A_LA_DATE / A_LA_REMISE) et remise automatique
 * (rotative), modifiables dans les deux sens tant que la tontine n'est pas terminée (PATCH /reglages).
 */
import { describe, it, expect, beforeEach } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import { Routes, Route } from 'react-router-dom'
import { Toaster } from 'sonner'
import { http } from 'msw'
import { API, ok, page, erreur } from '@/test/msw/api'
import { server } from '@/test/msw/server'
import { renderWithProviders } from '@/test/render'
import { uneTontine } from '@/test/factories/tontine'
import { TontineStatut } from '@/types/common'
import { TontineType, type Tontine } from '@/types/tontine'
import { ReglagesTontinePage } from './ReglagesTontinePage'

const A_LA_DATE = 'Chaque tour s’ouvre à sa date, même si le précédent n’est pas remis'
const A_LA_REMISE = 'Le tour suivant s’ouvre quand le précédent est remis'
const REMISE_AUTO = 'Remettre le jackpot automatiquement à l’échéance, avec l’option de remise par défaut'

function afficher(surcharge: Partial<Tontine> = {}, reponsePatch?: () => Response) {
  const envois: Record<string, unknown>[] = []
  let tontine = uneTontine({ id: 't1', nom: 'Famille', monRole: 'GESTIONNAIRE', ouvertureTours: 'A_LA_REMISE', remiseAutomatique: false, ...surcharge })
  server.use(
    http.get(`${API}/v1/tontines/t1`, () => ok(tontine)),
    http.get(`${API}/v1/tontines/t1/commissions`, () => page([])),
    http.patch(`${API}/v1/tontines/t1/reglages`, async ({ request }) => {
      const corps = (await request.json()) as Record<string, unknown>
      envois.push(corps)
      if (reponsePatch) return reponsePatch()
      tontine = { ...tontine, ...corps }
      return ok(tontine)
    }),
  )
  const rendu = renderWithProviders(
    <>
      <Routes><Route path="/tontine/:id/reglages" element={<ReglagesTontinePage />} /></Routes>
      <Toaster />
    </>,
    { route: '/tontine/t1/reglages', auth: 'gestionnaire' },
  )
  return { ...rendu, envois }
}

beforeEach(() => {
  Object.defineProperty(navigator, 'onLine', { configurable: true, value: true })
})

describe('FR33 ReglagesTontinePage — ouverture des tours', () => {
  it('rotative : affiche le choix actuel et envoie l’autre valeur', async () => {
    const { user, envois } = afficher()

    const groupe = await screen.findByRole('radiogroup', { name: 'Ouverture des tours' })
    expect(within(groupe).getByRole('radio', { name: A_LA_REMISE })).toHaveAttribute('aria-checked', 'true')
    expect(within(groupe).getByRole('radio', { name: A_LA_DATE })).toHaveAttribute('aria-checked', 'false')

    await user.click(within(groupe).getByRole('radio', { name: A_LA_DATE }))

    await waitFor(() => expect(envois).toEqual([{ ouvertureTours: 'A_LA_DATE' }]))
    expect(await screen.findByText('Ouverture des tours enregistrée')).toBeInTheDocument()
    await waitFor(() => expect(within(groupe).getByRole('radio', { name: A_LA_DATE })).toHaveAttribute('aria-checked', 'true'))
  })

  it('modifiable dans les deux sens : A_LA_DATE → A_LA_REMISE', async () => {
    const { user, envois } = afficher({ ouvertureTours: 'A_LA_DATE' })

    await user.click(await screen.findByRole('radio', { name: A_LA_REMISE }))

    await waitFor(() => expect(envois).toEqual([{ ouvertureTours: 'A_LA_REMISE' }]))
  })

  it('rotative : pas de précision sur la répartition finale', async () => {
    afficher({ ouvertureTours: 'A_LA_DATE' })

    await screen.findByRole('radiogroup', { name: 'Ouverture des tours' })
    expect(screen.queryByText(/la répartition finale reste manuelle/)).not.toBeInTheDocument()
  })

  it('épargne en A_LA_DATE : précise que l’app ouvre chaque période et que la répartition reste manuelle', async () => {
    afficher({ tontineType: TontineType.EVENEMENTIELLE, ouvertureTours: 'A_LA_DATE' })

    await screen.findByRole('radiogroup', { name: 'Ouverture des tours' })
    expect(screen.getByText('L’app ouvre chaque jour (ou chaque période) toute seule ; la répartition finale reste manuelle')).toBeInTheDocument()
  })

  it('tontine terminée : rien à régler', async () => {
    afficher({ statut: TontineStatut.TERMINEE })

    await screen.findByText('Commissions')
    expect(screen.queryByRole('radiogroup', { name: 'Ouverture des tours' })).not.toBeInTheDocument()
    expect(screen.queryByRole('switch', { name: REMISE_AUTO })).not.toBeInTheDocument()
  })

  it('membre : pas de réglage', async () => {
    afficher({ monRole: 'MEMBRE' })

    await screen.findByText('Commissions')
    expect(screen.queryByRole('radiogroup', { name: 'Ouverture des tours' })).not.toBeInTheDocument()
  })
})

describe('FR33 ReglagesTontinePage — remise automatique', () => {
  it('rotative : l’interrupteur envoie remiseAutomatique et rappelle l’option par défaut', async () => {
    const { user, envois } = afficher({ modeRemise: 'ATTENDRE' })

    const interrupteur = await screen.findByRole('switch', { name: REMISE_AUTO })
    expect(interrupteur).toHaveAttribute('aria-checked', 'false')
    expect(screen.getByText('Sinon, vous appuyez sur « Remettre » vous-même.')).toBeInTheDocument()

    await user.click(interrupteur)

    await waitFor(() => expect(envois).toEqual([{ remiseAutomatique: true }]))
    expect(await screen.findByText('Remise automatique activée')).toBeInTheDocument()
    await waitFor(() => expect(interrupteur).toHaveAttribute('aria-checked', 'true'))
    expect(screen.getByText('Option utilisée : Attendre que tout soit payé.')).toBeInTheDocument()
  })

  it('désactivation : envoie false', async () => {
    const { user, envois } = afficher({ remiseAutomatique: true })

    await user.click(await screen.findByRole('switch', { name: REMISE_AUTO }))

    await waitFor(() => expect(envois).toEqual([{ remiseAutomatique: false }]))
    expect(await screen.findByText('Remise automatique désactivée')).toBeInTheDocument()
  })

  it('épargne : pas d’interrupteur de remise automatique', async () => {
    afficher({ tontineType: TontineType.EVENEMENTIELLE })

    await screen.findByRole('radiogroup', { name: 'Ouverture des tours' })
    expect(screen.queryByRole('switch', { name: REMISE_AUTO })).not.toBeInTheDocument()
  })

  it('refus REMISE_AUTOMATIQUE_NON_DISPONIBLE : texte de la table des codes, interrupteur inchangé', async () => {
    const { user } = afficher({}, () => erreur(400, 'REMISE_AUTOMATIQUE_NON_DISPONIBLE', 'message serveur'))

    const interrupteur = await screen.findByRole('switch', { name: REMISE_AUTO })
    await user.click(interrupteur)

    expect(await screen.findByText('La remise automatique n’existe que pour une tontine « chacun son tour ».')).toBeInTheDocument()
    expect(screen.queryByText('message serveur')).not.toBeInTheDocument()
    await waitFor(() => expect(interrupteur).toHaveAttribute('aria-checked', 'false'))
  })
})
