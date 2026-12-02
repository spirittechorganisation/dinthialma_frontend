/**
 * FR37 — Ouverture des périodes d'une épargne dans les Réglages : plus de choix « tour / remis ».
 * - Ouverture automatique (A_LA_DATE) : ligne d'information, rien à régler.
 * - Ouverture manuelle (A_LA_REMISE, épargnes créées avant B33 lot 3, ou valeur absente) : bouton
 *   « Ouvrir les périodes automatiquement », confirmation obligatoire, PATCH { ouvertureTours: A_LA_DATE } ; pas de retour.
 * La rotative garde son choix (ReglagesTontinePage.fr33.test.tsx).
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
import { TontineType, type Tontine } from '@/types/tontine'
import { ReglagesTontinePage } from './ReglagesTontinePage'

const INFO = 'Chaque période s’ouvre toute seule à sa date ; la répartition finale reste manuelle.'
const CONFIRMATION = 'Les périodes passées encore ouvertes seront clôturées, et chaque nouvelle période s’ouvrira toute seule à sa date. Aucun argent n’est déplacé. La répartition finale reste manuelle. Ce choix est définitif.'

function afficher(surcharge: Partial<Tontine>, patch?: () => Response) {
  const envois: Record<string, unknown>[] = []
  let tontine = uneTontine({ id: 't1', nom: 'Tabaski', tontineType: TontineType.EVENEMENTIELLE, monRole: 'GESTIONNAIRE', ...surcharge })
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

const section = async () => within((await screen.findByRole('heading', { name: 'Ouverture des périodes' })).closest('section')!)

beforeEach(() => {
  Object.defineProperty(navigator, 'onLine', { configurable: true, value: true })
})

afterEach(() => { toast.dismiss() })

describe('FR37 ReglagesTontinePage — épargne en ouverture automatique', () => {
  it('ligne d’information, sans choix ni bouton, sans « tour » ni « remis »', async () => {
    const { envois } = afficher({ ouvertureTours: 'A_LA_DATE' })

    const s = await section()
    expect(s.getByText(INFO)).toBeInTheDocument()
    expect(s.queryByRole('radiogroup')).not.toBeInTheDocument()
    expect(s.queryByRole('button')).not.toBeInTheDocument()
    expect(s.queryByRole('switch')).not.toBeInTheDocument()
    expect((await section()).getByText(INFO).closest('section')!.textContent).not.toMatch(/\btours?\b|remis/i)
    expect(envois).toHaveLength(0)
  })
})

describe('FR37 ReglagesTontinePage — épargne en ouverture manuelle', () => {
  it('explique le fonctionnement actuel et propose le passage automatique', async () => {
    afficher({ ouvertureTours: 'A_LA_REMISE' })

    const s = await section()
    expect(s.getByText('Vous clôturez chaque période vous-même pour ouvrir la suivante.')).toBeInTheDocument()
    expect(s.getByRole('button', { name: 'Ouvrir les périodes automatiquement' })).toBeInTheDocument()
    expect(s.queryByRole('radiogroup')).not.toBeInTheDocument()
  })

  it('confirmation obligatoire avec le texte imposé, puis PATCH { ouvertureTours: A_LA_DATE } et ligne d’information', async () => {
    const { user, envois } = afficher({ ouvertureTours: 'A_LA_REMISE' })

    await user.click((await section()).getByRole('button', { name: 'Ouvrir les périodes automatiquement' }))
    const dialogue = within(await screen.findByRole('dialog', { name: 'Ouvrir les périodes automatiquement ?' }))
    expect(dialogue.getByText(CONFIRMATION)).toBeInTheDocument()
    expect(envois).toHaveLength(0)

    await user.click(dialogue.getByRole('button', { name: 'Confirmer' }))

    await waitFor(() => expect(envois).toEqual([{ ouvertureTours: 'A_LA_DATE' }]))
    expect(await screen.findByText('Les périodes s’ouvrent maintenant toutes seules')).toBeInTheDocument()
    expect(await screen.findByText(INFO)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Ouvrir les périodes automatiquement' })).not.toBeInTheDocument()
  })

  it('« Annuler » dans la confirmation : rien n’est envoyé', async () => {
    const { user, envois } = afficher({ ouvertureTours: 'A_LA_REMISE' })

    await user.click((await section()).getByRole('button', { name: 'Ouvrir les périodes automatiquement' }))
    await user.click(within(await screen.findByRole('dialog', { name: 'Ouvrir les périodes automatiquement ?' })).getByRole('button', { name: 'Annuler' }))

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(envois).toHaveLength(0)
    expect((await section()).getByRole('button', { name: 'Ouvrir les périodes automatiquement' })).toBeInTheDocument()
  })

  it('valeur absente (ancienne épargne) : traitée comme une ouverture manuelle', async () => {
    afficher({ ouvertureTours: null })

    expect((await section()).getByRole('button', { name: 'Ouvrir les périodes automatiquement' })).toBeInTheDocument()
  })

  it('échec : texte de la table des codes, le bouton reste', async () => {
    const { user } = afficher({ ouvertureTours: 'A_LA_REMISE' }, () => erreur(403, 'FORBIDDEN', 'message serveur'))

    await user.click((await section()).getByRole('button', { name: 'Ouvrir les périodes automatiquement' }))
    await user.click(within(await screen.findByRole('dialog', { name: 'Ouvrir les périodes automatiquement ?' })).getByRole('button', { name: 'Confirmer' }))

    expect(await screen.findByText('Accès refusé.')).toBeInTheDocument()
    expect((await section()).getByRole('button', { name: 'Ouvrir les périodes automatiquement' })).toBeInTheDocument()
  })
})

describe('FR37 ReglagesTontinePage — non concernés', () => {
  it('épargne terminée : rien', async () => {
    afficher({ ouvertureTours: 'A_LA_REMISE', statut: TontineStatut.TERMINEE })

    await screen.findByText('Commissions')
    expect(screen.queryByRole('heading', { name: 'Ouverture des périodes' })).not.toBeInTheDocument()
  })

  it('rotative : le choix reste (« Ouverture et remise des tours »)', async () => {
    afficher({ tontineType: TontineType.ROTATIVE, ouvertureTours: 'A_LA_REMISE' })

    expect(await screen.findByRole('radiogroup', { name: 'Ouverture des tours' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Ouvrir les périodes automatiquement' })).not.toBeInTheDocument()
  })
})
