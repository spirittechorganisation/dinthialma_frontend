/**
 * FR39 — Moyen proposé à l'encaissement (gestionnaire) : seulement les moyens acceptés par la tontine ;
 * le dernier moyen utilisé sur l'appareil s'il est accepté, sinon Espèces si acceptées, sinon le premier.
 * Tontine sans moyens (avant B57) : espèces seules, comme avant.
 */
import { describe, it, expect, beforeEach } from 'vitest'
import { screen } from '@testing-library/react'
import { http } from 'msw'
import { API, ok } from '@/test/msw/api'
import { server } from '@/test/msw/server'
import { renderWithProviders } from '@/test/render'
import { uneTontine } from '@/test/factories/tontine'
import { PaymentMethodTiles } from '@/components/pay/PaymentMethodTiles'
import { METHODE_ENCAISSEMENT_KEY } from '@/lib/encaissement'
import type { Tontine } from '@/types/tontine'
import { useMethodeEncaissement } from './useMoyensPaiement'

function Formulaire() {
  const { acceptes, methode, setMethode } = useMethodeEncaissement('t1')
  return (
    <>
      <p>Moyen : {methode}</p>
      <PaymentMethodTiles value={methode} onChange={setMethode} acceptes={acceptes} />
    </>
  )
}

function afficher(surcharge: Partial<Tontine>) {
  server.use(http.get(`${API}/v1/tontines/t1`, () => ok(uneTontine({ id: 't1', monRole: 'GESTIONNAIRE', ...surcharge }))))
  return renderWithProviders(<Formulaire />, { auth: 'gestionnaire' })
}

beforeEach(() => { localStorage.removeItem(METHODE_ENCAISSEMENT_KEY) })

describe('FR39 useMethodeEncaissement', () => {
  it('tontine sans moyens : espèces seules', async () => {
    afficher({})
    expect(await screen.findByText('Moyen : CASH')).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: /Wave/ })).toBeDisabled()
  })

  it('moyens acceptés sélectionnables ; dernier moyen repris s’il est accepté', async () => {
    localStorage.setItem(METHODE_ENCAISSEMENT_KEY, 'WAVE')
    afficher({ moyensPaiement: ['CASH', 'WAVE'] })
    expect(await screen.findByText('Moyen : WAVE')).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: /Orange Money/ })).toBeDisabled()
  })

  it('espèces non acceptées : premier moyen accepté', async () => {
    afficher({ moyensPaiement: ['ORANGE_MONEY'] })
    expect(await screen.findByText('Moyen : ORANGE_MONEY')).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: /Espèces/ })).toBeDisabled()
  })
})
