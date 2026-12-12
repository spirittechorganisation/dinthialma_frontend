/**
 * FR39 — Frais simulés par le backend et choix du moyen de réception (B57, B58).
 */
import { useEffect, useState } from 'react'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { paiementService } from '@/services/paiementService'
import { useTontine } from '@/hooks/useTontines'
import { useLocalPreference } from '@/hooks/useLocalPreference'
import { METHODE_ENCAISSEMENT_KEY } from '@/lib/encaissement'
import { moyensAcceptes } from '@/lib/moyensPaiement'
import { METHODE_PAR_DEFAUT } from '@/lib/paymentMethods'
import type { MoyenPaiement } from '@/types/paiement'

/** Valeur stabilisée après `delai` ms sans changement (frappe au pavé) */
function useStable<T>(valeur: T, delai: number): T {
  const [stable, setStable] = useState(valeur)
  useEffect(() => {
    if (delai <= 0) { setStable(valeur); return }
    const id = setTimeout(() => setStable(valeur), delai)
    return () => clearTimeout(id)
  }, [valeur, delai])
  return delai <= 0 ? valeur : stable
}

/**
 * Somme à envoyer et somme versée, par moyen, pour `montant` (francs entiers > 0).
 * `delai` : attente pendant la frappe ; l'ancien résultat reste affiché.
 */
export function useSimulationFrais(montant: number | null | undefined, { delai = 0, enabled = true }: { delai?: number; enabled?: boolean } = {}) {
  const valeur = montant != null && montant > 0 && Number.isInteger(montant) ? montant : null
  const stable = useStable(valeur, delai)
  return useQuery({
    queryKey: ['frais-simulation', stable],
    queryFn: () => paiementService.simuler(stable!),
    enabled: enabled && stable != null,
    staleTime: 30 * 60_000,
    placeholderData: keepPreviousData,
    retry: false,
  })
}

function invaliderTontine(queryClient: ReturnType<typeof useQueryClient>, tontineId: string) {
  for (const key of ['membres', 'membre', 'tontine', 'cycle', 'cycles', 'distribution', 'solde', 'beneficiaires-historique']) {
    queryClient.invalidateQueries({ queryKey: [key, tontineId] })
  }
  queryClient.invalidateQueries({ queryKey: ['me'] })
}

export function useChoisirMoyenMembre() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ tontineId, membreId, moyen }: { tontineId: string; membreId: string; moyen: MoyenPaiement }) =>
      paiementService.choisirMoyenMembre(tontineId, membreId, moyen),
    onSuccess: (_, { tontineId }) => invaliderTontine(queryClient, tontineId),
  })
}

export function useChangerMoyenGagnant() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ tontineId, cycleId, membreId, moyen }: { tontineId: string; cycleId: string; membreId: string; moyen: MoyenPaiement }) =>
      paiementService.changerMoyenGagnant(tontineId, cycleId, membreId, moyen),
    onSuccess: (cycle, { tontineId, cycleId }) => {
      if (cycle) queryClient.setQueryData(['cycle', tontineId, cycleId], cycle)
      invaliderTontine(queryClient, tontineId)
    },
  })
}

export function useChangerMoyenDistribution() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ tontineId, membreId, moyen }: { tontineId: string; membreId: string; moyen: MoyenPaiement }) =>
      paiementService.changerMoyenDistribution(tontineId, membreId, moyen),
    onSuccess: (distribution, { tontineId }) => {
      if (distribution) queryClient.setQueryData(['distribution', tontineId], distribution)
      invaliderTontine(queryClient, tontineId)
    },
  })
}

/**
 * Encaissement par le gestionnaire : moyens acceptés par la tontine (espèces seules avant B57) ; le dernier
 * moyen utilisé sur l'appareil s'il est accepté, sinon Espèces si acceptées, sinon le premier accepté.
 */
export function useMethodeEncaissement(tontineId: string) {
  const { data: tontine } = useTontine(tontineId)
  const acceptes = moyensAcceptes(tontine)
  const [prefere, setMethode] = useLocalPreference<string>(METHODE_ENCAISSEMENT_KEY, METHODE_PAR_DEFAUT)
  const methode = acceptes.includes(prefere as MoyenPaiement) ? prefere : acceptes.includes('CASH') ? 'CASH' : acceptes[0]
  return { acceptes, methode, setMethode }
}
