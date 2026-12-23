/**
 * FR47 — Libellés et périodes du journal des envois (console SUPER_ADMIN).
 */
import { aujourdhuiDakar } from '@/lib/periodes'
import type { CanalEnvoi, FamilleEnvoi, StatutEnvoi } from '@/types/envoi'

export const LIBELLE_STATUT_ENVOI: Record<StatutEnvoi, string> = {
  ENVOYE: 'Envoyé',
  ECHEC: 'Échec',
  IGNORE: 'Ignoré',
  SIMULE: 'Simulé',
}

export const STYLE_STATUT_ENVOI: Record<StatutEnvoi, string> = {
  ENVOYE: 'bg-emerald-50 text-emerald-800',
  ECHEC: 'bg-red-50 text-red-700',
  IGNORE: 'bg-neutral-100 text-neutral-600',
  SIMULE: 'bg-sky-50 text-sky-800',
}

export const LIBELLE_CANAL_ENVOI: Record<CanalEnvoi, string> = { WHATSAPP: 'WhatsApp', SMS: 'SMS' }

export const LIBELLE_FAMILLE_ENVOI: Record<FamilleEnvoi, string> = {
  OTP: 'Codes de connexion',
  INVITATION: 'Invitations',
  JACKPOT: 'Jackpots et soldes',
  COTISATION: 'Cotisations',
  RAPPEL: 'Rappels',
}

/** Nature du message ; un type inconnu s'affiche tel quel */
export const LIBELLE_TYPE_ENVOI: Record<string, string> = {
  OTP: 'Code de connexion',
  INVITATION_TONTINE: 'Invitation',
  COTISATION: 'Cotisation',
  RAPPEL_COTISATION: 'Rappel de cotisation',
  RAPPEL_ECHEANCE: 'Rappel d’échéance',
  RAPPEL_EVENEMENTIEL: 'Rappel d’épargne',
  JACKPOT: 'Jackpot',
  JACKPOT_MANUEL_ADMIN: 'Jackpot (saisi par un admin)',
  DISTRIBUTION_FINALE: 'Répartition finale',
  DISTRIBUTION_FINALE_ADMIN: 'Répartition finale (admin)',
  RETRAIT_REMIS: 'Retrait remis',
  RETRAIT_DEMANDE: 'Retrait demandé',
  RETRAIT_ACCEPTE: 'Retrait accepté',
  RETRAIT_REFUSE: 'Retrait refusé',
  SOLDE_DEPART: 'Solde de départ',
  LIBRE: 'Message libre',
}

export type PeriodeEnvois = 'TOUT' | 'AUJOURDHUI' | 'HIER' | '7_JOURS' | 'PERSONNALISEE'

export const PERIODES_ENVOIS: { value: PeriodeEnvois; label: string }[] = [
  { value: 'TOUT', label: 'Tout le journal' },
  { value: 'AUJOURDHUI', label: 'Aujourd’hui' },
  { value: 'HIER', label: 'Hier' },
  { value: '7_JOURS', label: '7 derniers jours' },
  { value: 'PERSONNALISEE', label: 'Choisir les dates' },
]

const decaler = (jour: string, jours: number) => {
  const d = new Date(`${jour}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + jours)
  return d.toISOString().slice(0, 10)
}

/** Dates `du` / `au` incluses (jour de Dakar) ; personnalisée : celles saisies */
export function bornesEnvois(p: PeriodeEnvois, saisie: { du?: string; au?: string } = {}, maintenant: Date = new Date()): { du?: string; au?: string } {
  const auj = aujourdhuiDakar(maintenant)
  switch (p) {
    case 'AUJOURDHUI': return { du: auj, au: auj }
    case 'HIER': { const hier = decaler(auj, -1); return { du: hier, au: hier } }
    case '7_JOURS': return { du: decaler(auj, -6), au: auj }
    case 'PERSONNALISEE': return { du: saisie.du || undefined, au: saisie.au || undefined }
    default: return {}
  }
}
