/**
 * Reprise d'une épargne commencée sur un cahier papier (B41 lots 1-3).
 * Contrat : api-docs.json (`RepriseRequest`, `RepriseResponse`, `Solde`, `SoldeDepart`, `RepriseImportResponse`).
 */
import type { AccountStatus, MembreStatut } from './common'

/** AUCUNE : rien de saisi ; OUVERTE : soldes modifiables ; FIGEE : à la demande, au premier retrait ou à la répartition finale */
export type StatutReprise = 'AUCUNE' | 'OUVERTE' | 'FIGEE'

/** SOLDES : un solde par membre ; IMPORT : versements importés ligne par ligne (lot 3). Jamais les deux. */
export type ModeReprise = 'SOLDES' | 'IMPORT'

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
  /** Versements importés (1 en SOLDES) */
  nombreLignes?: number
  /** Premier et dernier versement importés ; null en SOLDES */
  premiereDate?: string | null
  derniereDate?: string | null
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
  /** null sans ligne de reprise (absent avant le lot 3) */
  mode?: ModeReprise | null
  /** Une ligne par membre en SOLDES, une par versement en IMPORT */
  nombreLignes?: number
  soldes: SoldeDepart[]
}

/** Motif du rejet d'une ligne du cahier importé */
export type MotifRejetCahier =
  | 'CHAMP_MANQUANT' | 'TELEPHONE_INVALIDE' | 'MEMBRE_INCONNU' | 'MEMBRE_AMBIGU' | 'DATE_INVALIDE'
  | 'DATE_NON_ANTERIEURE' | 'DATE_FUTURE' | 'MONTANT_INVALIDE' | 'NOTE_TROP_LONGUE' | 'DOUBLON'

/** Une ligne du fichier et son sort */
export interface LigneCahier {
  /** Ligne dans le fichier (l'en-tête est la ligne 1) */
  numero: number
  /** Tel qu'écrit dans le fichier */
  telephone?: string | null
  membreId?: string | null
  firstName?: string | null
  lastName?: string | null
  date?: string | null
  montant?: number | null
  note?: string | null
  acceptee: boolean
  motif?: MotifRejetCahier | null
  /** Explication lisible du rejet */
  message?: string | null
}

/**
 * POST /reprise/import : rapport (simulation, ou import fait). Tout ou rien : une ligne rejetée et rien n'est
 * écrit (400 REPRISE_IMPORT_REJETE, ce rapport dans `data`).
 */
export interface RapportImportCahier {
  simulation: boolean
  importe: boolean
  nombreLignes: number
  lignesAcceptees: number
  lignesRejetees: number
  total: number
  nombreMembres: number
  premiereDate: string | null
  derniereDate: string | null
  lignes: LigneCahier[]
}
