/**
 * FR47 — Console SUPER_ADMIN : journal des envois WhatsApp / SMS (B59 R6, GET /v1/admin/envois).
 * Liste paginée, filtres envoyés au backend (statut répété, canal, famille, numéro, du / au), raccourci
 * « Échecs d'aujourd'hui » ; seules les données de l'API sont affichées (nom, numéro masqué, jamais le texte).
 */
import { describe, it, expect, vi, beforeEach, afterEach, beforeAll } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import { Routes, Route } from 'react-router-dom'
import { http } from 'msw'
import { API, page, erreur } from '@/test/msw/api'
import { server } from '@/test/msw/server'
import { renderWithProviders } from '@/test/render'
import type { EnvoiMessage } from '@/types/envoi'
import { EnvoisPage } from './EnvoisPage'

const envoi = (id: string, e: Partial<EnvoiMessage> = {}): EnvoiMessage => ({
  id, createdAt: '2026-12-23T09:15:00Z', canal: 'WHATSAPP', famille: 'RAPPEL', type: 'RAPPEL_ECHEANCE', statut: 'ENVOYE',
  erreur: null, dureeMs: 420, userId: 'u1', nomComplet: 'Awa Diop', telephone: '221*******01', tontineId: null, ...e,
})

const ENVOIS = [
  envoi('e1'),
  envoi('e2', { canal: 'SMS', famille: 'OTP', type: 'OTP', statut: 'ECHEC', erreur: 'ResourceAccessException', nomComplet: null, userId: null, telephone: '221*******99' }),
]

function afficher(opts: { route?: string; reponse?: () => Response; totalPages?: number } = {}) {
  const lectures: URLSearchParams[] = []
  server.use(
    http.get(`${API}/v1/admin/envois`, ({ request }) => {
      const p = new URL(request.url).searchParams
      lectures.push(p)
      if (opts.reponse) return opts.reponse()
      return page(ENVOIS, { page: Number(p.get('page') ?? 0), size: 20, total: (opts.totalPages ?? 1) * 20 })
    }),
  )
  const rendu = renderWithProviders(
    <Routes><Route path="/superadmin/envois" element={<EnvoisPage />} /></Routes>,
    { route: opts.route ?? '/superadmin/envois', auth: 'superadmin' },
  )
  const derniere = () => lectures[lectures.length - 1]
  return { ...rendu, lectures, derniere }
}

/** Vue carte (mobile) de la table */
const cartes = async () => {
  await screen.findAllByText('Awa Diop')
  return within(document.querySelector('ul.md\\:hidden') as HTMLElement).getAllByRole('listitem')
}

beforeAll(() => {
  Element.prototype.scrollTo = vi.fn() as unknown as typeof Element.prototype.scrollTo
})
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-23T10:00:00Z'))
})
afterEach(() => { vi.useRealTimers() })

describe('FR47 EnvoisPage — liste', () => {
  it('sans filtre : destinataire (numéro masqué), message, canal, statut, erreur courte', async () => {
    const { lectures } = afficher()
    const [c1, c2] = await cartes()

    expect(c1).toHaveTextContent('Awa Diop')
    expect(c1).toHaveTextContent('221*******01')
    expect(c1).toHaveTextContent('Rappel d’échéance')
    expect(c1).toHaveTextContent('WhatsApp · Rappels')
    expect(c1).toHaveTextContent('Envoyé')
    expect(c2).toHaveTextContent('Destinataire inconnu')
    expect(c2).toHaveTextContent('Code de connexion')
    expect(c2).toHaveTextContent('SMS · Codes de connexion')
    expect(c2).toHaveTextContent('Échec')
    expect(c2).toHaveTextContent('ResourceAccessException')

    expect([...lectures[0].keys()].sort()).toEqual(['page', 'size'])
  })

  it('page suivante demandée au backend', async () => {
    const { user, derniere } = afficher({ totalPages: 3 })
    await cartes()
    await user.click(screen.getByRole('button', { name: /suivante/i }))
    await waitFor(() => expect(derniere().get('page')).toBe('1'))
  })

  it('refus (403) : « Accès refusé », pas de liste', async () => {
    afficher({ reponse: () => erreur(403, 'FORBIDDEN', 'Rôle SUPER_ADMIN requis') })
    expect(await screen.findByText('Accès refusé')).toBeInTheDocument()
    expect(screen.queryByText('Awa Diop')).not.toBeInTheDocument()
  })
})

describe('FR47 EnvoisPage — filtres', () => {
  it('« Échecs d’aujourd’hui » : statut=ECHEC et la journée de Dakar ; à nouveau : tout le journal', async () => {
    const { user, derniere } = afficher()
    await cartes()

    const raccourci = screen.getByRole('button', { name: 'Échecs d’aujourd’hui' })
    await user.click(raccourci)
    await waitFor(() => expect(derniere().getAll('statut')).toEqual(['ECHEC']))
    expect(derniere().get('du')).toBe('2026-12-23')
    expect(derniere().get('au')).toBe('2026-12-23')
    expect(raccourci).toHaveAttribute('aria-pressed', 'true')

    await user.click(raccourci)
    await waitFor(() => expect(derniere().has('statut')).toBe(false))
    expect(derniere().has('du')).toBe(false)
    expect(raccourci).toHaveAttribute('aria-pressed', 'false')
  })

  it('?vue=echecs (lien du tableau de bord) : ouvre directement les échecs du jour', async () => {
    const { lectures } = afficher({ route: '/superadmin/envois?vue=echecs' })
    await cartes()
    expect(lectures[0].getAll('statut')).toEqual(['ECHEC'])
    expect(lectures[0].get('du')).toBe('2026-12-23')
    expect(screen.getByRole('button', { name: 'Échecs d’aujourd’hui' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('statuts (plusieurs), canal, famille et période cumulés ; retour à la première page', async () => {
    const { user, derniere } = afficher({ totalPages: 3 })
    await cartes()
    await user.click(screen.getByRole('button', { name: /suivante/i }))
    await waitFor(() => expect(derniere().get('page')).toBe('1'))

    const statut = within(screen.getByRole('group', { name: 'Statut' }))
    await user.click(statut.getByRole('button', { name: 'Échec' }))
    await user.click(statut.getByRole('button', { name: 'Ignoré' }))
    await user.selectOptions(screen.getByLabelText('Canal'), 'SMS')
    await user.selectOptions(screen.getByLabelText('Famille'), 'Rappels')
    await user.selectOptions(screen.getByLabelText('Période'), '7 derniers jours')

    await waitFor(() => expect(derniere().get('du')).toBe('2026-12-17'))
    expect(derniere().getAll('statut')).toEqual(['ECHEC', 'IGNORE'])
    expect(derniere().get('canal')).toBe('SMS')
    expect(derniere().get('famille')).toBe('RAPPEL')
    expect(derniere().get('au')).toBe('2026-12-23')
    expect(derniere().get('page')).toBe('0')
    expect(screen.getByRole('button', { name: 'Échecs d’aujourd’hui' })).toHaveAttribute('aria-pressed', 'false')

    await user.click(screen.getByRole('button', { name: 'Tout afficher' }))
    await waitFor(() => expect([...derniere().keys()].sort()).toEqual(['page', 'size']))
  })

  it('dates choisies : du / au saisis', async () => {
    const { user, derniere } = afficher()
    await cartes()
    await user.selectOptions(screen.getByLabelText('Période'), 'Choisir les dates')
    await user.type(screen.getByLabelText('Du'), '2026-12-01')
    await waitFor(() => expect(derniere().get('du')).toBe('2026-12-01'))
    expect(derniere().has('au')).toBe(false)
  })

  it('numéro du destinataire : envoyé à la recherche, effacé quand le champ est vidé', async () => {
    const { user, derniere } = afficher()
    await cartes()
    const champ = screen.getByRole('searchbox', { name: 'Numéro du destinataire' })
    await user.type(champ, '770000001')
    expect(derniere().has('telephone')).toBe(false)
    await user.click(screen.getByRole('button', { name: 'Chercher' }))
    await waitFor(() => expect(derniere().get('telephone')).toBe('770000001'))

    await user.clear(champ)
    await waitFor(() => expect(derniere().has('telephone')).toBe(false))
  })
})

describe('FR47 tableau de bord super-admin', () => {
  it('lien « Envois WhatsApp et SMS » vers les échecs du jour', async () => {
    const { SuperAdminDashboard } = await import('./Dashboard')
    renderWithProviders(<SuperAdminDashboard />, { auth: 'superadmin' })
    expect(await screen.findByRole('link', { name: /Envois WhatsApp et SMS/ })).toHaveAttribute('href', '/superadmin/envois?vue=echecs')
  })
})
