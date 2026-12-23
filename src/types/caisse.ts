/**
 * Caisse de la tontine (B29 lot 1, caisse COMMUNE) : soldes et journal des mouvements.
 * Le backend calcule tout ; le front n'additionne rien.
 */

/** Qui voit la caisse : tous les membres, ou seulement le gestionnaire (et le super-admin) */
export type VisibiliteCaisse = 'MEMBRES' | 'GESTIONNAIRE'

export interface SoldeCaisse {
  /** totalEntrees − totalSorties (FCFA) */
  solde: number
  totalEntrees: number
  totalSorties: number
}

/** GET /v1/tontines/{id}/caisse */
export interface Caisse {
  commune: SoldeCaisse
  /** Reprise d'un cahier (B41) pas encore figée : soldes de départ pas encore entrés */
  repriseEnCours: boolean
  visibilite: VisibiliteCaisse
}

export const TYPES_MOUVEMENT = [
  'COTISATION', 'SOLDE_DEPART', 'AVANCE_GESTIONNAIRE', 'JACKPOT', 'COMMISSION_GESTIONNAIRE',
  'REMBOURSEMENT_AVANCE', 'RETRAIT', 'DISTRIBUTION', 'AJUSTEMENT',
] as const
export type TypeMouvement = typeof TYPES_MOUVEMENT[number]

export type SensMouvement = 'ENTREE' | 'SORTIE'

/** Ligne du journal (GET …/caisse/mouvements) */
export interface MouvementCaisse {
  id: string
  tontineId: string
  sens: SensMouvement
  type: TypeMouvement
  /** Toujours positif (FCFA) ; le sens dit s'il entre ou sort */
  montant: number
  /** Date de l'opération (validation, remise, gel…) */
  date: string
  membreId?: string | null
  firstName?: string | null
  lastName?: string | null
  referenceType?: string | null
  referenceId?: string | null
  /** Libellé du serveur (« Cotisation validée · tour 3 ») */
  libelle?: string | null
  creeParId?: string | null
  /** Mouvement corrigé par celui-ci (mouvement inverse) */
  inverseDe?: string | null
  /** Recréé à partir de l'historique (migration V054) */
  reconstitue?: boolean
}

/** Filtres du journal : types (répétables), période incluse (AAAA-MM-JJ) */
export interface FiltresMouvements {
  type?: TypeMouvement[]
  du?: string
  au?: string
}
