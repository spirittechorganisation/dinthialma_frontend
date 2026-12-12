/**
 * FR35 — Actions du gestionnaire sur une demande de retrait (B42 lot 2), partagées par « À valider »
 * et la fiche du membre (FR29) :
 * - Accepter (DEMANDE seulement, facultatif) ;
 * - Remettre (DEMANDE ou ACCEPTE) : formulaire de retrait FR29, au montant de la demande (un total = tout le solde) ;
 * - Refuser : motif obligatoire, transmis au membre.
 * Échec (RETRAIT_NOT_PENDING : déjà traitée ailleurs) : la liste est relue, le texte vient de la table des codes.
 */
import { useState } from 'react'
import { toast } from 'sonner'
import { Modal } from '@/components/ui/Modal'
import { RetraitModal } from '@/components/epargne/RetraitModal'
import { useSoldeMembre, useTraiterDemandeRetrait } from '@/hooks/useRetraits'
import { messageErreur } from '@/lib/apiError'
import { deMembre } from '@/lib/retraits'
import type { Retrait } from '@/types/retrait'

export function ActionsDemandeRetrait({ retrait: r, dateDebut, online }: { retrait: Retrait; dateDebut?: string | null; online: boolean }) {
  const { mutate: traiter, isPending } = useTraiterDemandeRetrait()
  const [remise, setRemise] = useState(false)
  const [refus, setRefus] = useState(false)
  const [motif, setMotif] = useState('')
  // Le solde du membre n'est lu qu'à l'ouverture de la remise (un total porte sur tout le solde)
  const solde = useSoldeMembre(r.tontineId, r.membreId, remise)
  const prenom = r.firstName || 'ce membre'
  const echec = (err: unknown) => toast.error(messageErreur(err, 'L’action a échoué. Réessayez.'))

  const accepter = () => traiter(
    { action: 'accepter', tontineId: r.tontineId, retraitId: r.id },
    { onSuccess: () => toast.success(`Demande ${deMembre(prenom)} acceptée`), onError: echec },
  )

  const fermerRefus = () => { setRefus(false); setMotif('') }
  const refuser = () => traiter(
    { action: 'refuser', tontineId: r.tontineId, retraitId: r.id, motif: motif.trim() },
    {
      onSuccess: () => { toast.success(`Demande ${deMembre(prenom)} refusée`); fermerRefus() },
      onError: (err) => { echec(err); fermerRefus() },
    },
  )

  const bouton = 'h-10 px-3 rounded-full text-sm font-semibold disabled:opacity-50'
  return (
    <>
      <div className="flex flex-wrap gap-2">
        {r.statut === 'DEMANDE' && (
          <button onClick={accepter} disabled={!online || isPending} className={`${bouton} bg-primary-50 text-primary-800`}>Accepter</button>
        )}
        <button onClick={() => setRemise(true)} disabled={!online || isPending} className={`${bouton} bg-primary-700 text-white`}>Remettre</button>
        <button onClick={() => setRefus(true)} disabled={!online || isPending} className={`${bouton} bg-neutral-100 text-red-700`}>Refuser</button>
      </div>

      {remise && solde.data && (
        <RetraitModal
          isOpen
          onClose={() => setRemise(false)}
          tontineId={r.tontineId}
          membreId={r.membreId}
          prenom={prenom}
          solde={solde.data.solde}
          dateDebut={dateDebut}
          demande={r}
          remise={solde.data}
        />
      )}

      <Modal isOpen={refus} onClose={fermerRefus} title={`Refuser la demande ${deMembre(prenom)} ?`} size="sm">
        <div className="space-y-4">
          <p className="text-neutral-600">{prenom} recevra le motif par notification.</p>
          <input
            value={motif}
            onChange={(e) => setMotif(e.target.value.slice(0, 200))}
            placeholder="Motif (obligatoire)"
            aria-label="Motif du refus"
            className="w-full h-12 px-4 rounded-2xl bg-neutral-100 text-[16px] outline-none focus:ring-2 focus:ring-primary-600"
          />
          <div className="grid grid-cols-2 gap-3">
            <button onClick={fermerRefus} className="h-12 rounded-full bg-neutral-100 font-semibold">Retour</button>
            <button onClick={refuser} disabled={!online || isPending || !motif.trim()} className="h-12 rounded-full bg-red-600 text-white font-bold disabled:opacity-50">
              {isPending ? '…' : 'Refuser la demande'}
            </button>
          </div>
        </div>
      </Modal>
    </>
  )
}
