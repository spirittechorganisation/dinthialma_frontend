/**
 * FR36 — Règle de retrait dans les Réglages (B56) : modifiable en BROUILLON seulement ; une fois l'épargne
 * démarrée, affichée en lecture seule « Fixée au démarrage, convenue avec les membres », sans aucun PATCH.
 * REGLE_RETRAIT_NON_MODIFIABLE : texte de la table des codes, la règle affichée revient à sa valeur.
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import { Routes, Route } from 'react-router-dom'
import { Toaster, toast } from 'sonner'
import { http } from 'msw'
import { API, ok, page, erreur } from '@/test/msw/api'
import { server } from '@/test/msw/server'
import { renderWithProviders } from '@/test/render'
import { uneTontine } from '@/test/factories/tontine'
import { TontineStatut } from '@/types/common'
import { TontineType } from '@/types/tontine'
import { ReglagesTontinePage } from './ReglagesTontinePage'

function afficher(statut: TontineStatut, regleRetrait: 'LIBRE' | 'INTERDIT', patch?: () => Response) {
  const envois: unknown[] = []
  server.use(
    http.get(`${API}/v1/tontines/t1`, () => ok(uneTontine({ id: 't1', nom: 'Tabaski', tontineType: TontineType.EVENEMENTIELLE, statut, monRole: 'GESTIONNAIRE', regleRetrait }))),
    http.get(`${API}/v1/tontines/t1/commissions`, () => page([])),
    http.patch(`${API}/v1/tontines/t1/reglages`, async ({ request }) => {
      envois.push(await request.json())
      return patch ? patch() : ok(uneTontine({ id: 't1', tontineType: TontineType.EVENEMENTIELLE, statut, regleRetrait }))
    }),
  )
  const r = renderWithProviders(
    <>
      <Routes><Route path="/tontine/:id/reglages" element={<ReglagesTontinePage />} /></Routes>
      <Toaster />
    </>,
    { route: '/tontine/t1/reglages', auth: 'gestionnaire' },
  )
  return { ...r, envois }
}

const bloc = async () => (await screen.findByRole('heading', { name: 'Retraits avant la fin' })).closest('section')!

beforeEach(() => {
  Object.defineProperty(navigator, 'onLine', { configurable: true, value: true })
})

afterEach(() => { toast.dismiss() })

describe('FR36 ReglagesTontinePage — règle de retrait', () => {
  it.each([TontineStatut.ACTIVE, TontineStatut.SUSPENDUE])('épargne %s : lecture seule, aucun interrupteur ni PATCH', async (statut) => {
    const { envois } = afficher(statut, 'LIBRE')

    const section = await bloc()
    expect(section).toHaveTextContent('Autorisés')
    expect(section).toHaveTextContent('Fixée au démarrage, convenue avec les membres')
    expect(within(section).queryByRole('switch')).not.toBeInTheDocument()
    expect(within(section).queryByRole('button')).not.toBeInTheDocument()
    expect(envois).toHaveLength(0)
  })

  it('règle INTERDIT en cours : « Non autorisés »', async () => {
    afficher(TontineStatut.ACTIVE, 'INTERDIT')

    const section = await bloc()
    expect(section).toHaveTextContent('Non autorisés')
    expect(section).toHaveTextContent('chacun récupère tout ce qu’il a cotisé à la répartition finale')
  })

  it('brouillon : interrupteur modifiable', async () => {
    afficher(TontineStatut.BROUILLON, 'LIBRE')

    expect(await screen.findByRole('switch', { name: 'Retraits avant la fin autorisés' })).toHaveAttribute('aria-checked', 'true')
    expect(screen.getByText('Convenue avec les membres : elle ne pourra plus changer une fois l’épargne démarrée.')).toBeInTheDocument()
  })

  it('REGLE_RETRAIT_NON_MODIFIABLE (démarrée entre-temps) : texte de la table, interrupteur inchangé', async () => {
    const { user } = afficher(TontineStatut.BROUILLON, 'LIBRE', () => erreur(400, 'REGLE_RETRAIT_NON_MODIFIABLE', 'message serveur'))

    const interrupteur = await screen.findByRole('switch', { name: 'Retraits avant la fin autorisés' })
    await user.click(interrupteur)

    expect(await screen.findByText('La règle de retrait est fixée au démarrage de l’épargne : elle ne peut plus changer.')).toBeInTheDocument()
    expect(screen.queryByText('message serveur')).not.toBeInTheDocument()
    await waitFor(() => expect(interrupteur).toHaveAttribute('aria-checked', 'true'))
  })
})
