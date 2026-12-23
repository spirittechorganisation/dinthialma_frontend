/**
 * FR07 — Caisse de la tontine (B29 lot 1, caisse commune) : solde, total des entrées et des sorties,
 * journal des mouvements (paginé, filtres type et période), export CSV.
 *
 * Visibilité : gestionnaire et super-admin toujours ; membres si la caisse leur est ouverte. Un membre sans le
 * droit (403 CAISSE_NON_VISIBLE) arrivé ici par un lien revient à la fiche, sans message d'erreur.
 * Reprise d'un cahier encore ouverte : « Soldes de départ pas encore figés ».
 */
import { useState } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import { toast } from 'sonner'
import { clsx } from 'clsx'
import { ArrowDownLeft, ArrowUpRight, Download, Info, Lock, RotateCw } from 'lucide-react'
import { ScreenHeader } from '@/components/layout/ScreenHeader'
import { Pagination } from '@/components/ui/Pagination'
import { Select } from '@/components/ui/Select'
import { useTontineVue } from '@/hooks/useTontineVue'
import { useCaisse, useMouvementsCaisse, caisseNonVisible } from '@/hooks/useCaisse'
import { useOnline } from '@/hooks/useOnline'
import { caisseService } from '@/services/caisseService'
import { messageErreur } from '@/lib/apiError'
import { formatDateCourte, formatF } from '@/lib/format'
import { LIBELLE_TYPE_MOUVEMENT, PERIODES_CAISSE, bornesPeriode, titreMouvement, type PeriodeCaisse } from '@/lib/caisse'
import { TYPES_MOUVEMENT, type FiltresMouvements, type MouvementCaisse, type TypeMouvement } from '@/types/caisse'

const TAILLE_PAGE = 20

export function CaissePage() {
  const { id = '' } = useParams()
  const online = useOnline()
  const v = useTontineVue(id)
  const caisse = useCaisse(id)
  const [type, setType] = useState<TypeMouvement | ''>('')
  const [periode, setPeriode] = useState<PeriodeCaisse>('TOUT')
  const [du, setDu] = useState('')
  const [au, setAu] = useState('')
  const [page, setPage] = useState(0)
  const [export_, setExport] = useState(false)

  const filtres: FiltresMouvements = { ...(type ? { type: [type] } : {}), ...bornesPeriode(periode, { du, au }) }
  const mouvements = useMouvementsCaisse(id, filtres, page, caisse.isSuccess)
  const nom = v.tontine?.nom
  const gerant = v.vue === 'GERE'

  // Membre sans le droit de voir la caisse : retour à la fiche, sans erreur affichée
  if (caisse.isError && caisseNonVisible(caisse.error)) return <Navigate to={`/tontine/${id}`} replace />

  const exporter = async () => {
    setExport(true)
    try {
      await caisseService.exporter(id, filtres, `caisse-${nom ?? 'tontine'}.csv`)
    } catch (e) {
      toast.error(messageErreur(e, "L'export a échoué. Réessayez."))
    } finally {
      setExport(false)
    }
  }
  const filtrer = (f: () => void) => { f(); setPage(0) }
  const c = caisse.data

  return (
    <div className="min-h-[100dvh] bg-[#f2f3f5]">
      <ScreenHeader title={nom ? `Caisse · ${nom}` : 'Caisse'} />
      <main className="px-4 pb-8 max-w-lg mx-auto space-y-4">
        {caisse.isLoading ? (
          <div className="h-40 rounded-3xl bg-white animate-pulse" aria-busy="true" />
        ) : caisse.isError || !c ? (
          <section className="bg-white rounded-3xl shadow-sm p-6 text-center">
            <p className="text-sm text-neutral-600">Impossible de charger la caisse.</p>
            <button onClick={() => caisse.refetch()} className="mt-3 h-11 px-4 rounded-full bg-neutral-100 text-sm font-semibold inline-flex items-center gap-2">
              <RotateCw size={16} aria-hidden /> Réessayer
            </button>
          </section>
        ) : (
          <>
            {/* Solde et totaux, tels que calculés par le backend */}
            <section className="bg-white rounded-3xl shadow-sm p-5" aria-labelledby="caisse-solde">
              <p id="caisse-solde" className="text-sm font-medium text-neutral-500">Solde de la caisse</p>
              <p className="mt-1 text-[34px] leading-none font-extrabold tabular-nums text-neutral-900">{formatF(c.commune.solde)}</p>
              <dl className="mt-4 grid grid-cols-2 gap-3">
                <div className="rounded-2xl bg-primary-50 px-3 py-2">
                  <dt className="text-xs font-medium text-primary-800">Entrées</dt>
                  <dd className="text-[17px] font-bold tabular-nums text-neutral-900">{formatF(c.commune.totalEntrees)}</dd>
                </div>
                <div className="rounded-2xl bg-neutral-100 px-3 py-2">
                  <dt className="text-xs font-medium text-neutral-600">Sorties</dt>
                  <dd className="text-[17px] font-bold tabular-nums text-neutral-900">{formatF(c.commune.totalSorties)}</dd>
                </div>
              </dl>
              {c.repriseEnCours && (
                <p className="mt-3 rounded-2xl bg-amber-50 px-3 py-2 text-sm text-amber-900 flex gap-2">
                  <Info size={18} className="flex-shrink-0 mt-0.5" aria-hidden />
                  Soldes de départ pas encore figés : ils entreront dans la caisse quand la reprise du cahier sera figée.
                </p>
              )}
              {gerant && c.visibilite === 'GESTIONNAIRE' && (
                <p className="mt-3 text-sm text-neutral-600 flex items-center gap-2">
                  <Lock size={16} className="text-neutral-400" aria-hidden />
                  <span>Vous seul voyez cette caisse. <Link to={`/tontine/${id}/reglages`} className="font-semibold text-primary-800 underline">L’ouvrir aux membres</Link></span>
                </p>
              )}
            </section>

            {/* Filtres */}
            <section className="bg-white rounded-3xl shadow-sm p-4 space-y-3" aria-label="Filtres des mouvements">
              <div className="grid grid-cols-2 gap-3">
                <Select
                  label="Type"
                  value={type}
                  onChange={(e) => filtrer(() => setType(e.target.value as TypeMouvement | ''))}
                  options={[{ value: '', label: 'Tous' }, ...TYPES_MOUVEMENT.map((t) => ({ value: t, label: LIBELLE_TYPE_MOUVEMENT[t] }))]}
                />
                <Select
                  label="Période"
                  value={periode}
                  onChange={(e) => filtrer(() => setPeriode(e.target.value as PeriodeCaisse))}
                  options={PERIODES_CAISSE}
                />
              </div>
              {periode === 'PERSONNALISEE' && (
                <div className="grid grid-cols-2 gap-3">
                  <label className="block">
                    <span className="block text-sm font-medium text-neutral-700 mb-1.5">Du</span>
                    <input type="date" value={du} max={au || undefined} onChange={(e) => filtrer(() => setDu(e.target.value))}
                      className="w-full h-12 px-3 rounded-xl border border-neutral-200 bg-white text-[15px] focus:outline-none focus:ring-2 focus:ring-primary-500" />
                  </label>
                  <label className="block">
                    <span className="block text-sm font-medium text-neutral-700 mb-1.5">Au</span>
                    <input type="date" value={au} min={du || undefined} onChange={(e) => filtrer(() => setAu(e.target.value))}
                      className="w-full h-12 px-3 rounded-xl border border-neutral-200 bg-white text-[15px] focus:outline-none focus:ring-2 focus:ring-primary-500" />
                  </label>
                </div>
              )}
            </section>

            {/* Journal */}
            <section className="bg-white rounded-3xl shadow-sm">
              <div className="flex items-center justify-between gap-3 px-4 pt-4 pb-2">
                <h2 className="text-[17px] font-semibold text-neutral-900">Mouvements</h2>
                <button
                  type="button"
                  onClick={exporter}
                  disabled={!online || export_}
                  className="h-11 px-3 rounded-full bg-neutral-100 text-sm font-semibold text-neutral-800 inline-flex items-center gap-1.5 disabled:opacity-50"
                >
                  <Download size={16} aria-hidden /> {export_ ? 'Export…' : 'Exporter (CSV)'}
                </button>
              </div>
              <ListeMouvements q={mouvements} />
              {(mouvements.data?.totalPages ?? 0) > 1 && (
                <Pagination
                  className="px-4 pb-4"
                  page={page}
                  totalPages={mouvements.data!.totalPages}
                  totalElements={mouvements.data!.totalElements}
                  pageSize={TAILLE_PAGE}
                  onPageChange={setPage}
                />
              )}
            </section>
          </>
        )}
      </main>
    </div>
  )
}

function ListeMouvements({ q }: { q: ReturnType<typeof useMouvementsCaisse> }) {
  if (q.isLoading) return <div className="px-4 pb-4 space-y-2" aria-busy="true">{[0, 1, 2].map((i) => <div key={i} className="h-14 rounded-2xl bg-neutral-100 animate-pulse" />)}</div>
  if (q.isError) {
    return (
      <div className="px-4 pb-4 text-center">
        <p className="text-sm text-neutral-600">Impossible de charger les mouvements.</p>
        <button onClick={() => q.refetch()} className="mt-2 h-11 px-4 rounded-full bg-neutral-100 text-sm font-semibold">Réessayer</button>
      </div>
    )
  }
  const lignes = q.data?.content ?? []
  if (!lignes.length) return <p className="px-4 pb-5 pt-2 text-sm text-neutral-500">Aucun mouvement pour cette période.</p>
  return (
    <ul className={clsx('divide-y divide-neutral-100', q.isFetching && 'opacity-60')} aria-label="Mouvements de la caisse">
      {lignes.map((m) => <LigneMouvement key={m.id} m={m} />)}
    </ul>
  )
}

function LigneMouvement({ m }: { m: MouvementCaisse }) {
  const entree = m.sens === 'ENTREE'
  const membre = [m.firstName, m.lastName].filter(Boolean).join(' ')
  const details = [membre || null, m.libelle || null, formatDateCourte(m.date)].filter(Boolean).join(' · ')
  return (
    <li className="flex items-center gap-3 px-4 py-3 min-h-[64px]">
      <span className={clsx('w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0', entree ? 'bg-primary-50 text-primary-700' : 'bg-neutral-100 text-neutral-600')} aria-hidden>
        {entree ? <ArrowDownLeft size={18} /> : <ArrowUpRight size={18} />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold text-neutral-900 truncate">{titreMouvement(m)}</span>
        <span className="block text-sm text-neutral-500 truncate">{details}</span>
      </span>
      <span className={clsx('text-[15px] font-bold tabular-nums whitespace-nowrap', entree ? 'text-primary-800' : 'text-neutral-900')}>
        <span className="sr-only">{entree ? 'Entrée de ' : 'Sortie de '}</span>
        <span aria-hidden>{entree ? '+' : '−'}</span>{formatF(m.montant)}
      </span>
    </li>
  )
}
