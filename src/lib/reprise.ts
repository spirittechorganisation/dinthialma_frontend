/**
 * Reprise d'une épargne commencée sur un cahier (B41) : règles et textes.
 * Mêmes contrôles que le backend : date du cahier antérieure au début de l'épargne, montants en francs entiers.
 */
import { jourMois } from '@/lib/periodes'

export const AVERTISSEMENT_REPRISE =
  'Si vous avez déjà enregistré le cahier sous forme de paiements (note « Report du cahier »), n’utilisez pas cet écran : l’épargne serait comptée deux fois.'

export const CONFIRMATION_GEL_REPRISE =
  'Chaque membre recevra son solde de départ par WhatsApp. Les soldes ne seront plus modifiables.'

/** Note d'un paiement qui reporte le cahier (convention FR23 : « Report du cahier du 01/11 au 21/11 ») */
export function notePaiementDuCahier(note: string | null | undefined): boolean {
  return (note ?? '').trim().toLowerCase().startsWith('report du cahier')
}

/** Saisie d'un montant : chiffres seulement (francs entiers) */
export const chiffresSeuls = (saisie: string) => saisie.replace(/\D/g, '')

/** Contrôle de la date du cahier avant l'envoi ; null si elle convient */
export function verifierDateCahier(date: string, dateDebut: string | null | undefined): string | null {
  if (!date) return 'Indiquez la date de début du cahier.'
  if (dateDebut && date >= dateDebut.slice(0, 10)) return `Le début du cahier doit précéder le début de l’épargne (${jourMois(dateDebut)}).`
  return null
}
