/**
 * Modifier une tontine en brouillon (gestionnaire) — depuis Réglages.
 *
 * FR38 : même présentation que l'assistant de création, sans défilement. L'écran principal montre les règles en tuiles ;
 * chaque tuile ouvre l'écran correspondant de la création (mêmes composants) : nom, montant et rythme, calendrier,
 * membres et jackpot, gagnants et remise. « Valider » revient aux tuiles, « Enregistrer » envoie le tout.
 * La requête et les contrôles sont ceux d'avant FR38. Le mode des tours (automatique / manuel) n'est pas modifiable
 * par l'API après création ; l'ouverture des tours et la remise automatique se règlent dans les Réglages.
 * FR39 (B57) : tuiles « Paiement » et « Réception » (mêmes écrans que la création) ; moyens et numéros envoyés
 * seulement s'ils changent.
 */
import { useEffect, useState, type ReactNode } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { clsx } from 'clsx'
import { CalendarDays, ChevronRight, HandCoins, PenLine, Smartphone, Trophy, Users, Wallet } from 'lucide-react'
import { ScreenHeader } from '@/components/layout/ScreenHeader'
import { Stepper } from '@/components/ui/Stepper'
import { AmountPad, BigAmount } from '@/components/pay/AmountPad'
import { useTontineVue } from '@/hooks/useTontineVue'
import { useUpdateTontine, useSimulation } from '@/hooks/useTontines'
import { CalendrierApercu } from '@/components/tontine/CalendrierApercu'
import { useCodeList } from '@/hooks/useCodeList'
import { useOnline } from '@/hooks/useOnline'
import { formatF, formatDateCourte, sansPointFinal } from '@/lib/format'
import {
  rythmeDe, dureeTour, echeancePhrase, jourEcheanceValide, capital,
  RYTHME_PAR_DEFAUT, HEURE_ECHEANCE_DEFAUT, DECLENCHEMENTS, ORDRES_DEFAUT, ORDRE_LABEL, ORDRE_DETAIL,
  type Rythme,
} from '@/lib/tontineLabels'
import { aujourdhuiDakar, dateDebutPassee, erreurTontine } from '@/lib/periodes'
import { TontineStatut } from '@/types/common'
import { TontineType, type UpdateTontineRequest, type DeclenchementJackpot } from '@/types/tontine'
import { CartesChoix } from './creation/CartesChoix'
import { ChoixRythme } from './creation/ChoixRythme'
import { LimitePaiement } from './creation/LimitePaiement'
import { CartesMoyens } from '@/components/pay/CartesMoyens'
import { NumeroModal } from '@/components/pay/NumeroModal'
import { BoutonNumero } from '@/components/pay/BoutonNumero'
import { useAuth } from '@/hooks/useAuth'
import { listeMoyens, moyensAcceptes, moyensProposes, normaliserNumero } from '@/lib/moyensPaiement'
import { paymentMethodLabel } from '@/lib/paymentMethods'
import { formatPhoneLocal } from '@/lib/phone'
import type { MoyenPaiement } from '@/types/paiement'

const champ = 'mt-1 w-full h-12 px-4 rounded-2xl bg-neutral-100 text-[16px] outline-none focus:ring-2 focus:ring-primary-600'
const isoJour = (v: string | null | undefined) => (v ? v.slice(0, 10) : '')
const DATE_PASSEE = 'La date de début est passée : choisissez aujourd’hui ou une date future.'

type Section = 'nom' | 'montant' | 'quand' | 'jackpot' | 'gagnants' | 'paiement' | 'reception'
const TITRES: Record<Section, string> = {
  nom: 'Nom et description',
  montant: 'Combien et à quel rythme ?',
  quand: 'Calendrier',
  jackpot: 'Membres et jackpot',
  gagnants: 'Gagnants et remise',
  paiement: 'Comment les membres paient ?',
  reception: 'Comment reçoivent-ils l’argent ?',
}

export function ModifierTontinePage() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const online = useOnline()
  const v = useTontineVue(id)
  const t = v.tontine
  const { mutate: modifier, isPending } = useUpdateTontine()
  const { data: ordreList } = useCodeList('ORDRE_BENEFICIAIRE')
  const ordres = ordreList?.length ? ordreList.map((o) => o.value) : ORDRES_DEFAUT

  const [f, setF] = useState({
    nom: '', description: '', montant: '', rythme: RYTHME_PAR_DEFAUT as Rythme, jour: '', heure: HEURE_ECHEANCE_DEFAUT, dateDebut: '',
    membres: 2, gagnants: 1, ordre: 'ROTATION', parTour: 1, declenchement: 'FIN_DU_TOUR' as DeclenchementJackpot,
    dateEvenement: '', montantLibre: false, minimum: '',
    // FR39 (B57)
    moyensPaiement: [] as MoyenPaiement[], moyensRemise: [] as MoyenPaiement[], numeroWave: '', numeroOrangeMoney: '',
  })
  // FR39 : valeurs chargées, pour n'envoyer que ce qui change
  const [initial, setInitial] = useState<{ moyensPaiement: MoyenPaiement[]; moyensRemise: MoyenPaiement[]; numeroWave: string; numeroOrangeMoney: string } | null>(null)
  const [numeroEdite, setNumeroEdite] = useState<'WAVE' | 'ORANGE_MONEY' | null>(null)
  const { user } = useAuth()
  const [pret, setPret] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // Message sur le champ date : arrivée depuis un lancement refusé (DATE_DEBUT_PASSEE, B46) ou date passée
  const [params] = useSearchParams()
  const depuisLancement = params.get('champ') === 'dateDebut'
  const [erreurDate, setErreurDate] = useState<string | null>(depuisLancement ? `${DATE_PASSEE} Enregistrez, puis relancez la tontine.` : null)
  // Écran ouvert depuis une tuile ; arrivée depuis un lancement refusé : directement le calendrier
  const [section, setSection] = useState<Section | null>(depuisLancement ? 'quand' : null)

  // Préremplissage une fois la tontine chargée
  useEffect(() => {
    if (!t || pret) return
    setF({
      nom: t.nom,
      description: t.description ?? '',
      montant: t.montant ? String(t.montant) : '',
      rythme: rythmeDe(t) ?? RYTHME_PAR_DEFAUT,
      jour: t.jourEcheance ?? '',
      heure: (t.heureEcheance ?? HEURE_ECHEANCE_DEFAUT).slice(0, 5),
      parTour: Math.max(1, t.cotisationsParTour ?? 1),
      declenchement: t.declenchementJackpot ?? 'FIN_DU_TOUR',
      dateDebut: isoJour(t.dateDebut),
      membres: t.nombreMembres || 2,
      gagnants: t.nombreGagnants || 1,
      ordre: t.ordreBeneficiaire ?? 'ROTATION',
      dateEvenement: isoJour(t.dateEcheance),
      montantLibre: !!t.montantLibre,
      minimum: t.montantMinimum ? String(t.montantMinimum) : '',
      moyensPaiement: moyensAcceptes(t),
      moyensRemise: moyensProposes(t),
      numeroWave: normaliserNumero(t.numeroWave ?? ''),
      numeroOrangeMoney: normaliserNumero(t.numeroOrangeMoney ?? ''),
    })
    setInitial({
      moyensPaiement: moyensAcceptes(t), moyensRemise: moyensProposes(t),
      numeroWave: normaliserNumero(t.numeroWave ?? ''), numeroOrangeMoney: normaliserNumero(t.numeroOrangeMoney ?? ''),
    })
    setPret(true)
  }, [t, pret])

  // Calendrier calculé par le backend avec les valeurs en cours de saisie
  const typeTontine = t?.tontineType
  const evenement = typeTontine === TontineType.EVENEMENTIELLE
  const simulable = pret && !!typeTontine && !!f.dateDebut && (!evenement || f.dateEvenement > f.dateDebut)
  const simulation = useSimulation(simulable && typeTontine ? {
    rythmeIntervalle: f.rythme.intervalle,
    rythmeUnite: f.rythme.unite,
    ...(f.jour ? { jourEcheance: f.jour } : {}),
    heureEcheance: f.heure,
    dateDebut: f.dateDebut,
    tontineType: typeTontine,
    ...(evenement ? { dateEcheance: f.dateEvenement } : { nombreMembres: f.membres, nombreGagnants: f.gagnants, cotisationsParTour: f.parTour }),
    ...(!(evenement && f.montantLibre) && Number(f.montant) > 0 ? { montant: Number(f.montant) } : {}),
  } : null)

  if (v.isLoading || (t && !pret)) {
    return <Shell><div className="space-y-4" aria-busy="true">{[0, 1, 2].map((i) => <div key={i} className="h-28 rounded-3xl bg-white animate-pulse" />)}</div></Shell>
  }
  if (!t || v.vue !== 'GERE') {
    return <Shell><p className="pt-8 text-center text-sm text-neutral-500">Réservé au gestionnaire de la tontine.</p></Shell>
  }
  if (t.statut !== TontineStatut.BROUILLON) {
    return <Shell><p className="pt-8 text-center text-sm text-neutral-500">Seule une tontine en brouillon peut être modifiée.</p></Shell>
  }

  const isEvent = t.tontineType === TontineType.EVENEMENTIELLE
  const montant = Number(f.montant)
  const set = <K extends keyof typeof f>(k: K, val: (typeof f)[K]) => { setF((x) => ({ ...x, [k]: val })); setError(null) }
  const minMembres = Math.max(2, t.nombreMembresActuels)

  // Contrôles d'un écran (mêmes messages qu'avant FR38)
  const verifierSection = (s: Section): string | null => {
    switch (s) {
      case 'nom': {
        const n = f.nom.trim()
        return n.length < 2 || n.length > 150 ? 'Le nom doit faire entre 2 et 150 caractères.' : null
      }
      case 'montant':
        if (isEvent) return !f.montantLibre && !(montant > 0) ? 'Indiquez le montant.' : null
        return montant > 0 ? null : 'Indiquez le montant.'
      case 'quand':
        if (!f.dateDebut) return 'Indiquez la date de début.'
        if (isEvent && (!f.dateEvenement || f.dateEvenement <= f.dateDebut)) return "La date de l'événement doit être après le début."
        return null
      case 'jackpot':
        if (f.membres < minMembres) return `Au moins ${minMembres} membres (déjà ajoutés).`
        return f.gagnants < 1 || f.gagnants >= f.membres ? 'Le nombre de gagnants doit être inférieur au nombre de membres.' : null
      case 'gagnants':
        return f.gagnants < 1 || f.gagnants >= f.membres ? 'Le nombre de gagnants doit être inférieur au nombre de membres.' : null
      case 'paiement': return f.moyensPaiement.length ? null : 'Choisissez au moins un moyen.'
      case 'reception': return f.moyensRemise.length ? null : 'Choisissez au moins un moyen.'
    }
  }
  const sections: Section[] = isEvent
    ? ['nom', 'montant', 'quand', 'paiement', 'reception']
    : ['nom', 'montant', 'quand', 'jackpot', 'gagnants', 'paiement', 'reception']
  const verifier = (): string | null => {
    for (const s of sections) {
      const e = verifierSection(s)
      if (e) return e
    }
    return null
  }

  const valider = () => {
    if (!section) return
    const e = verifierSection(section)
    if (e) { setError(e); return }
    setError(null)
    setSection(null)
  }

  const enregistrer = () => {
    const e = verifier()
    if (e) { setError(e); return }
    // « Aujourd'hui » recalculé au moment d'envoyer (heure de Dakar) : prévenir plutôt qu'essuyer un refus
    if (dateDebutPassee(f.dateDebut)) { setErreurDate(DATE_PASSEE); setSection('quand'); return }
    const req: UpdateTontineRequest = {
      nom: f.nom.trim(),
      description: f.description.trim() || undefined,
      rythmeIntervalle: f.rythme.intervalle,
      rythmeUnite: f.rythme.unite,
      frequence: f.rythme.code ?? undefined,
      // "" retire le jour imposé
      jourEcheance: f.jour,
      heureEcheance: f.heure,
      dateDebut: f.dateDebut,
    }
    if (isEvent) {
      req.dateEcheance = f.dateEvenement
      req.nomEvenement = f.nom.trim()
      req.montantLibre = f.montantLibre
      req.montant = f.montantLibre ? undefined : montant
      req.montantMinimum = f.montantLibre && Number(f.minimum) > 0 ? Number(f.minimum) : undefined
    } else {
      req.montant = montant
      req.nombreMembres = f.membres
      req.nombreGagnants = f.gagnants
      req.ordreBeneficiaire = f.ordre
      req.cotisationsParTour = f.parTour
      req.declenchementJackpot = f.declenchement
    }
    // FR39 : moyens et numéros seulement s'ils ont changé (requête d'avant FR39 sinon)
    const memes = (a: MoyenPaiement[], b: MoyenPaiement[]) => a.join() === b.join()
    if (initial && !memes(f.moyensPaiement, initial.moyensPaiement)) req.moyensPaiement = f.moyensPaiement
    if (initial && !memes(f.moyensRemise, initial.moyensRemise)) req.moyensRemise = f.moyensRemise
    if (f.moyensPaiement.includes('WAVE') && f.numeroWave && f.numeroWave !== initial?.numeroWave) req.numeroWave = f.numeroWave
    if (f.moyensPaiement.includes('ORANGE_MONEY') && f.numeroOrangeMoney && f.numeroOrangeMoney !== initial?.numeroOrangeMoney) req.numeroOrangeMoney = f.numeroOrangeMoney
    modifier({ id, request: req }, {
      onSuccess: () => { toast.success('Modifications enregistrées'); navigate(`/tontine/${id}/reglages`, { replace: true }) },
      onError: (err) => {
        const r = erreurTontine(err, {}, "L'enregistrement a échoué. Réessayez.")
        if (r.code === 'DATE_DEBUT_PASSEE') { setErreurDate(r.texte); setSection('quand') }
        else setError(r.texte)
      },
    })
  }

  // ─── Valeurs des tuiles ───────────────────────────────────────────────────
  const jackpot = Math.round((montant * f.membres * f.parTour) / Math.max(1, f.gagnants))
  const limite = echeancePhrase({ rythmeUnite: f.rythme.unite, jourEcheance: f.jour, heureEcheance: f.heure })
  const tuiles: { section: Section; label: string; icone: ReactNode; ton: string; valeur: string; detail?: string }[] = [
    { section: 'nom', label: 'Nom', icone: <PenLine />, ton: 'text-neutral-600', valeur: f.nom.trim() || '—', detail: f.description.trim() || 'Sans description' },
    {
      section: 'montant', label: 'Cotisation', icone: <Wallet />, ton: 'text-emerald-600',
      valeur: isEvent && f.montantLibre ? (Number(f.minimum) > 0 ? `Libre, min. ${formatF(Number(f.minimum))}` : 'Libre') : montant > 0 ? formatF(montant) : '—',
      detail: f.rythme.label,
    },
    {
      section: 'quand', label: 'Calendrier', icone: <CalendarDays />, ton: 'text-sky-600',
      valeur: isEvent
        ? `${f.dateDebut ? sansPointFinal(formatDateCourte(f.dateDebut)) : '—'} → ${f.dateEvenement ? sansPointFinal(formatDateCourte(f.dateEvenement)) : '—'}`
        : `Début le ${f.dateDebut ? sansPointFinal(formatDateCourte(f.dateDebut)) : '—'}`,
      detail: limite ? capital(limite) : 'Fin de chaque période',
    },
    ...(isEvent ? [] : [
      {
        section: 'jackpot' as const, label: 'Membres et jackpot', icone: <Trophy />, ton: 'text-yellow-600',
        valeur: `${f.membres} membres · ${montant > 0 ? formatF(jackpot) : '—'}`,
        detail: `${f.parTour} cotisation${f.parTour > 1 ? 's' : ''} par tour${f.parTour > 1 ? ` · ${dureeTour(f.rythme, f.parTour)}` : ''}`,
      },
      {
        section: 'gagnants' as const, label: 'Gagnants et remise', icone: <Users />, ton: 'text-indigo-600',
        valeur: `${f.gagnants} · ${ORDRE_LABEL[f.ordre] ?? f.ordre}`,
        detail: DECLENCHEMENTS.find((d) => d.value === f.declenchement)?.label,
      },
    ]),
    { section: 'paiement', label: 'Paiement', icone: <Smartphone />, ton: 'text-sky-600', valeur: listeMoyens(f.moyensPaiement) || '—', detail: 'pour les cotisations' },
    { section: 'reception', label: 'Réception', icone: <HandCoins />, ton: 'text-orange-600', valeur: listeMoyens(f.moyensRemise) || '—', detail: isEvent ? 'retraits et répartition' : 'pour le jackpot' },
  ]
  const telephone = user?.phone ?? ''

  const titre = (texte: string) => <h2 className="text-center text-[22px] font-bold leading-tight text-neutral-900">{texte}</h2>

  return (
    <Shell titre={section ? TITRES[section] : undefined} onBack={section ? () => { setError(null); setSection(null) } : undefined}>
      <div className="space-y-3 pt-2 pb-28">
        {!section && (
          <>
            {titre('Vos réglages')}
            <p className="-mt-1 text-center text-sm text-neutral-500">Touchez un bloc pour le modifier.</p>
            <div className="grid grid-cols-2 gap-2">
              {tuiles.map((x) => (
                <button key={x.section} type="button" onClick={() => { setError(null); setSection(x.section) }} aria-label={`Modifier : ${x.label}`}
                  className={clsx('bg-white rounded-2xl shadow-sm px-3 py-2.5 text-left min-h-[76px] min-w-0', x.section === 'nom' && 'col-span-2')}>
                  <span className="flex items-center gap-1.5 text-xs font-medium text-neutral-500">
                    <span className={clsx('[&>svg]:w-3.5 [&>svg]:h-3.5', x.ton)} aria-hidden>{x.icone}</span>
                    <span className="flex-1">{x.label}</span>
                    <ChevronRight size={14} className="text-neutral-400" aria-hidden />
                  </span>
                  <span className="mt-0.5 block text-[15px] font-bold text-neutral-900 leading-tight truncate">{x.valeur}</span>
                  {x.detail && <span className="block text-xs text-neutral-500 truncate">{x.detail}</span>}
                </button>
              ))}
            </div>
            <CalendrierApercu simulation={simulation.data} isEvent={isEvent} chargement={simulable && simulation.isLoading} />
          </>
        )}

        {section === 'nom' && (
          <section className="bg-white rounded-3xl shadow-sm p-4 space-y-3">
            <label className="block">
              <span className="text-sm font-semibold text-neutral-700">Nom</span>
              <input value={f.nom} onChange={(e) => set('nom', e.target.value.slice(0, 150))} className={champ} />
            </label>
            <label className="block">
              <span className="text-sm font-semibold text-neutral-700">Description (facultatif)</span>
              <textarea value={f.description} onChange={(e) => set('description', e.target.value.slice(0, 300))} rows={3}
                className="mt-1 w-full px-4 py-3 rounded-2xl bg-neutral-100 text-[16px] resize-none outline-none focus:ring-2 focus:ring-primary-600" />
            </label>
          </section>
        )}

        {/* Même écran que la création : épargne « Montant fixe / libre » hors du pavé, puis le rythme */}
        {section === 'montant' && (
          <>
            {isEvent && (
              <div role="radiogroup" aria-label="Montant" className="grid grid-cols-2 gap-1 rounded-full bg-white p-1 shadow-sm">
                {([[false, 'Montant fixe'], [true, 'Montant libre']] as const).map(([libre, libelle]) => (
                  <button key={libelle} type="button" role="radio" aria-checked={f.montantLibre === libre} onClick={() => set('montantLibre', libre)}
                    className={clsx('h-12 rounded-full text-[15px] font-bold transition', f.montantLibre === libre ? 'bg-primary-700 text-white' : 'text-neutral-700')}>
                    {libelle}
                  </button>
                ))}
              </div>
            )}
            <section className="bg-white rounded-3xl shadow-sm px-4 py-2.5">
              {isEvent && f.montantLibre ? (
                <label className="block py-1">
                  <span className="text-sm font-semibold text-neutral-700">Minimum par cotisation (facultatif)</span>
                  <input value={f.minimum} onChange={(e) => set('minimum', e.target.value.replace(/\D/g, ''))} inputMode="numeric" placeholder="1000" className={champ} />
                </label>
              ) : (
                <div>
                  <p className="text-center text-sm text-neutral-500">{isEvent ? 'Montant par période' : 'Montant par membre'}</p>
                  <BigAmount value={montant || null} compact />
                  <div className="mt-2"><AmountPad value={montant || 0} onChange={(x) => set('montant', x ? String(x) : '')} max={10_000_000} compact /></div>
                </div>
              )}
            </section>
            <section className="!mt-4 bg-white rounded-3xl shadow-sm px-4 py-2.5">
              <ChoixRythme
                value={f.rythme}
                onChange={(r) => { setF((x) => ({ ...x, rythme: r, jour: jourEcheanceValide(r.unite, x.jour) ? x.jour : '' })); setError(null) }}
              />
            </section>
          </>
        )}

        {/* Calendrier : début (et événement), limite de paiement */}
        {section === 'quand' && (
          <>
            <section className={clsx('bg-white rounded-3xl shadow-sm p-4 grid gap-3', isEvent ? 'grid-cols-2' : 'grid-cols-1')}>
              <div>
                <label className="block">
                  <span className="text-sm font-semibold text-neutral-700">Début</span>
                  <input
                    type="date"
                    value={f.dateDebut}
                    min={aujourdhuiDakar()}
                    autoFocus={depuisLancement}
                    aria-invalid={!!erreurDate}
                    aria-describedby={erreurDate ? 'erreur-date-debut' : undefined}
                    onChange={(e) => { set('dateDebut', e.target.value); setErreurDate(null) }}
                    className={clsx(champ, erreurDate && 'ring-2 ring-red-500')}
                  />
                </label>
              </div>
              {isEvent && (
                <label className="block">
                  <span className="text-sm font-semibold text-neutral-700">Événement</span>
                  <input type="date" value={f.dateEvenement} min={f.dateDebut} onChange={(e) => set('dateEvenement', e.target.value)} className={champ} />
                </label>
              )}
              {erreurDate && <p id="erreur-date-debut" role="alert" className={clsx('text-sm font-medium text-red-700', isEvent && 'col-span-2')}>{erreurDate}</p>}
            </section>
            <section className="bg-white rounded-3xl shadow-sm px-4 py-3">
              <LimitePaiement unite={f.rythme.unite} jour={f.jour} onJour={(x) => set('jour', x)} heure={f.heure} onHeure={(x) => set('heure', x)} />
            </section>
          </>
        )}

        {/* Membres et jackpot (rotative) */}
        {section === 'jackpot' && (
          <>
            <section className="bg-white rounded-3xl shadow-sm px-4 py-3 flex items-center gap-3">
              <span className="flex-1 text-[15px] font-semibold text-neutral-800">Membres</span>
              <div className="w-44"><Stepper value={f.membres} min={minMembres} max={100} onChange={(x) => set('membres', x)} label="membres" small /></div>
            </section>
            <section className="bg-yellow-50 rounded-3xl shadow-sm px-4 py-3">
              <p className="text-center text-xs font-semibold tracking-[0.14em] uppercase text-yellow-800">Jackpot{f.gagnants > 1 ? ' par gagnant' : ''}</p>
              <p className="text-center text-[32px] leading-tight font-extrabold tabular-nums text-neutral-900" aria-live="polite">{montant > 0 ? formatF(jackpot) : '—'}</p>
              <p className="text-center text-sm text-neutral-600">
                {f.parTour > 1 ? `remis toutes les ${f.parTour} cotisations · un tour dure ${dureeTour(f.rythme, f.parTour)}` : `remis ${f.rythme.label.toLowerCase()}`}
              </p>
              <div className="mt-2 bg-white rounded-2xl px-2 py-1">
                <Stepper value={f.parTour} min={1} max={60} onChange={(x) => set('parTour', x)} label={f.parTour > 1 ? 'cotisations par tour' : 'cotisation par tour'} small />
              </div>
            </section>
            <CalendrierApercu simulation={simulation.data} isEvent={false} chargement={simulable && simulation.isLoading} />
          </>
        )}

        {/* Gagnants (nombre, ordre) et moment de la remise (rotative) */}
        {section === 'gagnants' && (
          <>
            <section className="bg-white rounded-3xl shadow-sm px-4 py-2">
              <Stepper value={f.gagnants} min={1} max={Math.max(1, f.membres - 1)} onChange={(x) => set('gagnants', x)} label={f.gagnants > 1 ? 'gagnants par tour' : 'gagnant par tour'} small />
            </section>
            <CartesChoix
              label="Ordre des gagnants"
              colonnes={2}
              value={f.ordre}
              onChange={(x) => set('ordre', x)}
              options={ordres.map((o) => ({ value: o, titre: ORDRE_LABEL[o] ?? o, detail: ORDRE_DETAIL[o] }))}
            />
            <div>
              <p className="px-1 mb-2 text-sm font-semibold text-neutral-700">Remise du jackpot</p>
              <CartesChoix
                label="Remise du jackpot"
                colonnes={2}
                value={f.declenchement}
                onChange={(x) => set('declenchement', x)}
                options={DECLENCHEMENTS.map((d) => ({ value: d.value, titre: d.label }))}
              />
            </div>
          </>
        )}

        {/* FR39 : mêmes cartes que la création (exemples chiffrés sur l'écran de création seulement) */}
        {section === 'paiement' && (
          <CartesMoyens
            label="Moyens acceptés pour les cotisations"
            value={f.moyensPaiement}
            onChange={(x) => set('moyensPaiement', x)}
            compact
            details={{ CASH: 'Remise en main propre', WAVE: 'Les frais d’envoi sont à la charge du membre', ORANGE_MONEY: 'Le membre ajoute vos frais de retrait' }}
            complements={{
              WAVE: <BoutonNumero moyen="WAVE" numero={f.numeroWave || telephone} onClick={() => setNumeroEdite('WAVE')} />,
              ORANGE_MONEY: <BoutonNumero moyen="ORANGE_MONEY" numero={f.numeroOrangeMoney || telephone} onClick={() => setNumeroEdite('ORANGE_MONEY')} />,
            }}
          />
        )}
        {section === 'reception' && (
          <CartesMoyens
            label="Moyens proposés pour recevoir l’argent"
            value={f.moyensRemise}
            onChange={(x) => set('moyensRemise', x)}
            details={{ CASH: 'Remis en main propre', WAVE: 'Frais Wave retenus sur la somme', ORANGE_MONEY: 'Retrait en espèces à la charge du membre' }}
          />
        )}
        {numeroEdite && (
          <NumeroModal
            titre={`Numéro ${paymentMethodLabel(numeroEdite)}`}
            valeur={formatPhoneLocal((numeroEdite === 'WAVE' ? f.numeroWave : f.numeroOrangeMoney) || telephone)}
            onClose={() => setNumeroEdite(null)}
            onValider={(n) => { set(numeroEdite === 'WAVE' ? 'numeroWave' : 'numeroOrangeMoney', n); setNumeroEdite(null) }}
          />
        )}

        {error && <p role="alert" className="px-1 text-sm font-medium text-red-700">{error}</p>}
      </div>

      <div className="fixed inset-x-0 bottom-0 lg:left-64 z-20 bg-[#f2f3f5]/95 backdrop-blur px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <div className="max-w-lg mx-auto">
          {section ? (
            <button onClick={valider} className="w-full h-14 rounded-full bg-primary-700 text-white text-[17px] font-bold">
              Valider
            </button>
          ) : (
            <button onClick={enregistrer} disabled={!online || isPending} className="w-full h-14 rounded-full bg-primary-700 text-white text-[17px] font-bold disabled:opacity-50">
              {isPending ? 'Enregistrement…' : !online ? 'Connexion requise' : 'Enregistrer'}
            </button>
          )}
        </div>
      </div>
    </Shell>
  )
}

function Shell({ children, titre, onBack }: { children: ReactNode; titre?: string; onBack?: () => void }) {
  return (
    <div className="min-h-[100dvh] bg-[#f2f3f5]">
      <ScreenHeader title={titre ?? 'Modifier le brouillon'} onBack={onBack} />
      <main className="px-4 pb-8 max-w-lg mx-auto">{children}</main>
    </div>
  )
}
