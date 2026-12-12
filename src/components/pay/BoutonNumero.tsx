/**
 * FR39 — Numéro de réception du gestionnaire sous une carte cochée (Wave, Orange Money), modifiable.
 */
import { formatPhoneLocal } from '@/lib/phone'
import { paymentMethodLabel } from '@/lib/paymentMethods'
import type { MoyenPaiement } from '@/types/paiement'

export function BoutonNumero({ moyen, numero, onClick }: { moyen: MoyenPaiement; numero: string; onClick: () => void }) {
  const affiche = formatPhoneLocal(numero) || 'Numéro de votre compte'
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`Numéro ${paymentMethodLabel(moyen)} : ${affiche}`}
      className="w-full h-10 px-3 rounded-xl bg-neutral-100 flex items-center justify-between gap-2 text-sm"
    >
      <span className="text-neutral-600">Sur le <b className="text-neutral-900 tabular-nums">{affiche}</b></span>
      <span className="font-semibold text-primary-800">Modifier</span>
    </button>
  )
}
