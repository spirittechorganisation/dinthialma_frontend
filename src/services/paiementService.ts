/**
 * FR39 — Moyens de paiement et de réception (B57, B58).
 * Les frais sont calculés par le backend : le front n'a aucun taux en dur.
 */
import api from './api'
import type { CustomResponse } from '@/types/common'
import type { Cycle } from '@/types/cycle'
import type { Membre } from '@/types/membre'
import type { MoyenPaiement, SimulationFrais } from '@/types/paiement'
import type { DistributionFinale } from '@/types/retrait'

export const paiementService = {
  /** Somme à envoyer et somme versée, par moyen, pour un montant quelconque (public, sans effet en base) */
  simuler: async (montant: number): Promise<SimulationFrais> => {
    const response = await api.get<CustomResponse<SimulationFrais>>('/v1/public/frais-paiement/simulation', { params: { montant } })
    return response.data.data
  },

  /** Moyen de réception préféré d'un membre (le membre lui-même, ou le gestionnaire pour un membre sans application) */
  choisirMoyenMembre: async (tontineId: string, membreId: string, moyen: MoyenPaiement): Promise<Membre> => {
    const response = await api.patch<CustomResponse<Membre>>(`/v1/tontines/${tontineId}/membres/${membreId}/moyen-remise`, { moyen })
    return response.data.data
  },

  /** Gestionnaire : moyen d'un gagnant après la remise ; renvoie le tour relu */
  changerMoyenGagnant: async (tontineId: string, cycleId: string, membreId: string, moyen: MoyenPaiement): Promise<Cycle> => {
    const response = await api.patch<CustomResponse<Cycle>>(
      `/v1/tontines/${tontineId}/cycles/${cycleId}/gagnants/${membreId}/moyen-remise`, { moyen },
    )
    return response.data.data
  },

  /** Gestionnaire : moyen d'une part de la répartition finale ; renvoie la répartition relue */
  changerMoyenDistribution: async (tontineId: string, membreId: string, moyen: MoyenPaiement): Promise<DistributionFinale> => {
    const response = await api.patch<CustomResponse<DistributionFinale>>(
      `/v1/tontines/${tontineId}/distribution/${membreId}/moyen-remise`, { moyen },
    )
    return response.data.data
  },
}
