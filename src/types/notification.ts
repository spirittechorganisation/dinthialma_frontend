export enum NotificationType {
  PAIEMENT_RECU         = 'PAIEMENT_RECU',
  COTISATION_SOUMISE    = 'COTISATION_SOUMISE',
  COTISATION_VALIDEE    = 'COTISATION_VALIDEE',
  JACKPOT_DISTRIBUE     = 'JACKPOT_DISTRIBUE',
  DISTRIBUTION_FINALE   = 'DISTRIBUTION_FINALE',
  PAIEMENT_EN_RETARD    = 'PAIEMENT_EN_RETARD',
  RAPPEL_COTISATION     = 'RAPPEL_COTISATION',
  TOUR_PROCHE           = 'TOUR_PROCHE',
  CYCLE_BIENTOT_CLOTURE = 'CYCLE_BIENTOT_CLOTURE',
  CYCLE_OUVERT          = 'CYCLE_OUVERT',
  INVITATION_TONTINE    = 'INVITATION_TONTINE',
  STATUT_MEMBRE         = 'STATUT_MEMBRE',
  COTISATION_REFUSEE    = 'COTISATION_REFUSEE',
  DEMANDE_ADHESION      = 'DEMANDE_ADHESION',
  ADHESION_REFUSEE      = 'ADHESION_REFUSEE',
  /** Gestionnaire : des membres n'ont pas encore payé le tour (veille et jour de l'échéance) — B26 / B31 */
  COTISATIONS_MANQUANTES = 'COTISATIONS_MANQUANTES',
  /** Membres : échéance, rappels ou règles modifiés par le gestionnaire */
  REGLES_MODIFIEES       = 'REGLES_MODIFIEES',
  /** Gestionnaire : tout le monde a payé, le jackpot peut être remis */
  JACKPOT_PRET           = 'JACKPOT_PRET',
  /** Gestionnaire : un retard a été payé sur un tour déjà remis, complément à remettre au gagnant */
  COMPLEMENT_A_REMETTRE  = 'COMPLEMENT_A_REMETTRE',
  GAGNANTS_A_DESIGNER    = 'GAGNANTS_A_DESIGNER',
  ORDRE_BENEFICIAIRE_MODIFIE = 'ORDRE_BENEFICIAIRE_MODIFIE',
  PRIORITE_JACKPOT_DEMANDEE  = 'PRIORITE_JACKPOT_DEMANDEE',
  PRIORITE_JACKPOT_ACCORDEE  = 'PRIORITE_JACKPOT_ACCORDEE',
  PRIORITE_JACKPOT_REFUSEE   = 'PRIORITE_JACKPOT_REFUSEE',
  /** Gestionnaire : la tontine réunit les conditions pour être clôturée */
  TONTINE_PRETE_A_CLOTURER   = 'TONTINE_PRETE_A_CLOTURER',
  /** Membres actifs : la tontine vient d'être clôturée (TERMINEE) */
  TONTINE_CLOTUREE            = 'TONTINE_CLOTUREE',
  /** Membre : un retrait de son épargne a été enregistré par le gestionnaire (B42) ; lien membreId */
  RETRAIT_REMIS               = 'RETRAIT_REMIS',
  /** Gestionnaire : un membre demande un retrait de son épargne (B42 lot 2) */
  RETRAIT_DEMANDE             = 'RETRAIT_DEMANDE',
  /** Membre : sa demande de retrait est acceptée */
  RETRAIT_ACCEPTE             = 'RETRAIT_ACCEPTE',
  /** Membre : sa demande de retrait est refusée (motif dans le texte) */
  RETRAIT_REFUSE              = 'RETRAIT_REFUSE',
  /** Membres actifs : le gestionnaire a changé son numéro Wave ou Orange Money (B57) ; lien tontineId */
  NUMERO_PAIEMENT_MODIFIE     = 'NUMERO_PAIEMENT_MODIFIE',
  /** Membre : son solde de départ repris du cahier, au gel de la reprise (B41) */
  SOLDE_DEPART                = 'SOLDE_DEPART',
  /** Gestionnaire : la remise automatique à l'échéance n'a pas pu se faire (B33 lot 3) ; lien cycleId */
  REMISE_AUTO_IMPOSSIBLE      = 'REMISE_AUTO_IMPOSSIBLE',
  /** Membres : le gestionnaire a ouvert la caisse aux membres (B29) ; lien tontineId */
  CAISSE_OUVERTE              = 'CAISSE_OUVERTE',
}

export interface NotificationItem {
  id: string
  type: NotificationType
  title: string
  body: string
  read: boolean
  /** Champs absents du JSON quand non pertinents (backend non_null) */
  tontineId?: string | null
  cycleId?: string | null
  cotisationId?: string | null
  membreId?: string | null
  /** DEMANDE_ADHESION / ADHESION_REFUSEE uniquement (absent sur les notifications antérieures) */
  demandeId?: string | null
  createdAt: string
}
