/**
 * FR41 — Super-admin : la recherche d'utilisateurs, le filtre par type (mobile) et le type d'une
 * nouvelle entrée de référentiel ont un nom.
 */
import { describe, it, expect, vi, beforeAll } from 'vitest'
import { screen } from '@testing-library/react'
import { http } from 'msw'
import { API, page } from '@/test/msw/api'
import { server } from '@/test/msw/server'
import { renderWithProviders } from '@/test/render'
import { UsersPage } from './UsersPage'
import { CodeListPage } from './CodeListPage'

beforeAll(() => {
  // jsdom n'implémente pas Element.scrollTo (utilisé par la rangée de filtres ChipRow)
  Element.prototype.scrollTo = vi.fn() as unknown as typeof Element.prototype.scrollTo
})

describe('FR41 Super-admin — libellés', () => {
  it('Utilisateurs : la recherche se trouve par son nom', async () => {
    server.use(http.get(`${API}/v1/admin/dashboard/users`, () => page([])))
    renderWithProviders(<UsersPage />, { auth: 'superadmin' })
    expect(await screen.findByRole('textbox', { name: 'Chercher un utilisateur' })).toBeInTheDocument()
  })

  it('Référentiel : filtre par type et type de la nouvelle entrée', async () => {
    const { user } = renderWithProviders(<CodeListPage />, { auth: 'superadmin' })
    expect(await screen.findByRole('combobox', { name: 'Filtrer par type' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /Ajouter une entrée/ }))
    expect(await screen.findByRole('combobox', { name: 'Type *' })).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'Valeur technique *' })).toBeInTheDocument()
  })
})
