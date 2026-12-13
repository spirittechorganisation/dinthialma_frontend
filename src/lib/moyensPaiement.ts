/**
 * FR39 — Moyens de paiement des cotisations et de réception de l'argent (B57, B58).
 * Aucun taux ici : les sommes à envoyer, les frais et les montants versés viennent du backend
 * (réponses des tontines, aperçus de remise, GET /v1/public/frais-paiement/simulation).
 */
import { MOYENS, type MoyenPaiement, type MoyensTontine, type MontantAEnvoyer, type MontantsRemis, type RemiseParMoyen } from '@/types/paiement'
import { paymentMethodLabel } from './paymentMethods'
import { formatF } from './format'

const ordonner = (liste: readonly MoyenPaiement[]) => MOYENS.filter((m) => liste.includes(m))

/** Moyens de cotisation acceptés ; une réponse sans moyens = espèces seules (comportement d'avant B57) */
export function moyensAcceptes(t: Pick<MoyensTontine, 'moyensPaiement'> | null | undefined): MoyenPaiement[] {
  const liste = t?.moyensPaiement ?? []
  return liste.length ? ordonner(liste) : ['CASH']
}

/** Moyens de réception proposés ; une réponse sans moyens = les trois (défaut du backend) */
export function moyensProposes(t: Pick<MoyensTontine, 'moyensRemise'> | null | undefined): MoyenPaiement[] {
  const liste = t?.moyensRemise ?? []
  return liste.length ? ordonner(liste) : [...MOYENS]
}

/** Moyen appliqué à une remise : le préféré s'il est proposé, sinon espèces si proposées, sinon le premier */
export function moyenRemiseEffectif(prefere: MoyenPaiement | null | undefined, proposes: MoyenPaiement[]): MoyenPaiement {
  if (prefere && proposes.includes(prefere)) return prefere
  if (proposes.includes('CASH')) return 'CASH'
  return proposes[0] ?? 'CASH'
}

/** Numéro du gestionnaire auquel envoyer, pour Wave ou Orange Money ; null pour les espèces */
export function numeroDuMoyen(t: Pick<MoyensTontine, 'numeroWave' | 'numeroOrangeMoney'>, moyen: string): string | null {
  if (moyen === 'WAVE') return t.numeroWave || null
  if (moyen === 'ORANGE_MONEY') return t.numeroOrangeMoney || null
  return null
}

/** Somme exacte à envoyer pour une cotisation, donnée par le backend ; null si inconnue (montant libre) */
export function montantAEnvoyerDe(t: { montantAEnvoyer?: MontantAEnvoyer | null }, moyen: string): number | null {
  const v = t.montantAEnvoyer?.[moyen as MoyenPaiement]
  return typeof v === 'number' ? v : null
}

/** Ligne d'un moyen dans un aperçu (brut, frais, versé) */
export function remiseDe(liste: RemiseParMoyen[] | null | undefined, moyen: MoyenPaiement | null | undefined): RemiseParMoyen | null {
  return liste?.find((r) => r.moyen === moyen) ?? null
}

/** « Espèces, Wave et Orange Money » */
export function listeMoyens(liste: readonly string[]): string {
  const noms = [...MOYENS.filter((m) => liste.includes(m)), ...liste.filter((m) => !MOYENS.includes(m as MoyenPaiement))]
    .map((m) => paymentMethodLabel(m))
  if (noms.length <= 1) return noms.join('')
  return `${noms.slice(0, -1).join(', ')} et ${noms[noms.length - 1]}`
}

/** Chiffres seuls (« +221 77… » → « 22177… ») */
export function normaliserNumero(s: string): string {
  return s.replace(/\D/g, '')
}

/** Numéro de réception : 8 à 15 chiffres (B57) */
export function numeroValide(s: string | null | undefined): boolean {
  const n = normaliserNumero(s ?? '')
  return n.length >= 8 && n.length <= 15
}

export interface ChoixMoyens {
  moyensPaiement: MoyenPaiement[]
  moyensRemise: MoyenPaiement[]
  numeroWave: string
  numeroOrangeMoney: string
}

const tousLesMoyens = (liste: MoyenPaiement[]) => MOYENS.every((m) => liste.includes(m))

/**
 * Champs de moyens à ajouter au corps de création. Les défauts du backend ne sont pas envoyés
 * (trois moyens de chaque côté, numéros = téléphone du compte) : le corps reste celui d'avant FR39.
 */
export function champsMoyensCreation(c: ChoixMoyens, telephoneCompte: string): Partial<ChoixMoyens> {
  const champs: Partial<ChoixMoyens> = {}
  if (!tousLesMoyens(c.moyensPaiement)) champs.moyensPaiement = ordonner(c.moyensPaiement)
  if (!tousLesMoyens(c.moyensRemise)) champs.moyensRemise = ordonner(c.moyensRemise)
  const tel = normaliserNumero(telephoneCompte)
  const wave = normaliserNumero(c.numeroWave)
  const om = normaliserNumero(c.numeroOrangeMoney)
  if (c.moyensPaiement.includes('WAVE') && wave && wave !== tel) champs.numeroWave = wave
  if (c.moyensPaiement.includes('ORANGE_MONEY') && om && om !== tel) champs.numeroOrangeMoney = om
  return champs
}

/** « Wave · 50F de frais · 4.950F versés » ; rien si la remise est antérieure à B57 */
export function texteRemise(r: MontantsRemis): string | null {
  if (!r.moyenRemise) return null
  const frais = r.fraisRemise ?? 0
  const verse = r.montantVerse
  return [
    paymentMethodLabel(r.moyenRemise),
    frais > 0 ? `${formatF(frais)} de frais` : 'sans frais',
    verse != null ? `${formatF(verse)} versés` : null,
  ].filter(Boolean).join(' · ')
}
