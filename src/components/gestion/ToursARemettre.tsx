/**
 * FR33 — « Tours à remettre » (gestionnaire, B33 lot 3) : en ouverture A_LA_DATE, un tour peut rester ouvert
 * après sa date de fin pendant que le suivant a commencé. `my-dashboard` les liste dans `toursARemettre[]` ;
 * chaque ligne mène directement à l'aperçu de remise du tour (`?remise=1`).
 * FR37 : rotatives seulement (remise du jackpot) ; une épargne n'a ni tour ni remise (vocabulaire FR25).
 */
import { Link } from 'react-router-dom'
import { Trophy } from 'lucide-react'
import { jourMois } from '@/lib/periodes'
import type { GestionTontineSummary } from '@/types/me'

export function ToursARemettre({ lignes }: { lignes: GestionTontineSummary[] }) {
  // Le plus ancien d'abord, toutes tontines confondues
  const tours = lignes
    .filter((l) => l.tontineType === 'ROTATIVE')
    .flatMap((l) => l.toursARemettre.map((tour) => ({ ...tour, tontineId: l.tontineId, nom: l.nom })))
    .sort((a, b) => a.dateFin.localeCompare(b.dateFin) || a.numeroCycle - b.numeroCycle)
  if (tours.length === 0) return null

  return (
    <section className="bg-white rounded-3xl shadow-sm" aria-labelledby="tours-a-remettre">
      <h2 id="tours-a-remettre" className="px-4 pt-4 pb-1 text-[15px] font-bold text-neutral-900">Tours à remettre</h2>
      <ul className="divide-y divide-neutral-100">
        {tours.map((tour) => (
          <li key={tour.cycleId} className="flex items-center gap-3 px-4 py-3">
            <span className="w-10 h-10 rounded-full bg-amber-50 text-amber-800 flex items-center justify-center flex-shrink-0"><Trophy size={18} /></span>
            <span className="min-w-0 flex-1">
              <span className="block font-semibold text-neutral-900 truncate">Tour {tour.numeroCycle} · {tour.nom}</span>
              <span className="block text-sm text-neutral-500">Fini le {jourMois(tour.dateFin)}</span>
            </span>
            <Link
              to={`/tontine/${tour.tontineId}/tours/${tour.cycleId}?remise=1`}
              aria-label={`Remettre le tour ${tour.numeroCycle} de ${tour.nom}`}
              className="h-10 px-4 rounded-full bg-primary-700 text-white text-sm font-semibold inline-flex items-center hover:bg-primary-800"
            >
              Remettre
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
