/**
 * FR38 — Grandes cartes de choix (une question par écran) : zone tactile ≥ 64 px, titre, phrase d'explication,
 * icône et couleur douce facultatives ; choix net (bordure épaisse verte + coche). Groupe de boutons radio.
 */
import type { ReactNode } from 'react'
import { clsx } from 'clsx'
import { Check } from 'lucide-react'

export interface OptionCarte<T extends string> {
  value: T
  titre: string
  detail?: string
  icone?: ReactNode
  /** Classes de couleur douce de la carte (ex. « bg-emerald-50 ») */
  fond?: string
  /** Classes de la pastille d'icône (ex. « bg-emerald-100 text-emerald-800 ») */
  tonIcone?: string
  /** Titre court des tuiles compactes (le nom accessible reste le titre complet) */
  titreCourt?: string
}

export function CartesChoix<T extends string>({ label, options, value, onChange, colonnes = 1, compact = false, plein = false }: {
  label: string
  options: OptionCarte<T>[]
  value: T | null
  onChange: (v: T) => void
  colonnes?: 1 | 2
  /** Une rangée de tuiles basses (icône + titre court), ex. commission choisie avec son pavé dessous */
  compact?: boolean
  /** Les cartes remplissent la hauteur du parent (contenu centré, icône et titre plus grands) */
  plein?: boolean
}) {
  if (compact) {
    return (
      <div role="radiogroup" aria-label={label} className="grid gap-2" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
        {options.map((o) => {
          const choisi = value === o.value
          return (
            <button
              key={o.value}
              type="button"
              role="radio"
              aria-checked={choisi}
              aria-label={o.titre}
              onClick={() => onChange(o.value)}
              className={clsx(
                'min-h-[64px] rounded-2xl px-1 py-2 flex flex-col items-center justify-center gap-1 shadow-sm transition',
                o.fond ?? 'bg-white',
                choisi ? 'border-[3px] border-primary-700' : 'border-[3px] border-transparent',
              )}
            >
              {o.icone && <span className={clsx('w-7 h-7 rounded-full flex items-center justify-center [&>svg]:w-4 [&>svg]:h-4', o.tonIcone)} aria-hidden>{o.icone}</span>}
              <span className="text-[13px] font-semibold text-neutral-900 leading-tight text-center">{o.titreCourt ?? o.titre}</span>
            </button>
          )
        })}
      </div>
    )
  }
  return (
    <div role="radiogroup" aria-label={label} className={clsx('grid gap-3', colonnes === 2 ? 'grid-cols-2' : 'grid-cols-1', plein && 'h-full auto-rows-fr')}>
      {options.map((o) => {
        const choisi = value === o.value
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={choisi}
            aria-label={o.titre}
            onClick={() => onChange(o.value)}
            className={clsx(
              'relative min-h-[64px] rounded-[20px] p-3.5 text-left shadow-sm transition active:scale-[0.99]',
              plein && 'h-full flex flex-col items-center justify-center text-center',
              o.fond ?? 'bg-white',
              choisi ? 'border-[3px] border-primary-700' : 'border-[3px] border-transparent',
            )}
          >
            {choisi && (
              <span className="absolute top-2 right-2 w-6 h-6 rounded-full bg-primary-700 text-white flex items-center justify-center" aria-hidden>
                <Check size={15} strokeWidth={3} />
              </span>
            )}
            {o.icone && (
              <span className={clsx('mb-2 rounded-full flex items-center justify-center', plein ? 'w-14 h-14 [&>svg]:w-7 [&>svg]:h-7' : 'w-11 h-11', o.tonIcone ?? 'bg-neutral-100 text-neutral-700')} aria-hidden>
                {o.icone}
              </span>
            )}
            <span className={clsx('block font-bold text-neutral-900 leading-snug', plein ? 'text-[18px]' : 'text-[16px]', choisi && !plein && 'pr-6')}>{o.titre}</span>
            {o.detail && <span className="mt-0.5 block text-sm text-neutral-600 leading-snug">{o.detail}</span>}
          </button>
        )
      })}
    </div>
  )
}
