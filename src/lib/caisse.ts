/**
 * Caisse de la tontine (FR07, B29 lot 1) : libellés lisibles des mouvements et périodes de filtre.
 * Les montants et soldes viennent du backend ; rien n'est recalculé ici.
 */
import type { FiltresMouvements, MouvementCaisse, TypeMouvement, VisibiliteCaisse } from '@/types/caisse'
import { aujourdhuiDakar } from '@/lib/periodes'

export const LIBELLE_TYPE_MOUVEMENT: Record<TypeMouvement, string> = {
  COTISATION: 'Cotisation',
  SOLDE_DEPART: 'Solde de départ (cahier)',
  AVANCE_GESTIONNAIRE: 'Avance du gestionnaire',
  JACKPOT: 'Jackpot remis',
  COMMISSION_GESTIONNAIRE: 'Commission du gestionnaire',
  REMBOURSEMENT_AVANCE: 'Remboursement de l’avance',
  RETRAIT: 'Retrait',
  DISTRIBUTION: 'Répartition finale',
  AJUSTEMENT: 'Ajustement',
}

/** Titre d'une ligne du journal : le type, ou « Correction » pour un mouvement inverse */
export function titreMouvement(m: Pick<MouvementCaisse, 'type' | 'inverseDe'>): string {
  const type = LIBELLE_TYPE_MOUVEMENT[m.type] ?? m.type
  return m.inverseDe ? `Correction · ${type.toLowerCase()}` : type
}

export const LIBELLE_VISIBILITE: Record<VisibiliteCaisse, { titre: string; detail: string }> = {
  MEMBRES: { titre: 'Tous les membres', detail: 'Chacun voit le solde et les mouvements de la caisse.' },
  GESTIONNAIRE: { titre: 'Seulement moi', detail: 'Vous seul voyez la caisse. Vous pourrez l’ouvrir aux membres plus tard.' },
}

export type PeriodeCaisse = 'TOUT' | 'CE_MOIS' | 'MOIS_DERNIER' | '30_JOURS' | 'PERSONNALISEE'

export const PERIODES_CAISSE: { value: PeriodeCaisse; label: string }[] = [
  { value: 'TOUT', label: 'Depuis le début' },
  { value: 'CE_MOIS', label: 'Ce mois-ci' },
  { value: 'MOIS_DERNIER', label: 'Le mois dernier' },
  { value: '30_JOURS', label: '30 derniers jours' },
  { value: 'PERSONNALISEE', label: 'Choisir les dates' },
]

const jour = (d: Date) => d.toISOString().slice(0, 10)

/** Dates `du` / `au` (incluses, AAAA-MM-JJ, jour de Dakar) d'une période ; personnalisée : celles saisies */
export function bornesPeriode(p: PeriodeCaisse, saisie: { du?: string; au?: string } = {}, maintenant: Date = new Date()): Pick<FiltresMouvements, 'du' | 'au'> {
  const auj = aujourdhuiDakar(maintenant)
  const [a, m] = auj.split('-').map(Number)
  switch (p) {
    case 'CE_MOIS': return { du: `${auj.slice(0, 7)}-01`, au: auj }
    case 'MOIS_DERNIER': {
      const debut = new Date(Date.UTC(a, m - 2, 1))
      const fin = new Date(Date.UTC(a, m - 1, 0))
      return { du: jour(debut), au: jour(fin) }
    }
    case '30_JOURS': {
      const debut = new Date(`${auj}T00:00:00Z`)
      debut.setUTCDate(debut.getUTCDate() - 29)
      return { du: jour(debut), au: auj }
    }
    case 'PERSONNALISEE': return { du: saisie.du || undefined, au: saisie.au || undefined }
    default: return {}
  }
}
