/**
 * Journal des envois WhatsApp / SMS (B59 R6) : un essai par ligne, consulté par le SUPER_ADMIN.
 * Contrat : api-docs.json (`EnvoiMessageResponse`, GET /v1/admin/envois). Jamais le texte ; numéro masqué.
 */
export const STATUTS_ENVOI = ['ENVOYE', 'ECHEC', 'IGNORE', 'SIMULE'] as const
export type StatutEnvoi = (typeof STATUTS_ENVOI)[number]

export const CANAUX_ENVOI = ['WHATSAPP', 'SMS'] as const
export type CanalEnvoi = (typeof CANAUX_ENVOI)[number]

export const FAMILLES_ENVOI = ['OTP', 'INVITATION', 'JACKPOT', 'COTISATION', 'RAPPEL'] as const
export type FamilleEnvoi = (typeof FAMILLES_ENVOI)[number]

export interface EnvoiMessage {
  id: string
  /** Date et heure de l'essai */
  createdAt: string
  canal: CanalEnvoi
  /** null = message libre */
  famille: FamilleEnvoi | null
  /** Nature du message (OTP, JACKPOT, RAPPEL_ECHEANCE…) */
  type: string
  statut: StatutEnvoi
  /** Type d'erreur ou motif court */
  erreur: string | null
  dureeMs: number | null
  /** null si le numéro n'est pas en base */
  userId: string | null
  nomComplet: string | null
  /** Numéro masqué (221*******01) */
  telephone: string | null
  tontineId: string | null
}

/** Filtres cumulables ; `du` / `au` inclus (AAAA-MM-JJ, heure de Dakar) */
export interface FiltresEnvois {
  statut?: StatutEnvoi[]
  canal?: CanalEnvoi
  famille?: FamilleEnvoi
  /** Numéro du destinataire, avec ou sans « + » */
  telephone?: string
  du?: string
  au?: string
}
