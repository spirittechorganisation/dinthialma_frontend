/**
 * FR39 — Grandes cartes à cocher des moyens de paiement (Espèces, Wave, Orange Money) : logo, nom, exemple
 * chiffré par le backend ; sous la carte cochée, un complément facultatif (ex. le numéro du gestionnaire).
 * Même allure que les cartes de l'assistant (FR38) : zone tactile ≥ 64 px, bordure verte et coche.
 * PI-SPI, pas encore ouvert, est montré en dernier dans ses couleurs officielles, sans coche ni clic.
 */
import type { ReactNode } from 'react'
import { clsx } from 'clsx'
import { Check } from 'lucide-react'
import { PaymentLogo } from './PaymentLogo'
import { paymentMethodLabel } from '@/lib/paymentMethods'
import { MOYENS, type MoyenPaiement } from '@/types/paiement'

/** Hauteur unique de toutes les cartes (PI-SPI comprise) : nom + 2 lignes de détail au plus */
const HAUTEUR = { normale: 'h-[76px] px-3', compacte: 'h-[72px] px-3' }

export function CartesMoyens({ label, value, onChange, details, complements, compact = false }: {
  label: string
  value: MoyenPaiement[]
  onChange: (v: MoyenPaiement[]) => void
  /** Phrase sous le nom de chaque moyen */
  details?: Partial<Record<MoyenPaiement, ReactNode>>
  /** Affiché sous la carte quand le moyen est coché (ex. bouton du numéro) */
  complements?: Partial<Record<MoyenPaiement, ReactNode>>
  /** Cartes plus basses (complément présent) */
  compact?: boolean
}) {
  const basculer = (m: MoyenPaiement) =>
    onChange(value.includes(m) ? value.filter((x) => x !== m) : MOYENS.filter((x) => x === m || value.includes(x)))
  return (
    <div role="group" aria-label={label} className="grid gap-2.5">
      {MOYENS.map((m) => {
        const coche = value.includes(m)
        const complement = coche ? complements?.[m] : null
        return (
          <div
            key={m}
            className={clsx(
              'rounded-[20px] bg-white shadow-sm transition',
              coche ? 'border-[3px] border-primary-700' : 'border-[3px] border-transparent',
            )}
          >
            <button
              type="button"
              role="checkbox"
              aria-checked={coche}
              aria-label={paymentMethodLabel(m)}
              onClick={() => basculer(m)}
              className={clsx('relative w-full flex items-center gap-3 text-left active:scale-[0.99] transition', compact ? HAUTEUR.compacte : HAUTEUR.normale)}
            >
              <PaymentLogo value={m} size={compact ? 36 : 40} className={clsx(!coche && 'grayscale opacity-60')} />
              <span className="min-w-0 flex-1 pr-7">
                <span className="block text-[16px] font-bold text-neutral-900 leading-tight">{paymentMethodLabel(m)}</span>
                {details?.[m] && <span className="mt-0.5 block text-[13px] text-neutral-600 leading-snug line-clamp-2">{details[m]}</span>}
              </span>
              <span
                aria-hidden
                className={clsx(
                  'absolute top-1/2 -translate-y-1/2 right-3 w-6 h-6 rounded-md flex items-center justify-center',
                  coche ? 'bg-primary-700 text-white' : 'border-2 border-neutral-300 bg-white',
                )}
              >
                {coche && <Check size={15} strokeWidth={3} />}
              </span>
            </button>
            {complement && <div className="px-3 pb-2 -mt-1">{complement}</div>}
          </div>
        )
      })}
      {/* PI-SPI : annoncé, pas encore utilisable (non cliquable, hors des moyens envoyés) */}
      <div
        aria-disabled="true"
        className={clsx(
          'rounded-[20px] bg-white shadow-sm border-[3px] border-transparent flex items-center gap-3 cursor-default select-none',
          compact ? HAUTEUR.compacte : HAUTEUR.normale,
        )}
      >
        <PaymentLogo value="PI_SPI" size={compact ? 36 : 40} />
        <span className="min-w-0 flex-1">
          <span className="block text-[16px] font-bold text-neutral-900 leading-tight">{paymentMethodLabel('PI_SPI')}</span>
          <span className="mt-0.5 block text-[13px] text-neutral-500 leading-snug">Bientôt disponible</span>
        </span>
      </div>
    </div>
  )
}
