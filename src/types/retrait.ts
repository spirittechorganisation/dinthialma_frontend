/**
 * Retraits anticipés d'une épargne (B42, lot 1) et répartition finale relisible (B51).
 * Contrat : api-docs.json (`Saisir`, `RetraitEpargneResponse`, `SoldeEpargneResponse`, `DistributionFinaleResponse`).
 */
import type { MembreStatut } from '@/types/common'
import type { MoyenPaiement, MontantsRemis, RemiseParMoyen } from '@/types/paiement'

export type NatureRetrait = 'PARTIEL' | 'TOTAL'
export type StatutRetrait = 'DEMANDE' | 'ACCEPTE' | 'REMIS' | 'REFUSE' | 'ANNULE'
/** Règle de retrait d'une épargne (événementielle) ; une rotative est toujours INTERDIT */
export type RegleRetrait = 'LIBRE' | 'INTERDIT'

/** POST /v1/tontines/{id}/retraits/admin : retrait déjà remis, saisi par le gestionnaire */
export interface SaisirRetraitRequest {
  membreId: string
  nature: NatureRetrait
  /** Obligatoire en PARTIEL (≤ solde) ; en TOTAL, absent ou égal au solde */
  montant?: number
  /** B57 : facultatif, parmi les moyens de réception ; absent = moyen préféré du membre */
  methodePaiement?: MoyenPaiement
  referenceTransaction?: string
  motif?: string
  /** Date-heure locale de Dakar, sans fuseau (« 2026-11-22T12:00:00 ») ; absente = maintenant */
  dateRemise?: string
}

/** POST /v1/tontines/{id}/retraits : demande du membre, pour lui-même (B42 lot 2) */
export interface DemanderRetraitRequest {
  nature: NatureRetrait
  /** PARTIEL seulement (francs entiers, ≤ solde) ; TOTAL = tout le solde */
  montant?: number
  /** Facultatif, visible du gestionnaire */
  motif?: string
}

/** PUT …/retraits/{rid}/remettre : depuis DEMANDE ou ACCEPTE */
export interface RemettreRetraitRequest {
  /** B57 : facultatif ; absent = moyen préféré du membre, sinon espèces, sinon le premier proposé */
  methodePaiement?: MoyenPaiement
  referenceTransaction?: string
  /** Date-heure locale de Dakar, sans fuseau ; absente = maintenant */
  dateRemise?: string
}

export interface Retrait {
  id: string
  tontineId: string
  membreId: string
  userId?: string
  firstName: string
  lastName: string
  nature: NatureRetrait
  montant: number
  frais: number
  /** B57 : frais de l'opérateur retirés de la somme remise ; absent avant la remise */
  fraisRemise?: number | null
  /** B57 : montant − fraisRemise ; absent avant la remise */
  montantVerse?: number | null
  statut: StatutRetrait
  origine: 'MEMBRE' | 'GESTIONNAIRE'
  /** Vide tant qu'une demande n'est pas remise */
  methodePaiement: string | null
  referenceTransaction?: string | null
  motif?: string | null
  /** null tant qu'une demande n'est pas remise */
  dateRemise: string | null
  motifAnnulation?: string | null
  dateAnnulation?: string | null
  /** Demande acceptée (B42 lot 2) */
  dateAcceptation?: string | null
  /** Demande refusée : motif transmis au membre */
  motifRefus?: string | null
  dateRefus?: string | null
  /** Solde du membre après la création ou l'annulation ; absent dans les listes */
  soldeRestant?: number | null
  createdAt: string
}

/** GET /v1/tontines/{id}/membres/{mid}/solde */
export interface SoldeEpargne {
  membreId: string
  totalCotiseValide: number
  totalRetire: number
  solde: number
  /** Date du retrait total : membre soldé ; null sinon */
  soldeLe: string | null
  /** B57 : moyen appliqué par défaut à un retrait */
  moyenRemise?: MoyenPaiement | null
  /** B57 : brut, frais et versé pour un retrait de tout le solde, par moyen proposé */
  moyensRemise?: RemiseParMoyen[] | null
}

/** Ligne de la répartition finale (B51) */
export interface LigneDistribution extends MontantsRemis {
  membreId: string
  userId?: string
  firstName: string
  lastName: string
  phone?: string
  statutMembre?: MembreStatut
  montantCotise: number
  montantCommission: number
  montantRetire: number
  montantNet: number
}

/** GET /v1/tontines/{id}/distribution : le gestionnaire voit toutes les lignes, un membre la sienne */
export interface DistributionFinale {
  tontineId: string
  cycleId: string
  dateDistribution: string
  nombreMembres: number
  totalCotise: number
  totalCommission: number
  totalRetire: number
  totalNet: number
  /** B57 : total des frais d'opérateur retirés des parts versées */
  totalFraisRemise?: number | null
  lignes: LigneDistribution[]
}
