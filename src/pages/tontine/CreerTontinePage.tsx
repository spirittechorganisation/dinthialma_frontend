/**
 * T9 — Créer une tontine (gabarit « question unique » de Wave).
 *
 * FR38 : une question par écran, chaque écran tient sur 360 × 640 sans défiler (bouton « Continuer » compris).
 * 1. « Pour quoi cotisez-vous ? » (4 catégories), puis l'objectif de la catégorie (ou le type, pour « Autre chose ») :
 *    fixe le type (rotative / épargne), un nom et un rythme proposés
 * 2. Montant, rythme, jour et heure limites (un écran chacun)
 * 3. Rotative : membres et date de début, jackpot, « Réglages recommandés ou personnalisés ? »
 *    (« Personnaliser » : gagnants, ouverture des tours, remise du jackpot) ; épargne : dates, règle de retrait (FR36)
 * 4. Commission (4 grandes cartes, puis sa valeur au pavé)
 * 5. FR39 (B57) : moyens de paiement des cotisations (numéros Wave / Orange Money du gestionnaire), puis moyens
 *    de réception proposés aux membres ; exemples chiffrés par le backend (aucun taux côté front)
 * 6. Nom et description, récapitulatif → création → succès
 * Le corps envoyé à POST /v1/tontines est le même qu'avant FR38 pour les mêmes choix (CreerTontinePage.fr38-corps.test).
 * Les réponses sont gardées en brouillon sur l'appareil (PWA fermée en arrière-plan) : « Reprendre la création ? ».
 * Les dates affichées viennent de la simulation du backend (mêmes règles qu'à l'activation).
 * La commission part dans la même requête que la tontine (tout ou rien).
 * Après création, la session est renouvelée pour obtenir les droits de gestionnaire sans reconnexion.
 */
import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { clsx } from 'clsx'
import {
  RefreshCw, Moon, Heart, Baby, Users, Briefcase, GraduationCap, Plane, MoreHorizontal,
  CheckCircle2, UserPlus, Home, Building2, Store, Landmark, Hammer,
  PartyPopper, Ban, Percent, Coins, Ticket, Info, Wallet, Clock, CalendarDays, CalendarCheck, Repeat, Trophy, HandCoins, Lock,
} from 'lucide-react'
import { ScreenHeader } from '@/components/layout/ScreenHeader'
import { AmountPad, BigAmount } from '@/components/pay/AmountPad'
import { Modal } from '@/components/ui/Modal'
import { useCreateTontine, useSimulation } from '@/hooks/useTontines'
import { useSimulationFrais } from '@/hooks/useMoyensPaiement'
import { CartesMoyens } from '@/components/pay/CartesMoyens'
import { NumeroModal } from '@/components/pay/NumeroModal'
import { BoutonNumero } from '@/components/pay/BoutonNumero'
import { ColonnesMoyens } from '@/components/pay/ColonnesMoyens'
import { champsMoyensCreation, listeMoyens, remiseDe } from '@/lib/moyensPaiement'
import { paymentMethodLabel } from '@/lib/paymentMethods'
import { formatPhoneLocal } from '@/lib/phone'
import { MOYENS, type MoyenPaiement } from '@/types/paiement'
import { TYPES_COMMISSION } from '@/lib/commissions'
import { useCodeList } from '@/hooks/useCodeList'
import { useAuth } from '@/hooks/useAuth'
import { useOnline } from '@/hooks/useOnline'
import { formatF, formatDateCourte, formatEcheance, sansPointFinal } from '@/lib/format'
import {
  rythmeDe, rythmePhraseDe, dureeTour, echeancePhrase, jourEcheanceValide, LIBELLE_REMISE_AUTOMATIQUE,
  RYTHME_PAR_DEFAUT, HEURE_ECHEANCE_DEFAUT, DECLENCHEMENTS, ORDRES_DEFAUT, ORDRE_LABEL, ORDRE_DETAIL, capital, type Rythme,
} from '@/lib/tontineLabels'
import { Stepper } from '@/components/ui/Stepper'
import { CalendrierApercu } from '@/components/tontine/CalendrierApercu'
import { aujourdhuiDakar, dateDebutPassee, erreurTontine } from '@/lib/periodes'
import { ModeCycle } from '@/types/common'
import { TontineType, type CreateTontineRequest, type Commission, type DeclenchementJackpot, type OuvertureTours } from '@/types/tontine'
import { CartesChoix, type OptionCarte } from './creation/CartesChoix'
import { LIBELLE_VISIBILITE } from '@/lib/caisse'
import type { VisibiliteCaisse } from '@/types/caisse'
import { PaveSaisie } from './creation/PaveSaisie'
import { ChoixRythme } from './creation/ChoixRythme'
import { LimitePaiement } from './creation/LimitePaiement'
import { calculerEtapes, ETAPES_CONNUES, TITRE_COURT, type EtapeCreation } from './creation/etapesCreation'
import { effacerBrouillon, enregistrerBrouillon, lireBrouillon } from './creation/brouillonCreation'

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

type Categorie = Rubrique | 'autre'

/** Écran 1 : quatre grandes catégories (les objectifs viennent à l'écran suivant) */
const CATEGORIES: OptionCarte<Categorie>[] = [
  { value: 'proches', titre: 'Entre proches', detail: 'Famille, quartier, travail, marché', icone: <Users size={22} />, tonIcone: 'bg-primary-100 text-primary-800' },
  { value: 'evenement', titre: 'Pour un événement', detail: 'Tabaski, mariage, baptême', icone: <PartyPopper size={22} />, tonIcone: 'bg-amber-100 text-amber-800' },
  { value: 'projet', titre: 'Pour un projet', detail: 'Pèlerinage, construction, études…', icone: <Hammer size={22} />, tonIcone: 'bg-sky-100 text-sky-800' },
  { value: 'autre', titre: 'Autre chose', detail: 'Je choisis le fonctionnement', icone: <MoreHorizontal size={22} />, tonIcone: 'bg-neutral-200 text-neutral-700' },
]

const TYPES: OptionCarte<TontineType>[] = [
  { value: TontineType.ROTATIVE, titre: 'Chacun son tour', detail: 'À chaque tour, un membre reçoit la cagnotte.', icone: <RefreshCw size={22} />, tonIcone: 'bg-primary-100 text-primary-800' },
  { value: TontineType.EVENEMENTIELLE, titre: 'Pour un événement', detail: 'Chacun épargne et récupère son argent à la fin.', icone: <PartyPopper size={22} />, tonIcone: 'bg-amber-100 text-amber-800' },
]

/** « Comment s'ouvrent les tours ? » : une carte par combinaison démarrage (modeCycle) × ouverture (ouvertureTours) */
type Ouverture = `${ModeCycle}|${OuvertureTours}`
const OUVERTURES: OptionCarte<Ouverture>[] = [
  { value: `${ModeCycle.AUTOMATIQUE}|A_LA_DATE`, titre: 'Tout seuls, à leur date' },
  { value: `${ModeCycle.AUTOMATIQUE}|A_LA_REMISE`, titre: 'Tout seuls, après la remise' },
  { value: `${ModeCycle.MANUEL}|A_LA_DATE`, titre: 'Je démarre chaque tour' },
  { value: `${ModeCycle.MANUEL}|A_LA_REMISE`, titre: 'Je démarre, après la remise' },
]

/** Explication détaillée de chaque façon d'ouvrir les tours (règles du backend, B33 lot 3) */
const DETAIL_OUVERTURE: Record<Ouverture, string> = {
  [`${ModeCycle.AUTOMATIQUE}|A_LA_DATE`]: 'Chaque tour s’ouvre automatiquement à sa date de début, même si le jackpot du tour précédent n’est pas encore remis. Les membres paient toujours à temps ; vous remettez un jackpot en retard quand vous voulez.',
  [`${ModeCycle.AUTOMATIQUE}|A_LA_REMISE`]: 'Le tour suivant s’ouvre automatiquement dès que vous remettez le jackpot du tour en cours. Tant que ce jackpot n’est pas remis, les membres ne peuvent pas payer le tour suivant.',
  [`${ModeCycle.MANUEL}|A_LA_DATE`]: 'Vous ouvrez vous-même chaque tour depuis l’écran des tours, quand vous le décidez. Un nouveau tour peut s’ouvrir même si le jackpot du précédent n’est pas encore remis.',
  [`${ModeCycle.MANUEL}|A_LA_REMISE`]: 'Vous ouvrez vous-même chaque tour, et seulement après avoir remis le jackpot du tour en cours : un seul tour est ouvert à la fois.',
} as Record<Ouverture, string>

/** Toutes les réponses de l'assistant, gardées en brouillon sur l'appareil */
interface Valeurs {
  etape: EtapeCreation
  categorie: Categorie | null
  objectif: Objectif | null
  type: TontineType
  nom: string
  montant: number
  rythme: Rythme
  jour: string
  heure: string
  membres: number
  parTour: number
  declenchement: DeclenchementJackpot
  ouverture: OuvertureTours
  remiseAuto: boolean
  regleRetrait: 'LIBRE' | 'INTERDIT'
  dateDebut: string
  dateDebutChoisie: boolean
  gagnants: number
  ordre: string
  modeCycle: ModeCycle
  personnaliser: boolean
  description: string
  dateEvenement: string
  montantLibre: boolean
  minimum: string
  commissionType: Commission['type'] | null
  commissionValeur: string
  /** FR39 (B57) ; absents d'un brouillon d'avant FR39 : défauts */
  moyensPaiement?: MoyenPaiement[]
  moyensRemise?: MoyenPaiement[]
  /** FR07 (B29) ; absent d'un brouillon d'avant FR07 : MEMBRES */
  visibiliteCaisse?: VisibiliteCaisse
  /** '' = téléphone du compte */
  numeroWave?: string
  numeroOrangeMoney?: string
}

export function CreerTontinePage() {
  const navigate = useNavigate()
  const online = useOnline()
  const { user, refreshSession } = useAuth()
  const compte = user?.sub ?? ''
  const { mutate: creer, isPending } = useCreateTontine()
  const { data: ordreList } = useCodeList('ORDRE_BENEFICIAIRE')
  const ordres = ordreList?.length ? ordreList.map((o) => o.value) : ORDRES_DEFAUT
  const ordreParDefaut = ordres.includes('ROTATION') ? 'ROTATION' : ordres[0]

  // Recalculé à chaque rendu (heure de Dakar) : une page restée ouverte la nuit ne propose pas la veille
  const aujourdhui = aujourdhuiDakar()
  const [etape, setEtape] = useState<EtapeCreation>('categorie')
  const [categorie, setCategorie] = useState<Categorie | null>(null)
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
  // FR38 : « Recommandés » (par défaut) ou « Personnaliser » les réglages des tours
  const [personnaliser, setPersonnaliser] = useState(false)
  const [description, setDescription] = useState('')
  const [dateEvenement, setDateEvenement] = useState('')
  const [montantLibre, setMontantLibre] = useState(false)
  const [minimum, setMinimum] = useState('')
  // Commission du gestionnaire : aucune par défaut (0)
  const [commissionType, setCommissionType] = useState<Commission['type'] | null>(null)
  const [commissionValeur, setCommissionValeur] = useState('')
  // FR39 (B57) : les trois moyens par défaut de chaque côté ; numéros vides = téléphone du compte (non envoyés)
  const [moyensPaiement, setMoyensPaiement] = useState<MoyenPaiement[]>([...MOYENS])
  const [moyensRemise, setMoyensRemise] = useState<MoyenPaiement[]>([...MOYENS])
  const [numeroWave, setNumeroWave] = useState('')
  const [numeroOrangeMoney, setNumeroOrangeMoney] = useState('')
  const [numeroEdite, setNumeroEdite] = useState<'WAVE' | 'ORANGE_MONEY' | null>(null)
  // FR07 (B29) : qui voit la caisse ; MEMBRES = défaut du backend, non envoyé
  const [visibiliteCaisse, setVisibiliteCaisse] = useState<VisibiliteCaisse>('MEMBRES')
  const telephoneCompte = user?.phone ?? ''
  // Récapitulatif : la description s'ouvre à la demande (écran sans défilement)
  const [descriptionOuverte, setDescriptionOuverte] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [creeeId, setCreeeId] = useState<string | null>(null)
  // Brouillon trouvé à l'ouverture : on demande avant de l'écraser
  const [aReprendre, setAReprendre] = useState<Valeurs | null>(() => lireBrouillon<Valeurs>(compte))

  const isEvent = type === TontineType.EVENEMENTIELLE
  const objectifChoisi = OBJECTIFS.find((o) => o.id === objectif)
  const etapes = calculerEtapes({ autre: categorie === 'autre', isEvent, personnaliser })
  const indexEtape = Math.max(0, etapes.indexOf(etape))
  // Écran où se choisit la date de début
  const etapeDate: EtapeCreation = 'quand'

  // ─── Brouillon (PWA fermée en arrière-plan) ───────────────────────────────
  const valeurs: Valeurs = {
    etape, categorie, objectif, type, nom, montant, rythme, jour, heure, membres, parTour, declenchement, ouverture, remiseAuto,
    regleRetrait, dateDebut, dateDebutChoisie, gagnants, ordre, modeCycle, personnaliser, description, dateEvenement, montantLibre,
    minimum, commissionType, commissionValeur, moyensPaiement, moyensRemise, numeroWave, numeroOrangeMoney, visibiliteCaisse,
  }
  const valeursRef = useRef(valeurs)
  // eslint-disable-next-line react-hooks/refs -- pattern stable-ref intentionnel (brouillon écrit dans l'effet)
  valeursRef.current = valeurs
  const empreinte = JSON.stringify(valeurs)
  useEffect(() => {
    // Rien avant d'avoir choisi quoi que ce soit, ni pendant la question « Reprendre ? », ni après la création
    if (aReprendre || creeeId || !valeursRef.current.categorie) return
    enregistrerBrouillon(compte, valeursRef.current)
  }, [empreinte, aReprendre, creeeId, compte])

  const reprendre = () => {
    const v = aReprendre
    setAReprendre(null)
    if (!v) return
    // Brouillon d'une version précédente de l'assistant : écran inconnu → premier écran
    setEtape(ETAPES_CONNUES.includes(v.etape) ? v.etape : 'categorie'); setCategorie(v.categorie); setObjectif(v.objectif); setType(v.type); setNom(v.nom); setMontant(v.montant)
    setRythme(v.rythme); setJour(v.jour); setHeure(v.heure); setMembres(v.membres); setParTour(v.parTour); setDeclenchement(v.declenchement)
    setOuverture(v.ouverture); setRemiseAuto(v.remiseAuto); setRegleRetrait(v.regleRetrait); setGagnants(v.gagnants); setOrdre(v.ordre)
    setModeCycle(v.modeCycle); setPersonnaliser(v.personnaliser); setDescription(v.description); setDateEvenement(v.dateEvenement)
    setMontantLibre(v.montantLibre); setMinimum(v.minimum); setCommissionType(v.commissionType); setCommissionValeur(v.commissionValeur)
    setMoyensPaiement(v.moyensPaiement?.length ? v.moyensPaiement : [...MOYENS]); setMoyensRemise(v.moyensRemise?.length ? v.moyensRemise : [...MOYENS])
    setNumeroWave(v.numeroWave ?? ''); setNumeroOrangeMoney(v.numeroOrangeMoney ?? '')
    setVisibiliteCaisse(v.visibiliteCaisse ?? 'MEMBRES')
    // Une date de début non choisie suit toujours « aujourd'hui »
    setDateDebutChoisie(v.dateDebutChoisie)
    setDateDebut(v.dateDebutChoisie ? v.dateDebut : aujourdhuiDakar())
  }
  const recommencer = () => {
    effacerBrouillon()
    setAReprendre(null)
  }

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
  // À l'ouverture d'un écran : la date proposée suit le jour réel (sauf si le gestionnaire l'a choisie)
  const ouvrirEtape = (e: EtapeCreation) => {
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

  // Catégorie : « Autre chose » vaut objectif « autre » (le type se choisit à l'écran suivant) ;
  // une autre catégorie oublie un objectif qui n'en fait pas partie
  const choisirCategorie = (c: Categorie) => {
    setCategorie(c)
    setError(null)
    if (c === 'autre') {
      if (objectif !== 'autre') choisirObjectif(OBJECTIFS.find((o) => o.id === 'autre')!)
    } else if (objectifChoisi?.rubrique !== c) {
      setObjectif(null)
    }
  }

  // « Recommandés » remet les réglages des tours par défaut (ceux d'avant FR38) ; « Personnaliser » ouvre 3 écrans
  const choisirReglages = (perso: boolean) => {
    setPersonnaliser(perso)
    if (!perso) {
      setGagnants(1); setOrdre(ordreParDefaut); setModeCycle(ModeCycle.AUTOMATIQUE)
      setDeclenchement('FIN_DU_TOUR'); setOuverture('A_LA_DATE'); setRemiseAuto(false)
    }
  }

  // Un jour limite dépend de l'unité (lundi…dimanche, ou 1…31) : on l'efface s'il ne convient plus
  const changerRythme = (r: Rythme) => {
    setRythme(r)
    if (!jourEcheanceValide(r.unite, jour)) setJour('')
  }

  // Contrôles de chaque écran (mêmes messages qu'avant FR38)
  const erreurDe = (e: EtapeCreation): string | null => {
    switch (e) {
      case 'categorie': return categorie ? null : 'Choisissez un objectif.'
      case 'objectif':
      case 'type': return objectif ? null : 'Choisissez un objectif.'
      case 'montant':
        if (isEvent) return !montantLibre && montant <= 0 ? 'Indiquez le montant.' : null
        return montant > 0 ? null : 'Indiquez le montant.'
      case 'quand':
        if (isEvent) {
          if (!dateEvenement) return "Indiquez la date de l'événement."
          if (dateEvenement <= dateDebut) return "La date de l'événement doit être après le début."
          return null
        }
        if (membres < 2 || membres > 100) return 'Entre 2 et 100 membres.'
        if (gagnants < 1 || gagnants >= membres) return 'Le nombre de gagnants doit être inférieur au nombre de membres.'
        if (!dateDebut) return 'Indiquez la date de début.'
        return null
      case 'gagnants':
        return gagnants < 1 || gagnants >= membres ? 'Le nombre de gagnants doit être inférieur au nombre de membres.' : null
      case 'commission': {
        if (!commissionType) return null
        const v = Number(commissionValeur.replace(',', '.'))
        if (!commissionValeur || !Number.isFinite(v) || v <= 0) return 'Indiquez la commission, ou choisissez « Aucune ».'
        if (commissionType === 'POURCENTAGE_JACKPOT' && v > 100) return 'La commission ne peut pas dépasser 100 %.'
        if (commissionType === 'FRAIS_FIXES_PAR_CYCLE' && !isEvent && v >= montant * membres * parTour) return 'Les frais par tour doivent être inférieurs au jackpot.'
        return null
      }
      case 'paiement': return moyensPaiement.length ? null : 'Choisissez au moins un moyen.'
      case 'reception': return moyensRemise.length ? null : 'Choisissez au moins un moyen.'
      case 'recap': {
        const n = nom.trim()
        if (n.length < 2) return 'Le nom doit faire au moins 2 caractères.'
        if (n.length > 150) return '150 caractères maximum.'
        return null
      }
      default: return null
    }
  }

  // Calendrier calculé par le backend dès que le rythme est connu
  const simulable = indexEtape >= etapes.indexOf('montant') && !!dateDebut && (!isEvent || dateEvenement > dateDebut)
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

  // FR39 : exemples des moyens chiffrés par le backend (B58), sur la cotisation et sur la somme qu'un membre reçoit
  const surMoyens = etape === 'paiement' || etape === 'reception'
  const cotisationExemple = isEvent && montantLibre ? (Number(minimum) > 0 ? Number(minimum) : 5000) : montant
  const nbCotisationsSimulees = simulation.data?.echeances.length ?? 0
  const remiseExemple = isEvent
    ? (!montantLibre && nbCotisationsSimulees ? montant * nbCotisationsSimulees : 50000)
    : Math.round((montant * membres * parTour) / Math.max(1, gagnants))
  const fraisCotisation = useSimulationFrais(cotisationExemple, { enabled: etape === 'paiement' })
  const fraisRemise = useSimulationFrais(remiseExemple, { enabled: surMoyens })

  const suivant = () => {
    const probleme = erreurDe(etape)
    if (probleme) { setError(probleme); return }
    setError(null)
    ouvrirEtape(etapes[indexEtape + 1])
  }
  const precedent = () => {
    setError(null)
    if (indexEtape <= 0) {
      // Quitter l'assistant depuis le premier écran : abandon, le brouillon est effacé
      effacerBrouillon()
      navigate(-1)
    } else setEtape(etapes[indexEtape - 1])
  }
  const allerA = (e: EtapeCreation) => { setError(null); setEtape(e) }

  const creerTontine = () => {
    // Tous les écrans du parcours sont revérifiés ; le premier en défaut est rouvert avec son message
    const enDefaut = etapes.find((e) => erreurDe(e))
    if (enDefaut) { setEtape(enDefaut); setError(erreurDe(enDefaut)); return }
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
    // Défaut du backend (A_LA_DATE, sans remise automatique) : rien à envoyer.
    // FR37 : jamais pour une épargne (pas de choix ; un choix fait en rotative avant de changer de type est ignoré)
    if (!isEvent && ouverture !== 'A_LA_DATE') payload.ouvertureTours = ouverture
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
    // FR39 (B57) : seulement ce qui diffère des défauts du backend (trois moyens, numéros du compte)
    Object.assign(payload, champsMoyensCreation({ moyensPaiement, moyensRemise, numeroWave, numeroOrangeMoney }, telephoneCompte))
    // FR07 (B29) : seulement si la caisse est réservée au gestionnaire (MEMBRES = défaut du backend)
    if (visibiliteCaisse === 'GESTIONNAIRE') payload.visibiliteCaisse = 'GESTIONNAIRE'
    creer(payload, {
      onSuccess: async (t) => {
        effacerBrouillon()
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

  // ─── Écrans ──────────────────────────────────────────────────────────────
  const rythmeTexte = rythmePhraseDe(rythme)
  // « le dimanche, avant 20h » ; vide si rien d'imposé
  const limiteTexte = echeancePhrase({ rythmeUnite: rythme.unite, jourEcheance: jour, heureEcheance: heure })
  // Calcul local (même formule que le backend) : le montant suit le doigt, sans attendre le réseau
  const jackpot = Math.round((montant * membres * parTour) / Math.max(1, gagnants))
  const jackpotBrut = montant * membres * parTour
  const dureeDuTour = dureeTour(rythme, parTour)
  const commissionNombre = Number(commissionValeur.replace(',', '.'))
  const commissionLigne: string | null = !commissionType || !(commissionNombre > 0)
    ? null
    : commissionType === 'POURCENTAGE_JACKPOT'
      ? isEvent
        ? `Vous prenez ${commissionNombre} % de la cagnotte, déduits à la distribution finale.`
        : `Vous prenez ${commissionNombre} % du jackpot, soit ${formatF(Math.round((jackpotBrut * commissionNombre) / 100))} par tour.`
      : commissionType === 'FRAIS_FIXES_PAR_CYCLE'
        ? `Vous prenez ${formatF(commissionNombre)} par tour, déduits du jackpot.`
        : `Chaque membre paie ${formatF(commissionNombre)} de frais d'adhésion en rejoignant la tontine.`
  const typeCommission = TYPES_COMMISSION.find((x) => x.value === commissionType)

  // Commission : 4 grandes cartes, exemples calculés sur ce qui a été saisi
  const CARTES_COMMISSION: OptionCarte<Commission['type'] | 'AUCUNE'>[] = [
    { value: 'AUCUNE', titre: 'Aucune', titreCourt: 'Aucune', detail: 'Vous ne prenez rien', icone: <Ban size={22} />, fond: 'bg-white', tonIcone: 'bg-neutral-100 text-neutral-700' },
    {
      value: 'POURCENTAGE_JACKPOT', titre: '% du jackpot', titreCourt: '% jackpot', icone: <Percent size={22} />, fond: 'bg-emerald-50', tonIcone: 'bg-emerald-100 text-emerald-800',
      detail: isEvent ? 'ex. 5 % de la cagnotte, à la répartition finale' : `ex. 5 % = ${formatF(Math.round(jackpotBrut * 0.05))} sur ${formatF(jackpotBrut)}`,
    },
    { value: 'FRAIS_FIXES_PAR_CYCLE', titre: 'Frais fixes par tour', titreCourt: 'Fixe / tour', detail: isEvent ? 'ex. 1.000F par période' : 'ex. 1.000F à chaque remise', icone: <Coins size={22} />, fond: 'bg-sky-50', tonIcone: 'bg-sky-100 text-sky-800' },
    { value: 'FRAIS_ADHESION', titre: 'Frais d\'adhésion', titreCourt: 'Adhésion', detail: 'payés une fois à l’entrée', icone: <Ticket size={22} />, fond: 'bg-fuchsia-50', tonIcone: 'bg-fuchsia-100 text-fuchsia-800' },
  ]

  // Événementielle : chacun récupère ce qu'il a cotisé (distribution par membre, B43), selon l'objectif
  const finEvenement = `À la fin, chacun récupère ce qu'il a cotisé${commissionLigne ? ', moins votre commission' : ''}${objectifChoisi?.fin ? ` ${objectifChoisi.fin}` : ''}.`

  // Phrase du récapitulatif (et panneau « en direct » sur grand écran)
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

  // ─── Récapitulatif : toutes les règles, calculées sur les réponses et le calendrier du backend ───
  const sim = simulation.data
  const nbCotisations = sim?.echeances.length ?? 0
  const nbTours = sim?.nombreTours ?? 0
  const OUVERTURE_COURT: Record<Ouverture, string> = {
    [`${ModeCycle.AUTOMATIQUE}|A_LA_DATE`]: 'tours ouverts à leur date',
    [`${ModeCycle.AUTOMATIQUE}|A_LA_REMISE`]: 'tours ouverts à la remise',
    [`${ModeCycle.MANUEL}|A_LA_DATE`]: 'tours démarrés par vous',
    [`${ModeCycle.MANUEL}|A_LA_REMISE`]: 'démarrés après la remise',
  } as Record<Ouverture, string>
  const commissionRecap = !commissionType || !(commissionNombre > 0)
    ? { valeur: 'Aucune', detail: 'Vous ne prenez rien' }
    : commissionType === 'POURCENTAGE_JACKPOT'
      ? { valeur: `${commissionNombre} %`, detail: isEvent ? 'de la cagnotte, à la fin' : `${formatF(Math.round((jackpotBrut * commissionNombre) / 100))} par tour` }
      : commissionType === 'FRAIS_FIXES_PAR_CYCLE'
        ? { valeur: formatF(commissionNombre), detail: isEvent ? 'par période' : 'par tour, sur le jackpot' }
        : { valeur: formatF(commissionNombre), detail: 'par membre, à l’entrée' }
  const tuileCotisation = {
    label: 'Cotisation', icone: <Wallet />, ton: 'text-emerald-600',
    valeur: isEvent && montantLibre ? (Number(minimum) > 0 ? `Libre, min. ${formatF(Number(minimum))}` : 'Libre') : formatF(montant),
    detail: rythme.label,
  }
  const tuileLimite = { label: 'À payer avant', icone: <Clock />, ton: 'text-amber-600', valeur: limiteTexte ? capital(limiteTexte) : 'Fin de chaque période', detail: undefined as string | undefined }
  const tuileDebut = {
    label: 'Début', icone: <CalendarDays />, ton: 'text-sky-600', valeur: sansPointFinal(formatDateCourte(dateDebut)),
    detail: sim?.premiereEcheance ? `1ʳᵉ cotisation ${sansPointFinal(formatEcheance(sim.premiereEcheance))}` : undefined,
  }
  const tuileCommission = { label: 'Commission', icone: <Percent />, ton: 'text-rose-600', ...commissionRecap }
  const tuilesRecap: { label: string; icone: JSX.Element; ton: string; valeur: string; detail?: string }[] = isEvent
    ? [
        tuileCotisation, tuileLimite, tuileDebut,
        {
          label: 'Jusqu’au', icone: <CalendarCheck />, ton: 'text-violet-600', valeur: dateEvenement ? sansPointFinal(formatDateCourte(dateEvenement)) : '—',
          detail: nbCotisations ? `${nbCotisations} cotisation${nbCotisations > 1 ? 's' : ''}` : undefined,
        },
        {
          label: 'Retraits avant la fin', icone: <HandCoins />, ton: 'text-orange-600',
          valeur: regleRetrait === 'LIBRE' ? 'Autorisés' : 'Non', detail: regleRetrait === 'LIBRE' ? 'à la demande du membre' : 'tout à la répartition finale',
        },
        tuileCommission,
      ]
    : [
        tuileCotisation, tuileLimite, tuileDebut,
        {
          label: 'Durée', icone: <Repeat />, ton: 'text-violet-600', valeur: nbTours ? `${nbTours} tours` : `un tour = ${dureeDuTour}`,
          detail: sim?.derniereEcheance ? `jusqu’au ${sansPointFinal(formatEcheance(sim.derniereEcheance))}` : undefined,
        },
        {
          label: 'Jackpot', icone: <Trophy />, ton: 'text-yellow-600', valeur: formatF(jackpot),
          detail: `${gagnants} gagnant${gagnants > 1 ? 's' : ''} par tour${parTour > 1 ? ` · ${parTour} cotisations` : ''}`,
        },
        { label: 'Ordre des gagnants', icone: <Users />, ton: 'text-indigo-600', valeur: ORDRE_LABEL[ordre] ?? ordre, detail: OUVERTURE_COURT[`${modeCycle}|${ouverture}` as Ouverture] },
        {
          label: 'Remise du jackpot', icone: <HandCoins />, ton: 'text-orange-600',
          valeur: DECLENCHEMENTS.find((d) => d.value === declenchement)?.label ?? 'À la fin du tour', detail: remiseAuto ? 'automatique à l’échéance' : 'par vous',
        },
        tuileCommission,
      ]
  const phraseTotal = isEvent
    ? montantLibre
      ? `Chacun verse librement. ${finEvenement}`
      : nbCotisations ? `Chaque membre verse ${formatF(montant * nbCotisations)} en tout. ${finEvenement}` : finEvenement
    : nbTours
      ? `Chaque membre verse ${formatF(montant * parTour * nbTours)} en tout (${nbTours} tours) et reçoit une fois le jackpot de ${formatF(jackpot)}.`
      : `Chaque membre cotise ${formatF(montant)} ${rythmeTexte} et reçoit une fois le jackpot de ${formatF(jackpot)}.`

  const boutonPrincipal = etape === 'recap' ? (
    <button onClick={creerTontine} disabled={!online || isPending} className="w-full h-14 rounded-full bg-primary-700 text-white text-[17px] font-bold hover:bg-primary-800 disabled:opacity-50">
      {isPending ? 'Création…' : !online ? 'Connexion requise' : 'Créer la tontine'}
    </button>
  ) : (
    <button
      onClick={suivant}
      disabled={(etape === 'categorie' && !categorie) || (etape === 'objectif' && !objectif)}
      className="w-full h-14 rounded-full bg-primary-700 text-white text-[17px] font-bold hover:bg-primary-800 disabled:opacity-50"
    >
      Continuer
    </button>
  )

  const titre = (t: string, sous?: string) => (
    <>
      <h2 className="text-center text-[22px] font-bold leading-tight text-neutral-900">{t}</h2>
      {sous && <p className="-mt-2 text-center text-[15px] text-neutral-600">{sous}</p>}
    </>
  )
  const descriptionObjectif = etape === 'objectif' && objectifChoisi && objectif !== 'autre'
  const index = (e: EtapeCreation) => etapes.indexOf(e)

  return (
    <div className="min-h-[100dvh] bg-[#f2f3f5]">
      <ScreenHeader title="Créer une tontine" onBack={precedent} />
      {/* Grand écran (xl) : questions à gauche, récapitulatif en direct + bouton à droite */}
      <div className="xl:max-w-[1200px] xl:mx-auto xl:px-8 xl:grid xl:grid-cols-[minmax(0,1fr)_360px] xl:gap-8 xl:items-start">
      <div className="min-w-0">
      <div className="px-4 max-w-lg mx-auto xl:max-w-none xl:px-0">
        <div className="flex gap-1" aria-label={`Étape ${indexEtape + 1} sur ${etapes.length}`}>
          {etapes.map((e, i) => <span key={e} className={clsx('h-1.5 flex-1 rounded-full', i <= indexEtape ? 'bg-primary-700' : 'bg-neutral-200')} />)}
        </div>
      </div>

      <main className={clsx('px-4 pt-4 max-w-lg mx-auto xl:max-w-none xl:px-0 xl:pb-10 space-y-3', descriptionObjectif ? 'pb-40' : 'pb-28')}>
        {etape === 'categorie' && (
          <>
            {titre('Pour quoi cotisez-vous ?')}
            {/* Les 4 cartes occupent la hauteur disponible (bornée sur les grands téléphones) */}
            <div className="h-[clamp(300px,calc(100dvh-236px-env(safe-area-inset-bottom)),460px)] xl:h-auto">
              <CartesChoix label="Pour quoi cotisez-vous ?" options={CATEGORIES} value={categorie} onChange={choisirCategorie} colonnes={2} plein />
            </div>
          </>
        )}

        {etape === 'objectif' && (
          <>
            {titre(RUBRIQUES.find((r) => r.id === categorie)?.titre ?? 'Pour quoi cotisez-vous ?')}
            <div role="radiogroup" aria-label="Objectif de la tontine" className="bg-white rounded-3xl shadow-sm px-3 py-5 grid grid-cols-3 gap-y-5 gap-x-2">
              {OBJECTIFS.filter((o) => o.rubrique === categorie).map((o) => {
                const selected = objectif === o.id
                return (
                  <button key={o.id} role="radio" aria-checked={selected} onClick={() => choisirObjectif(o)} className="flex flex-col items-center gap-2 min-h-[48px]">
                    <span className={clsx('relative w-16 h-16 rounded-full flex items-center justify-center transition', o.tone, selected && 'ring-4 ring-primary-700 ring-offset-2 ring-offset-white')}>
                      {o.icon}
                      {selected && <CheckCircle2 size={20} className="absolute -top-1 -right-1 text-primary-700 bg-white rounded-full" />}
                    </span>
                    <span className="text-[14px] font-medium text-neutral-800 text-center leading-tight">{o.label}</span>
                  </button>
                )
              })}
            </div>
          </>
        )}

        {etape === 'type' && (
          <>
            {titre('Comment fonctionne votre tontine ?')}
            <CartesChoix label="Type" options={TYPES} value={type} onChange={setType} />
          </>
        )}

        {/* Montant et rythme sur le même écran ; épargne : « Montant fixe / libre » en haut, hors du pavé */}
        {etape === 'montant' && (
          <>
            {titre('Combien et à quel rythme ?')}
            {isEvent && (
              <div role="radiogroup" aria-label="Montant" className="grid grid-cols-2 gap-1 rounded-full bg-white p-1 shadow-sm">
                {([[false, 'Montant fixe'], [true, 'Montant libre']] as const).map(([libre, libelle]) => (
                  <button key={libelle} type="button" role="radio" aria-checked={montantLibre === libre} onClick={() => setMontantLibre(libre)}
                    className={clsx('h-12 rounded-full text-[15px] font-bold transition', montantLibre === libre ? 'bg-primary-700 text-white' : 'text-neutral-700')}>
                    {libelle}
                  </button>
                ))}
              </div>
            )}
            <section className="bg-white rounded-3xl shadow-sm px-4 py-2.5">
              {!(isEvent && montantLibre) ? (
                <div>
                  <p className="text-center text-sm text-neutral-500">{isEvent ? 'Montant par période' : 'Montant par membre'}</p>
                  <BigAmount value={montant} compact />
                  <div className="mt-2"><AmountPad value={montant} onChange={setMontant} max={10_000_000} compact /></div>
                </div>
              ) : (
                <div className="py-1">
                  <label className="block">
                    <span className="text-sm font-semibold text-neutral-700">Minimum par cotisation (facultatif)</span>
                    <input value={minimum} onChange={(e) => setMinimum(e.target.value.replace(/\D/g, ''))} inputMode="numeric" placeholder="1000"
                      className="mt-2 w-full h-12 px-4 rounded-2xl bg-neutral-100 text-[16px] outline-none focus:ring-2 focus:ring-primary-600" />
                  </label>
                  <p className="mt-2 text-sm text-neutral-500">Chacun verse ce qu’il veut à chaque période.</p>
                </div>
              )}
            </section>
            {/* Rythme : bloc séparé, un peu décalé pour bien le distinguer du pavé */}
            <section className="!mt-4 bg-white rounded-3xl shadow-sm px-4 py-2.5">
              <ChoixRythme value={rythme} onChange={changerRythme} />
            </section>
          </>
        )}

        {/* Calendrier : rotative = membres, début, limite (blocs séparés) ; épargne = dates, limite, règle de retrait */}
        {etape === 'quand' && (
          <>
            {titre(isEvent ? 'Jusqu’à quand ?' : 'Membres et calendrier')}
            {isEvent ? (
              <section className="bg-white rounded-3xl shadow-sm p-3 grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="text-sm font-semibold text-neutral-700">Début</span>
                  <input type="date" value={dateDebut} min={aujourdhui} aria-invalid={!!erreurDate} aria-describedby={erreurDate ? 'erreur-date-debut' : undefined} onChange={(e) => changerDateDebut(e.target.value)} className={clsx('mt-1 w-full h-12 px-3 rounded-2xl bg-neutral-100 text-[16px]', erreurDate && 'ring-2 ring-red-500')} />
                </label>
                <label className="block">
                  <span className="text-sm font-semibold text-neutral-700">Événement</span>
                  <input type="date" value={dateEvenement} min={dateDebut} onChange={(e) => setDateEvenement(e.target.value)} className="mt-1 w-full h-12 px-3 rounded-2xl bg-neutral-100 text-[16px]" />
                </label>
              </section>
            ) : (
              <>
                <section className="bg-white rounded-3xl shadow-sm px-4 py-3 flex items-center gap-3">
                  <span className="flex-1 text-[15px] font-semibold text-neutral-800">Membres</span>
                  <div className="w-44"><Stepper value={membres} min={2} max={100} onChange={setMembres} label="membres" small /></div>
                </section>
                <label className="block bg-white rounded-3xl shadow-sm p-4">
                  <span className="text-sm font-semibold text-neutral-700">Date de début</span>
                  <input type="date" value={dateDebut} min={aujourdhui} aria-invalid={!!erreurDate} aria-describedby={erreurDate ? 'erreur-date-debut' : undefined} onChange={(e) => changerDateDebut(e.target.value)} className={clsx('mt-1 w-full h-12 px-4 rounded-2xl bg-neutral-100 text-[16px]', erreurDate && 'ring-2 ring-red-500')} />
                </label>
              </>
            )}
            {erreurDate && <ErreurDate texte={erreurDate} onAujourdhui={commencerAujourdhui} />}
            <section className="bg-white rounded-3xl shadow-sm px-4 py-3">
              <LimitePaiement unite={rythme.unite} jour={jour} onJour={setJour} heure={heure} onHeure={setHeure} />
            </section>
            {/* FR36 (B56) : règle convenue avec les membres, figée au démarrage */}
            {isEvent && (
              <section className="bg-white rounded-3xl shadow-sm px-4 py-3">
                <div className="flex items-center gap-3">
                <p id="question-retrait" className="flex-1 text-[15px] font-semibold text-neutral-800">Retirer avant la fin ?</p>
                <div role="radiogroup" aria-label="Les membres peuvent-ils retirer leur argent avant la fin ?" className="w-40 grid grid-cols-2 gap-1.5">
                  {([['LIBRE', 'Oui'], ['INTERDIT', 'Non']] as const).map(([v, l]) => (
                    <button key={v} type="button" role="radio" aria-checked={regleRetrait === v} onClick={() => setRegleRetrait(v)}
                      className={clsx('h-12 rounded-full text-[15px] font-bold', regleRetrait === v ? 'bg-primary-700 text-white' : 'bg-neutral-100 text-neutral-800')}>
                      {l}
                    </button>
                  ))}
                </div>
                </div>
                <p className="mt-1.5 text-sm text-neutral-500">
                  {regleRetrait === 'LIBRE' ? 'Chacun peut retirer une partie ou tout avant la fin.' : 'Chacun récupère tout à la répartition finale.'} Fixée au démarrage.
                </p>
              </section>
            )}
          </>
        )}

        {/* Rotative : le jackpot et les réglages des tours sur le même écran */}
        {etape === 'jackpot' && (
          <>
            {titre('Le jackpot')}
            <section className="bg-yellow-50 rounded-3xl shadow-sm px-4 py-3">
              <p className="text-center text-xs font-semibold tracking-[0.14em] uppercase text-yellow-800">Jackpot{gagnants > 1 ? ' par gagnant' : ''}</p>
              <p className="text-center text-[32px] leading-tight font-extrabold tabular-nums text-neutral-900" aria-live="polite">{formatF(jackpot)}</p>
              <p className="text-center text-sm text-neutral-600">
                {parTour > 1 ? `remis toutes les ${parTour} cotisations · un tour dure ${dureeDuTour}` : `remis ${rythmeTexte}`}
              </p>
              <div className="mt-2 bg-white rounded-2xl px-2 py-1">
                <Stepper value={parTour} min={1} max={60} onChange={setParTour} label={parTour > 1 ? 'cotisations par tour' : 'cotisation par tour'} small />
              </div>
            </section>
            <CalendrierApercu simulation={simulation.data} isEvent={false} chargement={simulable && simulation.isLoading} />
            <div>
              <p className="px-1 mb-2 text-sm font-semibold text-neutral-700">Réglages des tours</p>
              <CartesChoix
                label="Réglages des tours"
                value={personnaliser ? 'perso' : 'reco'}
                onChange={(v) => choisirReglages(v === 'perso')}
                options={[
                  { value: 'reco', titre: 'Recommandés', detail: 'Ordre fixe, 1 gagnant, tours à leur date' },
                  { value: 'perso', titre: 'Personnaliser', detail: 'Gagnants, ouverture et remise' },
                ]}
              />
            </div>
          </>
        )}

        {etape === 'gagnants' && (
          <>
            {titre('Qui reçoit le jackpot ?')}
            <section className="bg-white rounded-3xl shadow-sm px-4 py-2">
              <Stepper value={gagnants} min={1} max={Math.max(1, membres - 1)} onChange={setGagnants} label={gagnants > 1 ? 'gagnants par tour' : 'gagnant par tour'} small />
            </section>
            <CartesChoix
              label="Ordre des gagnants"
              colonnes={2}
              value={ordre}
              onChange={setOrdre}
              options={ordres.map((o) => ({ value: o, titre: ORDRE_LABEL[o] ?? o, detail: ORDRE_DETAIL[o] }))}
            />
          </>
        )}

        {etape === 'ouverture' && (
          <>
            {titre('Comment s’ouvrent les tours ?')}
            <CartesChoix
              label="Comment s’ouvrent les tours ?"
              value={`${modeCycle}|${ouverture}` as Ouverture}
              onChange={(v) => { const [m, o] = v.split('|'); setModeCycle(m as ModeCycle); setOuverture(o as OuvertureTours) }}
              options={OUVERTURES}
            />
            <div className="rounded-2xl bg-primary-50 px-4 py-3 flex gap-2.5" aria-live="polite">
              <Info size={18} className="text-primary-700 flex-shrink-0 mt-0.5" aria-hidden />
              <p className="text-sm text-neutral-800">{DETAIL_OUVERTURE[`${modeCycle}|${ouverture}` as Ouverture]}</p>
            </div>
          </>
        )}

        {etape === 'remise' && (
          <>
            {titre('Quand remettre le jackpot ?')}
            <CartesChoix
              label="Remise du jackpot"
              colonnes={2}
              value={declenchement}
              onChange={setDeclenchement}
              options={DECLENCHEMENTS.map((d) => ({ value: d.value, titre: d.label, detail: d.detail }))}
            />
            <button
              type="button"
              role="switch"
              aria-checked={remiseAuto}
              aria-label={LIBELLE_REMISE_AUTOMATIQUE}
              onClick={() => setRemiseAuto((v) => !v)}
              className="w-full min-h-[64px] bg-white rounded-3xl shadow-sm p-4 flex items-center gap-3 text-left"
            >
              <span className="flex-1">
                <span className="block text-[16px] font-bold text-neutral-900">Remise automatique</span>
                <span className="block text-sm text-neutral-600">L’app remet le jackpot à l’échéance, avec l’option de remise par défaut.</span>
              </span>
              <span aria-hidden className={clsx('relative h-8 w-14 flex-shrink-0 rounded-full transition', remiseAuto ? 'bg-primary-700' : 'bg-neutral-300')}>
                <span className={clsx('absolute top-1 h-6 w-6 rounded-full bg-white shadow transition-all', remiseAuto ? 'left-7' : 'left-1')} />
              </span>
            </button>
          </>
        )}

        {/* Commission : grandes cartes ; dès qu'un type est choisi, tuiles compactes + valeur au pavé sur le même écran */}
        {etape === 'commission' && (
          <>
            {titre('Votre commission')}
            <CartesChoix
              label="Commission du gestionnaire"
              colonnes={2}
              compact={!!commissionType}
              value={commissionType ?? 'AUCUNE'}
              onChange={(v) => { setError(null); setCommissionType(v === 'AUCUNE' ? null : v); if (v === 'AUCUNE') setCommissionValeur('') }}
              options={CARTES_COMMISSION}
            />
            {!commissionType ? (
              <p className="px-1 text-sm text-neutral-500">Vous ne prenez aucune commission. Vous pourrez en ajouter une dans les Réglages.</p>
            ) : typeCommission && (
              <section className="bg-white rounded-3xl shadow-sm px-4 py-3">
                <label className="flex items-center justify-center gap-2">
                  <input
                    value={commissionValeur}
                    onChange={(e) => setCommissionValeur(e.target.value.replace(/[^\d,.]/g, ''))}
                    inputMode="none"
                    placeholder="0"
                    aria-label="Valeur de la commission"
                    className="w-40 bg-transparent text-right text-[36px] leading-none font-extrabold tabular-nums text-neutral-900 outline-none placeholder:text-neutral-300"
                  />
                  <span className="text-[28px] font-extrabold text-neutral-400">{typeCommission.unite}</span>
                </label>
                <p className="mt-1 min-h-[40px] text-center text-sm font-medium text-primary-800" aria-live="polite">
                  {commissionLigne ?? CARTES_COMMISSION.find((c) => c.value === commissionType)?.detail}
                </p>
                <div className="mt-1"><PaveSaisie value={commissionValeur} onChange={setCommissionValeur} decimal={typeCommission.unite === '%'} /></div>
              </section>
            )}
          </>
        )}

        {/* FR39 (B57) : moyens acceptés pour les cotisations, numéros du gestionnaire sous Wave et Orange Money */}
        {etape === 'paiement' && (
          <>
            {titre('Comment les membres paient ?')}
            <CartesMoyens
              label="Moyens acceptés pour les cotisations"
              value={moyensPaiement}
              onChange={(v) => { setError(null); setMoyensPaiement(v) }}
              compact
              details={{
                CASH: 'Remise en main propre',
                WAVE: 'Les frais d’envoi sont à la charge du membre',
                ORANGE_MONEY: fraisCotisation.data?.montantAEnvoyer.ORANGE_MONEY != null
                  ? `Le membre envoie ${formatF(fraisCotisation.data.montantAEnvoyer.ORANGE_MONEY)} pour une cotisation de ${formatF(fraisCotisation.data.montant)}`
                  : 'Le membre ajoute vos frais de retrait',
              }}
              complements={{
                WAVE: <BoutonNumero moyen="WAVE" numero={numeroWave || telephoneCompte} onClick={() => setNumeroEdite('WAVE')} />,
                ORANGE_MONEY: <BoutonNumero moyen="ORANGE_MONEY" numero={numeroOrangeMoney || telephoneCompte} onClick={() => setNumeroEdite('ORANGE_MONEY')} />,
              }}
            />
          </>
        )}

        {etape === 'reception' && (
          <>
            {titre('Comment reçoivent-ils l’argent ?', isEvent ? 'Pour les retraits et la répartition finale.' : 'Pour le jackpot. Chaque membre choisira son moyen.')}
            <CartesMoyens
              label="Moyens proposés pour recevoir l’argent"
              value={moyensRemise}
              onChange={(v) => { setError(null); setMoyensRemise(v) }}
              details={(() => {
                const r = fraisRemise.data?.remise
                const cash = remiseDe(r, 'CASH'), wave = remiseDe(r, 'WAVE'), om = remiseDe(r, 'ORANGE_MONEY')
                return {
                  CASH: cash ? `${formatF(cash.montantVerse)} remis en main propre` : 'Remis en main propre',
                  WAVE: wave ? `${formatF(wave.frais)} retenus : ${formatF(wave.montantVerse)} versés sur ${formatF(wave.montantBrut)}` : 'Frais Wave retenus sur la somme',
                  ORANGE_MONEY: om ? `${formatF(om.montantVerse)} versés ; retrait de ${formatF(om.fraisRetraitMembre)} à la charge du membre` : 'Retrait en espèces à la charge du membre',
                }
              })()}
            />
          </>
        )}

        {/* FR07 (B29) : qui voit la caisse de la tontine */}
        {etape === 'caisse' && (
          <>
            {titre('Qui voit la caisse ?', 'Le solde et les mouvements : cotisations, remises, retraits.')}
            <CartesChoix
              label="Qui voit la caisse ?"
              value={visibiliteCaisse}
              onChange={setVisibiliteCaisse}
              options={[
                { value: 'MEMBRES', titre: LIBELLE_VISIBILITE.MEMBRES.titre, detail: LIBELLE_VISIBILITE.MEMBRES.detail, icone: <Users size={22} />, fond: 'bg-emerald-50', tonIcone: 'bg-emerald-100 text-emerald-800' },
                { value: 'GESTIONNAIRE', titre: LIBELLE_VISIBILITE.GESTIONNAIRE.titre, detail: LIBELLE_VISIBILITE.GESTIONNAIRE.detail, icone: <Lock size={22} />, fond: 'bg-white', tonIcone: 'bg-neutral-100 text-neutral-700' },
              ]}
            />
          </>
        )}

        {/* Récapitulatif et nom sur le même écran : toutes les règles de la tontine, en tuiles */}
        {etape === 'recap' && (
          <>
            <h2 className="text-center text-[22px] font-bold text-neutral-900">Récapitulatif</h2>
            <section className="bg-white rounded-3xl shadow-sm p-3" aria-label="Règles de la tontine">
              <dl className="grid grid-cols-2 gap-2">
                {tuilesRecap.map((t) => (
                  <div key={t.label} className="rounded-2xl bg-neutral-50 px-3 py-1.5 min-w-0">
                    <dt className="flex items-center gap-1.5 text-xs font-medium text-neutral-500">
                      <span className={clsx('flex-shrink-0 [&>svg]:w-3.5 [&>svg]:h-3.5', t.ton)} aria-hidden>{t.icone}</span>{t.label}
                    </dt>
                    <dd className="mt-0.5 text-[15px] font-bold text-neutral-900 leading-tight truncate">{t.valeur}</dd>
                    {t.detail && <dd className="text-xs text-neutral-500 truncate">{t.detail}</dd>}
                  </div>
                ))}
              </dl>
              <p className="mt-2 px-1 text-sm text-neutral-700">{phraseTotal}</p>
              <p className="mt-1 px-1 text-sm text-neutral-700">Caisse visible par {visibiliteCaisse === 'MEMBRES' ? 'tous les membres' : 'vous seul'}.</p>
            </section>
            {/* FR39 : une tuile par moyen choisi ; deux colonnes, moyens l'un sous l'autre */}
            <section className="bg-white rounded-3xl shadow-sm px-3 py-2.5" aria-label="Moyens de paiement">
              <ColonnesMoyens cotiser={moyensPaiement} recevoir={moyensRemise} />
            </section>
            <section className="bg-white rounded-3xl shadow-sm px-4 py-3">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="nom-tontine" className="text-sm font-semibold text-neutral-700">Nom de la tontine</label>
                {!(descriptionOuverte || description) && (
                  <button type="button" onClick={() => setDescriptionOuverte(true)} className="h-10 px-2 text-sm font-semibold text-primary-800">
                    + Description
                  </button>
                )}
              </div>
              <input id="nom-tontine" value={nom} onChange={(e) => setNom(e.target.value.slice(0, 150))} autoComplete="off"
                className="mt-1 w-full h-12 px-4 rounded-2xl bg-neutral-100 text-[16px] outline-none focus:ring-2 focus:ring-primary-600" />
              {(descriptionOuverte || description) && (
                <label className="block mt-2">
                  <span className="text-sm font-semibold text-neutral-700">Description (facultatif)</span>
                  <textarea value={description} onChange={(e) => setDescription(e.target.value.slice(0, 300))} rows={2} autoFocus={descriptionOuverte && !description}
                    className="mt-1 w-full px-4 py-3 rounded-2xl bg-neutral-100 text-[16px] resize-none outline-none focus:ring-2 focus:ring-primary-600" />
                </label>
              )}
            </section>
          </>
        )}

        {error && <p role="alert" className="px-1 text-sm font-medium text-red-700 xl:hidden">{error}</p>}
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
                    onClick={() => { if (faite) allerA(e) }}
                    disabled={!faite}
                    aria-current={courante ? 'step' : undefined}
                    className={clsx(
                      'w-full flex items-center gap-3 px-3 h-10 rounded-2xl text-left text-sm',
                      courante ? 'bg-primary-50 text-primary-800 font-semibold' : faite ? 'text-neutral-700 hover:bg-neutral-50' : 'text-neutral-400 cursor-default',
                    )}
                  >
                    <span className={clsx(
                      'w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold flex-shrink-0',
                      faite || courante ? 'bg-primary-700 text-white' : 'bg-neutral-100 text-neutral-500',
                    )}>
                      {faite ? <CheckCircle2 size={14} /> : i + 1}
                    </span>
                    {TITRE_COURT[e]}
                  </button>
                </li>
              )
            })}
          </ol>
        </nav>

        <section className="bg-white rounded-3xl shadow-sm p-5">
          <h3 className="text-xs font-semibold tracking-[0.14em] uppercase text-neutral-500">Votre tontine</h3>
          {objectifChoisi ? (
            <>
              <div className="mt-3 flex items-center gap-3">
                <span className={clsx('w-11 h-11 rounded-full flex items-center justify-center flex-shrink-0 [&>svg]:w-5 [&>svg]:h-5', objectifChoisi.tone)}>{objectifChoisi.icon}</span>
                <span className="min-w-0">
                  <span className="block font-bold text-neutral-900 truncate">{nom.trim() || objectifChoisi.nom}</span>
                  <span className="block text-sm text-neutral-500">{isEvent ? 'Pour un événement' : 'Chacun son tour'}</span>
                </span>
              </div>
              {indexEtape <= index('montant') - 1 ? (
                <p className="mt-3 text-sm text-neutral-600">{objectifChoisi.description}</p>
              ) : (
                <>
                  <p className="mt-4 text-[15px] leading-relaxed text-neutral-800">{phrase}</p>
                  <dl className="mt-4 space-y-2 text-sm">
                    <LigneRecap label="Début" value={formatDateCourte(dateDebut)} />
                    {limiteTexte && <LigneRecap label="À payer" value={limiteTexte} />}
                    {simulation.data?.premiereEcheance && <LigneRecap label="1ʳᵉ cotisation" value={`avant ${formatEcheance(simulation.data.premiereEcheance)}`} />}
                    {!isEvent && indexEtape >= index('quand') && <LigneRecap label="Jackpot" value={`${formatF(jackpot)}${parTour > 1 ? ` · ${parTour} cotisations` : ''}`} />}
                    {!isEvent && indexEtape >= index('quand') && !!simulation.data?.nombreTours && <LigneRecap label="Durée" value={`${simulation.data.nombreTours} tours`} />}
                    {isEvent && <LigneRecap label="Événement" value={dateEvenement ? formatDateCourte(dateEvenement) : '—'} />}
                    {!isEvent && indexEtape >= index('jackpot') && <LigneRecap label="Ordre" value={ORDRE_LABEL[ordre] ?? ordre} />}
                    {!isEvent && indexEtape >= index('jackpot') && <LigneRecap label="Tours" value={modeCycle === ModeCycle.MANUEL ? 'Démarrés par vous' : 'Automatiques'} />}
                    {indexEtape >= index('commission') && (
                      <LigneRecap
                        label="Commission"
                        value={commissionType && commissionNombre > 0 ? (commissionType === 'POURCENTAGE_JACKPOT' ? `${commissionNombre} %` : formatF(commissionNombre)) : 'Aucune'}
                      />
                    )}
                    {indexEtape >= index('paiement') && <LigneRecap label="Paiement" value={listeMoyens(moyensPaiement) || '—'} />}
                    {indexEtape >= index('reception') && <LigneRecap label="Réception" value={listeMoyens(moyensRemise) || '—'} />}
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
          {descriptionObjectif && (
            <p className="mb-3 px-1 text-sm text-neutral-600" aria-live="polite">
              <span className="font-semibold text-neutral-900">{objectifChoisi.label}</span> · {objectifChoisi.description}
            </p>
          )}
          {boutonPrincipal}
        </div>
      </div>

      {/* FR39 : numéro de réception du gestionnaire (téléphone du compte par défaut) */}
      {numeroEdite && (
        <NumeroModal
          titre={`Numéro ${paymentMethodLabel(numeroEdite)}`}
          valeur={formatPhoneLocal((numeroEdite === 'WAVE' ? numeroWave : numeroOrangeMoney) || telephoneCompte)}
          onClose={() => setNumeroEdite(null)}
          onValider={(n) => { if (numeroEdite === 'WAVE') setNumeroWave(n); else setNumeroOrangeMoney(n); setNumeroEdite(null) }}
        />
      )}

      {/* FR38 : brouillon retrouvé (l'app a pu être fermée en arrière-plan) */}
      <Modal isOpen={!!aReprendre} onClose={reprendre} title="Reprendre la création ?" size="sm">
        <p className="text-neutral-600">
          Vous aviez commencé à créer {aReprendre?.nom ? `« ${aReprendre.nom} »` : 'une tontine'}. Reprendre là où vous vous étiez arrêté ?
        </p>
        <div className="mt-5 grid grid-cols-2 gap-3">
          <button onClick={recommencer} className="h-12 rounded-full bg-neutral-100 font-semibold">Recommencer</button>
          <button onClick={reprendre} className="h-12 rounded-full bg-primary-700 text-white font-bold">Reprendre</button>
        </div>
      </Modal>
    </div>
  )
}

/** Date de début passée : le message et la correction en un geste */
function ErreurDate({ texte, onAujourdhui }: { texte: string; onAujourdhui: () => void }) {
  return (
    <div className="rounded-3xl bg-red-50 px-4 py-3">
      {/* FR41 : relié au champ Début (aria-describedby) */}
      <p id="erreur-date-debut" role="alert" className="text-sm font-medium text-red-800">{texte}</p>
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

/** FR39 : une tuile par moyen choisi (récapitulatif) */
