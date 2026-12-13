/**
 * FR39 — Remise d'argent par moyen (B57) : fenêtre de choix du moyen de réception, détail « moyen · frais · versé »
 * d'une remise faite, et aperçu par moyen avant une remise (brut, frais, versé).
 * Tous les montants viennent du backend : aucun taux ici.
 */
import { clsx } from 'clsx'
import { CheckCircle2, Circle } from 'lucide-react'
import { Modal } from '@/components/ui/Modal'
import { PaymentLogo } from './PaymentLogo'
import { formatF } from '@/lib/format'
import { paymentMethodLabel } from '@/lib/paymentMethods'
import type { MoyenPaiement, RemiseParMoyen } from '@/types/paiement'

const DETAIL: Record<MoyenPaiement, string> = {
  CASH: 'Remis en main propre, sans frais',
  WAVE: 'Les frais Wave sont retenus sur la somme',
  ORANGE_MONEY: 'Reçu sans frais ; le retrait en espèces est à la charge du membre',
}

export function ChoixMoyenRemiseModal({ titre, proposes, actuel, enCours = false, note, onChoisir, onClose }: {
  titre: string
  proposes: MoyenPaiement[]
  actuel: MoyenPaiement | null | undefined
  enCours?: boolean
  note?: string
  onChoisir: (moyen: MoyenPaiement) => void
  onClose: () => void
}) {
  return (
    <Modal isOpen onClose={onClose} title={titre} size="sm">
      <div role="radiogroup" aria-label="Moyen de réception" className="space-y-2">
        {proposes.map((m) => {
          const choisi = m === actuel
          return (
            <button key={m} type="button" role="radio" aria-checked={choisi} aria-label={paymentMethodLabel(m)} disabled={enCours}
              onClick={() => onChoisir(m)}
              className={clsx('w-full min-h-[64px] rounded-2xl border-[3px] px-3 py-2 flex items-center gap-3 text-left disabled:opacity-60',
                choisi ? 'border-primary-700 bg-primary-50' : 'border-neutral-100 bg-white')}>
              <PaymentLogo value={m} size={36} />
              <span className="flex-1 min-w-0">
                <span className="block font-bold text-neutral-900">{paymentMethodLabel(m)}</span>
                <span className="block text-sm text-neutral-600">{DETAIL[m]}</span>
              </span>
              {choisi ? <CheckCircle2 size={22} className="text-primary-700" /> : <Circle size={22} className="text-neutral-300" />}
            </button>
          )
        })}
      </div>
      {note && <p className="mt-3 text-sm text-neutral-500">{note}</p>}
    </Modal>
  )
}

/** Aperçu avant une remise : ce que reçoit le membre selon le moyen */
export function ApercuMoyens({ lignes, titre = 'Selon le moyen de réception' }: { lignes: RemiseParMoyen[]; titre?: string }) {
  if (!lignes.length) return null
  return (
    <section aria-label={titre} className="rounded-2xl bg-neutral-50 px-4 py-3">
      <p className="text-sm font-semibold text-neutral-700">{titre}</p>
      <ul className="mt-2 space-y-2">
        {lignes.map((r) => (
          <li key={r.moyen} aria-label={paymentMethodLabel(r.moyen)} className="flex items-center gap-3">
            <PaymentLogo value={r.moyen} size={28} />
            <span className="flex-1 min-w-0">
              <span className="block text-[15px] font-medium text-neutral-900">{paymentMethodLabel(r.moyen)}</span>
              <span className="block text-xs text-neutral-500">
                {r.frais > 0
                  ? `${formatF(r.frais)} de frais retenus`
                  : r.fraisRetraitMembre > 0
                    ? `Retrait de ${formatF(r.fraisRetraitMembre)} à sa charge`
                    : 'Sans frais'}
              </span>
            </span>
            <span className="font-bold tabular-nums text-neutral-900">{formatF(r.montantVerse)}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}
