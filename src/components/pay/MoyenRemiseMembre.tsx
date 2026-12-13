/**
 * FR39 — Moyen de réception préféré d'un membre (B57) : « Je reçois mon argent par Wave · Changer ».
 * Le membre le choisit parmi les moyens proposés par la tontine ; le gestionnaire peut le faire à la place
 * d'un membre sans application. Appliqué d'office à ses prochaines remises (jackpot, retrait, répartition).
 * PATCH /v1/tontines/{id}/membres/{membreId}/moyen-remise.
 */
import { useState } from 'react'
import { clsx } from 'clsx'
import { toast } from 'sonner'
import { PaymentLogo } from './PaymentLogo'
import { ChoixMoyenRemiseModal } from './RemiseMoyen'
import { useChoisirMoyenMembre } from '@/hooks/useMoyensPaiement'
import { useOnline } from '@/hooks/useOnline'
import { messageErreur } from '@/lib/apiError'
import { moyenRemiseEffectif } from '@/lib/moyensPaiement'
import { paymentMethodLabel } from '@/lib/paymentMethods'
import type { MoyenPaiement } from '@/types/paiement'

export function MoyenRemiseMembre({ tontineId, membreId, proposes, prefere, pourAutre = false, modifiable = true, className }: {
  tontineId: string
  membreId: string
  proposes: MoyenPaiement[]
  prefere: MoyenPaiement | null | undefined
  /** Gestionnaire pour un membre : « Reçoit son argent par » */
  pourAutre?: boolean
  modifiable?: boolean
  className?: string
}) {
  const online = useOnline()
  const { mutate, isPending } = useChoisirMoyenMembre()
  const [ouvert, setOuvert] = useState(false)
  const actuel = moyenRemiseEffectif(prefere, proposes)
  const peutChanger = modifiable && proposes.length > 1

  const choisir = (moyen: MoyenPaiement) => {
    if (moyen === actuel && prefere) { setOuvert(false); return }
    mutate({ tontineId, membreId, moyen }, {
      onSuccess: () => { setOuvert(false); toast.success(`Réception par ${paymentMethodLabel(moyen)} enregistrée`) },
      onError: (e) => toast.error(messageErreur(e, "L'enregistrement a échoué. Réessayez.")),
    })
  }

  return (
    <section aria-label="Moyen de réception" className={clsx('bg-white rounded-3xl shadow-sm px-4 py-3 flex items-center gap-3', className)}>
      <PaymentLogo value={actuel} size={36} />
      <p className="flex-1 min-w-0 text-[15px] text-neutral-700 leading-snug">
        {pourAutre ? 'Reçoit son argent par' : 'Je reçois mon argent par'} <b className="text-neutral-900">{paymentMethodLabel(actuel)}</b>
      </p>
      {peutChanger && (
        <button type="button" onClick={() => setOuvert(true)} disabled={!online}
          className="h-11 px-4 rounded-full bg-primary-50 text-sm font-semibold text-primary-800 disabled:opacity-50">
          Changer
        </button>
      )}
      {ouvert && (
        <ChoixMoyenRemiseModal titre={pourAutre ? 'Comment reçoit-il son argent ?' : 'Comment recevoir mon argent ?'}
          proposes={proposes} actuel={actuel} enCours={isPending} note="Appliqué aux prochaines remises."
          onChoisir={choisir} onClose={() => setOuvert(false)} />
      )}
    </section>
  )
}
