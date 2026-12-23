/**
 * T2 — Fiche Tontine (gabarit « fiche d'objet » de Wave) :
 * montant énorme, 2 boutons pilule, carte de rubriques, historique des paiements.
 *
 * Vue gestionnaire : Encaisser · Valider (n) ; vue membre : Payer · Mon tour ; brouillon : Lancer.
 */
import { Fragment, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { toast } from 'sonner'
import { clsx } from 'clsx'
import {
  ArrowLeft, Eye, EyeOff, UserPlus, Info, Users, RefreshCw, Settings, Trophy, ChevronRight,
  CreditCard, ListChecks, Send, CalendarClock, Play, Lock, RotateCw, Clock, CheckCircle2, AlertTriangle, Download, XCircle, Star, Wallet,
} from 'lucide-react'
import { useCaisse } from '@/hooks/useCaisse'
import { InitialsAvatar } from '@/components/ui/Section'
import { ChipRow, FilterChip } from '@/components/ui/ChipRow'
import { telechargerCsv } from '@/lib/exportCsv'
import { messageErreur } from '@/lib/apiError'
import { erreurTontine, jourMoisAnnee, nomPeriode } from '@/lib/periodes'
import { Modal } from '@/components/ui/Modal'
import { AddMembreModal } from '@/components/shared/AddMembreModal'
import { useTontineVue } from '@/hooks/useTontineVue'
import { useCycles } from '@/hooks/useCycles'
import { useMembres } from '@/hooks/useMembres'
import { useRecapCycle, useValiderCotisation } from '@/hooks/useCotisations'
import { EpargneParMembre, RepartitionFinale } from '@/components/epargne/TableauxEpargne'
import { RetraitMembre } from '@/components/epargne/RetraitMembre'
import { useActiverTontine } from '@/hooks/useTontines'
import { useCotisantSummary, useCotisationsParStatut } from '@/hooks/useMe'
import { useLocalPreference } from '@/hooks/useLocalPreference'
import { useOnline } from '@/hooks/useOnline'
import { formatF, formatDateCourte } from '@/lib/format'
import { paymentMethodLabel } from '@/lib/paymentMethods'
import { libelleMontant, compteARebours } from '@/lib/tontineLabels'
import { CotisationStatut, CycleStatut, MembreStatut, TontineStatut } from '@/types/common'
import { TontineType } from '@/types/tontine'
import { MoyenRemiseMembre } from '@/components/pay/MoyenRemiseMembre'
import { moyensProposes } from '@/lib/moyensPaiement'
import type { Cotisation } from '@/types/cotisation'

/**
 * 3 filtres, comme l'historique Wave : tout, ce qui attend une validation, ce qui pose problème.
 * « À régler » (membre) / « À relancer » (gestionnaire) regroupe les paiements en retard et refusés.
 */
const FILTRES: { id: string; label: string; labelGerant: string; statuts: CotisationStatut[] }[] = [
  { id: 'tous', label: 'Tous', labelGerant: 'Tous', statuts: [] },
  { id: 'attente', label: 'En attente', labelGerant: 'À valider', statuts: [CotisationStatut.EN_ATTENTE] },
  { id: 'probleme', label: 'À régler', labelGerant: 'À relancer', statuts: [CotisationStatut.EN_RETARD, CotisationStatut.REFUSE] },
]

/** Rubrique de date d'un paiement : Aujourd'hui, Hier, Cette semaine, puis le mois (« Octobre 2026 ») */
function rubriqueDate(iso: string): string {
  const d = new Date(iso)
  const minuit = new Date()
  minuit.setHours(0, 0, 0, 0)
  const jours = Math.floor((minuit.getTime() - new Date(d).setHours(0, 0, 0, 0)) / 86_400_000)
  if (jours <= 0) return "Aujourd'hui"
  if (jours === 1) return 'Hier'
  if (jours < 7) return 'Cette semaine'
  const mois = d.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })
  return mois.charAt(0).toUpperCase() + mois.slice(1)
}

/** Heure seule pour aujourd'hui et hier, sinon jour + heure (« lun. 10:15 », « 12 oct. 10:15 ») */
function heurePaiement(iso: string): string {
  const d = new Date(iso)
  const heure = d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
  const r = rubriqueDate(iso)
  if (r === "Aujourd'hui" || r === 'Hier') return heure
  if (r === 'Cette semaine') return `${d.toLocaleDateString('fr-FR', { weekday: 'short' })} ${heure}`
  return `${d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })} ${heure}`
}

const STATUT_PILL: Record<CotisationStatut, { label: string; cls: string; icon: JSX.Element }> = {
  EN_ATTENTE: { label: 'En attente', cls: 'bg-amber-50 text-amber-800', icon: <Clock size={13} /> },
  VALIDE: { label: 'Validé', cls: 'bg-primary-50 text-primary-800', icon: <CheckCircle2 size={13} /> },
  EN_RETARD: { label: 'En retard', cls: 'bg-red-50 text-red-700', icon: <AlertTriangle size={13} /> },
  REFUSE: { label: 'Refusé', cls: 'bg-red-50 text-red-700', icon: <XCircle size={13} /> },
}

const PAGE = 30

export function FicheTontinePage() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const online = useOnline()
  const v = useTontineVue(id)
  const t = v.tontine
  const gerant = v.vue === 'GERE'

  const [hiddenPref, setHiddenPref] = useLocalPreference<'0' | '1'>('dinthialma_hide_amount', '0', ['0', '1'] as const)
  const hidden = hiddenPref === '1'
  const [filtre, setFiltre] = useState('tous')
  const [limite, setLimite] = useState(PAGE)
  const [addOpen, setAddOpen] = useState(false)
  const [confirmLancer, setConfirmLancer] = useState(false)
  // DATE_DEBUT_PASSEE au lancement (B46) : on propose de corriger la date, sans décalage automatique
  const [dateLancement, setDateLancement] = useState<string | null>(null)

  const { data: cyclesData } = useCycles(id, 0, 200)
  const cycles = cyclesData?.content ?? []
  const cycleEnCours = cycles.find((c) => c.statut === CycleStatut.EN_COURS)
  const { data: membresData } = useMembres(id, 0, 200)
  const membres = membresData?.content ?? []
  const actifs = membres.filter((m) => m.statut === MembreStatut.ACTIF)
  const recap = useRecapCycle(id, cycleEnCours?.id ?? '', 0, 200, gerant && !!cycleEnCours)
  // Épargne en cours (FR29) : cotisé, retiré, solde par membre ; la répartition finale vient de /distribution (B51)
  const epargneEnCours = t?.tontineType === TontineType.EVENEMENTIELLE
    && (t?.statut === TontineStatut.ACTIVE || t?.statut === TontineStatut.SUSPENDUE)
  const cotisant = useCotisantSummary(v.vue === 'COTISE')
  // FR07 (B29) : rubrique Caisse ; membre sans le droit (403 CAISSE_NON_VISIBLE) : rubrique masquée, sans erreur
  const caisse = useCaisse(id, v.vue !== 'LECTURE')
  const maLigne = cotisant.data?.tontines.find((l) => l.tontineId === id)

  const statuts = FILTRES.find((f) => f.id === filtre)?.statuts ?? []
  // Tout l'historique est chargé une fois ; filtres et compteurs se calculent ici
  const historique = useCotisationsParStatut(id, [], {
    membreId: v.vue === 'COTISE' ? v.ma?.monMembreId ?? undefined : undefined,
  })
  const { mutate: valider, isPending: validating } = useValiderCotisation()
  const { mutate: activer, isPending: activating } = useActiverTontine()

  const lignesRecap = recap.data?.content ?? []
  const collecte = lignesRecap.filter((l) => l.statutCotisation === CotisationStatut.VALIDE).reduce((s, l) => s + (l.montant ?? 0), 0)
  // Le collecté compte les membres sortis qui ont payé (B48) ; « x/y payés » ne compte que les actifs
  const ontPaye = lignesRecap.filter((l) => l.statutCotisation === CotisationStatut.VALIDE && l.statutMembre === MembreStatut.ACTIF).length
  const enAttente = lignesRecap.filter((l) => l.statutCotisation === CotisationStatut.EN_ATTENTE).length
  const actifsRecap = lignesRecap.filter((l) => l.statutMembre === MembreStatut.ACTIF).length

  const prochainsGagnants = useMemo(() => {
    if (!t || t.tontineType !== TontineType.ROTATIVE || t.ordreBeneficiaire !== 'ROTATION') return []
    return actifs
      .filter((m) => !m.aRecuJackpot)
      .sort((a, b) => (a.ordreJackpot ?? 0) - (b.ordreJackpot ?? 0))
      .slice(0, Math.max(1, t.nombreGagnants || 1))
      .map((m) => m.user.firstName)
  }, [t, actifs])

  if (v.isLoading) return <FicheSkeleton />
  if (v.isError || !t) {
    return (
      <div className="min-h-[100dvh] bg-[#f2f3f5] p-4">
        <BackButton />
        <section className="mt-4 bg-white rounded-3xl shadow-sm p-6 text-center">
          <p className="text-lg font-bold text-neutral-900">Tontine introuvable</p>
          <button onClick={() => v.refetch()} className="mt-4 h-11 px-4 rounded-full bg-neutral-100 text-sm font-semibold inline-flex items-center gap-2">
            <RotateCw size={16} /> Réessayer
          </button>
        </section>
      </div>
    )
  }

  const isEvent = t.tontineType === TontineType.EVENEMENTIELLE
  const brouillon = t.statut === TontineStatut.BROUILLON
  const jackpotEstime = t.montant && !t.montantLibre
    ? Math.round((t.montant * (actifs.length || t.nombreMembres)) / Math.max(1, t.nombreGagnants || 1))
    : null

  // FR25 : « Tour 3 » (rotative), « Jour du 23/11 » ou « Période 3 » (épargne)
  const nomTour = (c: { numeroCycle: number; dateDebut?: string | null }) => nomPeriode(t, c)
  const periodeEnCours = cycleEnCours ? nomTour(cycleEnCours) : null

  // Montant énorme + ligne d'état
  let titreMontant: string
  let montant: number | null
  if (gerant) {
    titreMontant = periodeEnCours ? `Collecté · ${periodeEnCours}` : isEvent ? 'Aucune période en cours' : 'Aucun tour en cours'
    montant = cycleEnCours ? collecte : null
  } else if (isEvent) {
    // FR29 : après un retrait, le solde (cotisé − retiré) est ce qui revient au membre
    const aRetire = (maLigne?.totalRetire ?? 0) > 0
    titreMontant = aRetire ? 'Mon solde' : 'Cotisé par moi'
    montant = aRetire ? maLigne?.solde ?? 0 : maLigne?.totalCotiseValide ?? 0
  } else {
    titreMontant = 'Jackpot du tour'
    montant = jackpotEstime
  }
  const etat = [
    periodeEnCours,
    gerant && cycleEnCours ? `${ontPaye}/${actifsRecap || actifs.length} payés${enAttente ? ` + ${enAttente} en attente` : ''}` : null,
    cycleEnCours ? `fin le ${formatDateCourte(cycleEnCours.dateFin)}` : null,
    isEvent ? compteARebours(t.dateEcheance) : null,
    // FR29 : retraits du membre (vue « Je cotise »)
    !gerant && isEvent && maLigne?.soldeLe ? 'Soldé' : null,
    !gerant && isEvent && (maLigne?.totalRetire ?? 0) > 0 ? `retiré ${formatF(maLigne?.totalRetire)}` : null,
    // FR34 : part de mon cotisé reprise du cahier (B41)
    !gerant && isEvent && (maLigne?.soldeReprise ?? 0) > 0 ? `dont ${formatF(maLigne?.soldeReprise)} du cahier` : null,
  ].filter(Boolean).join(' · ')
  // FR34 : épargne commencée sur un cahier papier avant l'application
  const debutCahier = t.dateDebutReelle ?? maLigne?.dateDebutReelle
  const pct = gerant && t.montant && actifsRecap ? Math.min(100, Math.round((collecte / (t.montant * actifsRecap)) * 100)) : null

  // Boutons pilule
  const due = maLigne?.cotisationDue
  const nbAValider = gerant ? enAttente : 0
  const pills: { label: string; icon: JSX.Element; onClick: () => void; disabled?: boolean }[] = brouillon && gerant
    ? [{ label: 'Lancer la tontine', icon: <Play size={20} />, onClick: () => setConfirmLancer(true), disabled: !online }]
    : gerant
      ? [
          { label: 'Encaisser', icon: <CreditCard size={20} />, onClick: () => navigate(`/encaisser/${id}`), disabled: !cycleEnCours },
          { label: nbAValider ? `Valider (${nbAValider})` : 'Valider', icon: <ListChecks size={20} />, onClick: () => navigate(`/a-valider?tontine=${id}`) },
        ]
      : v.vue === 'COTISE'
        ? [
            {
              // FR29 : un membre soldé ne cotise plus
              label: maLigne?.soldeLe ? 'Soldé' : due?.statut === 'VALIDE' ? 'Payé ✓' : due?.statut === 'EN_ATTENTE' ? 'Déclaré' : 'Payer',
              icon: <Send size={20} />,
              onClick: () => navigate(`/payer/${id}`),
              disabled: !due || !!maLigne?.soldeLe,
            },
            // Une épargne n'a pas de tour de jackpot (FR25)
            ...(isEvent ? [] : [{ label: 'Mon tour', icon: <CalendarClock size={20} />, onClick: () => navigate('/jackpots') }]),
            ...(t.tontineType === 'ROTATIVE' && t.statut === 'ACTIVE'
              ? [{ label: 'Priorité', icon: <Star size={20} />, onClick: () => navigate(`/tontine/${id}/priorites`) }]
              : []),
          ]
        : []

  const toutes = [...(historique.data ?? [])].sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''))
  const compte = (st: CotisationStatut[]) => toutes.filter((c) => st.includes(c.statut)).length
  const cotisations = statuts.length ? toutes.filter((c) => statuts.includes(c.statut)) : toutes
  const visibles = cotisations.slice(0, limite)
  // Regroupement par rubrique de date, dans l'ordre (plus récent d'abord)
  const groupes: { titre: string; lignes: Cotisation[] }[] = []
  for (const c of visibles) {
    const titre = rubriqueDate(c.createdAt)
    const dernier = groupes[groupes.length - 1]
    if (dernier?.titre === titre) dernier.lignes.push(c)
    else groupes.push({ titre, lignes: [c] })
  }

  const onValider = (c: Cotisation) => valider(
    { tontineId: id, cotisationId: c.id },
    {
      onSuccess: () => toast.success(`Paiement de ${c.membre.firstName} validé`),
      onError: () => toast.error('La validation a échoué. Réessayez.'),
    },
  )

  return (
    <div className="min-h-[100dvh] bg-[#f2f3f5] pb-[max(1.5rem,env(safe-area-inset-bottom))]">
      {/* En-tête */}
      <header className="px-2 pt-[max(0.5rem,env(safe-area-inset-top))] flex items-center justify-between lg:max-w-[1200px] lg:mx-auto lg:px-6 lg:pt-4">
        <BackButton />
        {gerant && !brouillon ? (
          <button onClick={() => setAddOpen(true)} className="h-11 px-4 mr-2 rounded-full bg-white shadow-sm text-sm font-semibold text-neutral-800 inline-flex items-center gap-1.5">
            <UserPlus size={16} /> Membre
          </button>
        ) : (
          <Link to={`/tontine/${id}/reglages`} className="h-11 px-4 mr-2 rounded-full bg-white shadow-sm text-sm font-semibold text-neutral-800 inline-flex items-center gap-1.5">
            <Info size={16} /> Infos
          </Link>
        )}
      </header>

      {/* Desktop : identité + montant + boutons + rubriques à gauche, paiements en tableau à droite */}
      <main className="px-4 max-w-lg mx-auto md:max-w-5xl md:grid md:grid-cols-2 md:gap-6 md:items-start lg:max-w-[1200px] lg:px-8 lg:pb-10 lg:grid-cols-[380px_minmax(0,1fr)]">
        <div className="space-y-4">
          {/* Identité + montant */}
          <section className="text-center pt-2 lg:bg-white lg:rounded-3xl lg:shadow-sm lg:p-5">
            <div className="flex items-center justify-center gap-2">
              <InitialsAvatar name={t.nom} size={40} />
              <h1 className="text-lg font-bold text-neutral-900 truncate max-w-[70%]">{t.nom}</h1>
            </div>
            <div className="mt-2 flex flex-wrap justify-center gap-1.5">
              {v.vue !== 'LECTURE' && (
                <span className="rounded-full bg-white px-2.5 py-1 text-xs font-semibold text-neutral-700 shadow-sm">
                  {gerant ? 'Gestionnaire' : 'Membre'}
                </span>
              )}
              {t.statut !== TontineStatut.ACTIVE && (
                <span className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800">
                  {t.statut === TontineStatut.BROUILLON ? 'Brouillon' : t.statut === TontineStatut.SUSPENDUE ? 'Suspendue' : 'Terminée'}
                </span>
              )}
              {v.vue === 'LECTURE' && (
                <span className="rounded-full bg-neutral-200 px-2.5 py-1 text-xs font-semibold text-neutral-700 inline-flex items-center gap-1">
                  <Lock size={11} /> Lecture seule
                </span>
              )}
            </div>
            {v.deuxVues && (
              <div role="tablist" aria-label="Vue" className="mt-3 mx-auto flex max-w-[17rem] rounded-full bg-white p-1 shadow-sm">
                {(['COTISE', 'GERE'] as const).map((m) => (
                  <button
                    key={m}
                    role="tab"
                    aria-selected={v.vue === m}
                    onClick={() => v.setVue(m)}
                    className={clsx('flex-1 h-9 rounded-full text-sm font-semibold', v.vue === m ? 'bg-primary-700 text-white' : 'text-neutral-600')}
                  >
                    {m === 'GERE' ? 'Gestionnaire' : 'Membre'}
                  </button>
                ))}
              </div>
            )}

            <p className="mt-4 text-xs font-semibold tracking-[0.14em] text-neutral-500 uppercase">{titreMontant}</p>
            <div className="mt-1 flex items-center justify-center gap-1">
              <span className="text-[40px] leading-none font-extrabold tabular-nums text-neutral-900">
                {montant === null ? '—' : hidden ? '••••••' : `${!gerant && !isEvent ? '≈ ' : ''}${formatF(montant)}`}
              </span>
              <button
                onClick={() => setHiddenPref(hidden ? '0' : '1')}
                className="w-12 h-12 rounded-full flex items-center justify-center text-neutral-500 hover:bg-black/5"
                aria-label={hidden ? 'Afficher le montant' : 'Masquer le montant'}
              >
                {hidden ? <Eye size={20} /> : <EyeOff size={20} />}
              </button>
            </div>
            <p className="mt-1 text-sm text-neutral-500">
              {libelleMontant(t)}
              {etat ? ` · ${etat}` : ''}
            </p>
            {debutCahier && <p className="mt-1 text-sm text-neutral-500">Commencée sur cahier le {jourMoisAnnee(debutCahier)}</p>}
            {pct !== null && (
              <div className="mt-3 mx-auto max-w-xs h-2 rounded-full bg-white lg:bg-neutral-100 overflow-hidden">
                <div className="h-full bg-primary-600 rounded-full" style={{ width: `${pct}%` }} />
              </div>
            )}
          </section>

          {/* Boutons pilule */}
          {pills.length > 0 && (
            <div className={clsx('grid gap-3', pills.length === 2 ? 'grid-cols-2' : 'grid-cols-1')}>
              {pills.map((p) => (
                <button
                  key={p.label}
                  onClick={p.onClick}
                  disabled={p.disabled}
                  className="h-14 rounded-full bg-primary-700 text-white font-bold text-[16px] inline-flex items-center justify-center gap-2 active:scale-[0.97] transition disabled:opacity-50"
                >
                  {p.icon} {p.label}
                </button>
              ))}
            </div>
          )}

          {/* FR39 : moyen de réception préféré du membre (tontine créée avec B57) */}
          {v.vue === 'COTISE' && maLigne?.monMembreId && !!maLigne.moyensRemise?.length && t.statut !== TontineStatut.TERMINEE && (
            <MoyenRemiseMembre tontineId={id} membreId={maLigne.monMembreId} proposes={moyensProposes(maLigne)} prefere={maLigne.moyenRemisePrefere} />
          )}

          {/* FR35 : demande de retrait par le membre (B42 lot 2) */}
          {v.vue === 'COTISE' && isEvent && maLigne && <RetraitMembre tontine={t} ligne={maLigne} />}

          {/* FR29 : épargne par membre (gestionnaire), puis répartition finale relue depuis /distribution */}
          {gerant && epargneEnCours && <EpargneParMembre tontineId={id} />}
          {isEvent && v.vue !== 'LECTURE' && <RepartitionFinale tontineId={id} gerant={gerant} proposes={t.moyensRemise?.length ? moyensProposes(t) : undefined} />}

          {/* Rubriques */}
          <section className="bg-white rounded-3xl shadow-sm divide-y divide-neutral-100">
            <Rubrique to={`/tontine/${id}/membres`} icon={<Users size={20} />} label="Membres" value={String(t.nombreMembresActuels)} />
            <Rubrique to={`/tontine/${id}/tours`} icon={<RefreshCw size={20} />} label={isEvent ? 'Périodes' : 'Tours'} value={periodeEnCours ? `${periodeEnCours} en cours` : undefined} />
            {caisse.data && !brouillon && (
              <Rubrique to={`/tontine/${id}/caisse`} icon={<Wallet size={20} />} label="Caisse" value={hidden ? '••••••' : formatF(caisse.data.commune.solde)} />
            )}
            {gerant && <Rubrique to={`/tontine/${id}/reglages`} icon={<Settings size={20} />} label="Réglages" />}
            {prochainsGagnants.length > 0 && (
              <div className="flex items-center gap-3 px-4 min-h-[56px]">
                <Trophy size={20} className="text-yellow-700" />
                <span className="flex-1 text-[15px] text-neutral-800">Prochain gagnant</span>
                <span className="text-sm font-semibold text-neutral-900">{prochainsGagnants.join(', ')}</span>
              </div>
            )}
          </section>
        </div>

        {/* Historique */}
        <section className="mt-4 md:mt-0 bg-white rounded-3xl shadow-sm">
          <div className="px-4 pt-4 flex items-center justify-between">
            <h2 className="text-[17px] font-semibold text-neutral-900">{gerant ? 'Paiements' : 'Mes paiements'}</h2>
            {gerant && (
              <button
                onClick={async () => {
                  try {
                    await telechargerCsv(`/v1/tontines/${id}/cotisations/export`, statuts.length === 1 ? { statut: statuts[0] } : {}, `paiements-${t.nom}.csv`)
                  } catch (err) {
                    toast.error(messageErreur(err, "L'export a échoué. Réessayez."))
                  }
                }}
                className="h-9 px-3 rounded-full text-sm font-semibold text-primary-800 hover:bg-primary-50 inline-flex items-center gap-1.5"
              >
                <Download size={15} /> Exporter
              </button>
            )}
          </div>
          <ChipRow bleed={false} className="px-4 py-3">
            {FILTRES.map((f) => {
              const n = f.statuts.length ? compte(f.statuts) : 0
              return (
                <FilterChip
                  key={f.id}
                  label={gerant ? f.labelGerant : f.label}
                  actif={filtre === f.id}
                  onClick={() => { setFiltre(f.id); setLimite(PAGE) }}
                  count={n}
                  alerte={f.id === 'probleme' && n > 0}
                />
              )
            })}
          </ChipRow>
          {historique.isLoading ? (
            <div className="px-4 pb-4 space-y-2" aria-busy="true">
              {[0, 1, 2].map((i) => <div key={i} className="h-14 rounded-2xl bg-neutral-100 animate-pulse" />)}
            </div>
          ) : historique.isError ? (
            <div className="px-4 pb-6 text-center">
              <p className="text-sm text-neutral-600">Impossible de charger les paiements.</p>
              <button onClick={() => historique.refetch()} className="mt-3 h-11 px-4 rounded-full bg-neutral-100 text-sm font-semibold">Réessayer</button>
            </div>
          ) : visibles.length === 0 ? (
            <p className="px-4 pb-6 text-sm text-neutral-500 text-center">
              {filtre === 'probleme'
                ? (gerant ? 'Aucun paiement à relancer' : 'Rien à régler, tout est en ordre')
                : filtre === 'attente'
                  ? (gerant ? 'Aucun paiement à valider' : 'Aucun paiement en attente')
                  : 'Aucun paiement'}
            </p>
          ) : (
            <>
            {/* Desktop : tableau (rubriques de date en lignes de séparation) */}
            <TableauPaiements
              tontineId={id}
              nomTour={nomTour}
              gerant={gerant}
              cotisant={v.vue === 'COTISE'}
              groupes={groupes}
              cycles={cycles}
              online={online}
              validating={validating}
              onValider={onValider}
              onPayer={() => navigate(`/payer/${id}`)}
            />
            {/* Mobile : liste */}
            <div className="lg:hidden">
            {groupes.map((g) => (
            <div key={g.titre}>
            <p className="px-4 pt-3 pb-1 text-xs font-semibold tracking-[0.12em] uppercase text-neutral-500">{g.titre}</p>
            <ul className="divide-y divide-neutral-100">
              {g.lignes.map((c) => {
                const st = STATUT_PILL[c.statut]
                const nom = `${c.membre.firstName} ${c.membre.lastName}`.trim()
                const cycle = cycles.find((cy) => cy.id === c.cycleId)
                return (
                  <li key={c.id} className="flex items-center gap-3 px-4 py-3 min-h-[64px]">
                    <Link to={`/recu/${id}/${c.id}`} className="flex items-center gap-3 min-w-0 flex-1">
                      {gerant ? <InitialsAvatar name={nom || '?'} /> : null}
                      <span className="min-w-0">
                        <span className="block font-semibold text-neutral-900 truncate">
                          {gerant ? nom : `Cotisation${cycle ? ` · ${nomTour(cycle)}` : ''}`}
                        </span>
                        <span className="block text-sm text-neutral-500 truncate">
                          {paymentMethodLabel(c.methodePaiement)} · {heurePaiement(c.createdAt)}
                        </span>
                        {c.note?.trim() && <span className="block text-sm italic text-neutral-600 truncate">{c.note.trim()}</span>}
                      </span>
                    </Link>
                    <span className="flex flex-col items-end gap-1 flex-shrink-0">
                      <span className="font-bold tabular-nums">{formatF(c.montant)}</span>
                      {gerant && c.statut === CotisationStatut.EN_ATTENTE ? (
                        <button
                          onClick={() => onValider(c)}
                          disabled={!online || validating}
                          className="h-9 px-3 rounded-full bg-primary-700 text-white text-xs font-bold disabled:opacity-50"
                        >
                          Valider
                        </button>
                      ) : (
                        <span className={clsx('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold', st.cls)}>
                          {st.icon} {st.label}
                        </span>
                      )}
                      {/* Membre : un paiement refusé ou en retard se règle d'un geste */}
                      {v.vue === 'COTISE' && (c.statut === CotisationStatut.REFUSE || c.statut === CotisationStatut.EN_RETARD) && (
                        <button
                          onClick={() => navigate(`/payer/${id}`)}
                          disabled={!online}
                          className="text-xs font-bold text-primary-800 inline-flex items-center gap-0.5 disabled:opacity-50"
                        >
                          {c.statut === CotisationStatut.REFUSE ? 'Repayer' : 'Payer'} <ChevronRight size={14} />
                        </button>
                      )}
                    </span>
                  </li>
                )
              })}
            </ul>
            </div>
            ))}
            </div>
            </>
          )}
          {cotisations.length > limite && (
            <button onClick={() => setLimite((l) => l + PAGE)} className="w-full h-12 text-sm font-semibold text-primary-800 border-t border-neutral-100">
              Voir plus
            </button>
          )}
        </section>
      </main>

      {gerant && <AddMembreModal tontineId={id} isOpen={addOpen} onClose={() => setAddOpen(false)} />}

      <Modal isOpen={confirmLancer} onClose={() => { setConfirmLancer(false); setDateLancement(null) }} title="Lancer la tontine ?" size="sm">
        {dateLancement ? (
          <>
            <p role="alert" className="text-neutral-700">{dateLancement} Le calendrier annoncé aux membres ne change jamais sans vous.</p>
            <div className="mt-5 grid grid-cols-2 gap-3">
              <button onClick={() => { setConfirmLancer(false); setDateLancement(null) }} className="h-12 rounded-full bg-neutral-100 font-semibold">Annuler</button>
              <button onClick={() => navigate(`/tontine/${id}/modifier?champ=dateDebut`)} className="h-12 rounded-full bg-primary-700 text-white font-bold">
                Modifier la date
              </button>
            </div>
          </>
        ) : (
          <>
            <p className="text-neutral-600">Les membres pourront commencer à cotiser. Vérifiez que tout le monde est ajouté.</p>
            <div className="mt-5 grid grid-cols-2 gap-3">
              <button onClick={() => setConfirmLancer(false)} className="h-12 rounded-full bg-neutral-100 font-semibold">Annuler</button>
              <button
                disabled={activating}
                onClick={() => activer(id, {
                  onSuccess: () => { toast.success('Tontine lancée'); setConfirmLancer(false) },
                  onError: (err) => {
                    const e = erreurTontine(err, {}, 'Le lancement a échoué. Réessayez.')
                    if (e.code === 'DATE_DEBUT_PASSEE') setDateLancement(e.texte)
                    else toast.error(e.texte)
                  },
                })}
                className="h-12 rounded-full bg-primary-700 text-white font-bold disabled:opacity-50"
              >
                {activating ? 'Lancement…' : 'Lancer'}
              </button>
            </div>
          </>
        )}
      </Modal>
    </div>
  )
}

/**
 * Desktop : paiements de la tontine en tableau.
 * Gestionnaire : membre, montant, moyen, référence, date, statut, saisi par (+ Valider sur les lignes en attente).
 * Membre : tour, montant, moyen, référence, date, statut (+ Payer / Repayer sur un retard ou un refus).
 */
function TableauPaiements({ tontineId, nomTour, gerant, cotisant, groupes, cycles, online, validating, onValider, onPayer }: {
  tontineId: string
  nomTour: (cycle: { numeroCycle: number; dateDebut?: string | null }) => string
  gerant: boolean
  cotisant: boolean
  groupes: { titre: string; lignes: Cotisation[] }[]
  cycles: { id: string; numeroCycle: number; dateDebut?: string | null }[]
  online: boolean
  validating: boolean
  onValider: (c: Cotisation) => void
  onPayer: () => void
}) {
  const navigate = useNavigate()
  const th = 'px-3 py-2.5 text-left text-xs font-semibold uppercase tracking-wide text-neutral-500'
  const td = 'px-3 py-3'
  const nbCols = gerant ? 8 : 7
  return (
    <div className="hidden lg:block overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="bg-neutral-50 border-y border-neutral-100">
          <tr>
            <th className={`${th} pl-4`}>{gerant ? 'Membre' : 'Tour'}</th>
            <th className={`${th} text-right`}>Montant</th>
            <th className={th}>Moyen</th>
            <th className={th}>Référence / note</th>
            <th className={th}>Date</th>
            <th className={th}>Statut</th>
            {gerant && <th className={th}>Saisi par</th>}
            <th className={`${th} pr-4`}><span className="sr-only">Actions</span></th>
          </tr>
        </thead>
        <tbody>
          {groupes.map((g) => (
            <Fragment key={g.titre}>
              <tr className="border-t border-neutral-100">
                <th colSpan={nbCols} scope="colgroup" className="px-4 pt-3 pb-1 text-left text-xs font-semibold tracking-[0.12em] uppercase text-neutral-500">
                  {g.titre}
                </th>
              </tr>
              {g.lignes.map((c) => {
                const st = STATUT_PILL[c.statut]
                const nom = `${c.membre.firstName} ${c.membre.lastName}`.trim()
                const cycle = cycles.find((cy) => cy.id === c.cycleId)
                // FR34 : solde de départ repris du cahier (B41)
                const saisiPar = c.origine === 'REPRISE' ? 'Reprise du cahier' : c.enregistrePar ? `${c.enregistrePar.firstName} ${c.enregistrePar.lastName}`.trim() : 'Le membre'
                const ouvrir = () => navigate(`/recu/${tontineId}/${c.id}`)
                return (
                  <tr key={c.id} onClick={ouvrir} className="border-t border-neutral-100 cursor-pointer hover:bg-neutral-50">
                    <td className={`${td} pl-4`}>
                      {gerant ? (
                        <span className="flex items-center gap-2.5 min-w-0">
                          <InitialsAvatar name={nom || '?'} size={32} />
                          <Link to={`/recu/${tontineId}/${c.id}`} onClick={(e) => e.stopPropagation()} className="font-semibold text-neutral-900 truncate hover:underline">
                            {nom}
                          </Link>
                        </span>
                      ) : (
                        <Link to={`/recu/${tontineId}/${c.id}`} onClick={(e) => e.stopPropagation()} className="font-semibold text-neutral-900 hover:underline">
                          {cycle ? nomTour(cycle) : 'Cotisation'}
                        </Link>
                      )}
                    </td>
                    <td className={`${td} text-right font-semibold tabular-nums whitespace-nowrap`}>{formatF(c.montant)}</td>
                    <td className={`${td} text-neutral-600 whitespace-nowrap`}>{paymentMethodLabel(c.methodePaiement)}</td>
                    <td className={`${td} text-neutral-600`}>
                      <span className="font-mono text-xs">{c.referenceTransaction || '—'}</span>
                      {c.note?.trim() && <span className="block text-xs italic text-neutral-600 max-w-[14rem] truncate">{c.note.trim()}</span>}
                    </td>
                    <td className={`${td} text-neutral-500 whitespace-nowrap`}>{heurePaiement(c.createdAt)}</td>
                    <td className={td}>
                      <span className={clsx('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold whitespace-nowrap', st.cls)}>
                        {st.icon} {st.label}
                      </span>
                    </td>
                    {gerant && <td className={`${td} text-neutral-600 truncate max-w-[10rem]`}>{saisiPar}</td>}
                    <td className={`${td} pr-4 text-right`} onClick={(e) => e.stopPropagation()}>
                      {gerant && c.statut === CotisationStatut.EN_ATTENTE && (
                        <button
                          onClick={() => onValider(c)}
                          disabled={!online || validating}
                          className="h-8 px-3 rounded-full bg-primary-700 text-white text-xs font-bold hover:bg-primary-800 disabled:opacity-50"
                        >
                          Valider
                        </button>
                      )}
                      {cotisant && (c.statut === CotisationStatut.REFUSE || c.statut === CotisationStatut.EN_RETARD) && (
                        <button
                          onClick={onPayer}
                          disabled={!online}
                          className="h-8 px-3 rounded-full bg-primary-50 text-primary-800 text-xs font-bold hover:bg-primary-100 disabled:opacity-50"
                        >
                          {c.statut === CotisationStatut.REFUSE ? 'Repayer' : 'Payer'}
                        </button>
                      )}
                    </td>
                  </tr>
                )
              })}
            </Fragment>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function Rubrique({ to, icon, label, value }: { to: string; icon: JSX.Element; label: string; value?: string }) {
  return (
    <Link to={to} className="flex items-center gap-3 px-4 min-h-[56px] hover:bg-neutral-50">
      <span className="text-neutral-600">{icon}</span>
      <span className="flex-1 text-[15px] text-neutral-800">{label}</span>
      {value && <span className="text-sm text-neutral-500">{value}</span>}
      <ChevronRight size={18} className="text-neutral-300" />
    </Link>
  )
}

function BackButton() {
  const navigate = useNavigate()
  return (
    <button
      onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/accueil'))}
      className="w-12 h-12 rounded-full flex items-center justify-center text-neutral-900 hover:bg-black/5"
      aria-label="Retour"
    >
      <ArrowLeft size={24} />
    </button>
  )
}

function FicheSkeleton() {
  return (
    <div className="min-h-[100dvh] bg-[#f2f3f5] p-4 space-y-4" aria-busy="true">
      <div className="mx-auto h-8 w-40 rounded-xl bg-white animate-pulse" />
      <div className="mx-auto h-12 w-56 rounded-xl bg-white animate-pulse" />
      <div className="grid grid-cols-2 gap-3"><div className="h-14 rounded-full bg-white animate-pulse" /><div className="h-14 rounded-full bg-white animate-pulse" /></div>
      <div className="h-40 rounded-3xl bg-white animate-pulse" />
    </div>
  )
}
