/**
 * Retraits anticipés d'une épargne (B42, lot 1) et répartition finale (B51).
 */
import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query'
import { retraitService } from '@/services/retraitService'
import { distributionNonFaite } from '@/lib/retraits'
import type { DemanderRetraitRequest, RegleRetrait, RemettreRetraitRequest, SaisirRetraitRequest, StatutRetrait } from '@/types/retrait'

/** Demandes encore à traiter par le gestionnaire (B42 lot 2) */
export const STATUTS_A_TRAITER: StatutRetrait[] = ['DEMANDE', 'ACCEPTE']

export function useRetraits(tontineId: string, membreId?: string, enabled = true) {
  return useQuery({
    queryKey: ['retraits', tontineId, membreId ?? 'tous'],
    queryFn: () => retraitService.lister(tontineId, { membreId }),
    enabled: enabled && !!tontineId,
  })
}

/**
 * FR35 — Demandes de retrait à traiter de plusieurs tontines (une lecture par tontine, seulement celles
 * dont my-dashboard compte des demandes en attente).
 */
export function useDemandesRetrait(tontineIds: string[]) {
  return useQueries({
    queries: tontineIds.map((tontineId) => ({
      queryKey: ['retraits', tontineId, 'a-traiter'],
      queryFn: () => retraitService.lister(tontineId, { statut: STATUTS_A_TRAITER }),
    })),
  })
}

export function useSoldeMembre(tontineId: string, membreId: string, enabled = true) {
  return useQuery({
    queryKey: ['solde', tontineId, membreId],
    queryFn: () => retraitService.solde(tontineId, membreId),
    enabled: enabled && !!tontineId && !!membreId,
  })
}

/**
 * Répartition finale. Pas encore faite (404 DISTRIBUTION_NON_FAITE) : `data` vaut null, sans erreur
 * ni nouvel essai, pour que l'écran n'affiche simplement rien.
 */
export function useDistribution(tontineId: string, enabled = true) {
  return useQuery({
    queryKey: ['distribution', tontineId],
    queryFn: async () => {
      try {
        return await retraitService.distribution(tontineId)
      } catch (err) {
        if (distributionNonFaite(err)) return null
        throw err
      }
    },
    enabled: enabled && !!tontineId,
  })
}

/** Après un retrait (saisi ou annulé) : solde, retraits, membres (soldeLe), récapitulatifs, résumés */
function invaliderRetraits(queryClient: ReturnType<typeof useQueryClient>, tontineId: string) {
  // FR34 / FR35 : le premier retrait fige la reprise ; la tontine porte repriseFigee
  for (const key of ['retraits', 'solde', 'membres', 'recapTotal', 'recapCycle', 'distribution', 'reprise', 'tontine']) {
    queryClient.invalidateQueries({ queryKey: [key, tontineId] })
  }
  queryClient.invalidateQueries({ queryKey: ['me'] })
}

export function useSaisirRetrait() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ tontineId, request }: { tontineId: string; request: SaisirRetraitRequest }) =>
      retraitService.saisir(tontineId, request),
    onSuccess: (_, { tontineId }) => invaliderRetraits(queryClient, tontineId),
  })
}

export function useAnnulerRetrait() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ tontineId, retraitId, motif }: { tontineId: string; retraitId: string; motif?: string }) =>
      retraitService.annuler(tontineId, retraitId, motif),
    onSuccess: (_, { tontineId }) => invaliderRetraits(queryClient, tontineId),
  })
}

/** FR35 — Demande du membre ; même en échec (RETRAIT_DEJA_EN_COURS), le résumé est relu (demande en cours affichée) */
export function useDemanderRetrait() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ tontineId, request }: { tontineId: string; request: DemanderRetraitRequest }) => retraitService.demander(tontineId, request),
    onSettled: (_, __, { tontineId }) => invaliderRetraits(queryClient, tontineId),
  })
}

export type TraitementDemande =
  | { action: 'accepter'; tontineId: string; retraitId: string }
  | { action: 'remettre'; tontineId: string; retraitId: string; request: RemettreRetraitRequest }
  | { action: 'refuser'; tontineId: string; retraitId: string; motif: string }

/** FR35 — Accepter, remettre ou refuser une demande ; même en échec (RETRAIT_NOT_PENDING…), la liste est relue */
export function useTraiterDemandeRetrait() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (a: TraitementDemande) => {
      if (a.action === 'accepter') return retraitService.accepter(a.tontineId, a.retraitId)
      if (a.action === 'remettre') return retraitService.remettre(a.tontineId, a.retraitId, a.request)
      return retraitService.refuser(a.tontineId, a.retraitId, a.motif)
    },
    onSettled: (_, __, { tontineId }) => invaliderRetraits(queryClient, tontineId),
  })
}

export function useModifierRegleRetrait() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ tontineId, regleRetrait }: { tontineId: string; regleRetrait: RegleRetrait }) =>
      retraitService.modifierRegle(tontineId, regleRetrait),
    // FR36 : même en échec (REGLE_RETRAIT_NON_MODIFIABLE, épargne démarrée entre-temps), la tontine est relue
    onSettled: (_, __, { tontineId }) => {
      queryClient.invalidateQueries({ queryKey: ['tontine', tontineId] })
      queryClient.invalidateQueries({ queryKey: ['me'] })
    },
  })
}
