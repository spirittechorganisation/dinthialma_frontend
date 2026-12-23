import { useQuery } from '@tanstack/react-query'
import { envoiService } from '@/services/envoiService'
import type { FiltresEnvois } from '@/types/envoi'

/** Journal des envois (SUPER_ADMIN) ; garde la page affichée pendant le chargement de la suivante */
export function useEnvois(filtres: FiltresEnvois, page: number, size = 20) {
  return useQuery({
    queryKey: ['adminEnvois', filtres, page, size],
    queryFn: () => envoiService.lister(filtres, page, size),
    placeholderData: (prev) => prev,
  })
}
