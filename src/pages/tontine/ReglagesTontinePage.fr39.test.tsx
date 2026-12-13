/**
 * FR39 — Réglages : moyens de paiement et de réception (B57).
 * Tontine démarrée : moyens en lecture seule (MOYENS_NON_MODIFIABLES) ; numéros Wave et Orange Money toujours
 * modifiables (PATCH /reglages), après confirmation « Les membres actifs seront prévenus ».
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import { Routes, Route } from 'react-router-dom'
import { Toaster, toast } from 'sonner'
import { http } from 'msw'
import { API, ok, page } from '@/test/msw/api'
import { server } from '@/test/msw/server'
import { renderWithProviders } from '@/test/render'
import { uneTontine } from '@/test/factories/tontine'
import { TontineStatut } from '@/types/common'
import type { Tontine } from '@/types/tontine'
import { ReglagesTontinePage } from './ReglagesTontinePage'

function afficher(surcharge: Partial<Tontine> = {}, auth: 'gestionnaire' | 'membre' = 'gestionnaire') {
  const envois: Record<string, unknown>[] = []
  let tontine = uneTontine({
    id: 't1', nom: 'Famille', monRole: auth === 'gestionnaire' ? 'GESTIONNAIRE' : 'MEMBRE', statut: TontineStatut.ACTIVE,
    moyensPaiement: ['CASH', 'WAVE'], moyensRemise: ['CASH', 'ORANGE_MONEY'], numeroWave: '221700000001', ...surcharge,
  })
  server.use(
    http.get(`${API}/v1/tontines/t1`, () => ok(tontine)),
    http.get(`${API}/v1/tontines/t1/commissions`, () => page([])),
    http.patch(`${API}/v1/tontines/t1/reglages`, async ({ request }) => {
      const corps = (await request.json()) as Record<string, unknown>
      envois.push(corps)
      tontine = { ...tontine, ...corps }
      return ok(tontine)
    }),
  )
  const rendu = renderWithProviders(
    <>
      <Routes><Route path="/tontine/:id/reglages" element={<ReglagesTontinePage />} /></Routes>
      <Toaster />
    </>,
    { route: '/tontine/t1/reglages', auth },
  )
  return { ...rendu, envois }
}

/** Moyens d'une colonne (« Pour cotiser » / « Pour recevoir »), dans l'ordre */
const moyens = (s: ReturnType<typeof within>, colonne: string) =>
  within(s.getByRole('list', { name: colonne })).getAllByRole('listitem').map((l) => l.textContent)

const section = async () => within((await screen.findByRole('heading', { name: 'Moyens de paiement' })).closest('section')!)

beforeEach(() => {
  Object.defineProperty(navigator, 'onLine', { configurable: true, value: true })
})
afterEach(() => { toast.dismiss() })

describe('FR39 ReglagesTontinePage — moyens de paiement', () => {
  it('tontine active : moyens en lecture seule, numéro Wave affiché', async () => {
    afficher()
    const s = await section()

    expect(moyens(s, 'Pour cotiser')).toEqual(['Espèces', 'Wave'])
    expect(moyens(s, 'Pour recevoir')).toEqual(['Espèces', 'Orange Money'])
    expect(s.getByText('Fixés au démarrage de la tontine.')).toBeInTheDocument()
    expect(s.queryByRole('checkbox')).not.toBeInTheDocument()
    expect(s.getByRole('button', { name: 'Modifier le numéro Wave' })).toBeInTheDocument()
    // Orange Money non accepté : pas de numéro
    expect(s.queryByRole('button', { name: 'Modifier le numéro Orange Money' })).not.toBeInTheDocument()
  })

  it('numéro modifié après confirmation : PATCH /reglages, membres prévenus', async () => {
    const { user, envois } = afficher()
    const s = await section()

    await user.click(s.getByRole('button', { name: 'Modifier le numéro Wave' }))
    const dialogue = within(await screen.findByRole('dialog', { name: 'Numéro Wave' }))
    expect(dialogue.getByText('Les membres actifs seront prévenus.')).toBeInTheDocument()
    await user.clear(dialogue.getByRole('textbox', { name: 'Numéro Wave' }))
    await user.type(dialogue.getByRole('textbox', { name: 'Numéro Wave' }), '78 000 00 03')
    await user.click(dialogue.getByRole('button', { name: 'Valider' }))

    await waitFor(() => expect(envois).toEqual([{ numeroWave: '780000003' }]))
    expect(await screen.findByText('Numéro enregistré. Les membres actifs sont prévenus.')).toBeInTheDocument()
  })

  it('membre : moyens et numéros affichés, rien à modifier', async () => {
    afficher({}, 'membre')
    const s = await section()

    expect(moyens(s, 'Pour cotiser')).toEqual(['Espèces', 'Wave'])
    expect(s.getByText('Wave du gestionnaire').closest('div')).toHaveTextContent('70 000 00 01')
    expect(s.queryByRole('button')).not.toBeInTheDocument()
  })

  it('ancienne tontine sans moyens : espèces seules pour payer', async () => {
    afficher({ moyensPaiement: undefined, moyensRemise: undefined, numeroWave: undefined })
    const s = await section()

    expect(moyens(s, 'Pour cotiser')).toEqual(['Espèces'])
    expect(s.queryByRole('button', { name: /Modifier le numéro/ })).not.toBeInTheDocument()
  })
})
