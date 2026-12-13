/**
 * FR38 — Brouillon de création (PWA : le téléphone peut fermer l'app en arrière-plan).
 * Les réponses sont gardées sur l'appareil 24 h, pour le compte connecté ; au retour, « Reprendre la création ? ».
 * Effacé à la création, sur « Recommencer », ou en quittant l'assistant depuis le premier écran.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import { Routes, Route } from 'react-router-dom'
import { http } from 'msw'
import { API, ok } from '@/test/msw/api'
import { server } from '@/test/msw/server'
import { renderWithProviders } from '@/test/render'
import { creerJwt } from '@/test/auth'
import { uneTontine } from '@/test/factories/tontine'
import { choisir, choisirObjectif, continuer, passerMoyens, principal, saisirPave, titreEcran } from '@/test/pilotes/creation'
import { UserRole } from '@/types/common'
import { CLE_BROUILLON } from './creation/brouillonCreation'
import { CreerTontinePage } from './CreerTontinePage'

function afficher() {
  const envois: unknown[] = []
  server.use(
    http.post(`${API}/v1/tontines`, async ({ request }) => { envois.push(await request.json()); return ok(uneTontine({ id: 't-new' })) }),
    http.post(`${API}/v1/auth/refresh`, () => ok({ access_token: creerJwt([UserRole.ADMIN, UserRole.MEMBER]), refresh_token: 'r2' })),
  )
  const rendu = renderWithProviders(
    <Routes>
      <Route path="/accueil" element={<p>Accueil</p>} />
      <Route path="/creer" element={<CreerTontinePage />} />
    </Routes>,
    { route: '/creer', auth: 'membre' },
  )
  return { ...rendu, envois }
}

/** Commence une création (montant 7.000F) puis ferme l'écran, comme une app fermée en arrière-plan */
async function commencerPuisFermer() {
  const r = afficher()
  await choisirObjectif(r.user, 'Tontine classique')
  await saisirPave(r.user, ['7', '000'])
  await continuer(r.user)
  r.unmount()
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-11-20T10:00:00Z'))
  Object.defineProperty(navigator, 'onLine', { configurable: true, value: true })
})

afterEach(() => { vi.useRealTimers() })

describe('FR38 — brouillon de création', () => {
  it('« Reprendre » : retour sur l’écran quitté, avec les valeurs saisies', async () => {
    await commencerPuisFermer()
    const { user } = afficher()

    expect(await screen.findByRole('dialog', { name: 'Reprendre la création ?' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Reprendre' }))

    expect(titreEcran()).toBe('Membres et calendrier')
    await user.click(screen.getByRole('button', { name: 'Retour' }))
    expect(within(screen.getByRole('main')).getByText('7.000F')).toBeInTheDocument()
  })

  it('« Recommencer » : écran 1, valeurs par défaut, brouillon effacé', async () => {
    await commencerPuisFermer()
    const { user } = afficher()

    await user.click(await screen.findByRole('button', { name: 'Recommencer' }))

    expect(titreEcran()).toBe('Pour quoi cotisez-vous ?')
    expect(localStorage.getItem(CLE_BROUILLON)).toBeNull()
    await choisirObjectif(user, 'Tontine classique')
    expect(within(screen.getByRole('main')).getByText('5.000F')).toBeInTheDocument()
  })

  it('effacé après la création', async () => {
    await commencerPuisFermer()
    const { user, envois } = afficher()
    await user.click(await screen.findByRole('button', { name: 'Reprendre' }))
    await continuer(user) // membres et calendrier
    await continuer(user) // jackpot (réglages recommandés)
    await continuer(user) // commission (aucune)
    await passerMoyens(user) // FR39 : moyens de paiement et de réception
    await user.click(principal('Créer la tontine'))

    await waitFor(() => expect(envois).toHaveLength(1))
    expect(await screen.findByText('Tontine créée ✓')).toBeInTheDocument()
    expect(localStorage.getItem(CLE_BROUILLON)).toBeNull()
  })

  it('brouillon de plus de 24 h : ignoré', async () => {
    await commencerPuisFermer()
    vi.setSystemTime(new Date('2026-11-21T10:30:00Z'))
    afficher()

    expect(titreEcran()).toBe('Pour quoi cotisez-vous ?')
    expect(screen.queryByRole('dialog', { name: 'Reprendre la création ?' })).not.toBeInTheDocument()
  })

  it('brouillon d’un autre compte : ignoré', async () => {
    await commencerPuisFermer()
    const brouillon = JSON.parse(localStorage.getItem(CLE_BROUILLON)!)
    localStorage.setItem(CLE_BROUILLON, JSON.stringify({ ...brouillon, compte: 'un-autre-compte' }))
    afficher()

    expect(titreEcran()).toBe('Pour quoi cotisez-vous ?')
    expect(screen.queryByRole('dialog', { name: 'Reprendre la création ?' })).not.toBeInTheDocument()
  })

  it('rien de choisi : pas de brouillon', () => {
    const r = afficher()
    r.unmount()
    expect(localStorage.getItem(CLE_BROUILLON)).toBeNull()
  })

  it('quitter depuis le premier écran : brouillon effacé (abandon)', async () => {
    const { user } = afficher()
    await choisir(user, 'Pour quoi cotisez-vous ?', 'Entre proches')
    expect(localStorage.getItem(CLE_BROUILLON)).not.toBeNull()

    await user.click(screen.getByRole('button', { name: 'Retour' }))

    expect(localStorage.getItem(CLE_BROUILLON)).toBeNull()
  })
})
