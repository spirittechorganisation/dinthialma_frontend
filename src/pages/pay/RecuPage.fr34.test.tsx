/**
 * FR34 — Reçu d'un solde de départ (cotisation.origine = REPRISE) : origine « Reprise du cahier »,
 * tour de reprise n° 0 nommé « Reprise du cahier » (jamais « Période 0 »).
 * Les autres origines suivent `origine` quand il est fourni (DECLARATION, SAISIE).
 */
import { describe, it, expect } from 'vitest'
import { screen } from '@testing-library/react'
import { Routes, Route } from 'react-router-dom'
import { http } from 'msw'
import { API, ok } from '@/test/msw/api'
import { server } from '@/test/msw/server'
import { renderWithProviders } from '@/test/render'
import { uneCotisation } from '@/test/factories/cotisation'
import { uneTontine } from '@/test/factories/tontine'
import { unCycle } from '@/test/factories/cycle'
import { CotisationStatut, CycleStatut } from '@/types/common'
import { TontineType } from '@/types/tontine'
import type { Cotisation } from '@/types/cotisation'
import { RecuPage } from './RecuPage'

function afficher(cotisation: Partial<Cotisation>, numeroCycle: number) {
  server.use(
    http.get(`${API}/v1/tontines/t1/cotisations/cot1`, () => ok(uneCotisation({
      id: 'cot1', tontineId: 't1', cycleId: 'cx', montant: 44000, methodePaiement: 'CASH', statut: CotisationStatut.VALIDE, ...cotisation,
    }))),
    http.get(`${API}/v1/tontines/t1`, () => ok(uneTontine({ id: 't1', nom: 'Tabaski', tontineType: TontineType.EVENEMENTIELLE, rythmeIntervalle: 1, rythmeUnite: 'SEMAINE' }))),
    http.get(`${API}/v1/tontines/t1/cycles/cx`, () => ok(unCycle({ id: 'cx', numeroCycle, statut: CycleStatut.TERMINE }))),
  )
  renderWithProviders(
    <Routes><Route path="/recu/:tontineId/:cotisationId" element={<RecuPage />} /></Routes>,
    { route: '/recu/t1/cot1', auth: 'gestionnaire' },
  )
}

const valeur = async (terme: string) => (await screen.findByText(terme, { selector: 'dt' })).nextElementSibling

describe('FR34 RecuPage — origine', () => {
  it('solde de départ : « Reprise du cahier » (origine et tour n° 0)', async () => {
    afficher({ origine: 'REPRISE', ponctualite: 'REPRISE', note: 'cahier p. 3' }, 0)

    expect(await valeur('Origine')).toHaveTextContent('Reprise du cahier')
    expect(await valeur('Tontine')).toHaveTextContent('Tabaski · Reprise du cahier')
    expect(screen.queryByText(/Période 0/)).not.toBeInTheDocument()
  })

  it('origine DECLARATION : « Déclaré par le membre »', async () => {
    afficher({ origine: 'DECLARATION' }, 2)

    expect(await valeur('Origine')).toHaveTextContent('Déclaré par le membre')
  })
})
