/**
 * FR38 — Écrans de l'assistant « Créer une tontine » : le moins d'écrans possible, chacun sans défilement,
 * et la même forme pour tous les types de tontine :
 * 1. Pour quoi cotisez-vous ?  2. Objectif (ou type, « Autre chose »)  3. Combien et à quel rythme ?
 * 4. Rotative : membres et calendrier ; épargne : jusqu'à quand ? (avec la règle de retrait, FR36)
 * 5. Rotative seulement : le jackpot et les réglages des tours
 * 6. Commission (valeur au pavé sur le même écran)
 * 7. FR39 : « Comment les membres paient ? »  8. FR39 : « Comment reçoivent-ils l'argent ? »
 * 9. FR07 : « Qui voit la caisse ? »  10. Récapitulatif et nom
 * Épargne : 9 écrans ; rotative : 10.
 * « Personnaliser » (rotative) ajoute gagnants, ouverture des tours et remise du jackpot.
 */
export type EtapeCreation =
  | 'categorie' | 'objectif' | 'type'
  | 'montant' | 'quand'
  | 'jackpot' | 'gagnants' | 'ouverture' | 'remise'
  | 'commission' | 'paiement' | 'reception' | 'caisse' | 'recap'

export const ETAPES_CONNUES: EtapeCreation[] = [
  'categorie', 'objectif', 'type', 'montant', 'quand', 'jackpot', 'gagnants', 'ouverture', 'remise', 'commission', 'paiement', 'reception', 'caisse', 'recap',
]

export function calculerEtapes(c: { autre: boolean; isEvent: boolean; personnaliser: boolean }): EtapeCreation[] {
  return [
    'categorie',
    c.autre ? 'type' : 'objectif',
    'montant', 'quand',
    ...(c.isEvent ? [] : (['jackpot', ...(c.personnaliser ? (['gagnants', 'ouverture', 'remise'] as const) : [])] as const)),
    'commission', 'paiement', 'reception', 'caisse', 'recap',
  ]
}

/** Intitulé court de chaque écran (liste des étapes du grand écran) */
export const TITRE_COURT: Record<EtapeCreation, string> = {
  categorie: 'Objectif', objectif: 'Objectif', type: 'Type',
  montant: 'Montant et rythme', quand: 'Calendrier',
  jackpot: 'Jackpot', gagnants: 'Gagnants', ouverture: 'Ouverture des tours', remise: 'Remise du jackpot',
  commission: 'Commission', paiement: 'Paiement', reception: 'Réception', caisse: 'Caisse', recap: 'Récapitulatif',
}
