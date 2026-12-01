/**
 * Reprise d'une épargne commencée sur un cahier papier (B41 lots 1-2).
 * Contrat : api-docs.json (`RepriseRequest`, `RepriseResponse`, `Solde`, `SoldeDepart`).
 */
import type { AccountStatus, MembreStatut } from './common'

/** AUCUNE : rien de saisi ; OUVERTE : soldes modifiables ; FIGEE : à la demande, au premier retrait ou à la répartition finale */
export type StatutReprise = 'AUCUNE' | 'OUVERTE' | 'FIGEE'

/** Solde de départ d'un membre, à l'envoi (francs entiers) */
export interface SoldeReprise {
  /** tontine_membres.id */
  membreId: string
  montant: number
  note?: string
}

/** PUT /v1/tontines/{id}/reprise : remplace l'ensemble (un membre absent perd son solde de départ) */
export interface RepriseRequest {
  /** AAAA-MM-JJ, avant la date de début de la tontine */
  dateDebutReelle: string
  soldes: SoldeReprise[]
}

/** Solde de départ enregistré (cotisation VALIDE d'origine REPRISE sur le tour n° 0) */
export interface SoldeDepart {
  cotisationId: string
  membreId: string
  firstName: string
  lastName: string
  phone?: string
  accountStatus?: AccountStatus
  statutMembre?: MembreStatut
  montant: number
  note?: string | null
}

/** GET / PUT /reprise, POST /reprise/figer (gestionnaire : tous les soldes ; membre : le sien et le total) */
export interface Reprise {
  statut: StatutReprise
  dateDebutReelle: string | null
  figeeLe: string | null
  /** Tour de reprise n° 0 */
  cycleId: string | null
  total: number
  nombreMembres: number
  soldes: SoldeDepart[]
}
