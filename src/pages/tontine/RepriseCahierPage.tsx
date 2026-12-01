/**
 * FR34 — Reprise du cahier (B41 lots 1-2) : épargne commencée sur un cahier papier avant l'application.
 *
 * Gestionnaire d'une épargne, dès le BROUILLON tant que la reprise n'est pas figée :
 * - avertissement obligatoire avant la première saisie (cahier déjà reporté en paiements = épargne comptée deux fois),
 *   mis en évidence si des paiements notés « Report du cahier » existent ;
 * - date de début du cahier (avant le début de l'épargne) et solde de départ de chaque membre, en francs entiers ;
 *   « Enregistrer » envoie l'ensemble (PUT, un membre sans solde n'est pas envoyé) ;
 * - « Figer la reprise » (confirmation) : chaque membre reçoit son solde par WhatsApp, plus de modification.
 * Reprise figée (à la demande, au premier retrait ou à la répartition finale) ou épargne terminée : lecture seule.
 * Rotative : écran non proposé (REPRISE_NON_AUTORISEE). Les erreurs sont lues dans `code` (B02).
 */
import { useMemo, useState } from 'react'
import { useParams } from 'react-router-dom'
import { toast } from 'sonner'
import { AlertTriangle, BookOpen, RotateCw } from 'lucide-react'
import { ScreenHeader } from '@/components/layout/ScreenHeader'
import { Modal } from '@/components/ui/Modal'
import { useTontineVue } from '@/hooks/useTontineVue'
import { useMembres } from '@/hooks/useMembres'
import { useOnline } from '@/hooks/useOnline'
import { useEnregistrerReprise, useFigerReprise, useReportsDuCahier, useReprise } from '@/hooks/useReprise'
import { messageErreur, parseApiError } from '@/lib/apiError'
import { formatF } from '@/lib/format'
import { jourMoisAnnee } from '@/lib/periodes'
import { AVERTISSEMENT_REPRISE, CONFIRMATION_GEL_REPRISE, chiffresSeuls, verifierDateCahier } from '@/lib/reprise'
import { MembreStatut, TontineStatut } from '@/types/common'
import { TontineType, type Tontine } from '@/types/tontine'
import type { Membre } from '@/types/membre'
import type { Reprise, SoldeReprise } from '@/types/reprise'

const totalTexte = (total: number, n: number) => `Total : ${formatF(total)} · ${n} membre${n > 1 ? 's' : ''}`

export function RepriseCahierPage() {
  const { id = '' } = useParams()
  const v = useTontineVue(id)
  const t = v.tontine
  const gerant = v.vue === 'GERE'
  const isEvent = t?.tontineType === TontineType.EVENEMENTIELLE
  const reprise = useReprise(id, !!t && gerant && isEvent)
  const membres = useMembres(id, 0, 200, !!t && gerant && isEvent)
  const reports = useReportsDuCahier(id, !!t && gerant && isEvent)
  const [compris, setCompris] = useState(false)

  if (v.isLoading || (gerant && isEvent && (reprise.isLoading || membres.isLoading))) {
    return <Shell><div className="space-y-4" aria-busy="true"><div className="h-40 rounded-3xl bg-white animate-pulse" /><div className="h-64 rounded-3xl bg-white animate-pulse" /></div></Shell>
  }
  if (v.isError || !t) return <Shell><Erreur texte="Épargne introuvable" onRetry={() => v.refetch()} /></Shell>
  if (!isEvent) return <Shell><Info texte="La reprise du cahier n’existe que pour une épargne." /></Shell>
  if (!gerant) return <Shell><Info texte="Seul le gestionnaire peut reprendre le cahier." /></Shell>
  if (reprise.isError || !reprise.data) return <Shell><Erreur texte="Impossible de charger la reprise du cahier." onRetry={() => reprise.refetch()} /></Shell>

  const r = reprise.data
  const lectureSeule = r.statut === 'FIGEE' || !!t.repriseFigee || t.statut === TontineStatut.TERMINEE
  const cahierEnPaiements = reports.data === true

  return (
    <Shell>
      <div className="space-y-4">
        {/* Avertissement en évidence : des paiements « Report du cahier » existent déjà */}
        {!lectureSeule && cahierEnPaiements && (
          <section role="alert" className="rounded-3xl bg-red-50 border border-red-200 p-4 flex items-start gap-3">
            <AlertTriangle size={20} className="text-red-700 flex-shrink-0 mt-0.5" />
            <div className="text-sm text-red-900 space-y-1">
              <p className="font-semibold">Des paiements notés « Report du cahier » existent déjà dans cette épargne.</p>
              <p>{AVERTISSEMENT_REPRISE}</p>
            </div>
          </section>
        )}

        {lectureSeule ? (
          <LectureSeule reprise={r} tontine={t} />
        ) : r.statut === 'AUCUNE' && !compris ? (
          <section className="bg-white rounded-3xl shadow-sm p-5 space-y-4">
            <span className="w-12 h-12 rounded-full bg-amber-50 text-amber-800 flex items-center justify-center"><BookOpen size={22} /></span>
            <p className="text-[15px] text-neutral-700">
              Votre épargne a commencé sur un cahier ? Reportez ici ce que chaque membre a déjà versé : ce solde de départ
              comptera dans son épargne et dans la répartition finale.
            </p>
            {!cahierEnPaiements && (
              <p className="rounded-2xl bg-amber-50 border border-amber-200 p-3 text-sm text-amber-900">{AVERTISSEMENT_REPRISE}</p>
            )}
            <button onClick={() => setCompris(true)} className="w-full h-12 rounded-full bg-primary-700 text-white font-bold hover:bg-primary-800">
              J’ai compris, saisir le cahier
            </button>
          </section>
        ) : (
          <Formulaire
            key={`${r.statut}|${r.dateDebutReelle}|${r.soldes.map((s) => `${s.membreId}:${s.montant}:${s.note ?? ''}`).join(',')}`}
            tontine={t}
            reprise={r}
            membres={membres.data?.content ?? []}
            onFigee={() => reprise.refetch()}
          />
        )}
      </div>
    </Shell>
  )
}

/** Saisie : date du cahier et solde de départ par membre ; enregistrer puis figer */
function Formulaire({ tontine: t, reprise: r, membres, onFigee }: { tontine: Tontine; reprise: Reprise; membres: Membre[]; onFigee: () => void }) {
  const online = useOnline()
  const { mutate: enregistrer, isPending: enregistrement } = useEnregistrerReprise()
  const { mutate: figer, isPending: gel } = useFigerReprise()

  // Valeurs enregistrées, pour savoir s'il reste des modifications à envoyer
  const initiales = useMemo(() => {
    const parMembre: Record<string, { montant: string; note: string }> = {}
    for (const s of r.soldes) parMembre[s.membreId] = { montant: String(Math.round(s.montant)), note: s.note ?? '' }
    return { date: r.dateDebutReelle?.slice(0, 10) ?? '', parMembre }
  }, [r])
  const [date, setDate] = useState(initiales.date)
  const [lignes, setLignes] = useState(initiales.parMembre)
  const [erreur, setErreur] = useState<string | null>(null)
  const [confirmer, setConfirmer] = useState(false)

  const valeur = (membreId: string) => lignes[membreId] ?? { montant: '', note: '' }
  const changer = (membreId: string, champ: 'montant' | 'note', texte: string) => {
    setErreur(null)
    setLignes((l) => ({ ...l, [membreId]: { ...valeur(membreId), [champ]: champ === 'montant' ? chiffresSeuls(texte) : texte } }))
  }

  // Un solde vide ou à 0 n'est pas envoyé : le PUT remplace l'ensemble, le membre n'a alors pas de solde de départ
  const soldes: SoldeReprise[] = Object.entries(lignes)
    .map(([membreId, l]) => ({ membreId, montant: Number(l.montant || 0), note: l.note.trim() }))
    .filter((s) => s.montant > 0)
    .map((s) => (s.note ? s : { membreId: s.membreId, montant: s.montant }))
  const total = soldes.reduce((s, x) => s + x.montant, 0)
  const normaliser = (p: Record<string, { montant: string; note: string }>) => JSON.stringify(
    Object.entries(p).map(([m, l]) => [m, Number(l.montant || 0), l.note.trim()]).filter(([, n]) => (n as number) > 0).sort(),
  )
  const modifie = date !== initiales.date || normaliser(lignes) !== normaliser(initiales.parMembre)

  const onEnregistrer = () => {
    const probleme = verifierDateCahier(date, t.dateDebut)
    if (probleme) { setErreur(probleme); return }
    enregistrer(
      { tontineId: t.id, request: { dateDebutReelle: date, soldes } },
      {
        onSuccess: () => toast.success('Reprise enregistrée'),
        onError: (err) => {
          setErreur(messageErreur(err, 'La reprise n’a pas pu être enregistrée. Réessayez.'))
          // Figée entre-temps (gel automatique au premier retrait) : relire pour passer en lecture seule
          if (parseApiError(err).code === 'REPRISE_FIGEE') onFigee()
        },
      },
    )
  }

  const onFiger = () => figer(t.id, {
    onSuccess: () => { setConfirmer(false); toast.success('Reprise figée : chaque membre reçoit son solde de départ') },
    onError: (err) => { setConfirmer(false); setErreur(messageErreur(err, 'La reprise n’a pas pu être figée. Réessayez.')) },
  })

  return (
    <>
      <section className="bg-white rounded-3xl shadow-sm p-4">
        <label className="block">
          <span className="text-sm font-semibold text-neutral-700">Début du cahier</span>
          <input
            type="date"
            value={date}
            max={t.dateDebut?.slice(0, 10)}
            onChange={(e) => { setErreur(null); setDate(e.target.value) }}
            className="mt-1 w-full h-12 px-4 rounded-2xl bg-neutral-100 text-[16px]"
          />
        </label>
        <p className="mt-2 text-sm text-neutral-500">Avant le début de l’épargne dans l’application ({jourMoisAnnee(t.dateDebut)}).</p>
      </section>

      <section className="bg-white rounded-3xl shadow-sm" aria-labelledby="soldes-depart">
        <h2 id="soldes-depart" className="px-4 pt-4 pb-1 text-[15px] font-bold text-neutral-900">Solde de départ de chaque membre</h2>
        <p className="px-4 text-sm text-neutral-500">Ce que chacun a déjà versé selon le cahier, en francs. Laissez vide si rien.</p>
        <ul className="divide-y divide-neutral-100 mt-2">
          {membres.map((m) => {
            const nom = `${m.user.firstName} ${m.user.lastName}`.trim()
            const l = valeur(m.id)
            return (
              <li key={m.id} className="px-4 py-3 space-y-2">
                <p className="font-semibold text-neutral-900">
                  {nom}
                  {m.statut === MembreStatut.SORTI && <span className="ml-2 text-xs font-medium text-neutral-500">Sorti</span>}
                </p>
                <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] gap-2">
                  <label className="flex items-center gap-1 rounded-2xl bg-neutral-100 px-3">
                    <input
                      value={l.montant}
                      onChange={(e) => changer(m.id, 'montant', e.target.value)}
                      inputMode="numeric"
                      placeholder="0"
                      aria-label={`Solde de départ de ${nom}`}
                      className="w-full h-11 bg-transparent text-[16px] tabular-nums outline-none"
                    />
                    <span className="text-sm font-semibold text-neutral-500">F</span>
                  </label>
                  <input
                    value={l.note}
                    onChange={(e) => changer(m.id, 'note', e.target.value.slice(0, 200))}
                    placeholder="Note (ex. cahier p. 3)"
                    aria-label={`Note pour ${nom}`}
                    className="h-11 px-3 rounded-2xl bg-neutral-100 text-[16px] outline-none"
                  />
                </div>
              </li>
            )
          })}
        </ul>
        <p className="px-4 py-3 border-t border-neutral-100 text-sm font-semibold text-neutral-900">{totalTexte(total, soldes.length)}</p>
      </section>

      {erreur && <p className="px-1 text-sm font-medium text-red-700">{erreur}</p>}

      <div className="space-y-2">
        <button
          onClick={onEnregistrer}
          disabled={!online || enregistrement || !modifie}
          className="w-full h-12 rounded-full bg-primary-700 text-white font-bold hover:bg-primary-800 disabled:opacity-50"
        >
          {enregistrement ? '…' : 'Enregistrer'}
        </button>
        <button
          onClick={() => setConfirmer(true)}
          disabled={!online || gel || r.statut === 'AUCUNE' || modifie}
          className="w-full h-12 rounded-full bg-white shadow-sm text-primary-800 font-bold disabled:opacity-50"
        >
          Figer la reprise
        </button>
        {r.statut !== 'AUCUNE' && modifie && <p className="px-1 text-sm text-neutral-500">Enregistrez d’abord vos modifications.</p>}
        {r.statut !== 'AUCUNE' && <p className="px-1 text-sm text-neutral-500">Elle sera figée automatiquement au premier retrait ou à la répartition finale.</p>}
      </div>

      <Modal isOpen={confirmer} onClose={() => setConfirmer(false)} title="Figer la reprise ?" size="sm">
        <p className="text-neutral-600">{CONFIRMATION_GEL_REPRISE}</p>
        <div className="mt-5 grid grid-cols-2 gap-3">
          <button onClick={() => setConfirmer(false)} className="h-12 rounded-full bg-neutral-100 font-semibold">Annuler</button>
          <button onClick={onFiger} disabled={gel} className="h-12 rounded-full bg-primary-700 text-white font-bold disabled:opacity-50">
            {gel ? '…' : 'Figer'}
          </button>
        </div>
      </Modal>
    </>
  )
}

/** Reprise figée (ou épargne terminée) : relecture des soldes de départ */
function LectureSeule({ reprise: r, tontine: t }: { reprise: Reprise; tontine: Tontine }) {
  const figee = r.statut === 'FIGEE' || !!t.repriseFigee
  return (
    <>
      <section className="bg-white rounded-3xl shadow-sm p-4 space-y-1">
        <p className="text-[15px] font-semibold text-neutral-900">
          {figee
            ? `Reprise figée${r.figeeLe ? ` le ${jourMoisAnnee(r.figeeLe)}` : ''} : les soldes ne sont plus modifiables.`
            : 'Épargne terminée : la reprise n’est plus modifiable.'}
        </p>
        {r.dateDebutReelle && <p className="text-sm text-neutral-500">Commencée sur cahier le {jourMoisAnnee(r.dateDebutReelle)}</p>}
      </section>
      <section className="bg-white rounded-3xl shadow-sm" aria-labelledby="soldes-figes">
        <h2 id="soldes-figes" className="px-4 pt-4 pb-1 text-[15px] font-bold text-neutral-900">Soldes de départ</h2>
        {r.soldes.length === 0 ? (
          <p className="px-4 py-4 text-sm text-neutral-500">Aucun solde de départ.</p>
        ) : (
          <ul className="divide-y divide-neutral-100">
            {r.soldes.map((s) => (
              <li key={s.cotisationId || s.membreId} className="flex items-start gap-3 px-4 py-3">
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold text-neutral-900">{`${s.firstName} ${s.lastName}`.trim()}</span>
                  {s.note && <span className="block text-sm text-neutral-500">{s.note}</span>}
                </span>
                <span className="font-bold tabular-nums">{formatF(s.montant)}</span>
              </li>
            ))}
          </ul>
        )}
        <p className="px-4 py-3 border-t border-neutral-100 text-sm font-semibold text-neutral-900">{totalTexte(r.total, r.nombreMembres)}</p>
      </section>
    </>
  )
}

function Info({ texte }: { texte: string }) {
  return <section className="bg-white rounded-3xl shadow-sm p-6 text-center"><p className="text-[15px] text-neutral-700">{texte}</p></section>
}

function Erreur({ texte, onRetry }: { texte: string; onRetry: () => void }) {
  return (
    <section className="bg-white rounded-3xl shadow-sm p-6 text-center">
      <p className="text-lg font-bold text-neutral-900">{texte}</p>
      <button onClick={onRetry} className="mt-4 h-11 px-4 rounded-full bg-neutral-100 text-sm font-semibold inline-flex items-center gap-2"><RotateCw size={16} /> Réessayer</button>
    </section>
  )
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-[100dvh] bg-[#f2f3f5]">
      <ScreenHeader title="Reprise du cahier" />
      <main className="px-4 pt-4 pb-10 max-w-lg mx-auto">{children}</main>
    </div>
  )
}
