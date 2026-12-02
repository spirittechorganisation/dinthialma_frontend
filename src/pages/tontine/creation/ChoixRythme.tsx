/**
 * FR38 — Rythme des cotisations : le rythme choisi écrit en gros, quatre gros boutons (Jour, Semaine, Mois, Autre).
 * « Autre » ouvre « Tous les [N] jours / semaines / mois » (rythme libre B26 : 1 à 90 jours, 1 à 26 semaines, 1 à 12 mois),
 * pour un rythme comme « tous les 9 jours ».
 */
import { useState } from 'react'
import { clsx } from 'clsx'
import { Modal } from '@/components/ui/Modal'
import { Stepper } from '@/components/ui/Stepper'
import { rythmeLibre, type Rythme } from '@/lib/tontineLabels'
import type { RythmeUnite } from '@/types/tontine'

const MAX: Record<RythmeUnite, number> = { JOUR: 90, SEMAINE: 26, MOIS: 12 }
const UNITES: { value: RythmeUnite; label: string }[] = [
  { value: 'JOUR', label: 'jours' }, { value: 'SEMAINE', label: 'semaines' }, { value: 'MOIS', label: 'mois' },
]
const RAPIDES: { cle: string; titre: string; unite: RythmeUnite }[] = [
  { cle: 'JOUR', titre: 'Jour', unite: 'JOUR' },
  { cle: 'SEMAINE', titre: 'Semaine', unite: 'SEMAINE' },
  { cle: 'MOIS', titre: 'Mois', unite: 'MOIS' },
]

export function ChoixRythme({ value, onChange }: { value: Rythme; onChange: (r: Rythme) => void }) {
  const [autreOuvert, setAutreOuvert] = useState(false)
  const [n, setN] = useState(value.intervalle)
  const [unite, setUnite] = useState<RythmeUnite>(value.unite)
  const rapide = value.intervalle === 1 ? value.unite : null

  const ouvrirAutre = () => { setN(value.intervalle === 1 ? 2 : value.intervalle); setUnite(value.unite); setAutreOuvert(true) }
  const changerUnite = (u: RythmeUnite) => { setUnite(u); setN((x) => Math.min(x, MAX[u])) }
  const apercu = rythmeLibre(n, unite)

  const bouton = 'h-12 rounded-full text-[15px] font-semibold transition'
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2">
        <p className="text-sm font-semibold text-neutral-700">Rythme des cotisations</p>
        <p className="text-[18px] font-extrabold text-neutral-900" aria-live="polite">{value.label}</p>
      </div>
      <div role="radiogroup" aria-label="Rythme des cotisations" className="mt-1.5 grid grid-cols-4 gap-1.5">
        {RAPIDES.map((r) => (
          <button key={r.cle} type="button" role="radio" aria-checked={rapide === r.unite} onClick={() => onChange(rythmeLibre(1, r.unite))}
            className={clsx(bouton, rapide === r.unite ? 'bg-primary-700 text-white' : 'bg-neutral-100 text-neutral-800')}>
            {r.titre}
          </button>
        ))}
        <button type="button" role="radio" aria-checked={!rapide} aria-label="Autre rythme" onClick={ouvrirAutre}
          className={clsx(bouton, !rapide ? 'bg-primary-700 text-white' : 'bg-neutral-100 text-neutral-800')}>
          Autre
        </button>
      </div>

      <Modal isOpen={autreOuvert} onClose={() => setAutreOuvert(false)} title="Autre rythme" size="sm">
        <p className="text-center text-sm text-neutral-500">Une cotisation…</p>
        <p className="mt-1 text-center text-[24px] font-extrabold text-neutral-900" aria-live="polite">{apercu.label}</p>
        <div className="mt-4 rounded-2xl bg-neutral-50 p-2">
          <Stepper value={n} min={1} max={MAX[unite]} onChange={setN} label={unite === 'JOUR' ? (n > 1 ? 'jours' : 'jour') : unite === 'SEMAINE' ? (n > 1 ? 'semaines' : 'semaine') : 'mois'} small />
        </div>
        <div role="radiogroup" aria-label="Unité du rythme" className="mt-3 grid grid-cols-3 gap-2">
          {UNITES.map((u) => (
            <button key={u.value} type="button" role="radio" aria-checked={unite === u.value} onClick={() => changerUnite(u.value)}
              className={clsx(bouton, unite === u.value ? 'bg-primary-700 text-white' : 'bg-neutral-100 text-neutral-800')}>
              {u.label}
            </button>
          ))}
        </div>
        <button type="button" onClick={() => { onChange(apercu); setAutreOuvert(false) }}
          className="mt-5 w-full h-12 rounded-full bg-primary-700 text-white font-bold">
          Valider
        </button>
      </Modal>
    </div>
  )
}
