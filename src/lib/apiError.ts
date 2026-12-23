/**
 * Interprétation des erreurs de l'API (B02, §2 de docs/PROMPT_ALIGNEMENT_FRONT.md).
 *
 * Toute erreur du backend porte un `code` stable dans l'enveloppe
 * `{ status, statusCode, code, message, data }`. Les écrans testent UNIQUEMENT ce code ;
 * `message` n'est jamais analysé, seulement affiché quand aucun texte front n'existe.
 */
import { isAxiosError } from 'axios'
import { listeMoyens } from './moyensPaiement'

export type ApiErrorCode =
  // Génériques
  | 'BAD_REQUEST' | 'VALIDATION_ERROR' | 'INVALID_PARAMETER' | 'MALFORMED_REQUEST'
  | 'UNAUTHORIZED' | 'FORBIDDEN' | 'NOT_FOUND' | 'METHOD_NOT_ALLOWED' | 'CONFLICT'
  | 'TOO_MANY_REQUESTS' | 'INTERNAL_ERROR' | 'UPSTREAM_ERROR'
  // Authentification / compte
  | 'INVALID_CREDENTIALS' | 'ACCOUNT_PRE_ENROLLED' | 'ACCOUNT_DISABLED' | 'SESSION_EXPIRED'
  | 'PHONE_ALREADY_USED' | 'EMAIL_ALREADY_USED' | 'PHONE_UNCHANGED'
  | 'CURRENT_PASSWORD_INVALID' | 'PASSWORD_UNCHANGED'
  // Code secret
  | 'PIN_INVALID' | 'PIN_INVALID_FORMAT' | 'PIN_TOO_SIMPLE' | 'PIN_MISMATCH' | 'PIN_NOT_CONFIGURED'
  | 'PIN_EXPIRED' | 'PIN_LOCKED' | 'PIN_SESSION_EXPIRED' | 'PIN_DISABLED'
  // Codes SMS
  | 'OTP_INVALID' | 'OTP_EXPIRED' | 'OTP_NOT_VERIFIED' | 'OTP_RATE_LIMITED' | 'OTP_TOO_MANY_ATTEMPTS'
  // Tontines / membres / adhésions
  | 'MEMBER_ALREADY_IN_TONTINE' | 'JACKPOT_POSITION_TAKEN' | 'MEMBER_NAME_REQUIRED' | 'MEMBER_IDENTIFIER_REQUIRED'
  | 'TONTINE_FULL' | 'TONTINE_NOT_OPEN' | 'DEMANDE_DEJA_EN_ATTENTE' | 'DEMANDE_NOT_PENDING'
  // Cotisations / tours
  | 'COTISATION_ALREADY_EXISTS' | 'NO_CYCLE_IN_PROGRESS' | 'AMOUNT_BELOW_MINIMUM' | 'AMOUNT_MISMATCH'
  | 'COTISATION_NOT_EDITABLE' | 'COTISATION_NOT_PENDING' | 'CYCLE_ALREADY_IN_PROGRESS'
  | 'DESIGNATION_EN_ATTENTE'
  // Rythme, échéances, remise du jackpot (B26, B32, B33)
  | 'RYTHME_INVALIDE' | 'JOUR_ECHEANCE_INVALIDE' | 'HEURE_ECHEANCE_INVALIDE' | 'RYTHME_NON_MODIFIABLE'
  | 'ECHEANCE_NON_MODIFIABLE' | 'COTISATIONS_PAR_TOUR_INVALIDE' | 'COTISATIONS_PAR_TOUR_NON_MODIFIABLE'
  | 'ECHEANCE_INTROUVABLE' | 'ECHEANCE_NON_OUVERTE' | 'REGULARISATION_IMPOSSIBLE'
  | 'REMISE_JACKPOT_INCOMPLETE' | 'MODE_REMISE_INDISPONIBLE' | 'REMISE_AUTOMATIQUE_NON_DISPONIBLE'
  // Garde-fous de date et membres non actifs (B44 à B47) : textes avec date dans lib/periodes
  | 'DATE_DEBUT_PASSEE' | 'TOUR_NON_COMMENCE' | 'CLOTURE_FINALE_PREMATUREE' | 'MEMBRE_INACTIF'
  // Retraits d'une épargne et répartition finale (B42, B51) : textes avec montants dans lib/retraits
  | 'RETRAIT_SOLDE_INSUFFISANT' | 'RETRAIT_COTISATIONS_EN_ATTENTE' | 'RETRAIT_INTERDIT' | 'MEMBRE_SOLDE'
  | 'RETRAIT_NON_ANNULABLE' | 'RETRAIT_NON_DISPONIBLE' | 'DISTRIBUTION_NON_FAITE' | 'REGLE_RETRAIT_NON_MODIFIABLE'
  | 'RETRAIT_DEJA_EN_COURS' | 'RETRAIT_NOT_PENDING'
  // Reprise d'une épargne commencée sur un cahier (B41)
  | 'REPRISE_NON_AUTORISEE' | 'REPRISE_FIGEE' | 'REPRISE_DATE_INVALIDE' | 'TOUR_DE_REPRISE'
  | 'REPRISE_FICHIER_INVALIDE' | 'REPRISE_IMPORT_REJETE' | 'REPRISE_DEJA_SAISIE' | 'FICHIER_TROP_VOLUMINEUX'
  // Moyens de paiement et de réception (B57)
  | 'METHODE_NON_ACCEPTEE' | 'MOYEN_REMISE_NON_ACCEPTE' | 'MOYENS_NON_MODIFIABLES'
  // Caisse de la tontine (B29)
  | 'CAISSE_NON_VISIBLE' | 'VISIBILITE_CAISSE_NON_MODIFIABLE'
  // Commissions (B30)
  | 'COMMISSION_ALREADY_EXISTS' | 'COMMISSION_PERCENTAGE_TOO_HIGH'
  // Clôture de tontine (B33 / TERMINEE)
  | 'TONTINE_NON_CLOTURABLE' | 'TONTINE_CLOTURE_A_CONFIRMER'
  // Priorités de jackpot
  | 'PRIORITE_NON_DISPONIBLE' | 'MEMBRE_NON_ELIGIBLE_JACKPOT' | 'PRIORITE_DEJA_ACTIVE'
  // Console
  | 'CODE_LIST_SYSTEM_VALUE'
  // Côté front
  | 'NETWORK_ERROR' | 'UNKNOWN'

export interface ParsedApiError {
  code: ApiErrorCode
  status: number | null
  /** Message lisible renvoyé par le serveur (affiché tel quel si le code n'a pas de texte front) */
  serverMessage: string
  /** PIN_LOCKED : secondes avant de pouvoir réessayer (data.retryAfterSeconds) */
  retryAfterSeconds: number | null
}

export function parseApiError(err: unknown): ParsedApiError {
  if (!isAxiosError(err)) return { code: 'UNKNOWN', status: null, serverMessage: '', retryAfterSeconds: null }
  if (!err.response) return { code: 'NETWORK_ERROR', status: null, serverMessage: '', retryAfterSeconds: null }
  const body = err.response.data as { code?: unknown; message?: unknown; data?: { retryAfterSeconds?: unknown } } | undefined
  const retry = Number(body?.data?.retryAfterSeconds)
  return {
    code: typeof body?.code === 'string' && body.code ? (body.code as ApiErrorCode) : 'UNKNOWN',
    status: err.response.status,
    serverMessage: typeof body?.message === 'string' ? body.message : '',
    retryAfterSeconds: Number.isFinite(retry) && retry > 0 ? retry : null,
  }
}

/** Détails structurés de l'erreur (`data` de l'enveloppe), ou null : ex. `data.solde` de RETRAIT_SOLDE_INSUFFISANT */
export function donneesErreur(err: unknown): Record<string, unknown> | null {
  if (!isAxiosError(err) || !err.response) return null
  const data = (err.response.data as { data?: unknown } | undefined)?.data
  return data && typeof data === 'object' && !Array.isArray(data) ? (data as Record<string, unknown>) : null
}

/** Textes front par défaut ; un code absent d'ici affiche le message du serveur. */
const TEXTES: Partial<Record<ApiErrorCode, string>> = {
  NETWORK_ERROR: 'Pas de connexion. Vérifiez votre réseau et réessayez.',
  INTERNAL_ERROR: 'Service momentanément indisponible, réessayez.',
  UPSTREAM_ERROR: 'Service momentanément indisponible, réessayez.',
  FORBIDDEN: 'Accès refusé.',
  NOT_FOUND: 'Introuvable : la ressource a peut-être été supprimée.',
  TOO_MANY_REQUESTS: 'Trop de tentatives. Réessayez dans quelques instants.',
  INVALID_CREDENTIALS: 'Numéro ou mot de passe incorrect.',
  ACCOUNT_DISABLED: 'Votre compte est désactivé. Contactez le support.',
  SESSION_EXPIRED: 'Votre session a expiré. Reconnectez-vous.',
  PHONE_ALREADY_USED: 'Ce numéro a déjà un compte.',
  EMAIL_ALREADY_USED: 'Cet email est déjà utilisé.',
  PHONE_UNCHANGED: "C'est déjà votre numéro.",
  CURRENT_PASSWORD_INVALID: 'Mot de passe actuel incorrect.',
  PASSWORD_UNCHANGED: "Le nouveau mot de passe doit être différent de l'ancien.",
  PIN_INVALID: 'Code secret incorrect.',
  PIN_INVALID_FORMAT: 'Le code secret doit comporter 6 chiffres.',
  PIN_TOO_SIMPLE: 'Code trop simple. Évitez 123456 ou 000000.',
  PIN_MISMATCH: 'Les deux codes ne correspondent pas.',
  PIN_EXPIRED: 'Votre code secret a expiré. Choisissez-en un nouveau.',
  PIN_SESSION_EXPIRED: 'Reconnectez-vous avec votre mot de passe.',
  OTP_INVALID: 'Code incorrect.',
  OTP_EXPIRED: 'Code expiré. Demandez-en un nouveau.',
  OTP_NOT_VERIFIED: 'Vérifiez d’abord le code reçu par SMS.',
  // SE07 (FR31) : textes avec délai dans lib/securite
  OTP_TOO_MANY_ATTEMPTS: 'Trop d’essais avec ce code. Demandez un nouveau code.',
  PIN_DISABLED: 'Trop d’essais : votre code a été désactivé. Reconnectez-vous avec votre mot de passe.',
  MEMBER_ALREADY_IN_TONTINE: 'Déjà membre de cette tontine.',
  JACKPOT_POSITION_TAKEN: 'Cette position est déjà prise. Choisissez-en une autre.',
  MEMBER_IDENTIFIER_REQUIRED: 'Ajout impossible : identifiant du membre manquant.',
  MEMBER_NAME_REQUIRED: 'Numéro inconnu : indiquez le prénom et le nom.',
  TONTINE_FULL: 'La tontine est complète.',
  TONTINE_NOT_OPEN: "Cette tontine n'accepte pas de nouveaux membres pour le moment.",
  DEMANDE_DEJA_EN_ATTENTE: 'Vous avez déjà envoyé une demande.',
  DEMANDE_NOT_PENDING: 'Cette demande a déjà été traitée.',
  COTISATION_ALREADY_EXISTS: 'Un paiement existe déjà pour cette cotisation.',
  RYTHME_INVALIDE: 'Ce rythme de cotisation n’est pas accepté.',
  JOUR_ECHEANCE_INVALIDE: 'Ce jour limite ne correspond pas au rythme choisi.',
  HEURE_ECHEANCE_INVALIDE: 'Heure limite invalide.',
  RYTHME_NON_MODIFIABLE: 'Le rythme ne peut plus être modifié : la tontine a démarré.',
  ECHEANCE_NON_MODIFIABLE: 'La tontine est terminée : l’échéance ne peut plus être modifiée.',
  COTISATIONS_PAR_TOUR_INVALIDE: 'Nombre de cotisations par tour invalide.',
  COTISATIONS_PAR_TOUR_NON_MODIFIABLE: 'Le nombre de cotisations par tour ne peut plus être modifié : la tontine a démarré.',
  ECHEANCE_INTROUVABLE: 'Cette cotisation est introuvable. Actualisez la page.',
  ECHEANCE_NON_OUVERTE: 'Cette cotisation n’est pas encore ouverte au paiement.',
  REGULARISATION_IMPOSSIBLE: 'Ce retard ne peut pas être payé ici. Contactez votre gestionnaire.',
  REMISE_JACKPOT_INCOMPLETE: 'Le jackpot n’est pas complet : attendez les retardataires ou choisissez une autre option.',
  MODE_REMISE_INDISPONIBLE: 'Cette option de remise n’est pas possible pour ce tour.',
  REMISE_AUTOMATIQUE_NON_DISPONIBLE: 'La remise automatique n’existe que pour une tontine « chacun son tour ».',
  COMMISSION_ALREADY_EXISTS: 'Cette commission existe déjà.',
  COMMISSION_PERCENTAGE_TOO_HIGH: 'La commission ne peut pas dépasser 100 %.',
  // Moyens de paiement (B57) : la liste des moyens (data.moyensAcceptes) est ajoutée par messageErreur
  METHODE_NON_ACCEPTEE: 'Ce moyen n’est pas accepté dans cette tontine.',
  CAISSE_NON_VISIBLE: 'La caisse de cette tontine n’est visible que du gestionnaire.',
  VISIBILITE_CAISSE_NON_MODIFIABLE: 'La caisse est déjà ouverte aux membres : ce choix est définitif.',
  MOYEN_REMISE_NON_ACCEPTE: 'Ce moyen de réception n’est pas proposé dans cette tontine.',
  MOYENS_NON_MODIFIABLES: 'Les moyens de paiement sont fixés au démarrage de la tontine : ils ne peuvent plus changer.',
  // Règle de retrait fixée au démarrage (B56)
  REGLE_RETRAIT_NON_MODIFIABLE: 'La règle de retrait est fixée au démarrage de l’épargne : elle ne peut plus changer.',
  // Demandes de retrait (B42 lot 2) ; les autres codes de retrait ont leur texte dans lib/retraits
  RETRAIT_DEJA_EN_COURS: 'Vous avez déjà une demande de retrait en cours.',
  RETRAIT_NOT_PENDING: 'Cette demande a déjà été traitée : la liste est à jour.',
  DESIGNATION_EN_ATTENTE: 'Désignez d’abord le gagnant du tour précédent.',
  NO_CYCLE_IN_PROGRESS: "Le tour n'est pas en cours.",
  AMOUNT_BELOW_MINIMUM: 'Montant inférieur au minimum.',
  AMOUNT_MISMATCH: 'Le montant doit être égal au montant fixé.',
  COTISATION_NOT_EDITABLE: "Ce paiement ne peut plus être modifié.",
  COTISATION_NOT_PENDING: 'Ce paiement a déjà été traité.',
  CYCLE_ALREADY_IN_PROGRESS: "Un tour est déjà en cours : clôturez-le d'abord.",
  CODE_LIST_SYSTEM_VALUE: 'Valeur système : suppression impossible.',
  // Reprise du cahier (B41)
  REPRISE_NON_AUTORISEE: 'La reprise du cahier n’existe que pour une épargne en cours.',
  REPRISE_FIGEE: 'La reprise du cahier est figée : les soldes ne sont plus modifiables.',
  REPRISE_DATE_INVALIDE: 'La date du cahier doit être antérieure à la date de début de l’épargne.',
  TOUR_DE_REPRISE: 'Aucun paiement sur la reprise du cahier : choisissez une période de l’épargne.',
  REPRISE_FICHIER_INVALIDE: 'Fichier illisible : enregistrez le cahier en CSV (colonnes telephone, date, montant, note).',
  REPRISE_IMPORT_REJETE: 'Des lignes sont à corriger : rien n’a été importé.',
  REPRISE_DEJA_SAISIE: 'Le cahier est déjà reporté dans cette épargne.',
  FICHIER_TROP_VOLUMINEUX: 'Fichier trop gros : 1 Mo et 10 000 lignes au plus.',
  // Clôture tontine
  TONTINE_NON_CLOTURABLE: "Cette tontine ne peut pas être clôturée pour le moment.",
  TONTINE_CLOTURE_A_CONFIRMER: "Des points restent en suspens. Vérifiez et confirmez la clôture.",
  // Priorités de jackpot
  PRIORITE_NON_DISPONIBLE: "Aucun tour à venir n'est disponible pour une priorité.",
  MEMBRE_NON_ELIGIBLE_JACKPOT: "Ce membre ne peut pas recevoir la priorité (a déjà reçu son jackpot).",
  PRIORITE_DEJA_ACTIVE: "Une priorité est déjà accordée pour ce membre sur ce tour.",
}

/** Texte à afficher pour une erreur ; `repli` si ni texte front ni message serveur. */
/**
 * Texte d'un code d'erreur reçu hors d'une erreur HTTP (ex. une ligne refusée d'une saisie groupée, B49) :
 * texte front, sinon message du serveur, sinon `repli`.
 */
export function texteCode(code: string, serverMessage?: string | null, repli = 'Une erreur est survenue. Réessayez.'): string {
  return TEXTES[code as ApiErrorCode] ?? (serverMessage || repli)
}

export function messageErreur(err: unknown, repli = 'Une erreur est survenue. Réessayez.'): string {
  const { code, serverMessage } = parseApiError(err)
  if (code === 'METHODE_NON_ACCEPTEE' || code === 'MOYEN_REMISE_NON_ACCEPTE') {
    const moyens = donneesErreur(err)?.moyensAcceptes
    if (Array.isArray(moyens) && moyens.length) {
      const liste = listeMoyens(moyens.filter((m): m is string => typeof m === 'string'))
      return `${TEXTES[code]} ${code === 'METHODE_NON_ACCEPTEE' ? 'Moyens acceptés' : 'Moyens proposés'} : ${liste}.`
    }
  }
  return TEXTES[code] ?? (serverMessage || repli)
}
