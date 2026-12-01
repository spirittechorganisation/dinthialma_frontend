/**
 * Reprise d'une épargne commencée sur un cahier (B41) : soldes de départ, gel.
 */
import api from './api'
import { CustomResponse } from '@/types/common'
import type { Reprise, RepriseRequest } from '@/types/reprise'

export const repriseService = {
  lire: async (tontineId: string): Promise<Reprise> => {
    const response = await api.get<CustomResponse<Reprise>>(`/v1/tontines/${tontineId}/reprise`)
    return response.data.data
  },

  /** Remplace l'ensemble des soldes de départ (un membre absent perd le sien) */
  enregistrer: async (tontineId: string, request: RepriseRequest): Promise<Reprise> => {
    const response = await api.put<CustomResponse<Reprise>>(`/v1/tontines/${tontineId}/reprise`, request)
    return response.data.data
  },

  /** Soldes plus modifiables ; chaque membre reçoit son solde de départ (SOLDE_DEPART, in-app + WhatsApp) */
  figer: async (tontineId: string): Promise<Reprise> => {
    const response = await api.post<CustomResponse<Reprise>>(`/v1/tontines/${tontineId}/reprise/figer`)
    return response.data.data
  },
}
