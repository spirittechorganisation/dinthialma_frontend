/**
 * FR39 — Moyens de paiement et de réception (B57, B58).
 * Dinthialma ne touche jamais l'argent : en mobile money, le membre envoie au gestionnaire et le
 * gestionnaire envoie au membre. Tous les montants (somme à envoyer, frais, versé) viennent du backend.
 */

/** Moyens que le gestionnaire peut accepter (cotisations) ou proposer (réception) */
export type MoyenPaiement = 'CASH' | 'WAVE' | 'ORANGE_MONEY'

export const MOYENS: MoyenPaiement[] = ['CASH', 'WAVE', 'ORANGE_MONEY']

/** Somme à envoyer pour une cotisation, par moyen accepté (cotisation + frais de retrait OM) */
export type MontantAEnvoyer = Partial<Record<MoyenPaiement, number>>

/** Somme remise à un membre selon le moyen de réception */
export interface RemiseParMoyen {
  moyen: MoyenPaiement
  /** Montant dû avant frais */
  montantBrut: number
  /** Frais de l'opérateur retirés (Wave : 1 % plafonné ; espèces et OM : 0) */
  frais: number
  /** montantBrut − frais */
  montantVerse: number
  /** Information : ce que le membre paiera s'il retire en espèces chez l'opérateur (OM) ; 0 sinon */
  fraisRetraitMembre: number
}

/** GET /v1/public/frais-paiement/simulation (B58) */
export interface SimulationFrais {
  montant: number
  montantAEnvoyer: MontantAEnvoyer
  remise: RemiseParMoyen[]
}

/** Moyens et numéros d'une tontine (réponse, résumé « Je cotise ») */
export interface MoyensTontine {
  /** Moyens de cotisation acceptés ; absent = ancienne réponse (espèces seules) */
  moyensPaiement?: MoyenPaiement[] | null
  /** Moyens de réception proposés */
  moyensRemise?: MoyenPaiement[] | null
  /** Numéro Wave du gestionnaire, si Wave est accepté */
  numeroWave?: string | null
  numeroOrangeMoney?: string | null
  /** Absent si le montant est libre */
  montantAEnvoyer?: MontantAEnvoyer | null
}

/** Ce qu'un membre a reçu : moyen, frais et versé (absents pour une remise antérieure à B57) */
export interface MontantsRemis {
  moyenRemise?: MoyenPaiement | null
  fraisRemise?: number | null
  montantVerse?: number | null
}
