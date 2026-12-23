import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { caisseService } from '@/services/caisseService'
import { parseApiError } from '@/lib/apiError'
import type { FiltresMouvements } from '@/types/caisse'

/**
 * Caisse de la tontine (FR07, B29). Relue à chaque ouverture (les encaissements, remises et retraits la font bouger).
 * 403 CAISSE_NON_VISIBLE : pas de nouvel essai ; l'écran masque la rubrique sans afficher d'erreur.
 */
export function useCaisse(tontineId: string, enabled = true) {
  return useQuery({
    queryKey: ['caisse', tontineId],
    queryFn: () => caisseService.lire(tontineId),
    enabled: enabled && !!tontineId,
    staleTime: 0,
    retry: (n, err) => parseApiError(err).status !== 403 && n < 1,
  })
}

export function useMouvementsCaisse(tontineId: string, filtres: FiltresMouvements, page: number, enabled = true) {
  return useQuery({
    queryKey: ['caisse', tontineId, 'mouvements', filtres, page],
    queryFn: () => caisseService.mouvements(tontineId, filtres, page),
    enabled: enabled && !!tontineId,
    staleTime: 0,
    placeholderData: keepPreviousData,
  })
}

/** La caisse est cachée à ce membre (403 CAISSE_NON_VISIBLE, ou tout autre refus d'accès) */
export function caisseNonVisible(err: unknown): boolean {
  return parseApiError(err).status === 403
}
