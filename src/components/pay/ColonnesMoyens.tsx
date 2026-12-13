/**
 * FR39 — Moyens d'une tontine en deux colonnes : « Pour cotiser » et « Pour recevoir », chaque moyen sur sa ligne
 * (logo + nom). Utilisé par le récapitulatif de création et par les Réglages.
 */
import { clsx } from 'clsx'
import { PaymentLogo } from './PaymentLogo'
import { paymentMethodLabel } from '@/lib/paymentMethods'

export function ColonnesMoyens({ cotiser, recevoir, className }: {
  cotiser: readonly string[]
  recevoir: readonly string[]
  className?: string
}) {
  return (
    <div className={clsx('grid grid-cols-2 gap-3', className)}>
      <Colonne titre="Pour cotiser" moyens={cotiser} />
      <Colonne titre="Pour recevoir" moyens={recevoir} />
    </div>
  )
}

function Colonne({ titre, moyens }: { titre: string; moyens: readonly string[] }) {
  return (
    <div className="min-w-0">
      <p className="mb-1.5 text-xs font-medium text-neutral-500">{titre}</p>
      <ul aria-label={titre} className="space-y-1.5">
        {moyens.map((m) => (
          <li key={m} className="h-9 rounded-xl bg-neutral-50 px-2 flex items-center gap-2 min-w-0">
            <PaymentLogo value={m} size={20} />
            <span className="text-[13px] font-semibold text-neutral-900 truncate">{paymentMethodLabel(m)}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
