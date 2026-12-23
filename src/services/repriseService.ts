/**
 * Reprise d'une épargne commencée sur un cahier (B41) : soldes de départ ou import du cahier, gel.
 */
import api from './api'
import { CustomResponse } from '@/types/common'
import type { RapportImportCahier, Reprise, RepriseRequest } from '@/types/reprise'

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

  /** Cahier détaillé en CSV (une ligne par versement) ; `simulation` : rapport sans rien écrire */
  importer: async (tontineId: string, fichier: File, simulation: boolean): Promise<RapportImportCahier> => {
    const corps = new FormData()
    corps.append('fichier', fichier, fichier.name)
    // multipart : le navigateur ajoute la frontière (l'instance envoie du JSON par défaut)
    const response = await api.post<CustomResponse<RapportImportCahier>>(`/v1/tontines/${tontineId}/reprise/import`, corps, {
      params: simulation ? { simulation: true } : undefined,
      headers: { 'Content-Type': 'multipart/form-data' },
    })
    return response.data.data
  },

  /** Retire tous les versements importés, tant que la reprise n'est pas figée */
  annulerImport: async (tontineId: string): Promise<Reprise> => {
    const response = await api.delete<CustomResponse<Reprise>>(`/v1/tontines/${tontineId}/reprise/import`)
    return response.data.data
  },
}
