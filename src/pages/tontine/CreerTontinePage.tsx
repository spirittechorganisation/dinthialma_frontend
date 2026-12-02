/**
 * T9 — Créer une tontine (gabarit « question unique » de Wave).
 *
 * 1. « Pour quoi cotisez-vous ? » → fixe le type (rotative / événementielle), un nom et un rythme proposés
 * 2. « Combien et à quel rythme ? » + jour et heure limites (+ date et montant libre pour un événement)
 * 3. « Combien de membres ? » (rotative) + taille du jackpot (cotisations par tour) + « Plus d'options »
 * 4. Récapitulatif en une phrase + commission + nom modifiable → création → écran de succès
 * Les dates affichées viennent de la simulation du backend (mêmes règles qu'à l'activation).
 * La commission part dans la même requête que la tontine (tout ou rien).
 * Après création, la session est renouvelée pour obtenir les droits de gestionnaire sans reconnexion.
 */
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { clsx } from 'clsx'
import {
  RefreshCw, Moon, Heart, Baby, Users, Briefcase, GraduationCap, Plane, MoreHorizontal,
  ChevronDown, ChevronRight, CheckCircle2, UserPlus, Home, Building2, Store, Landmark, Hammer,
} from 'lucide-react'
import { ScreenHeader } from '@/components/layout/ScreenHeader'
import { AmountPad, BigAmount } from '@/components/pay/AmountPad'
import { useCreateTontine, useSimulation } from '@/hooks/useTontines'
import { TYPES_COMMISSION } from '@/lib/commissions'
import { useCodeList } from '@/hooks/useCodeList'
import { useAuth } from '@/hooks/useAuth'
import { useOnline } from '@/hooks/useOnline'
import { formatF, formatDateCourte, formatEcheance, sansPointFinal } from '@/lib/format'
import {
  rythmeDe, rythmePhraseDe, dureeTour, echeancePhrase, jourEcheanceValide,
  RYTHME_PAR_DEFAUT, HEURE_ECHEANCE_DEFAUT, DECLENCHEMENTS, ORDRES_DEFAUT, ORDRE_LABEL, capital, type Rythme,
} from '@/lib/tontineLabels'
import { Stepper } from '@/components/ui/Stepper'
import { RythmeSlider } from '@/components/ui/RythmeSlider'
import { EcheancePicker } from '@/components/tontine/EcheancePicker'
import { CalendrierApercu } from '@/components/tontine/CalendrierApercu'
import { ChoixOuvertureTours, InterrupteurRemiseAuto } from '@/components/tontine/ReglagesTours'
import { aujourdhuiDakar, dateDebutPassee, erreurTontine } from '@/lib/periodes'
import { ModeCycle } from '@/types/common'
import { TontineType, type CreateTontineRequest, type Commission, type DeclenchementJackpot, type OuvertureTours } from '@/types/tontine'

type Objectif =
  | 'classique' | 'quartier' | 'famille' | 'travail' | 'marche'
  | 'tabaski' | 'mariage' | 'bapteme'
  | 'pelerinage' | 'construction' | 'business' | 'etudes' | 'voyage'
  | 'autre'

type Rubrique = 'proches' | 'evenement' | 'projet'

const annee = new Date().getMonth() >= 6 ? new Date().getFullYear() + 1 : new Date().getFullYear()

/**
 * Objectifs proposés à la création, regroupés comme les tontines au Sénégal :
 * selon le lien entre les membres, pour un événement, pour un projet.
 * Chaque objectif préremplit le type, le nom et le rythme (modifiables ensuite) ;
 * la description s'affiche au-dessus du bouton Continuer quand il est choisi.
 */
const OBJECTIFS: {
  id: Objectif; rubrique: Rubrique | null; label: string; description: string; icon: JSX.Element
  type: TontineType; nom: string; frequence: string; tone: string
  /** Événementielle : fin de la phrase « À la fin, chacun récupère ce qu'il a cotisé… » */
  fin?: string
}[] = [
  // Entre proches (selon le lien social)
  { id: 'classique', rubrique: 'proches', label: 'Tontine classique', description: 'Chacun cotise le même montant et reçoit la cagnotte à son tour.', icon: <RefreshCw size={26} />, type: TontineType.ROTATIVE, nom: 'Ma tontine', frequence: 'MENSUEL', tone: 'bg-primary-100 text-primary-800' },
  { id: 'quartier', rubrique: 'proches', label: 'Quartier', description: 'Entre voisins ou amis, pour les événements sociaux et les besoins du quotidien.', icon: <Home size={26} />, type: TontineType.ROTATIVE, nom: 'Tontine du quartier', frequence: 'MENSUEL', tone: 'bg-orange-100 text-orange-800' },
  { id: 'famille', rubrique: 'proches', label: 'Famille', description: 'Entre membres de la famille élargie, pour épargner et renforcer les liens.', icon: <Users size={26} />, type: TontineType.ROTATIVE, nom: 'Tontine Famille', frequence: 'MENSUEL', tone: 'bg-violet-100 text-violet-800' },
  { id: 'travail', rubrique: 'proches', label: 'Travail', description: 'Entre collègues, la cotisation se verse après le salaire.', icon: <Building2 size={26} />, type: TontineType.ROTATIVE, nom: 'Tontine du bureau', frequence: 'MENSUEL', tone: 'bg-slate-200 text-slate-800' },
  { id: 'marche', rubrique: 'proches', label: 'Marché', description: 'Entre commerçants, des cotisations chaque jour pour garder le fonds de roulement.', icon: <Store size={26} />, type: TontineType.ROTATIVE, nom: 'Tontine du marché', frequence: 'JOURNALIERE', tone: 'bg-lime-100 text-lime-800' },
  // Pour un événement (cérémonies)
  { id: 'tabaski', rubrique: 'evenement', label: 'Tabaski', description: 'Épargnez ensemble pour être prêts le jour de la fête.', icon: <Moon size={26} />, type: TontineType.EVENEMENTIELLE, nom: `Tabaski ${annee}`, frequence: 'MENSUEL', tone: 'bg-amber-100 text-amber-800', fin: 'pour la fête' },
  { id: 'mariage', rubrique: 'evenement', label: 'Mariage', description: 'Préparez les dépenses du mariage, la cagnotte est versée avant la cérémonie.', icon: <Heart size={26} />, type: TontineType.EVENEMENTIELLE, nom: 'Mariage', frequence: 'MENSUEL', tone: 'bg-rose-100 text-rose-800', fin: 'pour la cérémonie' },
  { id: 'bapteme', rubrique: 'evenement', label: 'Baptême', description: 'Préparez les dépenses du baptême, la cagnotte est versée avant la cérémonie.', icon: <Baby size={26} />, type: TontineType.EVENEMENTIELLE, nom: 'Baptême', frequence: 'MENSUEL', tone: 'bg-sky-100 text-sky-800', fin: 'pour la cérémonie' },
  // Pour un projet
  { id: 'pelerinage', rubrique: 'projet', label: 'Pèlerinage', description: 'Réunissez les frais du pèlerinage à La Mecque avant le départ.', icon: <Landmark size={26} />, type: TontineType.EVENEMENTIELLE, nom: 'Pèlerinage', frequence: 'MENSUEL', tone: 'bg-emerald-100 text-emerald-800', fin: 'avant le départ' },
  { id: 'construction', rubrique: 'projet', label: 'Construction', description: 'Chaque membre reçoit à son tour de quoi avancer sa construction.', icon: <Hammer size={26} />, type: TontineType.ROTATIVE, nom: 'Tontine Construction', frequence: 'MENSUEL', tone: 'bg-stone-200 text-stone-800' },
  { id: 'business', rubrique: 'projet', label: 'Business', description: 'Financez votre commerce ou votre activité, chacun son tour.', icon: <Briefcase size={26} />, type: TontineType.ROTATIVE, nom: 'Tontine Business', frequence: 'HEBDOMADAIRE', tone: 'bg-teal-100 text-teal-800' },
  { id: 'etudes', rubrique: 'projet', label: 'Études', description: 'Préparez la rentrée scolaire : fournitures, inscriptions, frais.', icon: <GraduationCap size={26} />, type: TontineType.EVENEMENTIELLE, nom: 'Rentrée scolaire', frequence: 'MENSUEL', tone: 'bg-indigo-100 text-indigo-800', fin: 'pour la rentrée' },
  { id: 'voyage', rubrique: 'projet', label: 'Voyage', description: 'Épargnez ensemble pour partir à la date prévue.', icon: <Plane size={26} />, type: TontineType.EVENEMENTIELLE, nom: 'Voyage', frequence: 'MENSUEL', tone: 'bg-cyan-100 text-cyan-800', fin: 'pour le voyage' },
  // Hors rubrique : lien en bas de liste
  { id: 'autre', rubrique: null, label: 'Autre', description: 'Vous choisissez le fonctionnement à l’étape suivante.', icon: <MoreHorizontal size={22} />, type: TontineType.ROTATIVE, nom: 'Ma tontine', frequence: 'MENSUEL', tone: 'bg-neutral-200 text-neutral-700' },
]

const RUBRIQUES: { id: Rubrique; titre: string }[] = [
  { id: 'proches', titre: 'Entre proches' },
  { id: 'evenement', titre: 'Pour un événement' },
  { id: 'projet', titre: 'Pour un projet' },
]


export function CreerTontinePage() {
  const navigate = useNavigate()
  const online = useOnline()
  const { refreshSession } = useAuth()
  const { mutate: creer, isPending } = useCreateTontine()
  const { data: ordreList } = useCodeList('ORDRE_BENEFICIAIRE')
  const ordres = ordreList?.length ? ordreList.map((o) => o.value) : ORDRES_DEFAUT

  // Recalculé à chaque rendu (heure de Dakar) : une page restée ouverte la nuit ne propose pas la veille
  const aujourdhui = aujourdhuiDakar()
  const [etape, setEtape] = useState(1)
  const [objectif, setObjectif] = useState<Objectif | null>(null)
  const [type, setType] = useState<TontineType>(TontineType.ROTATIVE)
  const [nom, setNom] = useState('')
  const [montant, setMontant] = useState(5000)
  const [rythme, setRythme] = useState<Rythme>(RYTHME_PAR_DEFAUT)
  // Jour limite ('' = aucun) et heure limite de paiement
  const [jour, setJour] = useState('')
  const [heure, setHeure] = useState(HEURE_ECHEANCE_DEFAUT)
  const [membres, setMembres] = useState(10)
  // Rotative : nombre de cotisations avant chaque remise du jackpot (1 = jackpot à chaque cotisation)
  const [parTour, setParTour] = useState(1)
  const [declenchement, setDeclenchement] = useState<DeclenchementJackpot>('FIN_DU_TOUR')
  // FR33 (B33 lot 3) : défauts du backend pour une nouvelle tontine, envoyés seulement s'ils changent
  const [ouverture, setOuverture] = useState<OuvertureTours>('A_LA_DATE')
  const [remiseAuto, setRemiseAuto] = useState(false)
  // FR36 (B56) : épargne, retraits avant la fin convenus à la création ; LIBRE = défaut du backend, non envoyé
  const [regleRetrait, setRegleRetrait] = useState<'LIBRE' | 'INTERDIT'>('LIBRE')
  const [dateDebut, setDateDebut] = useState(aujourdhui)
  // false tant que le gestionnaire n'a pas choisi de date : on suit alors « aujourd'hui »
  const [dateDebutChoisie, setDateDebutChoisie] = useState(false)
  // Date passée (avant l'envoi, ou DATE_DEBUT_PASSEE du backend) : message sur le champ date
  const [erreurDate, setErreurDate] = useState<string | null>(null)
  const [gagnants, setGagnants] = useState(1)
  const [ordre, setOrdre] = useState('ROTATION')
  const [modeCycle, setModeCycle] = useState<ModeCycle>(ModeCycle.AUTOMATIQUE)
  const [description, setDescription] = useState('')
  const [optionsOpen, setOptionsOpen] = useState(false)
  const [dateEvenement, setDateEvenement] = useState('')
  const [montantLibre, setMontantLibre] = useState(false)
  const [minimum, setMinimum] = useState('')
  // Commission du gestionnaire : aucune par défaut (0)
  const [commissionType, setCommissionType] = useState<Commission['type'] | null>(null)
  const [commissionValeur, setCommissionValeur] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [creeeId, setCreeeId] = useState<string | null>(null)

  const isEvent = type === TontineType.EVENEMENTIELLE
  const objectifChoisi = OBJECTIFS.find((o) => o.id === objectif)
  const etapes = isEvent ? [1, 2, 4] : [1, 2, 3, 4]
  const indexEtape = etapes.indexOf(etape)
  // Étape où se choisit la date de début : 2 (événement) ou 3 (rotative)
  const etapeDate = isEvent ? 2 : 3

  const changerDateDebut = (v: string) => {
    setDateDebut(v)
    setDateDebutChoisie(true)
    setErreurDate(null)
  }
  const commencerAujourdhui = () => {
    setDateDebut(aujourdhuiDakar())
    setDateDebutChoisie(false)
    setErreurDate(null)
  }
  // À l'ouverture d'une étape : la date proposée suit le jour réel (sauf si le gestionnaire l'a choisie)
  const ouvrirEtape = (e: number) => {
    if (!dateDebutChoisie) setDateDebut(aujourdhuiDakar())
    setEtape(e)
  }

  const choisirObjectif = (o: (typeof OBJECTIFS)[number]) => {
    setObjectif(o.id)
    setType(o.type)
    setNom(o.nom)
    changerRythme(rythmeDe({ frequence: o.frequence }) ?? RYTHME_PAR_DEFAUT)
    if (!ordres.includes(ordre)) setOrdre(ordres[0])
  }

  // Un jour limite dépend de l'unité (lundi…dimanche, ou 1…31) : on l'efface s'il ne convient plus
  const changerRythme = (r: Rythme) => {
    setRythme(r)
    if (!jourEcheanceValide(r.unite, jour)) setJour('')
  }

  const erreurEtape = useMemo((): string | null => {
    if (etape === 1) return objectif ? null : 'Choisissez un objectif.'
    if (etape === 2) {
      if (isEvent) {
        if (!dateEvenement) return "Indiquez la date de l'événement."
        if (dateEvenement <= dateDebut) return "La date de l'événement doit être après le début."
        if (!montantLibre && montant <= 0) return 'Indiquez le montant.'
        return null
      }
      return montant > 0 ? null : 'Indiquez le montant.'
    }
    if (etape === 3) {
      if (membres < 2 || membres > 100) return 'Entre 2 et 100 membres.'
      if (gagnants < 1 || gagnants >= membres) return 'Le nombre de gagnants doit être inférieur au nombre de membres.'
      if (!dateDebut) return 'Indiquez la date de début.'
      return null
    }
    if (etape === 4) {
      const n = nom.trim()
      if (n.length < 2) return 'Le nom doit faire au moins 2 caractères.'
      if (n.length > 150) return '150 caractères maximum.'
      if (commissionType) {
        const v = Number(commissionValeur.replace(',', '.'))
        if (!commissionValeur || !Number.isFinite(v) || v <= 0) return 'Indiquez la commission, ou choisissez « Aucune ».'
        if (commissionType === 'POURCENTAGE_JACKPOT' && v > 100) return 'La commission ne peut pas dépasser 100 %.'
        if (commissionType === 'FRAIS_FIXES_PAR_CYCLE' && !isEvent && v >= montant * membres * parTour) return 'Les frais par tour doivent être inférieurs au jackpot.'
      }
      return null
    }
    return null
  }, [etape, objectif, isEvent, dateEvenement, dateDebut, montantLibre, montant, membres, gagnants, parTour, nom, commissionType, commissionValeur])

  // Calendrier calculé par le backend dès que le rythme est connu (étape 2 et suivantes)
  const simulable = etape >= 2 && !!dateDebut && (!isEvent || dateEvenement > dateDebut)
  const simulation = useSimulation(simulable ? {
    rythmeIntervalle: rythme.intervalle,
    rythmeUnite: rythme.unite,
    ...(jour ? { jourEcheance: jour } : {}),
    heureEcheance: heure,
    dateDebut,
    tontineType: type,
    ...(isEvent ? { dateEcheance: dateEvenement } : { nombreMembres: membres, nombreGagnants: gagnants, cotisationsParTour: parTour }),
    ...(!(isEvent && montantLibre) && montant > 0 ? { montant } : {}),
  } : null)

  const suivant = () => {
    if (erreurEtape) { setError(erreurEtape); return }
    setError(null)
    ouvrirEtape(etapes[indexEtape + 1])
  }
  const precedent = () => {
    setError(null)
    if (indexEtape <= 0) navigate(-1)
    else setEtape(etapes[indexEtape - 1])
  }

  const creerTontine = () => {
    if (erreurEtape) { setError(erreurEtape); return }
    setError(null)
    // « Aujourd'hui » recalculé juste avant l'envoi ; une date choisie et passée est signalée avant d'envoyer
    const debut = dateDebutChoisie ? dateDebut : aujourdhuiDakar()
    if (debut !== dateDebut) setDateDebut(debut)
    if (dateDebutPassee(debut)) {
      setErreurDate('La date de début est passée : choisissez aujourd’hui ou une date future.')
      setEtape(etapeDate)
      return
    }
    const payload: CreateTontineRequest = {
      tontineType: type,
      nom: nom.trim(),
      description: description.trim() || undefined,
      // Rythme libre (B26) ; l'ancien code est joint quand il existe
      rythmeIntervalle: rythme.intervalle,
      rythmeUnite: rythme.unite,
      frequence: rythme.code ?? undefined,
      jourEcheance: jour || undefined,
      heureEcheance: heure,
      dateDebut: debut,
    }
    // Commission enregistrée avec la tontine : si elle est refusée, rien n'est créé (B30)
    if (commissionType) {
      payload.commissions = [{ type: commissionType, valeur: Number(commissionValeur.replace(',', '.')) }]
    }
    // Défaut du backend (A_LA_DATE, sans remise automatique) : rien à envoyer
    if (ouverture !== 'A_LA_DATE') payload.ouvertureTours = ouverture
    if (isEvent) {
      payload.dateEcheance = dateEvenement
      payload.nomEvenement = nom.trim()
      payload.montantLibre = montantLibre
      payload.montant = montantLibre ? undefined : montant
      payload.montantMinimum = montantLibre && Number(minimum) > 0 ? Number(minimum) : undefined
      if (regleRetrait === 'INTERDIT') payload.regleRetrait = 'INTERDIT'
    } else {
      payload.montant = montant
      payload.nombreMembres = membres
      payload.nombreGagnants = gagnants
      payload.ordreBeneficiaire = ordre
      payload.modeCycle = modeCycle
      payload.cotisationsParTour = parTour
      payload.declenchementJackpot = declenchement
      if (remiseAuto) payload.remiseAutomatique = true
    }
    creer(payload, {
      onSuccess: async (t) => {
        await refreshSession() // B12 : droits de gestionnaire sans reconnexion (sans effet si échec)
        setCreeeId(t.id)
      },
      onError: (err) => {
        const e = erreurTontine(err, {}, 'La création a échoué. Réessayez.')
        if (e.code === 'DATE_DEBUT_PASSEE') { setErreurDate(e.texte); setEtape(etapeDate); return }
        setError(e.texte)
      },
    })
  }

  // ─── Succès ──────────────────────────────────────────────────────────────
  if (creeeId) {
    return (
      <div className="min-h-[100dvh] bg-[#f2f3f5] px-4 pt-[max(2rem,env(safe-area-inset-top))]">
        <section className="max-w-lg mx-auto bg-white rounded-3xl shadow-sm p-6 text-center">
          <span className="mx-auto w-20 h-20 rounded-full bg-primary-100 text-primary-700 flex items-center justify-center animate-pop"><CheckCircle2 size={40} /></span>
          <p className="mt-4 text-xl font-bold text-neutral-900">Tontine créée ✓</p>
          <p className="mt-1 text-neutral-600">{nom.trim()}</p>
          <p className="mt-3 text-sm text-neutral-500">C'est un brouillon : ajoutez vos membres, puis lancez-la depuis sa fiche.</p>
          <button onClick={() => navigate(`/tontine/${creeeId}/membres`, { replace: true })} className="mt-6 w-full h-14 rounded-full bg-primary-700 text-white text-[17px] font-bold inline-flex items-center justify-center gap-2">
            <UserPlus size={20} /> Ajouter des membres
          </button>
          <button onClick={() => navigate(`/tontine/${creeeId}`, { replace: true })} className="mt-3 w-full h-12 rounded-full bg-neutral-100 font-semibold">
            Voir la tontine
          </button>
        </section>
      </div>
    )
  }

  // ─── Étapes ──────────────────────────────────────────────────────────────
  const rythmeTexte = rythmePhraseDe(rythme)
  // « le dimanche, avant 20h » ; vide si rien d'imposé
  const limiteTexte = echeancePhrase({ rythmeUnite: rythme.unite, jourEcheance: jour, heureEcheance: heure })
  // Calcul local (même formule que le backend) : le montant suit le doigt, sans attendre le réseau
  const jackpot = Math.round((montant * membres * parTour) / Math.max(1, gagnants))
  const dureeDuTour = dureeTour(rythme, parTour)
  const commissionNombre = Number(commissionValeur.replace(',', '.'))
  const commissionLigne: string | null = !commissionType || !(commissionNombre > 0)
    ? null
    : commissionType === 'POURCENTAGE_JACKPOT'
      ? isEvent
        ? `Vous prenez ${commissionNombre} % de la cagnotte, déduits à la distribution finale.`
        : `Vous prenez ${commissionNombre} % du jackpot, soit ${formatF(Math.round((montant * membres * parTour * commissionNombre) / 100))} par tour.`
      : commissionType === 'FRAIS_FIXES_PAR_CYCLE'
        ? `Vous prenez ${formatF(commissionNombre)} par tour, déduits du jackpot.`
        : `Chaque membre paie ${formatF(commissionNombre)} de frais d'adhésion en rejoignant la tontine.`

  // Événementielle : chacun récupère ce qu'il a cotisé (distribution par membre, B43), selon l'objectif
  const finEvenement = `À la fin, chacun récupère ce qu'il a cotisé${commissionLigne ? ', moins votre commission' : ''}${objectifChoisi?.fin ? ` ${objectifChoisi.fin}` : ''}.`

  // Phrase du récapitulatif (étape 4, et panneau « en direct » sur desktop)
  const phrase = isEvent ? (
    <>
      Chacun cotise <b>{montantLibre ? (Number(minimum) > 0 ? `librement (minimum ${formatF(Number(minimum))})` : 'librement') : formatF(montant)} {rythmeTexte}</b>
      {limiteTexte ? `, ${limiteTexte}` : ''}
      {dateEvenement ? <>, jusqu'au <b>{sansPointFinal(formatDateCourte(dateEvenement))}</b></> : null}.
      {' '}{finEvenement}
    </>
  ) : (
    <>
      <b>{membres} membres</b> cotisent <b>{formatF(montant)}</b> {rythmeTexte}{limiteTexte ? `, ${limiteTexte}` : ''}.{' '}
      {parTour > 1 ? `Toutes les ${parTour} cotisations` : capital(rythmeTexte)}, <b>{gagnants} membre{gagnants > 1 ? 's' : ''}</b> reçoi{gagnants > 1 ? 'vent' : 't'} <b>{formatF(jackpot)}</b>{gagnants > 1 ? ' chacun' : ''}.
    </>
  )

  const boutonPrincipal = etape === 4 ? (
    <button onClick={creerTontine} disabled={!online || isPending} className="w-full h-14 rounded-full bg-primary-700 text-white text-[17px] font-bold hover:bg-primary-800 disabled:opacity-50">
      {isPending ? 'Création…' : !online ? 'Connexion requise' : 'Créer la tontine'}
    </button>
  ) : (
    <button onClick={suivant} disabled={etape === 1 && !objectif} className="w-full h-14 rounded-full bg-primary-700 text-white text-[17px] font-bold hover:bg-primary-800 disabled:opacity-50">
      Continuer
    </button>
  )

  const TITRES_ETAPES: Record<number, string> = {
    1: 'Objectif',
    2: isEvent ? 'Montant et date' : 'Montant et rythme',
    3: 'Membres',
    4: 'Récapitulatif',
  }

  return (
    <div className="min-h-[100dvh] bg-[#f2f3f5]">
      <ScreenHeader title="Créer une tontine" onBack={precedent} />
      {/* Grand écran (xl) : questions à gauche, récapitulatif en direct + bouton à droite */}
      <div className="xl:max-w-[1200px] xl:mx-auto xl:px-8 xl:grid xl:grid-cols-[minmax(0,1fr)_360px] xl:gap-8 xl:items-start">
      <div className="min-w-0">
      <div className="px-4 max-w-lg mx-auto xl:max-w-none xl:px-0">
        <div className="flex gap-1.5" aria-label={`Étape ${indexEtape + 1} sur ${etapes.length}`}>
          {etapes.map((e, i) => <span key={e} className={clsx('h-1.5 flex-1 rounded-full', i <= indexEtape ? 'bg-primary-700' : 'bg-neutral-200')} />)}
        </div>
      </div>

      <main className={clsx('px-4 pt-5 max-w-lg mx-auto xl:max-w-none xl:px-0 xl:pb-10', etape === 1 && objectifChoisi ? 'pb-44' : 'pb-32')}>
        {etape === 1 && (
          <>
            <h2 className="text-center text-[22px] font-bold text-neutral-900">Pour quoi cotisez-vous ?</h2>
            <div role="radiogroup" aria-label="Objectif de la tontine" className="mt-5 space-y-3">
              {RUBRIQUES.map((r) => (
                <section key={r.id} className="bg-white rounded-3xl shadow-sm px-3 pt-4 pb-5">
                  <h3 className="px-1 text-xs font-semibold tracking-[0.12em] uppercase text-neutral-500">{r.titre}</h3>
                  <div className="mt-4 grid grid-cols-3 xl:grid-cols-5 gap-y-5 gap-x-2">
                    {OBJECTIFS.filter((o) => o.rubrique === r.id).map((o) => {
                      const selected = objectif === o.id
                      return (
                        <button
                          key={o.id}
                          role="radio"
                          aria-checked={selected}
                          onClick={() => choisirObjectif(o)}
                          className="flex flex-col items-center gap-2"
                        >
                          <span className={clsx('relative w-[72px] h-[72px] rounded-full flex items-center justify-center transition', o.tone, selected && 'ring-4 ring-primary-700 ring-offset-2 ring-offset-white')}>
                            {o.icon}
                            {selected && <CheckCircle2 size={22} className="absolute -top-1 -right-1 text-primary-700 bg-white rounded-full" />}
                          </span>
                          <span className="text-[14px] font-medium text-neutral-800 text-center leading-tight">{o.label}</span>
                        </button>
                      )
                    })}
                  </div>
                </section>
              ))}
              {/* Autre : en bas, comme un lien */}
              {OBJECTIFS.filter((o) => o.rubrique === null).map((o) => (
                <button
                  key={o.id}
                  role="radio"
                  aria-checked={objectif === o.id}
                  onClick={() => choisirObjectif(o)}
                  className={clsx(
                    'w-full flex items-center gap-3 bg-white rounded-3xl shadow-sm px-4 min-h-[64px] text-left',
                    objectif === o.id && 'ring-2 ring-primary-700',
                  )}
                >
                  <span className={clsx('w-10 h-10 rounded-full flex items-center justify-center', o.tone)}>{o.icon}</span>
                  <span className="flex-1">
                    <span className="block font-semibold text-neutral-900">Autre chose</span>
                    <span className="block text-sm text-neutral-500">Je choisis moi-même le fonctionnement</span>
                  </span>
                  {objectif === o.id ? <CheckCircle2 size={22} className="text-primary-700" /> : <ChevronRight size={20} className="text-neutral-400" />}
                </button>
              ))}
            </div>
          </>
        )}

        {etape === 2 && (
          <div className="space-y-4">
            <h2 className="text-center text-[22px] font-bold text-neutral-900">{isEvent ? 'Combien et jusqu\'à quand ?' : 'Combien et à quel rythme ?'}</h2>

            {objectif === 'autre' && (
              <div role="radiogroup" aria-label="Type" className="grid grid-cols-2 gap-2">
                {[[TontineType.ROTATIVE, 'Chacun son tour'], [TontineType.EVENEMENTIELLE, 'Pour un événement']].map(([v, l]) => (
                  <button key={v} role="radio" aria-checked={type === v} onClick={() => setType(v as TontineType)}
                    className={clsx('h-12 rounded-2xl border-2 font-semibold', type === v ? 'border-primary-700 bg-primary-50' : 'border-neutral-200 bg-white')}>
                    {l}
                  </button>
                ))}
              </div>
            )}

            {isEvent && (
              <label className="flex items-center justify-between bg-white rounded-3xl shadow-sm px-4 h-14">
                <span className="font-medium text-neutral-800">Montant libre</span>
                <input type="checkbox" checked={montantLibre} onChange={(e) => setMontantLibre(e.target.checked)} className="w-6 h-6 accent-primary-700" />
              </label>
            )}

            {!(isEvent && montantLibre) ? (
              <section className="bg-white rounded-3xl shadow-sm p-4">
                <p className="text-center text-sm text-neutral-500">{isEvent ? 'Montant par période' : 'Montant par membre'}</p>
                <div className="mt-2"><BigAmount value={montant} /></div>
                <div className="mt-4"><AmountPad value={montant} onChange={setMontant} max={10_000_000} /></div>
              </section>
            ) : (
              <label className="block bg-white rounded-3xl shadow-sm p-4">
                <span className="text-sm font-semibold text-neutral-700">Minimum par cotisation (facultatif)</span>
                <input value={minimum} onChange={(e) => setMinimum(e.target.value.replace(/\D/g, ''))} inputMode="numeric" placeholder="1000"
                  className="mt-2 w-full h-12 px-4 rounded-2xl bg-neutral-100 text-[16px] outline-none focus:ring-2 focus:ring-primary-600" />
              </label>
            )}

            <section className="bg-white rounded-3xl shadow-sm p-4">
              <RythmeSlider value={rythme} onChange={changerRythme} />
            </section>

            <section className="bg-white rounded-3xl shadow-sm p-4">
              <EcheancePicker unite={rythme.unite} jour={jour} onJour={setJour} heure={heure} onHeure={setHeure} />
            </section>

            {isEvent && (
              <section className="bg-white rounded-3xl shadow-sm p-4 grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="text-sm font-semibold text-neutral-700">Début</span>
                  <input type="date" value={dateDebut} min={aujourdhui} aria-invalid={!!erreurDate} onChange={(e) => changerDateDebut(e.target.value)} className={clsx('mt-1 w-full h-12 px-3 rounded-2xl bg-neutral-100 text-[16px]', erreurDate && 'ring-2 ring-red-500')} />
                </label>
                <label className="block">
                  <span className="text-sm font-semibold text-neutral-700">Événement</span>
                  <input type="date" value={dateEvenement} min={dateDebut} onChange={(e) => setDateEvenement(e.target.value)} className="mt-1 w-full h-12 px-3 rounded-2xl bg-neutral-100 text-[16px]" />
                </label>
              </section>
            )}

            {isEvent && erreurDate && <ErreurDate texte={erreurDate} onAujourdhui={commencerAujourdhui} />}

            {isEvent && <CalendrierApercu simulation={simulation.data} isEvent chargement={simulable && simulation.isLoading} />}

            {/* FR36 (B56) : règle convenue avec les membres, figée au démarrage */}
            {isEvent && (
              <section className="bg-white rounded-3xl shadow-sm p-4">
                <p id="question-retrait" className="text-sm font-semibold text-neutral-700">Les membres peuvent-ils retirer leur argent avant la fin ?</p>
                <div role="radiogroup" aria-labelledby="question-retrait" className="mt-2 grid grid-cols-2 gap-2">
                  {([['LIBRE', 'Oui'], ['INTERDIT', 'Non']] as const).map(([v, l]) => (
                    <button key={v} type="button" role="radio" aria-checked={regleRetrait === v} onClick={() => setRegleRetrait(v)}
                      className={clsx('h-11 rounded-full text-sm font-semibold', regleRetrait === v ? 'bg-primary-700 text-white' : 'bg-neutral-100 text-neutral-700')}>
                      {l}
                    </button>
                  ))}
                </div>
                <p className="mt-2 text-sm text-neutral-500">
                  {regleRetrait === 'LIBRE'
                    ? 'Chacun peut demander une partie ou tout son argent avant la fin ; la répartition finale se fait sur ce qui reste.'
                    : 'Personne ne retire avant la fin : chacun récupère tout ce qu’il a cotisé à la répartition finale.'}
                </p>
                <p className="mt-1 text-xs text-neutral-500">Convenue avec les membres : elle ne pourra plus changer une fois l’épargne démarrée.</p>
              </section>
            )}

            {isEvent && (
              <section className="bg-white rounded-3xl shadow-sm">
                <button onClick={() => setOptionsOpen((v) => !v)} aria-expanded={optionsOpen} className="w-full h-14 px-4 flex items-center justify-between text-left font-medium text-neutral-800">
                  Plus d'options <ChevronDown size={18} className={optionsOpen ? 'rotate-180 transition' : 'transition'} />
                </button>
                {optionsOpen && (
                  <div className="px-4 pb-4">
                    <p className="text-sm font-semibold text-neutral-700">Ouverture des périodes</p>
                    <ChoixOuvertureTours value={ouverture} onChange={setOuverture} isEvent />
                  </div>
                )}
              </section>
            )}
          </div>
        )}

        {etape === 3 && (
          <div className="space-y-4">
            <h2 className="text-center text-[22px] font-bold text-neutral-900">Combien de membres ?</h2>
            <section className="bg-white rounded-3xl shadow-sm p-5">
              <Stepper value={membres} min={2} max={100} onChange={setMembres} label="membres" />
            </section>
            <label className="block bg-white rounded-3xl shadow-sm p-4">
              <span className="text-sm font-semibold text-neutral-700">Date de début</span>
              <input type="date" value={dateDebut} min={aujourdhui} aria-invalid={!!erreurDate} onChange={(e) => changerDateDebut(e.target.value)} className={clsx('mt-1 w-full h-12 px-4 rounded-2xl bg-neutral-100 text-[16px]', erreurDate && 'ring-2 ring-red-500')} />
            </label>
            {erreurDate && <ErreurDate texte={erreurDate} onAujourdhui={commencerAujourdhui} />}

            {/* Le jackpot : plus il y a de cotisations par tour, plus il est gros */}
            <section className="bg-yellow-50 rounded-3xl shadow-sm p-5">
              <p className="text-center text-xs font-semibold tracking-[0.14em] uppercase text-yellow-800">Jackpot{gagnants > 1 ? ' par gagnant' : ''}</p>
              <p className="mt-1 text-center text-[34px] leading-tight font-extrabold tabular-nums text-neutral-900" aria-live="polite">{formatF(jackpot)}</p>
              <p className="text-center text-sm text-neutral-600">
                {parTour > 1 ? `remis toutes les ${parTour} cotisations · un tour dure ${dureeDuTour}` : `remis ${rythmeTexte}`}
              </p>
              <div className="mt-4 bg-white rounded-2xl p-3">
                <Stepper value={parTour} min={1} max={60} onChange={setParTour} label={parTour > 1 ? 'cotisations par tour' : 'cotisation par tour'} small />
              </div>
              <p className="mt-3 text-center text-sm text-neutral-600">Touchez + pour un jackpot plus gros, remis moins souvent.</p>
            </section>

            <CalendrierApercu simulation={simulation.data} isEvent={false} chargement={simulable && simulation.isLoading} />

            <section className="bg-white rounded-3xl shadow-sm">
              <button onClick={() => setOptionsOpen((v) => !v)} aria-expanded={optionsOpen} className="w-full h-14 px-4 flex items-center justify-between text-left font-medium text-neutral-800">
                Plus d'options <ChevronDown size={18} className={optionsOpen ? 'rotate-180 transition' : 'transition'} />
              </button>
              {optionsOpen && (
                <div className="px-4 pb-4 space-y-4">
                  <div>
                    <p className="text-sm font-semibold text-neutral-700">Gagnants par tour</p>
                    <div className="mt-2"><Stepper value={gagnants} min={1} max={Math.max(1, membres - 1)} onChange={setGagnants} label={gagnants > 1 ? 'gagnants' : 'gagnant'} small /></div>
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-neutral-700">Ordre des gagnants</p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {ordres.map((o) => (
                        <button key={o} aria-pressed={ordre === o} onClick={() => setOrdre(o)}
                          className={clsx('h-11 px-4 rounded-full text-sm font-semibold', ordre === o ? 'bg-primary-700 text-white' : 'bg-neutral-100 text-neutral-700')}>
                          {ORDRE_LABEL[o] ?? o}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-neutral-700">Tours</p>
                    <div className="mt-2 grid grid-cols-2 gap-2">
                      {[[ModeCycle.AUTOMATIQUE, 'Automatiques'], [ModeCycle.MANUEL, 'Je les démarre']].map(([m, l]) => (
                        <button key={m} aria-pressed={modeCycle === m} onClick={() => setModeCycle(m as ModeCycle)}
                          className={clsx('h-11 rounded-full text-sm font-semibold', modeCycle === m ? 'bg-primary-700 text-white' : 'bg-neutral-100 text-neutral-700')}>
                          {l}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-neutral-700">Remise du jackpot</p>
                    <div className="mt-2 grid grid-cols-2 gap-2">
                      {DECLENCHEMENTS.map((d) => (
                        <button key={d.value} aria-pressed={declenchement === d.value} onClick={() => setDeclenchement(d.value)}
                          className={clsx('h-11 rounded-full text-sm font-semibold', declenchement === d.value ? 'bg-primary-700 text-white' : 'bg-neutral-100 text-neutral-700')}>
                          {d.label}
                        </button>
                      ))}
                    </div>
                    <p className="mt-2 text-sm text-neutral-500">{DECLENCHEMENTS.find((d) => d.value === declenchement)?.detail}</p>
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-neutral-700">Ouverture des tours</p>
                    <ChoixOuvertureTours value={ouverture} onChange={setOuverture} isEvent={false} />
                    <InterrupteurRemiseAuto value={remiseAuto} onChange={setRemiseAuto} />
                  </div>
                  <label className="block">
                    <span className="text-sm font-semibold text-neutral-700">Description (facultatif)</span>
                    <textarea value={description} onChange={(e) => setDescription(e.target.value.slice(0, 300))} rows={2}
                      className="mt-1 w-full px-4 py-3 rounded-2xl bg-neutral-100 text-[16px] resize-none" />
                  </label>
                </div>
              )}
            </section>
          </div>
        )}

        {etape === 4 && (
          <div className="space-y-4">
            <h2 className="text-center text-[22px] font-bold text-neutral-900">Récapitulatif</h2>
            <section className="bg-white rounded-3xl shadow-sm p-5">
              <p className="text-[17px] leading-relaxed text-neutral-900">{phrase}</p>
              <p className="mt-2 text-sm text-neutral-500">
                Début le {formatDateCourte(dateDebut)}
                {simulation.data?.premiereEcheance ? ` · 1ʳᵉ cotisation avant ${formatEcheance(simulation.data.premiereEcheance)}` : ''}
                {!isEvent && simulation.data?.nombreTours ? ` · ${simulation.data.nombreTours} tours` : ''}
                {!isEvent && ` · ${ORDRE_LABEL[ordre] ?? ordre} · tours ${modeCycle === ModeCycle.MANUEL ? 'démarrés par vous' : 'automatiques'}`}
                {` · ${commissionType && commissionNombre > 0 ? `commission ${commissionType === 'POURCENTAGE_JACKPOT' ? `${commissionNombre} %` : formatF(commissionNombre)}` : 'sans commission'}`}
              </p>
            </section>
            <section className="bg-white rounded-3xl shadow-sm p-4">
              <p className="text-sm font-semibold text-neutral-700">Commission du gestionnaire</p>
              <div role="radiogroup" aria-label="Commission du gestionnaire" className="mt-2 flex flex-wrap gap-2">
                {[{ value: null, label: 'Aucune' }, ...TYPES_COMMISSION].map((x) => (
                  <button key={x.value ?? 'aucune'} role="radio" aria-checked={commissionType === x.value}
                    onClick={() => { setCommissionType(x.value); if (!x.value) setCommissionValeur('') }}
                    className={clsx('h-11 px-4 rounded-full text-sm font-semibold', commissionType === x.value ? 'bg-primary-700 text-white' : 'bg-neutral-100 text-neutral-700')}>
                    {x.label}
                  </button>
                ))}
              </div>
              {commissionType && (
                <label className="mt-3 flex items-center gap-2">
                  <input value={commissionValeur} onChange={(e) => setCommissionValeur(e.target.value.replace(/[^\d,.]/g, ''))}
                    inputMode="decimal" placeholder={commissionType === 'POURCENTAGE_JACKPOT' ? '2' : '1000'} autoFocus
                    aria-label="Valeur de la commission"
                    className="flex-1 h-12 px-4 rounded-2xl bg-neutral-100 text-[16px] tabular-nums outline-none focus:ring-2 focus:ring-primary-600" />
                  <span className="w-8 text-center font-semibold text-neutral-700">{commissionType === 'POURCENTAGE_JACKPOT' ? '%' : 'F'}</span>
                </label>
              )}
              <p className="mt-2 text-sm text-neutral-500">
                {commissionLigne ?? 'Vous ne prenez aucune commission. Vous pourrez en ajouter une dans les Réglages.'}
              </p>
            </section>
            <label className="block bg-white rounded-3xl shadow-sm p-4">
              <span className="text-sm font-semibold text-neutral-700">Nom de la tontine</span>
              <input value={nom} onChange={(e) => setNom(e.target.value.slice(0, 150))} autoComplete="off"
                className="mt-1 w-full h-12 px-4 rounded-2xl bg-neutral-100 text-[16px] outline-none focus:ring-2 focus:ring-primary-600" />
            </label>
          </div>
        )}

        {error && <p role="alert" className="mt-4 px-1 text-sm font-medium text-red-700 xl:hidden">{error}</p>}
      </main>
      </div>

      {/* Grand écran (xl) : récapitulatif en direct */}
      <aside className="hidden xl:block sticky top-20 space-y-4" aria-label="Récapitulatif">
        <nav aria-label="Étapes" className="bg-white rounded-3xl shadow-sm p-2">
          <ol>
            {etapes.map((e, i) => {
              const faite = i < indexEtape
              const courante = i === indexEtape
              return (
                <li key={e}>
                  <button
                    onClick={() => { if (faite) { setError(null); setEtape(e) } }}
                    disabled={!faite}
                    aria-current={courante ? 'step' : undefined}
                    className={clsx(
                      'w-full flex items-center gap-3 px-3 h-11 rounded-2xl text-left text-sm',
                      courante ? 'bg-primary-50 text-primary-800 font-semibold' : faite ? 'text-neutral-700 hover:bg-neutral-50' : 'text-neutral-400 cursor-default',
                    )}
                  >
                    <span className={clsx(
                      'w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold flex-shrink-0',
                      faite ? 'bg-primary-700 text-white' : courante ? 'bg-primary-700 text-white' : 'bg-neutral-100 text-neutral-500',
                    )}>
                      {faite ? <CheckCircle2 size={14} /> : i + 1}
                    </span>
                    {TITRES_ETAPES[e]}
                  </button>
                </li>
              )
            })}
          </ol>
        </nav>

        <section className="bg-white rounded-3xl shadow-sm p-5">
          <h2 className="text-xs font-semibold tracking-[0.14em] uppercase text-neutral-500">Votre tontine</h2>
          {objectifChoisi ? (
            <>
              <div className="mt-3 flex items-center gap-3">
                <span className={clsx('w-11 h-11 rounded-full flex items-center justify-center flex-shrink-0 [&>svg]:w-5 [&>svg]:h-5', objectifChoisi.tone)}>{objectifChoisi.icon}</span>
                <span className="min-w-0">
                  <span className="block font-bold text-neutral-900 truncate">{nom.trim() || objectifChoisi.nom}</span>
                  <span className="block text-sm text-neutral-500">{isEvent ? 'Pour un événement' : 'Chacun son tour'}</span>
                </span>
              </div>
              {etape === 1 ? (
                <p className="mt-3 text-sm text-neutral-600">{objectifChoisi.description}</p>
              ) : (
                <>
                  <p className="mt-4 text-[15px] leading-relaxed text-neutral-800">{phrase}</p>
                  <dl className="mt-4 space-y-2 text-sm">
                    <LigneRecap label="Début" value={formatDateCourte(dateDebut)} />
                    {limiteTexte && <LigneRecap label="À payer" value={limiteTexte} />}
                    {simulation.data?.premiereEcheance && <LigneRecap label="1ʳᵉ cotisation" value={`avant ${formatEcheance(simulation.data.premiereEcheance)}`} />}
                    {!isEvent && etape >= 3 && <LigneRecap label="Jackpot" value={`${formatF(jackpot)}${parTour > 1 ? ` · ${parTour} cotisations` : ''}`} />}
                    {!isEvent && etape >= 3 && !!simulation.data?.nombreTours && <LigneRecap label="Durée" value={`${simulation.data.nombreTours} tours`} />}
                    {isEvent && <LigneRecap label="Événement" value={dateEvenement ? formatDateCourte(dateEvenement) : '—'} />}
                    {!isEvent && etape >= 3 && <LigneRecap label="Ordre" value={ORDRE_LABEL[ordre] ?? ordre} />}
                    {!isEvent && etape >= 3 && <LigneRecap label="Tours" value={modeCycle === ModeCycle.MANUEL ? 'Démarrés par vous' : 'Automatiques'} />}
                    {etape === 4 && (
                      <LigneRecap
                        label="Commission"
                        value={commissionType && commissionNombre > 0 ? (commissionType === 'POURCENTAGE_JACKPOT' ? `${commissionNombre} %` : formatF(commissionNombre)) : 'Aucune'}
                      />
                    )}
                  </dl>
                </>
              )}
            </>
          ) : (
            <p className="mt-3 text-sm text-neutral-500">Choisissez un objectif pour commencer. Le résumé se met à jour à chaque réponse.</p>
          )}
        </section>

        {error && <p role="alert" className="px-1 text-sm font-medium text-red-700">{error}</p>}
        {boutonPrincipal}
      </aside>
      </div>

      {/* Mobile, PWA et desktop étroit : bouton fixé en bas */}
      <div className="xl:hidden fixed inset-x-0 bottom-0 lg:left-64 z-20 bg-[#f2f3f5]/95 backdrop-blur px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <div className="max-w-lg mx-auto">
          {etape === 1 && objectifChoisi && (
            <p className="mb-3 px-1 text-sm text-neutral-600" aria-live="polite">
              <span className="font-semibold text-neutral-900">{objectifChoisi.label}</span> · {objectifChoisi.description}
            </p>
          )}
          {boutonPrincipal}
        </div>
      </div>
    </div>
  )
}

/** Date de début passée : le message et la correction en un geste */
function ErreurDate({ texte, onAujourdhui }: { texte: string; onAujourdhui: () => void }) {
  return (
    <div className="rounded-3xl bg-red-50 px-4 py-3">
      <p role="alert" className="text-sm font-medium text-red-800">{texte}</p>
      <button type="button" onClick={onAujourdhui} className="mt-2 h-11 px-4 rounded-full bg-white text-sm font-semibold text-red-800">
        Commencer aujourd’hui
      </button>
    </div>
  )
}

function LigneRecap({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <dt className="text-neutral-500">{label}</dt>
      <dd className="font-medium text-neutral-900 text-right truncate">{value}</dd>
    </div>
  )
}
