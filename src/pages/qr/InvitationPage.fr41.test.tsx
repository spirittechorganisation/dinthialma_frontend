/**
 * FR41 — Invitation à rejoindre une tontine : le message au gestionnaire (texte indicatif seul) a un nom.
 */
import { describe, it, expect } from 'vitest'
import { screen } from '@testing-library/react'
import { Routes, Route } from 'react-router-dom'
import { renderWithProviders } from '@/test/render'
import { InvitationPage } from './InvitationPage'

describe('FR41 InvitationPage — message au gestionnaire', () => {
  it('le message se trouve par son nom', async () => {
    renderWithProviders(<Routes><Route path="/q/t/:id" element={<InvitationPage />} /></Routes>, { route: '/q/t/FAM-TEST' })

    expect(await screen.findByRole('textbox', { name: 'Message pour le gestionnaire (facultatif)' })).toBeInTheDocument()
  })
})
