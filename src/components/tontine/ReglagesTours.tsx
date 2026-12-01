/**
 * FR33 — Réglages des tours (B33 lot 3), partagés par la création et les Réglages :
 * - ouverture des tours : A_LA_DATE (chaque tour à sa date) ou A_LA_REMISE (à la remise du précédent) ;
 * - remise automatique à l'échéance (rotative seulement), avec l'option de remise par défaut.
 */
import { clsx } from 'clsx'
import { CheckCircle2, Circle } from 'lucide-react'
import { LIBELLE_REMISE_AUTOMATIQUE, OUVERTURES_TOURS, PRECISION_OUVERTURE_EPARGNE } from '@/lib/tontineLabels'
import type { OuvertureTours } from '@/types/tontine'

export function ChoixOuvertureTours({ value, onChange, isEvent, disabled = false }: {
  value: OuvertureTours
  onChange: (v: OuvertureTours) => void
  isEvent: boolean
  disabled?: boolean
}) {
  return (
    <div>
      <div role="radiogroup" aria-label="Ouverture des tours" className="divide-y divide-neutral-100">
        {OUVERTURES_TOURS.map((o) => {
          const choisi = value === o.value
          return (
            <button
              key={o.value}
              type="button"
              role="radio"
              aria-checked={choisi}
              disabled={disabled}
              onClick={() => !choisi && onChange(o.value)}
              className="w-full flex items-start gap-3 py-3 text-left disabled:opacity-60"
            >
              {choisi
                ? <CheckCircle2 size={22} className="mt-0.5 text-primary-700 flex-shrink-0" />
                : <Circle size={22} className="mt-0.5 text-neutral-300 flex-shrink-0" />}
              <span className="text-[15px] font-semibold text-neutral-900">{o.label}</span>
            </button>
          )
        })}
      </div>
      {isEvent && value === 'A_LA_DATE' && <p className="pt-1 text-sm text-neutral-500">{PRECISION_OUVERTURE_EPARGNE}</p>}
    </div>
  )
}

export function InterrupteurRemiseAuto({ value, onChange, disabled = false, detail }: {
  value: boolean
  onChange: (v: boolean) => void
  disabled?: boolean
  /** Phrase sous l'interrupteur (ex. l'option de remise utilisée) */
  detail?: string
}) {
  return (
    <div className="py-3">
      <div className="flex items-start gap-3">
        <span id="remise-auto" className="flex-1 text-[15px] font-semibold text-neutral-900">{LIBELLE_REMISE_AUTOMATIQUE}</span>
        <button
          type="button"
          role="switch"
          aria-checked={value}
          aria-labelledby="remise-auto"
          onClick={() => onChange(!value)}
          disabled={disabled}
          className={clsx('relative h-8 w-14 flex-shrink-0 rounded-full transition disabled:opacity-50', value ? 'bg-primary-700' : 'bg-neutral-300')}
        >
          <span className={clsx('absolute top-1 h-6 w-6 rounded-full bg-white shadow transition-all', value ? 'left-7' : 'left-1')} />
        </button>
      </div>
      {detail && <p className="mt-1 text-sm text-neutral-500">{detail}</p>}
    </div>
  )
}
