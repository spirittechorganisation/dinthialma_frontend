/**
 * FR38 — Scénarios de création décrits par les choix du gestionnaire, indépendamment des écrans.
 * Ils pilotent l'assistant (CreerTontinePage.fr38-corps.test.tsx) pour prouver que le corps envoyé à
 * POST /v1/tontines est exactement celui de l'assistant d'avant FR38 pour les mêmes choix.
 * Horloge des tests : 20/11/2026 à 10h, heure de Dakar.
 */

export interface ScenarioCreation {
  nom: string
  /** Libellé de l'objectif (étape « Pour quoi cotisez-vous ? ») */
  objectif: string
  /** « Autre chose » : type choisi */
  typeAutre?: 'Chacun son tour' | 'Pour un événement'
  /** Touches du pavé pour le montant, après effacement (rotative, ou épargne à montant fixe) */
  montant?: string[]
  /** Épargne : montant libre, minimum facultatif */
  libre?: { minimum?: string }
  /**
   * Rythme choisi (bouton Jour, Semaine ou Mois), s'il diffère de celui proposé par l'objectif.
   * Avant FR38 : nombre de crans « Rythme plus court » (4 depuis « Chaque mois » = « Chaque semaine », 8 = « Chaque jour »).
   */
  rythme?: 'Jour' | 'Semaine' | 'Mois'
  /** Jour limite : semaine (libellé « dimanche ») ou mois (valeur de la liste, ex. « 5 » ou « DERNIER ») */
  jourSemaine?: string
  jourMois?: string
  /** Heure limite (libellé du bouton : « 12h », « 18h », « 20h ») */
  heure?: string
  /** Épargne : date de l'événement (AAAA-MM-JJ) */
  dateEvenement?: string
  /** Rotative : clics sur + depuis 10 membres, 1 cotisation par tour, 1 gagnant */
  membresEnPlus?: number
  cotisationsEnPlus?: number
  gagnantsEnPlus?: number
  /** Rotative : valeur de la liste ORDRE_BENEFICIAIRE (ROTATION, ALEATOIRE, MANUEL, HYBRIDE) */
  ordre?: string
  modeCycle?: 'AUTOMATIQUE' | 'MANUEL'
  declenchement?: 'FIN_DU_TOUR' | 'TOUS_PAYES'
  ouverture?: 'A_LA_DATE' | 'A_LA_REMISE'
  remiseAuto?: boolean
  description?: string
  /** Épargne : « Non » à la question des retraits */
  retraitsInterdits?: boolean
  commission?: { type: 'POURCENTAGE_JACKPOT' | 'FRAIS_FIXES_PAR_CYCLE' | 'FRAIS_ADHESION'; valeur: string }
  /** Nom saisi (remplace le nom proposé par l'objectif) */
  nomTontine?: string
}

export const SCENARIOS: ScenarioCreation[] = [
  { nom: 'rotative, valeurs par défaut', objectif: 'Tontine classique' },
  {
    nom: 'rotative entièrement personnalisée',
    objectif: 'Tontine classique', montant: ['1', '0', '000'], rythme: 'Semaine', jourSemaine: 'dimanche', heure: '20h',
    membresEnPlus: 2, cotisationsEnPlus: 1, gagnantsEnPlus: 1, ordre: 'ALEATOIRE', modeCycle: 'MANUEL',
    declenchement: 'TOUS_PAYES', ouverture: 'A_LA_REMISE', remiseAuto: true, description: 'Entre amis du quartier',
    commission: { type: 'POURCENTAGE_JACKPOT', valeur: '2,5' }, nomTontine: 'Tontine des amis',
  },
  {
    nom: 'rotative : ordre mixte, tours démarrés à la main ouverts à leur date, frais fixes',
    objectif: 'Business', jourSemaine: 'lundi', ordre: 'HYBRIDE', modeCycle: 'MANUEL', ouverture: 'A_LA_DATE',
    commission: { type: 'FRAIS_FIXES_PAR_CYCLE', valeur: '1000' },
  },
  {
    nom: 'rotative : je choisis, tours automatiques ouverts à la remise, frais d’adhésion, jour du mois',
    objectif: 'Famille', jourMois: '5', heure: '18h', ordre: 'MANUEL', ouverture: 'A_LA_REMISE',
    commission: { type: 'FRAIS_ADHESION', valeur: '500' },
  },
  {
    nom: 'épargne à montant fixe, retraits interdits, commission en %',
    objectif: 'Mariage', montant: ['5', '000'], dateEvenement: '2027-06-15', retraitsInterdits: true,
    commission: { type: 'POURCENTAGE_JACKPOT', valeur: '3' },
  },
  {
    nom: 'épargne journalière à montant libre avec minimum',
    objectif: 'Tabaski', libre: { minimum: '2000' }, rythme: 'Jour', heure: '12h', dateEvenement: '2026-12-31',
    nomTontine: 'Épargne Tabaski',
  },
  { nom: '« Autre chose » → événement', objectif: 'Autre chose', typeAutre: 'Pour un événement', dateEvenement: '2027-03-01', montant: ['2', '000'] },
  { nom: '« Autre chose » → chacun son tour', objectif: 'Autre chose', typeAutre: 'Chacun son tour', membresEnPlus: 1 },
]
