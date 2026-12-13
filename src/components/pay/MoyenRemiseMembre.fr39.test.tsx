/**
 * FR39 — Moyen de réception préféré d'un membre (B57) : affichage, choix parmi les moyens proposés,
 * PATCH …/membres/{membreId}/moyen-remise, refus MOYEN_REMISE_NON_ACCEPTE.
 */
import { describe, it, expect, afterEach } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import { Toaster, toast } from 'sonner'
import { http } from 'msw'
import { API, ok, erreur } from '@/test/msw/api'
import { server } from '@/test/msw/server'
import { renderWithProviders } from '@/test/render'
import { unMembre } from '@/test/factories/membre'
import { MoyenRemiseMembre } from './MoyenRemiseMembre'
import type { MoyenPaiement } from '@/types/paiement'

function afficher(props: { prefere?: MoyenPaiement | null; proposes?: MoyenPaiement[]; pourAutre?: boolean } = {}, reponse?: () => Response) {
  const envois: unknown[] = []
  server.use(http.patch(`${API}/v1/tontines/t1/membres/m1/moyen-remise`, async ({ request }) => {
    envois.push(await request.json())
    return reponse ? reponse() : ok(unMembre({ id: 'm1', moyenRemisePrefere: 'WAVE' }))
  }))
  const rendu = renderWithProviders(
    <>
      <MoyenRemiseMembre tontineId="t1" membreId="m1" proposes={props.proposes ?? ['CASH', 'WAVE', 'ORANGE_MONEY']}
        prefere={props.prefere ?? null} pourAutre={props.pourAutre} />
      <Toaster />
    </>,
  )
  return { ...rendu, envois }
}

const tuile = () => screen.getByRole('region', { name: 'Moyen de réception' })

afterEach(() => { toast.dismiss() })

describe('FR39 MoyenRemiseMembre', () => {
  it('sans choix : espèces si proposées', () => {
    afficher()
    expect(tuile()).toHaveTextContent('Je reçois mon argent par Espèces')
  })

  it('sans choix ni espèces : le premier moyen proposé', () => {
    afficher({ proposes: ['ORANGE_MONEY', 'WAVE'] })
    expect(tuile()).toHaveTextContent('Je reçois mon argent par Orange Money')
  })

  it('le membre choisit Wave : PATCH envoyé, confirmation', async () => {
    const { user, envois } = afficher()
    await user.click(screen.getByRole('button', { name: 'Changer' }))
    const choix = within(await screen.findByRole('radiogroup', { name: 'Moyen de réception' }))
    expect(choix.getAllByRole('radio').map((r) => r.getAttribute('aria-label'))).toEqual(['Espèces', 'Wave', 'Orange Money'])
    await user.click(choix.getByRole('radio', { name: 'Wave' }))

    await waitFor(() => expect(envois).toEqual([{ moyen: 'WAVE' }]))
    expect(await screen.findByText('Réception par Wave enregistrée')).toBeInTheDocument()
  })

  it('gestionnaire pour un membre : « Reçoit son argent par »', () => {
    afficher({ prefere: 'WAVE', pourAutre: true })
    expect(tuile()).toHaveTextContent('Reçoit son argent par Wave')
  })

  it('un seul moyen proposé : rien à changer', () => {
    afficher({ proposes: ['CASH'] })
    expect(screen.queryByRole('button', { name: 'Changer' })).not.toBeInTheDocument()
  })

  it('refus MOYEN_REMISE_NON_ACCEPTE : moyens proposés cités', async () => {
    const { user } = afficher({}, () => erreur(400, 'MOYEN_REMISE_NON_ACCEPTE', 'Refus', { moyensAcceptes: ['CASH'] }))
    await user.click(screen.getByRole('button', { name: 'Changer' }))
    await user.click(within(await screen.findByRole('radiogroup', { name: 'Moyen de réception' })).getByRole('radio', { name: 'Wave' }))

    expect(await screen.findByText('Ce moyen de réception n’est pas proposé dans cette tontine. Moyens proposés : Espèces.')).toBeInTheDocument()
  })
})
