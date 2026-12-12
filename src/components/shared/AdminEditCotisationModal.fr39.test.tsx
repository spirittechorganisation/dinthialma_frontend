/**
 * FR39 — Correction d'une cotisation par le gestionnaire : seuls les moyens acceptés par la tontine sont
 * proposés (plus le moyen déjà enregistré) ; un refus METHODE_NON_ACCEPTEE cite les moyens acceptés.
 * Les champs du formulaire n'ont pas de libellé associé (composants Input / Select) : on les trouve par leur rôle.
 */
import { describe, it, expect, afterEach } from 'vitest'
import { screen, within } from '@testing-library/react'
import { Toaster, toast } from 'sonner'
import { http } from 'msw'
import { API, ok, erreur } from '@/test/msw/api'
import { server } from '@/test/msw/server'
import { renderWithProviders } from '@/test/render'
import { uneTontine } from '@/test/factories/tontine'
import { AdminEditCotisationModal } from './AdminEditCotisationModal'

function afficher(methodeInitiale = 'CASH') {
  server.use(
    http.get(`${API}/v1/tontines/t1`, () => ok(uneTontine({ id: 't1', monRole: 'GESTIONNAIRE', moyensPaiement: ['CASH', 'WAVE'] }))),
    http.patch(`${API}/v1/tontines/t1/cotisations/cot1`, () => erreur(400, 'METHODE_NON_ACCEPTEE', 'Refus', { moyensAcceptes: ['CASH', 'WAVE'] })),
  )
  return renderWithProviders(
    <>
      <AdminEditCotisationModal isOpen onClose={() => {}} tontineId="t1" cotisationId="cot1" membreNom="Awa"
        initialValues={{ montant: 5000, methodePaiement: methodeInitiale }} />
      <Toaster />
    </>,
    { auth: 'gestionnaire' },
  )
}

const options = () => within(screen.getByRole('combobox')).getAllByRole('option').map((o) => o.textContent)

afterEach(() => { toast.dismiss() })

describe('FR39 AdminEditCotisationModal — moyens acceptés', () => {
  it('propose les moyens acceptés par la tontine', async () => {
    afficher()
    expect(await screen.findByRole('option', { name: 'Wave' })).toBeInTheDocument()
    expect(options()).toEqual(['Espèces', 'Wave'])
  })

  it('garde le moyen déjà enregistré même s’il n’est plus accepté', async () => {
    afficher('ORANGE_MONEY')
    expect(await screen.findByRole('option', { name: 'Wave' })).toBeInTheDocument()
    expect(options()).toEqual(['Espèces', 'Wave', 'Orange Money'])
  })

  it('refus METHODE_NON_ACCEPTEE : message avec les moyens acceptés', async () => {
    const { user } = afficher('ORANGE_MONEY')
    await screen.findByRole('option', { name: 'Wave' })
    await user.clear(screen.getByRole('spinbutton'))
    await user.type(screen.getByRole('spinbutton'), '6000')
    await user.click(screen.getByRole('button', { name: 'Enregistrer les modifications' }))

    expect(await screen.findByText('Ce moyen n’est pas accepté dans cette tontine. Moyens acceptés : Espèces et Wave.')).toBeInTheDocument()
  })
})
