/**
 * Reprise d'une épargne commencée sur un cahier (B41) et détection d'un cahier déjà reporté en paiements.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { repriseService } from '@/services/repriseService'
import { cotisationService } from '@/services/cotisationService'
import { notePaiementDuCahier } from '@/lib/reprise'
import type { RepriseRequest } from '@/types/reprise'

export function useReprise(tontineId: string, enabled = true) {
  return useQuery({
    queryKey: ['reprise', tontineId],
    queryFn: () => repriseService.lire(tontineId),
    enabled: enabled && !!tontineId,
  })
}

/** Pages lues au plus (200 paiements chacune) pour chercher un « Report du cahier » */
const PAGES_MAX = 10

/**
 * true si l'épargne a déjà des paiements notés « Report du cahier » (hors soldes de départ) :
 * le cahier a peut-être été reporté en paiements, une reprise le compterait deux fois.
 * La note n'est pas cherchable côté serveur (`q` porte sur le nom, le téléphone et la référence) : lecture par pages.
 */
export function useReportsDuCahier(tontineId: string, enabled = true) {
  return useQuery({
    queryKey: ['reportsDuCahier', tontineId],
    queryFn: async () => {
      for (let page = 0; page < PAGES_MAX; page++) {
        const res = await cotisationService.listCotisations(tontineId, undefined, page, 200)
        if (res.content.some((c) => c.origine !== 'REPRISE' && c.statut !== 'REFUSE' && notePaiementDuCahier(c.note))) return true
        if (page + 1 >= res.totalPages) break
      }
      return false
    },
    enabled: enabled && !!tontineId,
  })
}

/** Après un changement : reprise, tontine (dateDebutReelle, repriseFigee), récapitulatifs, soldes, résumés */
function invaliderReprise(queryClient: ReturnType<typeof useQueryClient>, tontineId: string) {
  for (const key of ['reprise', 'tontine', 'recapTotal', 'recapCycle', 'solde', 'cotisations', 'cycles']) {
    queryClient.invalidateQueries({ queryKey: [key, tontineId] })
  }
  queryClient.invalidateQueries({ queryKey: ['me'] })
}

export function useEnregistrerReprise() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ tontineId, request }: { tontineId: string; request: RepriseRequest }) => repriseService.enregistrer(tontineId, request),
    onSuccess: (_, { tontineId }) => invaliderReprise(queryClient, tontineId),
  })
}

/** Simulation : rapport sans rien écrire, aucune donnée à relire */
export function useSimulerImportCahier() {
  return useMutation({
    mutationFn: ({ tontineId, fichier }: { tontineId: string; fichier: File }) => repriseService.importer(tontineId, fichier, true),
  })
}

export function useImporterCahier() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ tontineId, fichier }: { tontineId: string; fichier: File }) => repriseService.importer(tontineId, fichier, false),
    onSuccess: (_, { tontineId }) => invaliderReprise(queryClient, tontineId),
  })
}

export function useAnnulerImportCahier() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (tontineId: string) => repriseService.annulerImport(tontineId),
    onSuccess: (_, tontineId) => invaliderReprise(queryClient, tontineId),
  })
}

export function useFigerReprise() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (tontineId: string) => repriseService.figer(tontineId),
    onSuccess: (_, tontineId) => invaliderReprise(queryClient, tontineId),
  })
}
