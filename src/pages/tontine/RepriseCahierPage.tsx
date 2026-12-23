/**
 * FR34 — Reprise du cahier (B41 lots 1-2) : épargne commencée sur un cahier papier avant l'application.
 *
 * Gestionnaire d'une épargne, dès le BROUILLON tant que la reprise n'est pas figée :
 * - avertissement obligatoire avant la première saisie (cahier déjà reporté en paiements = épargne comptée deux fois),
 *   mis en évidence si des paiements notés « Report du cahier » existent ;
 * - FR46 : choix entre « Saisir les soldes » et « Importer le cahier (CSV) » (B41 lot 3), jamais les deux
 *   (409 REPRISE_DEJA_SAISIE, `data.mode`) ;
 * - soldes : date de début du cahier (avant le début de l'épargne) et solde de départ de chaque membre, en francs
 *   entiers ; « Enregistrer » envoie l'ensemble (PUT, un membre sans solde n'est pas envoyé) ;
 * - import : modèle à télécharger, fichier vérifié d'abord (`?simulation=true`, rapport ligne par ligne), puis
 *   « Importer » (tout ou rien : REPRISE_IMPORT_REJETE renvoie le rapport) ; « Annuler l'import » (DELETE) tant que
 *   la reprise n'est pas figée ;
 * - « Figer la reprise » (confirmation) : chaque membre reçoit son solde par WhatsApp, plus de modification.
 * Reprise figée (à la demande, au premier retrait ou à la répartition finale) ou épargne terminée : lecture seule.
 * Rotative : écran non proposé (REPRISE_NON_AUTORISEE). Les erreurs sont lues dans `code` (B02).
 */
import { useId, useMemo, useState } from 'react'
import { useParams } from 'react-router-dom'
import { toast } from 'sonner'
import { AlertTriangle, BookOpen, Download, FileUp, PencilLine, RotateCw } from 'lucide-react'
import { ScreenHeader } from '@/components/layout/ScreenHeader'
import { Modal } from '@/components/ui/Modal'
import { useTontineVue } from '@/hooks/useTontineVue'
import { useMembres } from '@/hooks/useMembres'
import { useOnline } from '@/hooks/useOnline'
import {
  useAnnulerImportCahier, useEnregistrerReprise, useFigerReprise, useImporterCahier, useReportsDuCahier, useReprise,
  useSimulerImportCahier,
} from '@/hooks/useReprise'
import { donneesErreur, messageErreur, parseApiError } from '@/lib/apiError'
import { formatF } from '@/lib/format'
import { jourMois, jourMoisAnnee } from '@/lib/periodes'
import {
  AVERTISSEMENT_REPRISE, CONFIRMATION_GEL_REPRISE, chiffresSeuls, rapportDeLErreur, telechargerModeleCahier,
  texteRepriseDejaSaisie, verifierDateCahier,
} from '@/lib/reprise'
import { MembreStatut, TontineStatut } from '@/types/common'
import { TontineType, type Tontine } from '@/types/tontine'
import type { Membre } from '@/types/membre'
import type { RapportImportCahier, Reprise, SoldeDepart, SoldeReprise } from '@/types/reprise'

const pluriel = (n: number, mot: string) => `${n} ${mot}${n > 1 ? 's' : ''}`
const totalTexte = (total: number, n: number) => `Total : ${formatF(total)} · ${pluriel(n, 'membre')}`

/** Versements importés d'un membre : « 26 versements · du 1 sept. au 18 déc. » ; null en SOLDES */
function detailVersements(s: SoldeDepart): string | null {
  if (!s.nombreLignes || !s.premiereDate) return null
  const dates = !s.derniereDate || s.derniereDate === s.premiereDate
    ? `le ${jourMois(s.premiereDate)}`
    : `du ${jourMois(s.premiereDate)} au ${jourMois(s.derniereDate)}`
  return `${pluriel(s.nombreLignes, 'versement')} · ${dates}`
}

type Methode = 'SOLDES' | 'IMPORT'

export function RepriseCahierPage() {
  const { id = '' } = useParams()
  const v = useTontineVue(id)
  const t = v.tontine
  const gerant = v.vue === 'GERE'
  const isEvent = t?.tontineType === TontineType.EVENEMENTIELLE
  const reprise = useReprise(id, !!t && gerant && isEvent)
  const membres = useMembres(id, 0, 200, !!t && gerant && isEvent)
  const reports = useReportsDuCahier(id, !!t && gerant && isEvent)
  const [methode, setMethode] = useState<Methode | null>(null)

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
        ) : r.mode === 'IMPORT' ? (
          <ImportFait tontine={t} reprise={r} onRelire={() => reprise.refetch()} />
        ) : methode === 'IMPORT' && r.soldes.length === 0 ? (
          <ImportCahier tontine={t} onRetour={() => setMethode(null)} onRelire={() => reprise.refetch()} />
        ) : r.statut === 'AUCUNE' && methode === null ? (
          <ChoixMethode avertir={!cahierEnPaiements} onChoisir={setMethode} />
        ) : (
          <Formulaire
            key={`${r.statut}|${r.dateDebutReelle}|${r.soldes.map((s) => `${s.membreId}:${s.montant}:${s.note ?? ''}`).join(',')}`}
            tontine={t}
            reprise={r}
            membres={membres.data?.content ?? []}
            onRelire={() => reprise.refetch()}
            onImporter={r.soldes.length === 0 ? () => setMethode('IMPORT') : undefined}
          />
        )}
      </div>
    </Shell>
  )
}

/** Avant la première saisie : l'avertissement, puis le choix de la méthode (FR46) */
function ChoixMethode({ avertir, onChoisir }: { avertir: boolean; onChoisir: (m: Methode) => void }) {
  const id = useId()
  const choix = [
    { methode: 'SOLDES' as const, titre: 'Saisir les soldes', detail: 'Un total par membre, recopié du cahier.', Icone: PencilLine },
    { methode: 'IMPORT' as const, titre: 'Importer le cahier (CSV)', detail: 'Une ligne par versement : téléphone, date, montant.', Icone: FileUp },
  ]
  return (
    <section className="bg-white rounded-3xl shadow-sm p-5 space-y-4">
      <span className="w-12 h-12 rounded-full bg-amber-50 text-amber-800 flex items-center justify-center"><BookOpen size={22} /></span>
      <p className="text-[15px] text-neutral-700">
        Votre épargne a commencé sur un cahier ? Reportez ici ce que chaque membre a déjà versé : ce solde de départ
        comptera dans son épargne et dans la répartition finale.
      </p>
      {avertir && <p className="rounded-2xl bg-amber-50 border border-amber-200 p-3 text-sm text-amber-900">{AVERTISSEMENT_REPRISE}</p>}
      <div className="space-y-2">
        {choix.map(({ methode, titre, detail, Icone }) => (
          <button
            key={methode}
            onClick={() => onChoisir(methode)}
            aria-labelledby={`${id}-${methode}-titre`}
            aria-describedby={`${id}-${methode}`}
            className="w-full flex items-center gap-3 rounded-2xl border border-neutral-200 p-3 text-left hover:border-primary-300 hover:bg-primary-50"
          >
            <span className="w-10 h-10 rounded-full bg-primary-50 text-primary-800 flex items-center justify-center flex-shrink-0"><Icone size={20} /></span>
            <span className="min-w-0">
              <span id={`${id}-${methode}-titre`} className="block font-bold text-neutral-900">{titre}</span>
              <span id={`${id}-${methode}`} className="block text-sm text-neutral-500">{detail}</span>
            </span>
          </button>
        ))}
      </div>
    </section>
  )
}

/** Saisie : date du cahier et solde de départ par membre ; enregistrer puis figer */
function Formulaire({ tontine: t, reprise: r, membres, onRelire, onImporter }: {
  tontine: Tontine; reprise: Reprise; membres: Membre[]; onRelire: () => void; onImporter?: () => void
}) {
  const online = useOnline()
  const { mutate: enregistrer, isPending: enregistrement } = useEnregistrerReprise()

  // Valeurs enregistrées, pour savoir s'il reste des modifications à envoyer
  const initiales = useMemo(() => {
    const parMembre: Record<string, { montant: string; note: string }> = {}
    for (const s of r.soldes) parMembre[s.membreId] = { montant: String(Math.round(s.montant)), note: s.note ?? '' }
    return { date: r.dateDebutReelle?.slice(0, 10) ?? '', parMembre }
  }, [r])
  const [date, setDate] = useState(initiales.date)
  const [lignes, setLignes] = useState(initiales.parMembre)
  const [erreur, setErreur] = useState<string | null>(null)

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
          const { code } = parseApiError(err)
          // Cahier importé entre-temps (autre appareil) : relire pour afficher l'import
          if (code === 'REPRISE_DEJA_SAISIE') { toast.error(texteRepriseDejaSaisie(donneesErreur(err)?.mode)); onRelire(); return }
          setErreur(messageErreur(err, 'La reprise n’a pas pu être enregistrée. Réessayez.'))
          // Figée entre-temps (gel automatique au premier retrait) : relire pour passer en lecture seule
          if (code === 'REPRISE_FIGEE') onRelire()
        },
      },
    )
  }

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
        <BoutonFiger tontineId={t.id} disabled={!online || r.statut === 'AUCUNE' || modifie} onErreur={setErreur} />
        {r.statut !== 'AUCUNE' && modifie && <p className="px-1 text-sm text-neutral-500">Enregistrez d’abord vos modifications.</p>}
        {r.statut !== 'AUCUNE' && <p className="px-1 text-sm text-neutral-500">{GEL_AUTOMATIQUE}</p>}
        {onImporter && !modifie && (
          <button onClick={onImporter} className="w-full h-11 text-sm font-semibold text-primary-800 inline-flex items-center justify-center gap-2">
            <FileUp size={16} /> Importer le cahier (CSV) à la place
          </button>
        )}
      </div>
    </>
  )
}

const GEL_AUTOMATIQUE = 'Elle sera figée automatiquement au premier retrait ou à la répartition finale.'

/** « Figer la reprise » avec sa confirmation ; chaque membre reçoit son solde de départ */
function BoutonFiger({ tontineId, disabled, onErreur }: { tontineId: string; disabled: boolean; onErreur: (texte: string) => void }) {
  const { mutate: figer, isPending: gel } = useFigerReprise()
  const [confirmer, setConfirmer] = useState(false)
  const onFiger = () => figer(tontineId, {
    onSuccess: () => { setConfirmer(false); toast.success('Reprise figée : chaque membre reçoit son solde de départ') },
    onError: (err) => { setConfirmer(false); onErreur(messageErreur(err, 'La reprise n’a pas pu être figée. Réessayez.')) },
  })
  return (
    <>
      <button
        onClick={() => setConfirmer(true)}
        disabled={disabled || gel}
        className="w-full h-12 rounded-full bg-white shadow-sm text-primary-800 font-bold disabled:opacity-50"
      >
        Figer la reprise
      </button>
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

/**
 * FR46 — Import du cahier : modèle, choix du fichier, vérification (simulation), rapport, puis « Importer ».
 * Tout ou rien : une ligne rejetée et rien n'est écrit.
 */
function ImportCahier({ tontine: t, onRetour, onRelire }: { tontine: Tontine; onRetour: () => void; onRelire: () => void }) {
  const online = useOnline()
  const idFichier = useId()
  const simuler = useSimulerImportCahier()
  const importer = useImporterCahier()
  const [fichier, setFichier] = useState<File | null>(null)
  const [rapport, setRapport] = useState<RapportImportCahier | null>(null)
  const [erreur, setErreur] = useState<string | null>(null)
  const occupe = simuler.isPending || importer.isPending

  const echec = (err: unknown, repli: string) => {
    const { code } = parseApiError(err)
    if (code === 'REPRISE_IMPORT_REJETE') {
      const r = rapportDeLErreur(donneesErreur(err))
      if (r) { setRapport(r); return }
    }
    // Soldes saisis ou cahier importé entre-temps (autre appareil) : relire pour afficher ce qui existe
    if (code === 'REPRISE_DEJA_SAISIE') { toast.error(texteRepriseDejaSaisie(donneesErreur(err)?.mode)); onRelire(); return }
    setErreur(messageErreur(err, repli))
    if (code === 'REPRISE_FIGEE') onRelire()
  }

  const choisir = (f: File | undefined) => {
    setErreur(null)
    setRapport(null)
    setFichier(f ?? null)
    if (!f) return
    simuler.mutate({ tontineId: t.id, fichier: f }, {
      onSuccess: setRapport,
      onError: (err) => echec(err, 'Le fichier n’a pas pu être vérifié. Réessayez.'),
    })
  }

  const onImporter = () => {
    if (!fichier) return
    setErreur(null)
    importer.mutate({ tontineId: t.id, fichier }, {
      onSuccess: (r) => toast.success(`Cahier importé : ${pluriel(r.lignesAcceptees, 'versement')}`),
      onError: (err) => echec(err, 'Le cahier n’a pas pu être importé. Réessayez.'),
    })
  }

  const pret = !!rapport && rapport.lignesRejetees === 0 && rapport.lignesAcceptees > 0

  return (
    <>
      <section className="bg-white rounded-3xl shadow-sm p-4 space-y-3" aria-labelledby={`${idFichier}-titre`}>
        <h2 id={`${idFichier}-titre`} className="text-[15px] font-bold text-neutral-900">Importer le cahier (CSV)</h2>
        <p className="text-sm text-neutral-600">
          Une ligne par versement : <span className="font-mono text-[13px]">telephone;date;montant;note</span> (note facultative).
          Dates JJ/MM/AAAA, montants en francs, numéro du membre dans l’épargne.
        </p>
        <button onClick={telechargerModeleCahier} className="h-10 px-3 -ml-1 rounded-full text-sm font-semibold text-primary-800 inline-flex items-center gap-2 hover:bg-primary-50">
          <Download size={16} /> Télécharger le modèle
        </button>
        <div className="rounded-2xl focus-within:ring-2 focus-within:ring-primary-500">
          <input
            id={idFichier}
            type="file"
            accept=".csv,text/csv,text/plain"
            disabled={!online || occupe}
            onChange={(e) => { choisir(e.target.files?.[0]); e.target.value = '' }}
            className="sr-only"
          />
          <label
            htmlFor={idFichier}
            className={`w-full h-12 rounded-full inline-flex items-center justify-center gap-2 font-bold cursor-pointer ${
              fichier ? 'bg-neutral-100 text-neutral-800' : 'bg-primary-700 text-white hover:bg-primary-800'
            } ${!online || occupe ? 'opacity-50 pointer-events-none' : ''}`}
          >
            <FileUp size={18} /> {fichier ? 'Choisir un autre fichier' : 'Choisir le fichier'}
          </label>
        </div>
        {fichier && <p className="text-sm text-neutral-500 truncate">Fichier : {fichier.name}</p>}
        {simuler.isPending && <p role="status" className="text-sm text-neutral-600">Vérification du fichier…</p>}
      </section>

      {rapport && <RapportImport rapport={rapport} />}
      {erreur && <p role="alert" className="px-1 text-sm font-medium text-red-700">{erreur}</p>}

      <div className="space-y-2">
        {pret && (
          <button
            onClick={onImporter}
            disabled={!online || occupe}
            className="w-full h-12 rounded-full bg-primary-700 text-white font-bold hover:bg-primary-800 disabled:opacity-50"
          >
            {importer.isPending ? '…' : `Importer ${pluriel(rapport.lignesAcceptees, 'versement')}`}
          </button>
        )}
        <button onClick={onRetour} disabled={occupe} className="w-full h-11 text-sm font-semibold text-primary-800 disabled:opacity-50">
          Changer de méthode
        </button>
      </div>
    </>
  )
}

/** Rapport de vérification : prêt à importer, ou lignes à corriger (rien n'est importé) */
function RapportImport({ rapport: r }: { rapport: RapportImportCahier }) {
  const rejetees = r.lignes.filter((l) => !l.acceptee)
  if (r.lignesRejetees > 0) {
    return (
      <section aria-label="Lignes à corriger" className="rounded-3xl bg-red-50 border border-red-200 p-4 space-y-2">
        <p className="font-semibold text-red-900">
          {pluriel(r.lignesRejetees, 'ligne')} à corriger sur {r.nombreLignes} : rien ne sera importé.
        </p>
        <ul className="space-y-1.5 text-sm text-red-900">
          {rejetees.map((l) => (
            <li key={l.numero}>
              <span className="font-semibold">Ligne {l.numero}</span>
              {l.telephone ? ` · ${l.telephone}` : ''} : {l.message || 'ligne illisible'}
            </li>
          ))}
        </ul>
        <p className="text-sm text-red-900">Corrigez le fichier, puis choisissez-le à nouveau.</p>
      </section>
    )
  }
  if (r.lignesAcceptees === 0) {
    return <section aria-label="Vérification du fichier" className="rounded-3xl bg-white shadow-sm p-4 text-sm text-neutral-700">Aucun versement dans ce fichier.</section>
  }
  return (
    <section aria-label="Vérification du fichier" className="rounded-3xl bg-emerald-50 border border-emerald-200 p-4 space-y-1 text-emerald-900">
      <p className="font-semibold">{pluriel(r.lignesAcceptees, 'versement')} prêt{r.lignesAcceptees > 1 ? 's' : ''} à importer</p>
      <p className="text-sm">{totalTexte(r.total, r.nombreMembres)}</p>
      {r.premiereDate && (
        <p className="text-sm">
          {r.derniereDate && r.derniereDate !== r.premiereDate
            ? `Du ${jourMoisAnnee(r.premiereDate)} au ${jourMoisAnnee(r.derniereDate)}`
            : `Le ${jourMoisAnnee(r.premiereDate)}`}
          {` : le début du cahier sera le ${jourMoisAnnee(r.premiereDate)}.`}
        </p>
      )}
    </section>
  )
}

/** Cahier importé, reprise ouverte : soldes par membre, figer ou annuler l'import */
function ImportFait({ tontine: t, reprise: r, onRelire }: { tontine: Tontine; reprise: Reprise; onRelire: () => void }) {
  const online = useOnline()
  const { mutate: annuler, isPending: annulation } = useAnnulerImportCahier()
  const [confirmer, setConfirmer] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)

  const onAnnuler = () => annuler(t.id, {
    onSuccess: () => { setConfirmer(false); toast.success('Import annulé : vous pouvez reporter le cahier à nouveau') },
    onError: (err) => {
      setConfirmer(false)
      setErreur(messageErreur(err, 'L’import n’a pas pu être annulé. Réessayez.'))
      if (parseApiError(err).code === 'REPRISE_FIGEE') onRelire()
    },
  })

  return (
    <>
      <section className="bg-white rounded-3xl shadow-sm p-4 space-y-1">
        <p className="text-[15px] font-semibold text-neutral-900">Cahier importé{r.nombreLignes ? ` : ${pluriel(r.nombreLignes, 'versement')}` : ''}</p>
        {r.dateDebutReelle && <p className="text-sm text-neutral-500">Commencée sur cahier le {jourMoisAnnee(r.dateDebutReelle)}</p>}
      </section>
      <ListeSoldes reprise={r} titre="Soldes de départ" />
      {erreur && <p role="alert" className="px-1 text-sm font-medium text-red-700">{erreur}</p>}
      <div className="space-y-2">
        <BoutonFiger tontineId={t.id} disabled={!online} onErreur={setErreur} />
        <p className="px-1 text-sm text-neutral-500">{GEL_AUTOMATIQUE}</p>
        <button
          onClick={() => setConfirmer(true)}
          disabled={!online || annulation}
          className="w-full h-11 text-sm font-semibold text-red-700 disabled:opacity-50"
        >
          Annuler l’import
        </button>
      </div>
      <Modal isOpen={confirmer} onClose={() => setConfirmer(false)} title="Annuler l’import ?" size="sm">
        <p className="text-neutral-600">
          Tous les versements importés seront retirés de l’épargne. Vous pourrez importer un fichier corrigé ou saisir les soldes.
        </p>
        <div className="mt-5 grid grid-cols-2 gap-3">
          <button onClick={() => setConfirmer(false)} className="h-12 rounded-full bg-neutral-100 font-semibold">Garder</button>
          <button onClick={onAnnuler} disabled={annulation} className="h-12 rounded-full bg-red-600 text-white font-bold disabled:opacity-50">
            {annulation ? '…' : 'Retirer'}
          </button>
        </div>
      </Modal>
    </>
  )
}

/** Soldes de départ en lecture : note (soldes) ou versements importés (import) */
function ListeSoldes({ reprise: r, titre }: { reprise: Reprise; titre: string }) {
  const id = useId()
  return (
    <section className="bg-white rounded-3xl shadow-sm" aria-labelledby={id}>
      <h2 id={id} className="px-4 pt-4 pb-1 text-[15px] font-bold text-neutral-900">{titre}</h2>
      {r.soldes.length === 0 ? (
        <p className="px-4 py-4 text-sm text-neutral-500">Aucun solde de départ.</p>
      ) : (
        <ul className="divide-y divide-neutral-100">
          {r.soldes.map((s) => {
            const detail = detailVersements(s) ?? s.note
            return (
              <li key={s.cotisationId || s.membreId} className="flex items-start gap-3 px-4 py-3">
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold text-neutral-900">{`${s.firstName} ${s.lastName}`.trim()}</span>
                  {detail && <span className="block text-sm text-neutral-500">{detail}</span>}
                </span>
                <span className="font-bold tabular-nums">{formatF(s.montant)}</span>
              </li>
            )
          })}
        </ul>
      )}
      <p className="px-4 py-3 border-t border-neutral-100 text-sm font-semibold text-neutral-900">{totalTexte(r.total, r.nombreMembres)}</p>
    </section>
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
        {r.mode === 'IMPORT' && !!r.nombreLignes && <p className="text-sm text-neutral-500">Cahier importé : {pluriel(r.nombreLignes, 'versement')}</p>}
      </section>
      <ListeSoldes reprise={r} titre="Soldes de départ" />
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
