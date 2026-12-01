/**
 * FR35 — Demande de retrait par le membre (B42 lot 2), sur la fiche de son épargne.
 * - Épargne ouverte, règle LIBRE, membre non soldé, solde > 0 : « Demander un retrait » (partiel ≤ solde ou tout le solde,
 *   motif facultatif), récapitulatif puis POST …/retraits.
 * - Une seule demande en cours (`retraitEnCours` de /me/summary, DEMANDE ou ACCEPTE) : affichée, avec « Retirer ma demande »
 *   (motif facultatif, DELETE …/retraits/{rid}).
 * - Règle INTERDIT : la règle est rappelée. Les erreurs sont lues dans `code` (B02).
 */
import { useState } from 'react'
import { clsx } from 'clsx'
import { toast } from 'sonner'
import { Modal } from '@/components/ui/Modal'
import { useAnnulerRetrait, useDemanderRetrait } from '@/hooks/useRetraits'
import { useOnline } from '@/hooks/useOnline'
import { formatF } from '@/lib/format'
import { jourMois } from '@/lib/periodes'
import { erreurRetrait, montantRetrait, phraseDemande, verifierDemande } from '@/lib/retraits'
import { TontineStatut } from '@/types/common'
import type { CotisantTontineSummary, RetraitEnCours } from '@/types/me'
import type { NatureRetrait } from '@/types/retrait'
import type { Tontine } from '@/types/tontine'

const milliers = (n: number) => formatF(n).slice(0, -1)
const champ = 'w-full h-12 px-4 rounded-2xl bg-neutral-100 text-[16px] outline-none focus:ring-2 focus:ring-primary-600'

export function RetraitMembre({ tontine: t, ligne }: { tontine: Pick<Tontine, 'id' | 'statut' | 'regleRetrait'>; ligne: CotisantTontineSummary }) {
  const online = useOnline()
  const [demandeOuverte, setDemandeOuverte] = useState(false)
  const [aRetirer, setARetirer] = useState<RetraitEnCours | null>(null)
  const epargneOuverte = t.statut === TontineStatut.ACTIVE || t.statut === TontineStatut.SUSPENDUE
  const solde = ligne.solde ?? ligne.totalCotiseValide
  const enCours = ligne.retraitEnCours && (ligne.retraitEnCours.statut === 'DEMANDE' || ligne.retraitEnCours.statut === 'ACCEPTE')
    ? ligne.retraitEnCours
    : null
  if (!epargneOuverte || ligne.soldeLe) return null

  let contenu: JSX.Element | null = null
  if (enCours) {
    const quoi = enCours.nature === 'TOTAL' ? `Tout votre solde (${formatF(enCours.montant)}) demandé` : `${formatF(enCours.montant)} demandés`
    const etat = enCours.statut === 'ACCEPTE' ? 'acceptée, le gestionnaire va vous remettre l’argent' : 'en attente du gestionnaire'
    contenu = (
      <section className="bg-white rounded-3xl shadow-sm p-4" aria-labelledby="demande-retrait-en-cours">
        <h2 id="demande-retrait-en-cours" className="text-[15px] font-bold text-neutral-900">Demande de retrait en cours</h2>
        <p className="mt-1 text-sm text-neutral-600">{quoi} le {jourMois(enCours.demandeLe)} · {etat}</p>
        <button
          onClick={() => setARetirer(enCours)}
          disabled={!online}
          className="mt-3 h-10 px-4 rounded-full bg-neutral-100 text-sm font-semibold text-red-700 disabled:opacity-50"
        >
          Retirer ma demande
        </button>
      </section>
    )
  } else if (t.regleRetrait === 'INTERDIT') {
    contenu = <p className="px-1 text-sm text-neutral-500">Pas de retrait avant la fin dans cette épargne : vous récupérez tout à la répartition finale.</p>
  } else if (t.regleRetrait === 'LIBRE' && solde > 0) {
    contenu = (
      <button
        onClick={() => setDemandeOuverte(true)}
        disabled={!online}
        className="w-full h-12 rounded-full bg-white shadow-sm text-primary-800 font-bold disabled:opacity-50"
      >
        Demander un retrait
      </button>
    )
  }

  return (
    <>
      {contenu}
      {demandeOuverte && <DemandeModal tontineId={t.id} solde={solde} onClose={() => setDemandeOuverte(false)} />}
      {aRetirer && <RetirerModal tontineId={t.id} demande={aRetirer} onClose={() => setARetirer(null)} />}
    </>
  )
}

function DemandeModal({ tontineId, solde, onClose }: { tontineId: string; solde: number; onClose: () => void }) {
  const online = useOnline()
  const { mutate: demander, isPending } = useDemanderRetrait()
  const [nature, setNature] = useState<NatureRetrait>('PARTIEL')
  const [saisie, setSaisie] = useState('')
  const [motif, setMotif] = useState('')
  const [etape, setEtape] = useState<'formulaire' | 'recap'>('formulaire')
  const [erreur, setErreur] = useState<string | null>(null)
  const montant = montantRetrait(nature, Number(saisie) || 0, solde)

  const continuer = () => {
    const probleme = verifierDemande({ nature, montant, solde })
    setErreur(probleme)
    if (!probleme) setEtape('recap')
  }

  const envoyer = () => demander(
    { tontineId, request: { nature, ...(nature === 'PARTIEL' ? { montant } : {}), ...(motif.trim() ? { motif: motif.trim() } : {}) } },
    {
      onSuccess: () => { toast.success('Demande envoyée au gestionnaire'); onClose() },
      onError: (err) => { setErreur(erreurRetrait(err, 'La demande n’a pas pu être envoyée. Réessayez.').texte); setEtape('formulaire') },
    },
  )

  return (
    <Modal isOpen onClose={onClose} title={etape === 'recap' ? 'Confirmer la demande' : 'Demander un retrait'} size="sm">
      {etape === 'formulaire' ? (
        <div className="space-y-4">
          <p className="text-sm text-neutral-600">Votre solde : <strong className="tabular-nums">{formatF(solde)}</strong></p>
          <div role="radiogroup" aria-label="Type de retrait" className="grid grid-cols-2 rounded-full bg-neutral-100 p-1">
            {([['PARTIEL', 'Une partie'], ['TOTAL', 'Tout retirer']] as const).map(([v, label]) => (
              <button
                key={v}
                type="button"
                role="radio"
                aria-checked={nature === v}
                onClick={() => { setNature(v); setErreur(null) }}
                className={clsx('h-10 rounded-full text-sm font-semibold', nature === v ? 'bg-white text-neutral-900 shadow-sm' : 'text-neutral-500')}
              >
                {label}
              </button>
            ))}
          </div>
          <label className="block">
            <span className="text-sm font-semibold text-neutral-700">Montant demandé</span>
            <span className="mt-1.5 flex items-center gap-2 rounded-2xl bg-neutral-100 px-4 focus-within:ring-2 focus-within:ring-primary-600">
              <input
                value={nature === 'TOTAL' ? milliers(solde) : saisie ? milliers(Number(saisie)) : ''}
                onChange={(e) => { setErreur(null); setSaisie(e.target.value.replace(/\D/g, '').slice(0, 9)) }}
                readOnly={nature === 'TOTAL'}
                inputMode="numeric"
                placeholder="0"
                aria-label="Montant demandé en francs CFA"
                className="flex-1 min-w-0 h-14 bg-transparent text-2xl font-extrabold tabular-nums outline-none read-only:text-neutral-500"
              />
              <span className="text-xl font-bold text-neutral-400">F</span>
            </span>
          </label>
          <input value={motif} onChange={(e) => setMotif(e.target.value.slice(0, 200))} placeholder="Motif (facultatif)" aria-label="Motif (facultatif)" className={champ} />
          {erreur && <p role="alert" className="text-sm font-medium text-red-700">{erreur}</p>}
          <div className="grid grid-cols-2 gap-3 pt-1">
            <button type="button" onClick={onClose} className="h-12 rounded-full bg-neutral-100 font-semibold">Annuler</button>
            <button type="button" onClick={continuer} disabled={!online} className="h-12 rounded-full bg-primary-700 text-white font-bold disabled:opacity-50">Continuer</button>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <p className="text-[17px] leading-snug text-neutral-900">{phraseDemande({ nature, montant, solde })}</p>
          <p className="text-sm text-neutral-500">Le gestionnaire vous remettra l’argent ; vous serez prévenu à chaque étape.</p>
          <div className="grid grid-cols-2 gap-3">
            <button type="button" onClick={() => setEtape('formulaire')} disabled={isPending} className="h-12 rounded-full bg-neutral-100 font-semibold">Modifier</button>
            <button type="button" onClick={envoyer} disabled={!online || isPending} className="h-12 rounded-full bg-primary-700 text-white font-bold disabled:opacity-50">
              {isPending ? 'Envoi…' : 'Envoyer la demande'}
            </button>
          </div>
        </div>
      )}
    </Modal>
  )
}

function RetirerModal({ tontineId, demande, onClose }: { tontineId: string; demande: RetraitEnCours; onClose: () => void }) {
  const online = useOnline()
  const { mutate: annuler, isPending } = useAnnulerRetrait()
  const [motif, setMotif] = useState('')
  const [erreur, setErreur] = useState<string | null>(null)

  const retirer = () => annuler(
    { tontineId, retraitId: demande.retraitId, motif: motif.trim() || undefined },
    {
      onSuccess: () => { toast.success('Demande retirée'); onClose() },
      onError: (err) => setErreur(erreurRetrait(err, 'La demande n’a pas pu être retirée. Réessayez.').texte),
    },
  )

  return (
    <Modal isOpen onClose={onClose} title="Retirer votre demande ?" size="sm">
      <div className="space-y-4">
        <p className="text-neutral-600">Votre demande de {demande.nature === 'TOTAL' ? 'retrait de tout votre solde' : `${formatF(demande.montant)}`} sera retirée. Vous pourrez en faire une autre.</p>
        <input value={motif} onChange={(e) => setMotif(e.target.value.slice(0, 200))} placeholder="Motif (facultatif)" aria-label="Motif (facultatif)" className={champ} />
        {erreur && <p role="alert" className="text-sm font-medium text-red-700">{erreur}</p>}
        <div className="grid grid-cols-2 gap-3">
          <button onClick={onClose} className="h-12 rounded-full bg-neutral-100 font-semibold">Retour</button>
          <button onClick={retirer} disabled={!online || isPending} className="h-12 rounded-full bg-red-600 text-white font-bold disabled:opacity-50">
            {isPending ? '…' : 'Retirer la demande'}
          </button>
        </div>
      </div>
    </Modal>
  )
}
