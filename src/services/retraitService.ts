/**
 * Retraits anticipés d'une épargne (B42, lots 1 et 2) et répartition finale (B51).
 */
import api from './api'
import { CustomResponse, PageResponse, RawPage, toPage } from '@/types/common'
import type {
  DemanderRetraitRequest, DistributionFinale, RegleRetrait, RemettreRetraitRequest, Retrait, SaisirRetraitRequest, SoldeEpargne, StatutRetrait,
} from '@/types/retrait'
import type { Tontine } from '@/types/tontine'

export const retraitService = {
  /** Retrait déjà remis au membre (créé REMIS), avec `soldeRestant` */
  saisir: async (tontineId: string, request: SaisirRetraitRequest): Promise<Retrait> => {
    const response = await api.post<CustomResponse<Retrait>>(`/v1/tontines/${tontineId}/retraits/admin`, request)
    return response.data.data
  },

  /** Retraits d'une tontine (le membre ne voit que les siens), du plus récent au plus ancien */
  lister: async (
    tontineId: string,
    filtre: { membreId?: string; statut?: StatutRetrait[] } = {},
    page = 0,
    size = 100,
  ): Promise<PageResponse<Retrait>> => {
    const response = await api.get<CustomResponse<RawPage<Retrait>>>(`/v1/tontines/${tontineId}/retraits`, {
      params: { membreId: filtre.membreId, statut: filtre.statut?.length ? filtre.statut : undefined, page, size },
    })
    return toPage(response.data.data)
  },

  /**
   * Annule un retrait remis saisi par erreur (motif obligatoire, gestionnaire), ou retire une demande en cours
   * (motif facultatif, le membre ou le gestionnaire)
   */
  annuler: async (tontineId: string, retraitId: string, motif?: string): Promise<Retrait> => {
    const response = await api.delete<CustomResponse<Retrait>>(`/v1/tontines/${tontineId}/retraits/${retraitId}`, {
      data: motif?.trim() ? { motif: motif.trim() } : {},
    })
    return response.data.data
  },

  /** Membre, pour lui-même : demande créée DEMANDE ; une seule en cours (RETRAIT_DEJA_EN_COURS) */
  demander: async (tontineId: string, request: DemanderRetraitRequest): Promise<Retrait> => {
    const response = await api.post<CustomResponse<Retrait>>(`/v1/tontines/${tontineId}/retraits`, request)
    return response.data.data
  },

  /** DEMANDE → ACCEPTE (facultatif : on peut remettre directement) */
  accepter: async (tontineId: string, retraitId: string): Promise<Retrait> => {
    const response = await api.put<CustomResponse<Retrait>>(`/v1/tontines/${tontineId}/retraits/${retraitId}/accepter`, {})
    return response.data.data
  },

  /** DEMANDE ou ACCEPTE → REMIS ; un total porte sur tout le solde à cette date */
  remettre: async (tontineId: string, retraitId: string, request: RemettreRetraitRequest): Promise<Retrait> => {
    const response = await api.put<CustomResponse<Retrait>>(`/v1/tontines/${tontineId}/retraits/${retraitId}/remettre`, request)
    return response.data.data
  },

  /** Motif obligatoire, transmis au membre */
  refuser: async (tontineId: string, retraitId: string, motif: string): Promise<Retrait> => {
    const response = await api.put<CustomResponse<Retrait>>(`/v1/tontines/${tontineId}/retraits/${retraitId}/refuser`, { motif })
    return response.data.data
  },

  solde: async (tontineId: string, membreId: string): Promise<SoldeEpargne> => {
    const response = await api.get<CustomResponse<SoldeEpargne>>(`/v1/tontines/${tontineId}/membres/${membreId}/solde`)
    return response.data.data
  },

  /** Répartition finale ; 404 DISTRIBUTION_NON_FAITE tant que rien n'est distribué */
  distribution: async (tontineId: string): Promise<DistributionFinale> => {
    const response = await api.get<CustomResponse<DistributionFinale>>(`/v1/tontines/${tontineId}/distribution`)
    return response.data.data
  },

  /** Retraits avant la fin autorisés ou non (événementielle) */
  modifierRegle: async (tontineId: string, regleRetrait: RegleRetrait): Promise<Tontine> => {
    const response = await api.patch<CustomResponse<Tontine>>(`/v1/tontines/${tontineId}/reglages`, { regleRetrait })
    return response.data.data
  },
}
