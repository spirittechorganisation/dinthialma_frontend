/**
 * Couche « moi » : données centrées sur l'utilisateur connecté (accueil Je cotise / Je gère,
 * À valider, fil d'activité, Mes jackpots), branchée sur les endpoints du backend
 * (B01, B04, B05, B06, B07, B09, B10 — voir docs/PLAN_INTEGRATION_BACKEND.md, lot 2).
 *
 * Le backend omet les champs `null` (non_null) : chaque réponse est normalisée ici
 * (champ absent → null) pour que les écrans n'aient jamais à distinguer les deux.
 */
import api from './api'
import { tontineService } from './tontineService'
import { cotisationService } from './cotisationService'
import { dashboardService } from './dashboardService'
import { toPage, type CustomResponse, type RawPage, type PageResponse, type CotisationStatut } from '@/types/common'
import type { Tontine, RythmeUnite } from '@/types/tontine'
import type { MoyenPaiement, MontantAEnvoyer } from '@/types/paiement'
import type { Cotisation } from '@/types/cotisation'
import type { TontineStats } from '@/types/dashboard'
import type {
  MaTontine, MonRole, CotisantSummary, CotisantTontineSummary, CotisationDue, EcheanceARegulariser, RetraitEnCours,
  GestionSummary, GestionTontineSummary, CotisationAValider,
  ActiviteItem, ActiviteType, ModeAccueil, MesJackpots, JackpotRecu, JackpotAVenir, ModeAttribution,
} from '@/types/me'

/** Taille de page utilisée pour lire une liste complète */
const PAGE = 100
/** Garde-fou : nombre maximum de pages lues pour une même liste */
const MAX_PAGES = 20

async function collectAll<T>(fetchPage: (page: number) => Promise<PageResponse<T>>, limite = Infinity): Promise<T[]> {
  const items: T[] = []
  for (let page = 0; page < MAX_PAGES && items.length < limite; page++) {
    const res = await fetchPage(page)
    items.push(...res.content)
    if (res.last || page + 1 >= res.totalPages) break
  }
  return items.slice(0, limite)
}

const num = (v: unknown): number => {
  const n = typeof v === 'string' ? parseFloat(v) : Number(v ?? 0)
  return Number.isFinite(n) ? n : 0
}
const numOuNull = (v: unknown): number | null => (v === undefined || v === null ? null : num(v))
const ouNull = <T>(v: T | undefined | null): T | null => (v === undefined ? null : v)

function avecRole(t: Tontine): MaTontine {
  return { ...t, monRole: (t.monRole ?? 'LECTURE') as MonRole }
}

// ─── Formes brutes des réponses /me (champs absents possibles) ───────────────
interface RawCotisantTontine {
  tontineId: string; nom: string; tontineType: Tontine['tontineType']; statut: CotisantTontineSummary['statut']
  frequence?: string; rythmeIntervalle?: number; rythmeUnite?: RythmeUnite; cotisationsParTour?: number
  echeancesARegulariser?: Partial<EcheanceARegulariser>[]
  monMembreId?: string; monStatutMembre?: CotisantTontineSummary['monStatutMembre']
  ordreJackpot?: number; aRecuJackpot?: boolean
  totalCotiseValide?: number; totalEnAttente?: number; toursPayes?: number; toursTotal?: number
  totalJackpotsRecus?: number; nombreJackpotsRecus?: number
  /** Épargne (B42) */
  totalRetire?: number | null; solde?: number | null; soldeLe?: string | null
  /** Demande de retrait en cours (B42 lot 2) */
  retraitEnCours?: RetraitEnCours | null
  /** Reprise du cahier (B41) */
  soldeReprise?: number | null; dateDebutReelle?: string | null
  cycleEnCours?: { cycleId: string; numeroCycle: number; dateDebut: string; dateFin: string }
  cotisationDue?: {
    montant?: number; montantLibre?: boolean; montantMinimum?: number; dateLimite: string
    statut: CotisationDue['statut']; cotisationId?: string; motifDernierRefus?: string
    echeanceId?: string; numeroEcheance?: number; nombreEcheances?: number; echeanceAt?: string; echeancesEnRetard?: number
  }
  gestionnaire?: { firstName?: string; lastName?: string; phone?: string }
  /** Moyens de paiement et de réception (B57, B58) */
  moyensPaiement?: MoyenPaiement[]; moyensRemise?: MoyenPaiement[]
  numeroWave?: string | null; numeroOrangeMoney?: string | null
  montantAEnvoyer?: MontantAEnvoyer | null; moyenRemisePrefere?: MoyenPaiement | null
}
interface RawSummary {
  totalCotiseValide?: number; totalEnAttente?: number; totalJackpotsRecus?: number
  nombreCotisationsDues?: number; montantDu?: number; tontines?: RawCotisantTontine[]
}
interface RawActivite {
  id: string; type: ActiviteType; date: string; montant?: number; sens: 'EPARGNE' | 'GAIN'
  statut?: CotisationStatut; tontineId: string; tontineNom?: string; cycleId?: string; numeroCycle?: number
  cotisationId?: string; membreId?: string; membreNom?: string; libelle?: string
}
interface RawJackpots {
  totalRecu?: number
  recus?: (Omit<JackpotRecu, 'dateRemise' | 'nature' | 'cycleId' | 'numeroCycle'> & {
    dateRemise?: string; nature?: JackpotRecu['nature']; cycleId?: string; numeroCycle?: number
  })[]
  aVenir?: { tontineId: string; tontineNom: string; monMembreId?: string; modeAttribution: ModeAttribution
    position?: number; numeroCycleEstime?: number; dateEstimee?: string; montantEstime?: number }[]
}

// ─── Service ─────────────────────────────────────────────────────────────────

export const meService = {
  /** B01 — mes tontines (créées + où je cotise) avec `monRole`. */
  async listMesTontines(): Promise<MaTontine[]> {
    const tontines = await collectAll((page) => tontineService.listTontines(page, PAGE))
    return tontines.map(avecRole)
  },

  /** B01 pour une seule tontine */
  async getMaTontine(tontineId: string): Promise<MaTontine> {
    return avecRole(await tontineService.getTontine(tontineId))
  },

  /** B04 — résumé « Je cotise » : `GET /v1/me/summary` (+ jackpots par tontine). */
  async getCotisantSummary(): Promise<CotisantSummary> {
    const { data } = await api.get<CustomResponse<RawSummary>>('/v1/me/summary')
    const raw = data.data ?? {}

    const tontines: CotisantTontineSummary[] = (raw.tontines ?? []).map((t) => ({
      tontineId: t.tontineId,
      nom: t.nom,
      tontineType: t.tontineType,
      statut: t.statut,
      frequence: ouNull(t.frequence),
      rythmeIntervalle: numOuNull(t.rythmeIntervalle),
      rythmeUnite: ouNull(t.rythmeUnite),
      cotisationsParTour: Math.max(1, num(t.cotisationsParTour) || 1),
      // Retards sur des tours déjà remis : toujours payables (B33), le plus ancien d'abord
      echeancesARegulariser: (t.echeancesARegulariser ?? [])
        .filter((e): e is EcheanceARegulariser => !!e.cycleId && !!e.echeanceId)
        .map((e) => ({ ...e, numeroCycle: num(e.numeroCycle), numeroEcheance: num(e.numeroEcheance), montant: num(e.montant) }))
        .sort((a, b) => +new Date(a.echeanceAt) - +new Date(b.echeanceAt)),
      monMembreId: ouNull(t.monMembreId),
      monStatutMembre: ouNull(t.monStatutMembre),
      ordreJackpot: numOuNull(t.ordreJackpot),
      aRecuJackpot: !!t.aRecuJackpot,
      totalCotiseValide: num(t.totalCotiseValide),
      totalEnAttente: num(t.totalEnAttente),
      // Épargne (B42, FR29) : absents en rotative
      totalRetire: numOuNull(t.totalRetire),
      solde: numOuNull(t.solde),
      soldeLe: ouNull(t.soldeLe),
      retraitEnCours: t.retraitEnCours?.retraitId ? { ...t.retraitEnCours, montant: num(t.retraitEnCours.montant) } : null,
      // Reprise du cahier (B41) : absents sans reprise
      soldeReprise: numOuNull(t.soldeReprise),
      dateDebutReelle: ouNull(t.dateDebutReelle),
      toursPayes: num(t.toursPayes),
      toursTotal: num(t.toursTotal),
      // Toujours 0 pour une tontine événementielle (pas de jackpot)
      totalJackpotsRecus: num(t.totalJackpotsRecus),
      nombreJackpotsRecus: num(t.nombreJackpotsRecus),
      cycleEnCours: t.cycleEnCours ?? null,
      cotisationDue: t.cotisationDue && t.cycleEnCours ? {
        cycleId: t.cycleEnCours.cycleId,
        numeroCycle: t.cycleEnCours.numeroCycle,
        montant: numOuNull(t.cotisationDue.montant),
        montantLibre: !!t.cotisationDue.montantLibre,
        montantMinimum: numOuNull(t.cotisationDue.montantMinimum),
        dateLimite: t.cotisationDue.dateLimite,
        echeanceId: ouNull(t.cotisationDue.echeanceId),
        numeroEcheance: numOuNull(t.cotisationDue.numeroEcheance),
        nombreEcheances: numOuNull(t.cotisationDue.nombreEcheances),
        echeanceAt: ouNull(t.cotisationDue.echeanceAt),
        echeancesEnRetard: num(t.cotisationDue.echeancesEnRetard),
        statut: t.cotisationDue.statut,
        cotisationId: ouNull(t.cotisationDue.cotisationId),
        motifDernierRefus: ouNull(t.cotisationDue.motifDernierRefus),
      } : null,
      // FR39 : moyens convenus (absents d'une ancienne réponse : espèces seules, voir lib/moyensPaiement)
      moyensPaiement: t.moyensPaiement ?? null,
      moyensRemise: t.moyensRemise ?? null,
      numeroWave: ouNull(t.numeroWave),
      numeroOrangeMoney: ouNull(t.numeroOrangeMoney),
      montantAEnvoyer: ouNull(t.montantAEnvoyer),
      moyenRemisePrefere: ouNull(t.moyenRemisePrefere),
      gestionnaire: {
        firstName: t.gestionnaire?.firstName ?? '',
        lastName: t.gestionnaire?.lastName ?? '',
        phone: t.gestionnaire?.phone ?? '',
      },
    }))

    // Un membre soldé (retrait total, FR29) n'a plus rien à payer, même si une échéance traîne encore
    const aPayer = tontines
      .filter((l) => l.cotisationDue?.statut === 'A_PAYER' && !l.soldeLe)
      .sort((a, b) => +new Date(a.cotisationDue!.dateLimite) - +new Date(b.cotisationDue!.dateLimite))

    return {
      totalCotiseValide: num(raw.totalCotiseValide),
      totalEnAttente: num(raw.totalEnAttente),
      totalJackpotsRecus: num(raw.totalJackpotsRecus),
      nombreCotisationsDues: num(raw.nombreCotisationsDues),
      montantDu: num(raw.montantDu),
      aPayer,
      tontines,
    }
  },

  /** B05 — résumé « Je gère » : `GET /v1/admin/my-dashboard` (toutes les pages). */
  async getGestionSummary(): Promise<GestionSummary> {
    const premiere = await dashboardService.getMyDashboard(0, PAGE)
    const stats: TontineStats[] = [...premiere.tontines.content]
    for (let page = 1; page < Math.min(premiere.tontines.totalPages, MAX_PAGES); page++) {
      stats.push(...(await dashboardService.getMyDashboard(page, PAGE)).tontines.content)
    }
    const tontines: GestionTontineSummary[] = stats.map((s) => {
      const c = s.cycleEnCours
      return {
        tontineId: s.tontineId ?? s.id,
        nom: s.nom,
        tontineType: s.tontineType as GestionTontineSummary['tontineType'],
        montant: numOuNull(s.montant),
        montantLibre: !!s.montantLibre,
        cotisationsEnAttente: num(s.cotisationsEnAttente),
        cotisationsEnRetard: num(s.cotisationsEnRetard),
        demandesEnAttente: num(s.demandesEnAttente),
        prioritesEnAttente: num((s as { prioritesEnAttente?: unknown }).prioritesEnAttente),
        retraitsEnAttente: num(s.retraitsEnAttente),
        montantTotalValide: num(s.montantTotalValide),
        gagnantsADesigner: !!s.gagnantsADesigner,
        toursARemettre: (s.toursARemettre ?? [])
          .filter((x) => !!x?.cycleId)
          .map((x) => ({ cycleId: x.cycleId, numeroCycle: num(x.numeroCycle), dateFin: x.dateFin ?? '' })),
        cycleEnCours: c ? {
          cycleId: c.cycleId,
          numeroCycle: c.numeroCycle,
          dateFin: c.dateFin,
          nombreEcheances: Math.max(1, num(c.nombreEcheances) || 1),
          numeroEcheanceCourante: numOuNull(c.numeroEcheanceCourante),
          tousPayes: !!c.tousPayes,
          montantCollecte: num(c.montantCollecte),
          montantEnAttente: num(c.montantEnAttente),
          montantAttendu: numOuNull(c.montantAttendu),
          membresAyantPaye: num(c.membresAyantPaye),
          membresEnAttente: num(c.membresEnAttente),
          membresActifs: num(c.membresActifs),
        } : null,
      }
    })
    return {
      nombreTontinesGerees: num(premiere.nombreTontinesGerees),
      totalCollecteToursEnCours: num(premiere.totalCollecteToursEnCours),
      totalAttenduToursEnCours: premiere.totalAttenduToursEnCours,
      totalCotisationsEnAttente: num(premiere.totalCotisationsEnAttente),
      totalCotisationsEnRetard: num(premiere.totalCotisationsEnRetard),
      totalDemandesEnAttente: num(premiere.totalDemandesEnAttente),
      tontines,
    }
  },

  /** B06 — paiements à valider de mes tontines gérées, plus anciens d'abord. */
  async listCotisationsAValider(tontineId?: string): Promise<CotisationAValider[]> {
    const items = await collectAll(async (page) => {
      const { data } = await api.get<CustomResponse<RawPage<CotisationAValider>>>('/v1/me/gestion/cotisations', {
        params: { statut: ['EN_ATTENTE'], page, size: PAGE, sort: 'createdAt,asc', ...(tontineId ? { tontineId } : {}) },
      })
      return toPage(data.data)
    })
    return items.map((c) => ({ ...c, tontineNom: c.tontineNom ?? '' }))
  },

  /** B07 — paiements d'une tontine filtrés par statut (et recherche) côté serveur. */
  async listCotisationsParStatut(
    tontineId: string,
    statuts: CotisationStatut[],
    opts: { cycleId?: string; membreId?: string; q?: string } = {},
  ): Promise<Cotisation[]> {
    return collectAll((page) =>
      cotisationService.listCotisations(tontineId, opts.cycleId, page, PAGE, opts.membreId, { statut: statuts, q: opts.q }),
    )
  },

  /** B09 — fil d'activité (tri imposé : plus récent d'abord). */
  async listActivite(
    mode: ModeAccueil,
    /** `type` répétable (OU logique, filtré côté serveur) */
    opts: { tontineId?: string; statut?: CotisationStatut; type?: ActiviteType | ActiviteType[]; limit?: number } = {},
  ): Promise<ActiviteItem[]> {
    const limite = opts.limit ?? 50
    const items = await collectAll(async (page) => {
      const { data } = await api.get<CustomResponse<RawPage<RawActivite>>>('/v1/me/activite', {
        params: {
          mode, page, size: Math.min(PAGE, limite),
          ...(opts.tontineId ? { tontineId: opts.tontineId } : {}),
          ...(opts.statut ? { statut: opts.statut } : {}),
          ...(opts.type ? { type: opts.type } : {}),
        },
      })
      return toPage(data.data)
    }, limite)
    return items.map((a) => ({
      id: a.id,
      type: a.type,
      date: a.date,
      montant: num(a.montant),
      sens: a.sens,
      statut: ouNull(a.statut),
      tontineId: a.tontineId,
      tontineNom: a.tontineNom ?? '',
      cycleId: ouNull(a.cycleId),
      numeroCycle: numOuNull(a.numeroCycle),
      cotisationId: ouNull(a.cotisationId),
      membreId: ouNull(a.membreId),
      membreNom: ouNull(a.membreNom),
      libelle: ouNull(a.libelle),
    }))
  },

  /** B10 — mes jackpots reçus et à venir (tontines rotatives uniquement). */
  async getMesJackpots(): Promise<MesJackpots> {
    const { data } = await api.get<CustomResponse<RawJackpots>>('/v1/me/jackpots')
    const raw = data.data ?? {}
    return {
      totalRecu: num(raw.totalRecu),
      // Déjà triés par date de remise, la plus récente d'abord
      recus: (raw.recus ?? []).map((r) => ({
        ...r,
        nature: r.nature ?? 'JACKPOT',
        cycleId: ouNull(r.cycleId),
        numeroCycle: numOuNull(r.numeroCycle),
        montantRecu: num(r.montantRecu),
        dateRemise: ouNull(r.dateRemise),
      })),
      aVenir: (raw.aVenir ?? []).map((v): JackpotAVenir => ({
        tontineId: v.tontineId,
        tontineNom: v.tontineNom,
        monMembreId: ouNull(v.monMembreId),
        modeAttribution: v.modeAttribution,
        position: numOuNull(v.position),
        numeroCycleEstime: numOuNull(v.numeroCycleEstime),
        dateEstimee: ouNull(v.dateEstimee),
        montantEstime: numOuNull(v.montantEstime),
      })),
    }
  },
}
