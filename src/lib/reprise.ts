/**
 * Reprise d'une épargne commencée sur un cahier (B41) : règles, textes et modèle du cahier à importer (lot 3).
 * Mêmes contrôles que le backend : date du cahier antérieure au début de l'épargne, montants en francs entiers.
 */
import { jourMois } from '@/lib/periodes'
import type { RapportImportCahier } from '@/types/reprise'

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

/** FR46 — Modèle du cahier à importer : en-tête attendu par le backend, données fictives à remplacer */
export const MODELE_CAHIER_CSV = [
  'telephone;date;montant;note',
  '221770000101;01/11/2026;1000;cahier page 1',
  '221770000101;02/11/2026;1000;',
  '221770000102;01/11/2026;2500;payé en deux fois',
].join('\r\n') + '\r\n'

/** Télécharge le modèle (UTF-8 avec BOM, ouverture directe dans Excel) */
export function telechargerModeleCahier() {
  const blob = new Blob(['\uFEFF', MODELE_CAHIER_CSV], { type: 'text/csv;charset=utf-8' })
  const lien = document.createElement('a')
  lien.href = URL.createObjectURL(blob)
  lien.download = 'modele-cahier.csv'
  document.body.appendChild(lien)
  lien.click()
  lien.remove()
  setTimeout(() => URL.revokeObjectURL(lien.href), 10_000)
}

/** Refus REPRISE_DEJA_SAISIE (`data.mode`) : ce qui est déjà reporté, et comment faire */
export function texteRepriseDejaSaisie(mode: unknown): string {
  if (mode === 'IMPORT') return 'Un cahier est déjà importé : annulez cet import avant de saisir les soldes ou d’importer un autre fichier.'
  if (mode === 'SOLDES') return 'Des soldes de départ sont déjà saisis : videz-les et enregistrez avant d’importer le cahier.'
  return 'Le cahier est déjà reporté dans cette épargne.'
}

/** Rapport d'import de l'erreur REPRISE_IMPORT_REJETE (`data`), ou null s'il est absent */
export function rapportDeLErreur(data: Record<string, unknown> | null): RapportImportCahier | null {
  if (!data || !Array.isArray(data.lignes)) return null
  return data as unknown as RapportImportCahier
}
