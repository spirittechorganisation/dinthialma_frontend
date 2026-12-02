/**
 * FR38 — Limite de paiement de chaque cotisation, sans liste qui déborde :
 * - jour limite : un champ qui ouvre une grille colorée (calendrier 1 à 31 + « Dernier jour du mois », ou les 7 jours) ;
 *   pas de jour limite pour un rythme en jours ;
 * - heure limite : grandes tuiles colorées, un clic (12h, 18h, 20h, Minuit) ; « Autre » ouvre une grille d'heures et de minutes.
 * Mêmes valeurs que l'écran d'avant (`jourEcheance` : LUNDI…DIMANCHE, « 1 »…« 31 », « DERNIER » ; '' = aucun ; heure HH:mm).
 */
import { useState, type ReactNode } from 'react'
import { clsx } from 'clsx'
import { CalendarDays, ChevronRight, Check, Clock, Moon, MoonStar, Sun, Sunset } from 'lucide-react'
import { Modal } from '@/components/ui/Modal'
import { JOURS_SEMAINE, HEURE_ECHEANCE_DEFAUT, heureLisible } from '@/lib/tontineLabels'
import type { RythmeUnite } from '@/types/tontine'

/** Heures proposées en un clic : icône et couleur douce selon le moment de la journée */
const HEURES: { valeur: string; libelle: string; icone: ReactNode; fond: string; ton: string }[] = [
  { valeur: '12:00', libelle: '12h', icone: <Sun size={18} />, fond: 'bg-amber-50', ton: 'text-amber-700' },
  { valeur: '18:00', libelle: '18h', icone: <Sunset size={18} />, fond: 'bg-orange-50', ton: 'text-orange-700' },
  { valeur: '20:00', libelle: '20h', icone: <Moon size={18} />, fond: 'bg-violet-50', ton: 'text-violet-700' },
  { valeur: HEURE_ECHEANCE_DEFAUT, libelle: 'Minuit', icone: <MoonStar size={18} />, fond: 'bg-indigo-50', ton: 'text-indigo-700' },
]

/** Couleur d'une semaine du mois dans la grille des jours (1-7, 8-14, 15-21, 22-28, 29-31) */
const TONS_SEMAINES = [
  'bg-sky-50 text-sky-900', 'bg-emerald-50 text-emerald-900', 'bg-amber-50 text-amber-900', 'bg-rose-50 text-rose-900', 'bg-violet-50 text-violet-900',
]
/** Couleur d'une heure dans la grille « Autre » : matin, après-midi, soir, nuit */
const tonHeure = (h: number) => (h >= 6 && h < 12 ? 'bg-amber-50 text-amber-900' : h >= 12 && h < 18 ? 'bg-sky-50 text-sky-900' : h >= 18 && h < 22 ? 'bg-violet-50 text-violet-900' : 'bg-indigo-50 text-indigo-900')

function libelleJour(unite: RythmeUnite, jour: string): string {
  if (!jour) return 'Pas de jour fixe'
  if (unite === 'SEMAINE') return `Le ${JOURS_SEMAINE.find((j) => j.code === jour)?.label ?? jour}`
  return jour === 'DERNIER' ? 'Le dernier jour du mois' : `Le ${jour} du mois`
}

export function LimitePaiement({ unite, jour, onJour, heure, onHeure }: {
  unite: RythmeUnite
  jour: string
  onJour: (jour: string) => void
  heure: string
  onHeure: (heure: string) => void
}) {
  const [grilleJours, setGrilleJours] = useState(false)
  const [grilleHeures, setGrilleHeures] = useState(false)
  const [h, m] = heure.split(':')
  const [heureChoisie, setHeureChoisie] = useState(Number(h) || 0)
  const [minutesChoisies, setMinutesChoisies] = useState(m ?? '00')
  const heureConnue = HEURES.some((x) => x.valeur === heure)

  const choisirJour = (j: string) => { onJour(j); setGrilleJours(false) }
  const ouvrirHeures = () => { setHeureChoisie(Number(h) || 0); setMinutesChoisies(['00', '15', '30', '45'].includes(m) ? m : '00'); setGrilleHeures(true) }
  const validerHeure = () => { onHeure(`${String(heureChoisie).padStart(2, '0')}:${minutesChoisies}`); setGrilleHeures(false) }

  const cellule = (actif: boolean, ton: string) =>
    clsx('h-11 rounded-xl text-[15px] font-bold transition', actif ? 'bg-primary-700 text-white ring-2 ring-primary-700 ring-offset-2' : ton)
  const tuile = 'relative h-[clamp(48px,calc(8dvh_-_4px),64px)] rounded-2xl flex items-center justify-center gap-1.5 text-[16px] font-bold shadow-sm transition'

  return (
    <div className="space-y-3">
      {unite !== 'JOUR' && (
        <button type="button" onClick={() => setGrilleJours(true)} aria-label={`Jour limite de paiement : ${libelleJour(unite, jour)}`}
          className="w-full min-h-[48px] flex items-center gap-3 text-left">
          <span className="w-10 h-10 rounded-full bg-sky-100 text-sky-800 flex items-center justify-center flex-shrink-0"><CalendarDays size={20} /></span>
          <span className="flex-1 min-w-0">
            <span className="block text-sm text-neutral-500">Jour limite</span>
            <span className="block font-semibold text-neutral-900">{libelleJour(unite, jour)}</span>
          </span>
          <ChevronRight size={20} className="text-neutral-400" />
        </button>
      )}

      <div>
        <p className="text-sm font-semibold text-neutral-700">Heure limite</p>
        <div role="radiogroup" aria-label="Heure limite de paiement" className="mt-1.5 grid grid-cols-3 gap-2">
          {HEURES.map((x) => {
            const choisi = heure === x.valeur
            return (
              <button key={x.valeur} type="button" role="radio" aria-checked={choisi} aria-label={x.libelle} onClick={() => onHeure(x.valeur)}
                className={clsx(tuile, x.fond, choisi ? 'border-[3px] border-primary-700 text-neutral-900' : 'border-[3px] border-transparent text-neutral-800')}>
                <span className={x.ton} aria-hidden>{x.icone}</span>{x.libelle}
                {choisi && <Coche />}
              </button>
            )
          })}
          <button type="button" role="radio" aria-checked={!heureConnue} aria-label="Autre heure" onClick={ouvrirHeures}
            className={clsx(tuile, 'col-span-2 bg-neutral-50', !heureConnue ? 'border-[3px] border-primary-700 text-neutral-900' : 'border-[3px] border-transparent text-neutral-800')}>
            <Clock size={18} className="text-neutral-600" aria-hidden />{heureConnue ? 'Autre heure' : `Avant ${heureLisible(heure)}`}
            {!heureConnue && <Coche />}
          </button>
        </div>
      </div>

      <Modal isOpen={grilleJours} onClose={() => setGrilleJours(false)} title="Jour limite de paiement" size="sm">
        {unite === 'SEMAINE' ? (
          <div role="radiogroup" aria-label="Jour limite de paiement" className="grid grid-cols-4 gap-2">
            {JOURS_SEMAINE.map((j, i) => (
              <button key={j.code} type="button" role="radio" aria-checked={jour === j.code} aria-label={j.label} onClick={() => choisirJour(j.code)}
                className={cellule(jour === j.code, i >= 5 ? 'bg-amber-50 text-amber-900' : 'bg-sky-50 text-sky-900')}>
                {j.label.slice(0, 3)}.
              </button>
            ))}
          </div>
        ) : (
          <div role="radiogroup" aria-label="Jour limite de paiement">
            <div className="grid grid-cols-7 gap-1.5">
              {Array.from({ length: 31 }, (_, i) => String(i + 1)).map((d, i) => (
                <button key={d} type="button" role="radio" aria-checked={jour === d} aria-label={`Le ${d} du mois`} onClick={() => choisirJour(d)}
                  className={cellule(jour === d, TONS_SEMAINES[Math.floor(i / 7)])}>
                  {d}
                </button>
              ))}
            </div>
            <button type="button" role="radio" aria-checked={jour === 'DERNIER'} onClick={() => choisirJour('DERNIER')}
              className={clsx(cellule(jour === 'DERNIER', 'bg-violet-100 text-violet-900'), 'mt-2 w-full')}>
              Le dernier jour du mois
            </button>
            {Number(jour) >= 29 && <p className="mt-2 text-sm text-neutral-500">Les mois plus courts : le dernier jour du mois.</p>}
          </div>
        )}
        <button type="button" onClick={() => choisirJour('')} className="mt-3 w-full h-12 rounded-full bg-white border border-neutral-200 font-semibold text-neutral-700">
          Pas de jour fixe
        </button>
      </Modal>

      <Modal isOpen={grilleHeures} onClose={() => setGrilleHeures(false)} title="Autre heure limite" size="sm">
        <p className="text-center text-[24px] font-extrabold text-neutral-900" aria-live="polite">
          Avant {heureLisible(`${String(heureChoisie).padStart(2, '0')}:${minutesChoisies}`)}
        </p>
        <div role="radiogroup" aria-label="Heure" className="mt-3 grid grid-cols-6 gap-1.5">
          {Array.from({ length: 24 }, (_, i) => i).map((x) => (
            <button key={x} type="button" role="radio" aria-checked={heureChoisie === x} aria-label={`${x}h`} onClick={() => setHeureChoisie(x)}
              className={cellule(heureChoisie === x, tonHeure(x))}>
              {x}h
            </button>
          ))}
        </div>
        <div role="radiogroup" aria-label="Minutes" className="mt-3 grid grid-cols-4 gap-2">
          {['00', '15', '30', '45'].map((x) => (
            <button key={x} type="button" role="radio" aria-checked={minutesChoisies === x} aria-label={`${x} minutes`} onClick={() => setMinutesChoisies(x)}
              className={cellule(minutesChoisies === x, 'bg-neutral-100 text-neutral-800')}>
              :{x}
            </button>
          ))}
        </div>
        <button type="button" onClick={validerHeure} className="mt-5 w-full h-12 rounded-full bg-primary-700 text-white font-bold">
          Valider
        </button>
      </Modal>
    </div>
  )
}

function Coche() {
  return (
    <span className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-primary-700 text-white flex items-center justify-center" aria-hidden>
      <Check size={12} strokeWidth={3} />
    </span>
  )
}
