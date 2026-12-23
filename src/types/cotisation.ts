import { CotisationStatut, MembreInfo, ValideurInfo, AccountStatus, MembreStatut } from './common'

// ─── Qui a enregistré la cotisation ──────────────────────────────────────────
export interface EnregistreParInfo {
  id: string
  firstName: string
  lastName: string
  phone: string
}

/** Payée avant l'échéance ou non — distincte du statut (EN_RETARD = non validée à la clôture) */
export type Ponctualite = 'A_TEMPS' | 'EN_RETARD' | 'NON_DECLAREE' | 'REPRISE'

/** Qui a créé la cotisation (B41) : le membre, le gestionnaire, ou la reprise du cahier (solde de départ) */
export type OrigineCotisation = 'DECLARATION' | 'SAISIE' | 'REPRISE'

// ─── Réponse cotisation ───────────────────────────────────────────────────────
export interface Cotisation {
  id: string
  tontineId: string
  tontineNom?: string
  cycleId: string
  numeroCycle?: number
  /** Échéance du tour couverte par ce paiement (B32) */
  echeanceId?: string
  numeroEcheance?: number
  echeanceAt?: string
  ponctualite?: Ponctualite
  /** B41 : absent sur les anciennes réponses */
  origine?: OrigineCotisation
  membre: MembreInfo
  montant: number
  methodePaiement: string
  referenceTransaction?: string
  statut: CotisationStatut
  note?: string
  dateValidation?: string
  validePar?: ValideurInfo
  enregistrePar?: EnregistreParInfo
  /** Statut REFUSE : motif, auteur et date du refus */
  motifRefus?: string
  refusePar?: ValideurInfo
  dateRefus?: string
  createdAt: string
  updatedAt: string
}

// ─── Requête enregistrement cotisation (par le membre) ────────────────────────
export interface RecordCotisationRequest {
  cycleId: string
  /** Facultatif : par défaut l'échéance en cours ; à renseigner pour régulariser une échéance passée */
  echeanceId?: string
  montant: number
  methodePaiement?: string
  referenceTransaction?: string
  note?: string
}

// ─── Requête enregistrement admin d'une cotisation ───────────────────────────
export interface AdminRecordCotisationRequest {
  membreId: string
  cycleId: string
  /** Facultatif : par défaut l'échéance en cours ; à renseigner pour régulariser une échéance passée */
  echeanceId?: string
  montant: number
  methodePaiement?: string
  referenceTransaction?: string
  note?: string
}

// ─── Saisie groupée des encaissements (B49) ──────────────────────────────────
export interface SaisieGroupeeLigne {
  membreId: string
  /** Défaut backend : montant de la tontine ; le front l'envoie toujours (montant affiché) */
  montant?: number
  methodePaiement?: string
  referenceTransaction?: string
  note?: string
}

export interface SaisieGroupeeRequest {
  cycleId: string
  /** Facultatif : échéance en cours par défaut ; à renseigner pour un retard */
  echeanceId?: string
  /** Moyen commun au lot */
  methodePaiement?: string
  /** Facultatif : maintenant */
  datePaiement?: string
  /** 1 à 100 lignes par envoi */
  lignes: SaisieGroupeeLigne[]
}

export interface SaisieGroupeeResultat {
  /** Rang de la ligne dans la requête (à partir de 1) */
  ligne: number
  membreId: string
  succes: boolean
  cotisationId?: string | null
  statut?: string | null
  montant?: number | null
  /** Code stable en cas d'échec : COTISATION_ALREADY_EXISTS, MEMBRE_INACTIF, ECHEANCE_NON_OUVERTE… */
  code?: string | null
  message?: string | null
}

export interface SaisieGroupeeResponse {
  total: number
  enregistrees: number
  echecs: number
  montantTotal: number
  resultats: SaisieGroupeeResultat[]
}

// ─── Détail d'une échéance dans le récap d'un tour ───────────────────────────
export interface EcheanceRecap {
  echeanceId: string
  numero: number
  echeanceAt: string
  /** Ouverte au paiement (due à ce jour) */
  ouverte: boolean
  cotisationId?: string | null
  statutCotisation?: CotisationStatut | null
  montant?: number | null
  ponctualite?: Ponctualite
}

// ─── Requête modification cotisation (PATCH — seuls les champs envoyés sont mis à jour) ──
export interface UpdateCotisationRequest {
  montant?: number
  methodePaiement?: string
  referenceTransaction?: string
  note?: string
}

// ─── Récap d'un cycle : une ligne par membre (GET .../cotisations/recap/{cycleId}) ─
export interface CycleRecapLigne {
  membreId: string
  userId: string
  firstName: string
  lastName: string
  phone: string
  accountStatus?: AccountStatus
  statutMembre: MembreStatut
  ordreJackpot: number | null
  /** null = le membre n'a rien soumis pour ce cycle */
  cotisationId: string | null
  montant: number | null
  methodePaiement: string | null
  referenceTransaction?: string | null
  note?: string | null
  statutCotisation: CotisationStatut | null
  dateValidation: string | null
  cotisationCreatedAt?: string | null
  enregistrePar?: EnregistreParInfo | null
  ponctualite?: Ponctualite
  /** Échéance de référence des champs de cotisation ci-dessus (B32) */
  echeanceId?: string
  numeroEcheance?: number
  echeanceAt?: string
  nombreEcheances?: number
  /** Échéances déjà ouvertes au paiement (en cours comprise) */
  echeancesDues?: number
  /** Échéances couvertes par un paiement validé */
  echeancesPayees?: number
  echeances?: EcheanceRecap[]
}

// ─── Total cotisé par membre (GET .../cotisations/recap-total) ─────────────────
export interface MembreTotalCotisation {
  membreId: string
  userId?: string
  firstName: string
  lastName: string
  phone: string
  accountStatus?: AccountStatus
  statutMembre: MembreStatut
  ordreJackpot: number | null
  totalCotise: number
  nombreCotisationsValidees: number
  /** Épargne (B42) : retraits remis, solde = cotisé − retiré, date du retrait total ; absents en rotative */
  totalRetire?: number | null
  solde?: number | null
  soldeLe?: string | null
}
