/**
 * FR45 — État de la saisie groupée dans Encaisser (B49) : membres cochés et leurs montants, échecs par membre,
 * bilan du dernier envoi. Les écrans : components/encaisser/SaisieGroupee.tsx.
 */
import { useState } from 'react'
import { useSaisieGroupee } from '@/hooks/useCotisations'
import { messageErreur } from '@/lib/apiError'
import { formatF } from '@/lib/format'
import { erreurTontineCode } from '@/lib/periodes'
import type { EncaissementRecent } from '@/lib/encaissement'

export interface EchecLot {
  code: string
  texte: string
}

export interface BilanLot {
  enregistrees: number
  montant: number
  echecs: number
}

export interface OptionsLot {
  tontineId: string
  cycleId: string
  /** Retard : cotisation passée visée */
  echeanceId?: string
  /** Montant proposé en cochant un membre (0 : à saisir) */
  montantDefaut: number
  /** Montant libre : minimum par cotisation (null = aucun) */
  montantMinimum?: number | null
  evenement?: boolean
  dateDebutPeriode?: string | null
  /** Membres encore à encaisser (une sélection d'un membre passé en « Déjà payé » est ignorée) */
  disponibles: string[]
  /** Lignes enregistrées : affichées tout de suite en « Déjà payé » (même mécanisme que FR24) */
  onEnregistres: (recents: Record<string, EncaissementRecent>) => void
}

/** État de la saisie groupée : sélection et montants, échecs par membre, envoi */
export function useLot(o: OptionsLot) {
  const { mutate, isPending } = useSaisieGroupee()
  const [montants, setMontants] = useState<Record<string, number>>({})
  const [echecs, setEchecs] = useState<Record<string, EchecLot>>({})
  const [bilan, setBilan] = useState<BilanLot | null>(null)
  const [erreur, setErreur] = useState<string | null>(null)
  // Membre dont le montant est en cours de modification (feuille « Montant »)
  const [edition, setEdition] = useState<string | null>(null)

  const ids = o.disponibles.filter((id) => id in montants)
  const total = ids.reduce((s, id) => s + (montants[id] || 0), 0)
  const montantInvalide = (m: number) => m <= 0 || (!!o.montantMinimum && m < o.montantMinimum)
  const renvoi = ids.length > 0 && ids.every((id) => id in echecs)

  const basculer = (id: string) => {
    setErreur(null)
    setMontants((m) => {
      if (id in m) { const { [id]: _, ...reste } = m; return reste }
      return { ...m, [id]: o.montantDefaut }
    })
    // Montant libre sans minimum : rien à proposer, on le demande tout de suite
    if (!(id in montants) && o.montantDefaut <= 0) setEdition(id)
  }
  const toutCocher = (liste: string[]) => {
    setErreur(null)
    setMontants((m) => {
      const n = { ...m }
      liste.forEach((id) => { if (!(id in n)) n[id] = o.montantDefaut })
      return n
    })
  }
  const toutDecocher = () => setMontants({})
  const changerMontant = (id: string, v: number) => setMontants((m) => ({ ...m, [id]: v }))

  /** Montants à corriger avant l'envoi (0, ou sous le minimum) : signalés sur la ligne, rien n'est envoyé */
  const verifier = (): boolean => {
    const fautifs = ids.filter((id) => montantInvalide(montants[id] || 0))
    if (!fautifs.length) return true
    const texte = o.montantMinimum ? `Montant minimum : ${formatF(o.montantMinimum)}.` : 'Saisissez un montant.'
    setEchecs((e) => ({ ...e, ...Object.fromEntries(fautifs.map((id) => [id, { code: 'MONTANT', texte }])) }))
    setErreur('Corrigez les montants signalés.')
    return false
  }

  const envoyer = (methode: string, ok?: () => void) => {
    setErreur(null)
    if (!ids.length || !verifier()) return
    const envoyes = ids
    mutate(
      {
        tontineId: o.tontineId,
        request: {
          cycleId: o.cycleId,
          ...(o.echeanceId ? { echeanceId: o.echeanceId } : {}),
          methodePaiement: methode,
          lignes: envoyes.map((membreId) => ({ membreId, montant: montants[membreId] })),
        },
      },
      {
        onSuccess: (resultats) => {
          const reussis = resultats.filter((r) => r.succes && r.cotisationId)
          const refuses = resultats.filter((r) => !r.succes)
          if (reussis.length) {
            o.onEnregistres(Object.fromEntries(reussis.map((r) => [r.membreId, { cotisationId: r.cotisationId!, montant: r.montant ?? montants[r.membreId] }])))
          }
          const nouveaux: Record<string, EchecLot> = Object.fromEntries(refuses.map((r) => [
            r.membreId,
            erreurTontineCode(r.code ?? 'UNKNOWN', r.message, { role: 'gestionnaire', evenement: o.evenement, dateDebut: o.dateDebutPeriode }, "Ce paiement n'a pas pu être enregistré."),
          ]))
          // Restent cochés : les refusés, sauf un doublon (déjà enregistré, le renvoyer ne servirait à rien)
          const aGarder = refuses.filter((r) => r.code !== 'COTISATION_ALREADY_EXISTS').map((r) => r.membreId)
          setMontants((m) => Object.fromEntries(Object.entries(m).filter(([id]) => !envoyes.includes(id) || aGarder.includes(id))))
          setEchecs((e) => ({ ...Object.fromEntries(Object.entries(e).filter(([id]) => !envoyes.includes(id))), ...nouveaux }))
          setBilan({ enregistrees: reussis.length, montant: reussis.reduce((s, r) => s + (r.montant ?? 0), 0), echecs: refuses.length })
          ok?.()
        },
        onError: (err) => {
          setErreur(messageErreur(err, "Les paiements n'ont pas pu être enregistrés. Réessayez."))
          ok?.()
        },
      },
    )
  }

  /** Sortie du mode « Plusieurs » : tout est oublié */
  const reinitialiser = () => { setMontants({}); setEchecs({}); setBilan(null); setErreur(null); setEdition(null) }

  return {
    montants, echecs, bilan, erreur, edition, setEdition, ids, total, renvoi, isPending,
    basculer, toutCocher, toutDecocher, changerMontant, envoyer, reinitialiser,
    estCoche: (id: string) => id in montants,
  }
}

export type Lot = ReturnType<typeof useLot>

