/**
 * FR45 — Saisie groupée dans Encaisser (B49) : cocher plusieurs membres (montant prérempli, modifiable),
 * puis « Enregistrer N paiements » en un envoi. Chaque ligne est enregistrée à part côté serveur :
 * les réussies passent en « Déjà payé », les refusées restent cochées avec leur message, à corriger et renvoyer.
 *
 * Partagé par la vue mobile (EncaisserPage) et la vue web (EncaisserDesktop).
 */
import { useId, useState } from 'react'
import type { Lot } from '@/hooks/useLot'
import { Link } from 'react-router-dom'
import { clsx } from 'clsx'
import { AlertTriangle, CheckCircle2, Pencil } from 'lucide-react'
import { Modal } from '@/components/ui/Modal'
import { InitialsAvatar } from '@/components/ui/Section'
import { AmountPad, BigAmount } from '@/components/pay/AmountPad'
import { PaymentMethodTiles } from '@/components/pay/PaymentMethodTiles'
import { useMethodeEncaissement } from '@/hooks/useMoyensPaiement'
import { useOnline } from '@/hooks/useOnline'
import { formatF } from '@/lib/format'
import { nbPaiements } from '@/lib/encaissement'
import { AccountStatus } from '@/types/common'
import type { CycleRecapLigne } from '@/types/cotisation'

const nomDe = (l: Pick<CycleRecapLigne, 'firstName' | 'lastName'>) => `${l.firstName} ${l.lastName}`.trim()

// ─── Ligne cochable ──────────────────────────────────────────────────────────

export function LigneLot({ tontineId, ligne, lot, compact = false, index, active = false }: {
  tontineId: string
  ligne: CycleRecapLigne
  lot: Lot
  /** Desktop : ligne plus basse, arrondie */
  compact?: boolean
  /** Desktop : rang pour la navigation au clavier, ligne active */
  index?: number
  active?: boolean
}) {
  const id = useId()
  const nom = nomDe(ligne)
  const coche = lot.estCoche(ligne.membreId)
  const montant = lot.montants[ligne.membreId] ?? 0
  const echec = lot.echecs[ligne.membreId]
  const details = [ligne.ordreJackpot ? `N° ${ligne.ordreJackpot}` : null, ligne.accountStatus === AccountStatus.PRE_ENROLLED ? 'Sans compte' : null].filter(Boolean).join(' · ')

  return (
    <li data-index={index} className={clsx('px-4', compact ? 'py-1.5 rounded-2xl' : 'py-2', coche && 'bg-primary-50/60', active && 'ring-1 ring-neutral-300')}>
      <div className="flex items-center gap-3">
        <input
          id={id}
          type="checkbox"
          checked={coche}
          onChange={() => lot.basculer(ligne.membreId)}
          aria-describedby={echec ? `${id}-erreur` : undefined}
          aria-invalid={echec ? true : undefined}
          className="w-6 h-6 shrink-0 accent-primary-700"
        />
        <label htmlFor={id} className={clsx('min-w-0 flex-1 flex items-center gap-3 cursor-pointer', compact ? 'min-h-[48px]' : 'min-h-[52px]')}>
          <InitialsAvatar name={nom || '?'} size={compact ? 36 : 40} />
          <span className="min-w-0">
            <span className="block font-semibold text-neutral-900 truncate">{nom}</span>
            {details && <span className="block text-sm text-neutral-500 truncate">{details}</span>}
          </span>
        </label>
        {coche && (
          <button
            type="button"
            onClick={() => lot.setEdition(ligne.membreId)}
            aria-label={`Modifier le montant de ${nom} (${montant > 0 ? formatF(montant) : 'à saisir'})`}
            className="h-11 px-3 rounded-full bg-white shadow-sm text-sm font-semibold tabular-nums text-neutral-900 inline-flex items-center gap-1.5"
          >
            {montant > 0 ? formatF(montant) : 'Montant ?'} <Pencil size={14} className="text-neutral-400" />
          </button>
        )}
      </div>
      {echec && (
        <p id={`${id}-erreur`} className="mt-1 ml-9 text-sm text-red-700">
          {echec.texte}
          {echec.code === 'MEMBRE_INACTIF' && (
            <> <Link to={`/tontine/${tontineId}/membres/${ligne.membreId}`} className="font-semibold text-primary-800 underline">Réactiver</Link></>
          )}
        </p>
      )}
    </li>
  )
}

// ─── Feuille « Montant » ─────────────────────────────────────────────────────

export function FeuilleMontant({ lot, lignes, montantMinimum = null }: { lot: Lot; lignes: CycleRecapLigne[]; montantMinimum?: number | null }) {
  const ligne = lot.edition ? lignes.find((l) => l.membreId === lot.edition) : undefined
  return (
    <Modal isOpen={!!ligne} onClose={() => lot.setEdition(null)} title={ligne ? `Montant · ${nomDe(ligne)}` : 'Montant'} size="sm">
      {ligne && (
        <ContenuMontant
          key={ligne.membreId}
          initial={lot.montants[ligne.membreId] ?? 0}
          montantMinimum={montantMinimum}
          onAnnuler={() => lot.setEdition(null)}
          onValider={(v) => { lot.changerMontant(ligne.membreId, v); lot.setEdition(null) }}
        />
      )}
    </Modal>
  )
}

function ContenuMontant({ initial, montantMinimum, onAnnuler, onValider }: {
  initial: number
  montantMinimum: number | null
  onAnnuler: () => void
  onValider: (v: number) => void
}) {
  const [montant, setMontant] = useState(initial)
  const [remplacer, setRemplacer] = useState(initial > 0)
  const [erreur, setErreur] = useState<string | null>(null)
  const valider = () => {
    if (montant <= 0) { setErreur('Saisissez un montant.'); return }
    if (montantMinimum && montant < montantMinimum) { setErreur(`Montant minimum : ${formatF(montantMinimum)}.`); return }
    onValider(montant)
  }
  return (
    <>
      <BigAmount value={montant} compact />
      {montantMinimum ? <p className="mt-1 text-center text-sm text-neutral-500">Montant libre · minimum {formatF(montantMinimum)}</p> : null}
      <div className="mt-3"><AmountPad value={montant} remplacer={remplacer} compact onChange={(v) => { setMontant(v); setRemplacer(false); setErreur(null) }} /></div>
      {erreur && <p role="alert" className="mt-2 text-sm font-medium text-red-700">{erreur}</p>}
      <div className="mt-4 grid grid-cols-2 gap-3">
        <button type="button" onClick={onAnnuler} className="h-12 rounded-full bg-neutral-100 font-semibold">Annuler</button>
        <button type="button" onClick={valider} className="h-12 rounded-full bg-primary-700 text-white font-bold">Valider</button>
      </div>
    </>
  )
}

// ─── Confirmation : total, moyen commun, envoi ───────────────────────────────

/** Contenu de la confirmation (feuille sur mobile, panneau de droite sur desktop) */
export function ConfirmationLot({ tontineId, lot, periode, onAnnuler, onEnvoye, compact = false }: {
  tontineId: string
  lot: Lot
  /** « Jour du 23/12 · retard » */
  periode: string
  onAnnuler?: () => void
  /** Réponse reçue (lot traité ou refusé en entier) */
  onEnvoye?: () => void
  compact?: boolean
}) {
  const online = useOnline()
  // FR39 : moyens acceptés par la tontine ; dernier moyen utilisé sur cet appareil s'il est accepté
  const { acceptes, methode, setMethode } = useMethodeEncaissement(tontineId)
  const n = lot.ids.length
  return (
    <div className="space-y-4">
      <p className="text-sm text-neutral-600">{periode} · total <strong className="text-neutral-900 tabular-nums">{formatF(lot.total)}</strong></p>
      <PaymentMethodTiles value={methode} onChange={setMethode} acceptes={acceptes} compact={compact} />
      <p className="text-sm text-neutral-500">
        Les paiements seront validés et {n > 1 ? `les ${n} membres prévenus` : 'le membre prévenu'}.
      </p>
      <div className={clsx('grid gap-3', onAnnuler ? 'grid-cols-2' : 'grid-cols-1')}>
        {onAnnuler && <button type="button" onClick={onAnnuler} className="h-12 rounded-full bg-neutral-100 font-semibold">Annuler</button>}
        <button
          type="button"
          onClick={() => lot.envoyer(methode, onEnvoye)}
          disabled={!online || lot.isPending || n === 0}
          className="h-12 rounded-full bg-primary-700 text-white font-bold disabled:opacity-50"
        >
          {lot.isPending ? 'Enregistrement…' : !online ? 'Connexion requise' : onAnnuler ? 'Confirmer' : `${lot.renvoi ? 'Renvoyer' : 'Enregistrer'} ${nbPaiements(n)}`}
        </button>
      </div>
    </div>
  )
}

/** Feuille de confirmation (mobile) */
export function FeuilleConfirmation({ tontineId, lot, periode, ouverte, onFermer }: {
  tontineId: string
  lot: Lot
  periode: string
  ouverte: boolean
  onFermer: () => void
}) {
  return (
    <Modal isOpen={ouverte} onClose={onFermer} title={`${lot.renvoi ? 'Renvoyer' : 'Enregistrer'} ${nbPaiements(lot.ids.length)}`} size="sm">
      <ConfirmationLot tontineId={tontineId} lot={lot} periode={periode} onAnnuler={onFermer} onEnvoye={onFermer} />
    </Modal>
  )
}

// ─── Résultat ────────────────────────────────────────────────────────────────

/** Bilan du dernier envoi, annoncé aux lecteurs d'écran ; erreur du lot entier en alerte */
export function BilanEnvoi({ lot }: { lot: Lot }) {
  const b = lot.bilan
  return (
    <>
      <div role="status">
        {b && (
          <div className="rounded-2xl bg-white shadow-sm p-4 space-y-1 text-sm">
            {b.enregistrees > 0 && (
              <p className="flex items-center gap-2 font-semibold text-primary-800">
                <CheckCircle2 size={18} aria-hidden /> {nbPaiements(b.enregistrees)} enregistré{b.enregistrees > 1 ? 's' : ''} · {formatF(b.montant)}
              </p>
            )}
            {b.echecs > 0 && (
              <p className="flex items-center gap-2 font-semibold text-red-700">
                <AlertTriangle size={18} aria-hidden /> {b.echecs > 1 ? `${b.echecs} n’ont pas pu être enregistrés` : '1 n’a pas pu être enregistré'}
              </p>
            )}
          </div>
        )}
      </div>
      {lot.erreur && <p role="alert" className="px-1 text-sm font-medium text-red-700">{lot.erreur}</p>}
    </>
  )
}
