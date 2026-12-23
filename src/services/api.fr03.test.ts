/**
 * FR03 — Encodage (B03 réglé) : les réponses sont lues telles quelles, sans correcteur d'accents.
 */
import { describe, it, expect } from 'vitest'
import { http } from 'msw'
import { API, ok } from '@/test/msw/api'
import { server } from '@/test/msw/server'
import { connecter } from '@/test/auth'
import api from './api'

describe('FR03 encodage des réponses', () => {
  it('noms accentués reçus et gardés tels quels ; aucune « réparation » appliquée', async () => {
    connecter()
    server.use(http.get(`${API}/v1/profile`, () => ok({ firstName: 'Aïcha', lastName: 'Ndèye Diop', note: 'AÃ¯cha' })))

    const { data } = await api.get<{ data: Record<string, string> }>('/v1/profile')

    expect(data.data.firstName).toBe('Aïcha')
    expect(data.data.lastName).toBe('Ndèye Diop')
    // L'ancien correcteur aurait transformé cette chaîne en « Aïcha » : elle doit rester intacte
    expect(data.data.note).toBe('AÃ¯cha')
  })
})
