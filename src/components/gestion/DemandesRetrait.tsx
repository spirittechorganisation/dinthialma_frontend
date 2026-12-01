/**
 * FR35 — Demandes de retrait à traiter (gestionnaire, B42 lot 2), en tête de la file « À valider ».
 * `retraitsEnAttente` de my-dashboard est un compteur par tontine : seules les tontines concernées sont lues
 * (GET …/retraits?statut=DEMANDE&statut=ACCEPTE). Actions : Accepter, Remettre, Refuser.
 */
import { InitialsAvatar } from '@/components/ui/Section'
import { ActionsDemandeRetrait } from '@/components/epargne/ActionsDemandeRetrait'
import { useGestionSummary } from '@/hooks/useMe'
import { STATUTS_A_TRAITER, useDemandesRetrait } from '@/hooks/useRetraits'
import { jourMois } from '@/lib/periodes'
import { libelleDemande } from '@/lib/retraits'

export function DemandesRetrait({ tontineId, online }: { tontineId?: string; online: boolean }) {
  const gestion = useGestionSummary()
  const cibles = (gestion.data?.tontines ?? []).filter((t) => t.retraitsEnAttente > 0 && (!tontineId || t.tontineId === tontineId))
  const resultats = useDemandesRetrait(cibles.map((t) => t.tontineId))
  const demandes = resultats.flatMap((res, i) =>
    (res.data?.content ?? [])
      .filter((r) => STATUTS_A_TRAITER.includes(r.statut))
      .map((r) => ({ r, nomTontine: cibles[i]?.nom ?? '' })))
    // Les plus anciennes d'abord
    .sort((a, b) => a.r.createdAt.localeCompare(b.r.createdAt))
  if (demandes.length === 0) return null

  return (
    <section className="mb-4 bg-white rounded-3xl shadow-sm" aria-labelledby="demandes-retrait">
      <h2 id="demandes-retrait" className="px-4 pt-4 pb-1 text-[15px] font-bold text-neutral-900">Demandes de retrait ({demandes.length})</h2>
      <ul className="divide-y divide-neutral-100">
        {demandes.map(({ r, nomTontine }) => {
          const nom = `${r.firstName} ${r.lastName}`.trim()
          return (
            <li key={r.id} className="px-4 py-3 space-y-2">
              <div className="flex items-start gap-3">
                <InitialsAvatar name={nom || '?'} size={40} />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-neutral-900">
                    {nom}
                    {r.statut === 'ACCEPTE' && <span className="ml-2 rounded-full bg-primary-50 px-2 py-0.5 text-xs font-semibold text-primary-800">Acceptée</span>}
                  </p>
                  <p className="text-sm text-neutral-600">{libelleDemande(r)} · {nomTontine}</p>
                  <p className="text-sm text-neutral-500">Demandé le {jourMois(r.createdAt)}</p>
                  {r.motif?.trim() && <p className="text-sm italic text-neutral-600">« {r.motif.trim()} »</p>}
                </div>
              </div>
              <ActionsDemandeRetrait retrait={r} online={online} />
            </li>
          )
        })}
      </ul>
    </section>
  )
}
