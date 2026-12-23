/**
 * FR45 — Saisie groupée (B49) au-delà de 100 lignes : plusieurs envois de 100, l'un après l'autre, résultats
 * réunis dans l'ordre ; échec d'un envoi suivant : ses lignes en échec, les précédentes restent enregistrées.
 */
import { describe, it, expect } from 'vitest'
import { screen } from '@testing-library/react'
import { http } from 'msw'
import { API, ok, erreur } from '@/test/msw/api'
import { server } from '@/test/msw/server'
import { renderWithProviders } from '@/test/render'
import type { SaisieGroupeeRequest, SaisieGroupeeResultat } from '@/types/cotisation'
import { useSaisieGroupee } from './useCotisations'

const lignes = (n: number) => Array.from({ length: n }, (_, i) => ({ membreId: `m${i + 1}`, montant: 1000 }))

function Envoi({ n }: { n: number }) {
  const { mutate, data, error } = useSaisieGroupee()
  return (
    <>
      <button onClick={() => mutate({ tontineId: 't1', request: { cycleId: 'c1', methodePaiement: 'CASH', lignes: lignes(n) } })}>Envoyer</button>
      {data && <p>Résultats : {data.length} · réussis {data.filter((r) => r.succes).length} · dernier {data[data.length - 1].ligne} {data[data.length - 1].membreId} {data[data.length - 1].code ?? ''}</p>}
      {error && <p>Erreur du lot</p>}
    </>
  )
}

function serveur(reponses: ((corps: SaisieGroupeeRequest) => Response)[]) {
  const envois: SaisieGroupeeRequest[] = []
  server.use(http.post(`${API}/v1/tontines/t1/cotisations/admin/lot`, async ({ request }) => {
    const corps = (await request.json()) as SaisieGroupeeRequest
    envois.push(corps)
    return reponses[envois.length - 1](corps)
  }))
  return envois
}

const tousReussis = (corps: SaisieGroupeeRequest) => ok({
  total: corps.lignes.length, enregistrees: corps.lignes.length, echecs: 0, montantTotal: 0,
  resultats: corps.lignes.map((l, i): SaisieGroupeeResultat => ({ ligne: i + 1, membreId: l.membreId, succes: true, cotisationId: `c-${l.membreId}`, montant: 1000 })),
})

describe('FR45 useSaisieGroupee', () => {
  it('150 lignes : deux envois (100 puis 50), rangs renumérotés dans l’ordre de la requête', async () => {
    const envois = serveur([tousReussis, tousReussis])
    const { user } = renderWithProviders(<Envoi n={150} />)
    await user.click(screen.getByRole('button', { name: 'Envoyer' }))

    expect(await screen.findByText('Résultats : 150 · réussis 150 · dernier 150 m150')).toBeInTheDocument()
    expect(envois.map((e) => e.lignes.length)).toEqual([100, 50])
    expect(envois[1].lignes[0].membreId).toBe('m101')
    expect(envois[1]).toMatchObject({ cycleId: 'c1', methodePaiement: 'CASH' })
  })

  it('échec du second envoi : les 100 premières enregistrées, les 50 suivantes en échec, sans nouvel essai', async () => {
    const envois = serveur([tousReussis, () => erreur(500, 'INTERNAL_ERROR', 'Erreur interne')])
    const { user } = renderWithProviders(<Envoi n={150} />)
    await user.click(screen.getByRole('button', { name: 'Envoyer' }))

    expect(await screen.findByText('Résultats : 150 · réussis 100 · dernier 150 m150 INTERNAL_ERROR')).toBeInTheDocument()
    expect(envois).toHaveLength(2)
  })

  it('échec du premier envoi : erreur du lot entier, un seul appel', async () => {
    const envois = serveur([() => erreur(403, 'FORBIDDEN', 'Accès refusé')])
    const { user } = renderWithProviders(<Envoi n={3} />)
    await user.click(screen.getByRole('button', { name: 'Envoyer' }))

    expect(await screen.findByText('Erreur du lot')).toBeInTheDocument()
    expect(envois).toHaveLength(1)
  })
})
