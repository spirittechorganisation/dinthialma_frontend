/**
 * FR07 — « Qui voit la caisse ? » dans les Réglages (B29, PATCH /reglages `visibiliteCaisse`) :
 * brouillon : choix libre ; ensuite, caisse réservée au gestionnaire → « Ouvrir la caisse aux membres » après
 * confirmation (choix définitif) ; caisse ouverte : aucun moyen de la refermer.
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
import type { Tontine } from '@/types/tontine'
import { ReglagesTontinePage } from './ReglagesTontinePage'

function afficher(surcharge: Partial<Tontine>, patch?: () => Response) {
  const envois: Record<string, unknown>[] = []
  let tontine = uneTontine({ id: 't1', nom: 'Famille', monRole: 'GESTIONNAIRE', statut: TontineStatut.ACTIVE, ...surcharge })
  server.use(
    http.get(`${API}/v1/tontines/t1`, () => ok(tontine)),
    http.get(`${API}/v1/tontines/t1/commissions`, () => page([])),
    http.patch(`${API}/v1/tontines/t1/reglages`, async ({ request }) => {
      const corps = (await request.json()) as Record<string, unknown>
      envois.push(corps)
      if (patch) return patch()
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

const section = async () => within((await screen.findByRole('heading', { name: 'Caisse' })).closest('section')!)

beforeEach(() => { Object.defineProperty(navigator, 'onLine', { configurable: true, value: true }) })
afterEach(() => { toast.dismiss() })

describe('FR07 ReglagesTontinePage — visibilité de la caisse', () => {
  it('tontine démarrée, caisse réservée : « Ouvrir la caisse aux membres » après confirmation', async () => {
    const { user, envois } = afficher({ visibiliteCaisse: 'GESTIONNAIRE' })
    const s = await section()
    expect(s.getByText(/voyez la caisse de cette tontine/)).toBeInTheDocument()
    expect(s.getByRole('link', { name: /Voir la caisse/ })).toHaveAttribute('href', '/tontine/t1/caisse')

    await user.click(s.getByRole('button', { name: 'Ouvrir la caisse aux membres' }))
    const dialogue = within(await screen.findByRole('dialog', { name: 'Ouvrir la caisse aux membres ?' }))
    expect(dialogue.getByText(/choix définitif/)).toBeInTheDocument()
    expect(envois).toHaveLength(0)
    await user.click(dialogue.getByRole('button', { name: 'Ouvrir' }))

    await waitFor(() => expect(envois).toEqual([{ visibiliteCaisse: 'MEMBRES' }]))
    expect(await screen.findByText('La caisse est ouverte aux membres')).toBeInTheDocument()
    expect((await section()).queryByRole('button', { name: 'Ouvrir la caisse aux membres' })).not.toBeInTheDocument()
  })

  it('« Annuler » : rien n’est envoyé', async () => {
    const { user, envois } = afficher({ visibiliteCaisse: 'GESTIONNAIRE' })
    await user.click((await section()).getByRole('button', { name: 'Ouvrir la caisse aux membres' }))
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Annuler' }))
    expect(envois).toHaveLength(0)
  })

  it('caisse déjà ouverte : texte seul, jamais de retour en arrière', async () => {
    afficher({ visibiliteCaisse: 'MEMBRES' })
    const s = await section()
    expect(s.getByText(/Tous les membres/)).toBeInTheDocument()
    expect(s.queryByRole('button')).not.toBeInTheDocument()
    expect(s.queryByRole('radio')).not.toBeInTheDocument()
  })

  it('refus VISIBILITE_CAISSE_NON_MODIFIABLE : message clair', async () => {
    const { user } = afficher({ visibiliteCaisse: 'GESTIONNAIRE' }, () => erreur(400, 'VISIBILITE_CAISSE_NON_MODIFIABLE', 'Non modifiable'))
    await user.click((await section()).getByRole('button', { name: 'Ouvrir la caisse aux membres' }))
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Ouvrir' }))
    expect(await screen.findByText('La caisse est déjà ouverte aux membres : ce choix est définitif.')).toBeInTheDocument()
  })

  it('brouillon : choix libre entre « Tous les membres » et « Seulement moi »', async () => {
    const { user, envois } = afficher({ statut: TontineStatut.BROUILLON, visibiliteCaisse: 'MEMBRES' })
    const groupe = within((await section()).getByRole('radiogroup', { name: 'Qui voit la caisse ?' }))
    expect(groupe.getByRole('radio', { name: /Tous les membres/ })).toHaveAttribute('aria-checked', 'true')
    await user.click(groupe.getByRole('radio', { name: /Seulement moi/ }))
    await waitFor(() => expect(envois).toEqual([{ visibiliteCaisse: 'GESTIONNAIRE' }]))
  })

  it('tontine sans visibilité (backend antérieur à B29) : pas de rubrique', async () => {
    afficher({ visibiliteCaisse: undefined })
    await screen.findByRole('heading', { name: 'Règles' })
    expect(screen.queryByRole('heading', { name: 'Caisse' })).not.toBeInTheDocument()
  })
})
