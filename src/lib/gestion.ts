/**
 * Compteurs du gestionnaire (B05) : ce qui attend une action dans « À valider ».
 * FR35 : paiements déclarés, demandes d'adhésion et demandes de retrait d'épargne (B42 lot 2).
 */
import type { GestionSummary, GestionTontineSummary } from '@/types/me'

type Compteurs = Pick<GestionTontineSummary, 'cotisationsEnAttente' | 'demandesEnAttente' | 'retraitsEnAttente'>

/** Éléments à valider dans un ensemble de tontines gérées (filtre de tontine appliqué par l'appelant) */
export function aValiderDe(lignes: Compteurs[]): number {
  return lignes.reduce((s, t) => s + t.cotisationsEnAttente + t.demandesEnAttente + t.retraitsEnAttente, 0)
}

/** Total « À valider », toutes tontines gérées */
export function totalAValider(g: GestionSummary | undefined): number {
  if (!g) return 0
  const retraits = g.tontines.reduce((s, t) => s + (t.retraitsEnAttente ?? 0), 0)
  return (g.totalCotisationsEnAttente ?? 0) + (g.totalDemandesEnAttente ?? 0) + retraits
}
