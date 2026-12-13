/**
 * FR29 — « Enregistrer un retrait » (gestionnaire, épargne) : argent déjà remis au membre (B42, lot 1).
 *
 * 1. Formulaire : Partiel / Tout retirer, montant (tout le solde, non modifiable, pour « Tout retirer »),
 *    moyen de remise (Espèces par défaut), date réelle (aujourd'hui par défaut, passée pour reporter le cahier), motif.
 * 2. Récapitulatif à confirmer : « Remettre 10.000F en espèces à Awa. Il lui restera 34.000F. »
 *
 * FR35 — Avec `demande` : remise d'une demande du membre (B42 lot 2, PUT …/remettre). Nature et montant sont
 * ceux de la demande (un total = tout le solde), pas de motif ; moyen, référence et date comme une saisie.
 *
 * FR39 — Avec `remise` (solde lu avec B57) : seuls les moyens proposés par la tontine, le moyen préféré du membre
 * présélectionné et envoyé seulement s'il est changé (le backend applique le préféré) ; frais et somme versée
 * calculés par le backend (simulation pour un partiel, aperçu du solde pour un total). Le solde baisse du brut.
 */
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { clsx } from 'clsx'
import { toast } from 'sonner'
import { Modal } from '@/components/ui/Modal'
import { useSaisirRetrait, useTraiterDemandeRetrait } from '@/hooks/useRetraits'
import { useOnline } from '@/hooks/useOnline'
import { formatF } from '@/lib/format'
import { aujourdhuiDakar } from '@/lib/periodes'
import {
  MOYENS_REMISE, dateRemisePourEnvoi, erreurRetrait, montantRetrait, moyenRemise, phraseRemise, verifierRetrait,
  type ErreurRetrait,
} from '@/lib/retraits'
import type { NatureRetrait, Retrait, SoldeEpargne } from '@/types/retrait'
import type { MoyenPaiement, RemiseParMoyen } from '@/types/paiement'
import { useSimulationFrais } from '@/hooks/useMoyensPaiement'
import { moyenRemiseEffectif, remiseDe } from '@/lib/moyensPaiement'
import { paymentMethodLabel } from '@/lib/paymentMethods'

interface RetraitModalProps {
  isOpen: boolean
  onClose: () => void
  tontineId: string
  membreId: string
  prenom: string
  solde: number
  /** Premier jour de la tontine : la date de remise ne peut pas le précéder */
  dateDebut?: string | null
  /** FR35 : demande du membre à remettre (sinon : saisie d'un retrait déjà remis) */
  demande?: Retrait
  /** Après une remise réussie */
  onDone?: () => void
  /** FR39 : moyens de réception lus avec le solde (B57) ; absent ou vide = formulaire d'avant */
  remise?: Pick<SoldeEpargne, 'moyenRemise' | 'moyensRemise'> | null
}

/** « 100F de frais Wave · 9.900F versés » / « Sans frais · 44.000F versés » */
function texteFrais(r: RemiseParMoyen): string {
  const frais = r.frais > 0 ? `${formatF(r.frais)} de frais ${paymentMethodLabel(r.moyen)}` : 'Sans frais'
  return `${frais} · ${formatF(r.montantVerse)} versés`
}

/** 44000 → « 44.000 » (format de l'app, sans le F) */
const milliers = (n: number) => formatF(n).slice(0, -1)

const champ = 'w-full h-12 px-4 rounded-2xl bg-neutral-100 text-[16px] outline-none focus:ring-2 focus:ring-primary-600'

export function RetraitModal({ isOpen, onClose, tontineId, membreId, prenom, solde, dateDebut, demande, onDone, remise }: RetraitModalProps) {
  const online = useOnline()
  const { mutate: saisir, isPending: saisieEnCours } = useSaisirRetrait()
  const { mutate: traiter, isPending: remiseEnCours } = useTraiterDemandeRetrait()
  const isPending = saisieEnCours || remiseEnCours
  const [natureChoisie, setNature] = useState<NatureRetrait>('PARTIEL')
  const nature: NatureRetrait = demande?.nature ?? natureChoisie
  const [saisie, setSaisie] = useState('')
  // FR39 : moyens proposés (B57) et moyen préféré du membre ; sans eux, les trois moyens et espèces comme avant
  const parMoyenTotal = remise?.moyensRemise ?? []
  const avecMoyens = parMoyenTotal.length > 0
  const proposes: MoyenPaiement[] = avecMoyens ? parMoyenTotal.map((r) => r.moyen) : MOYENS_REMISE.map((m) => m.value)
  const parDefaut: MoyenPaiement = avecMoyens ? moyenRemiseEffectif(remise?.moyenRemise, proposes) : 'CASH'
  const [methode, setMethode] = useState<MoyenPaiement>(parDefaut)
  const [reference, setReference] = useState('')
  const [jour, setJour] = useState(() => aujourdhuiDakar())
  const [motif, setMotif] = useState('')
  const [etape, setEtape] = useState<'formulaire' | 'recap'>('formulaire')
  const [controle, setControle] = useState<string | null>(null)
  const [erreur, setErreur] = useState<ErreurRetrait | null>(null)

  const montant = montantRetrait(nature, demande ? demande.montant : Number(saisie.replace(/\D/g, '')) || 0, solde)
  const affiche = saisie ? milliers(Number(saisie.replace(/\D/g, ''))) : ''
  const avecReference = moyenRemise(methode).reference
  // Moyen envoyé : toujours avant B57 ; avec B57, seulement s'il diffère du préféré (appliqué par le backend)
  const methodeEnvoyee = !avecMoyens || methode !== parDefaut ? methode : undefined
  // Frais et versé : aperçu du solde pour un total, simulation du backend pour un partiel
  const simulation = useSimulationFrais(montant, { delai: 400, enabled: avecMoyens && nature === 'PARTIEL' && montant > 0 })
  const frais = !avecMoyens || montant <= 0 ? null : nature === 'TOTAL'
    ? remiseDe(parMoyenTotal, methode)
    : simulation.data?.montant === montant ? remiseDe(simulation.data.remise, methode) : null

  const fermer = () => {
    setNature('PARTIEL'); setSaisie(''); setMethode(parDefaut); setReference(''); setJour(aujourdhuiDakar()); setMotif('')
    setEtape('formulaire'); setControle(null); setErreur(null)
    onClose()
  }

  const continuer = () => {
    setErreur(null)
    const probleme = verifierRetrait({ nature, montant, solde, jour, debut: dateDebut })
    setControle(probleme)
    if (!probleme) setEtape('recap')
  }

  const confirmer = () => {
    setErreur(null)
    if (demande) {
      traiter(
        {
          action: 'remettre',
          tontineId,
          retraitId: demande.id,
          request: {
            methodePaiement: methodeEnvoyee,
            referenceTransaction: avecReference && reference.trim() ? reference.trim() : undefined,
            dateRemise: dateRemisePourEnvoi(jour),
          },
        },
        {
          onSuccess: (r) => {
            toast.success(`Retrait de ${formatF(r?.montant ?? montant)} remis`, {
              description: r?.soldeRestant != null ? `Solde de ${prenom} : ${formatF(r.soldeRestant)}` : undefined,
            })
            fermer()
            onDone?.()
          },
          onError: (err) => { setErreur(erreurRetrait(err)); setEtape('formulaire') },
        },
      )
      return
    }
    saisir(
      {
        tontineId,
        request: {
          membreId,
          nature,
          ...(nature === 'PARTIEL' ? { montant } : {}),
          ...(methodeEnvoyee ? { methodePaiement: methodeEnvoyee } : {}),
          referenceTransaction: avecReference && reference.trim() ? reference.trim() : undefined,
          motif: motif.trim() || undefined,
          dateRemise: dateRemisePourEnvoi(jour),
        },
      },
      {
        onSuccess: (r) => {
          toast.success(`Retrait de ${formatF(r.montant)} enregistré`, {
            description: r.soldeRestant != null ? `Solde de ${prenom} : ${formatF(r.soldeRestant)}` : undefined,
          })
          fermer()
        },
        onError: (err) => { setErreur(erreurRetrait(err)); setEtape('formulaire') },
      },
    )
  }

  return (
    <Modal isOpen={isOpen} onClose={fermer} title={etape === 'recap' ? 'Confirmer le retrait' : demande ? 'Remettre le retrait' : 'Enregistrer un retrait'} size="sm">
      {etape === 'formulaire' ? (
        <div className="space-y-4">
          <p className="text-sm text-neutral-600">Solde de {prenom} : <strong className="tabular-nums">{formatF(solde)}</strong></p>

          {!demande && (
          <div role="radiogroup" aria-label="Type de retrait" className="grid grid-cols-2 rounded-full bg-neutral-100 p-1">
            {([['PARTIEL', 'Partiel'], ['TOTAL', 'Tout retirer']] as const).map(([v, label]) => (
              <button
                key={v}
                type="button"
                role="radio"
                aria-checked={nature === v}
                onClick={() => { setNature(v); setControle(null) }}
                className={clsx('h-10 rounded-full text-sm font-semibold', nature === v ? 'bg-white text-neutral-900 shadow-sm' : 'text-neutral-500')}
              >
                {label}
              </button>
            ))}
          </div>
          )}

          <label className="block">
            <span className="text-sm font-semibold text-neutral-700">Montant remis</span>
            <span className="mt-1.5 flex items-center gap-2 rounded-2xl bg-neutral-100 px-4 focus-within:ring-2 focus-within:ring-primary-600">
              <input
                value={nature === 'TOTAL' ? milliers(solde) : demande ? milliers(demande.montant) : affiche}
                onChange={(e) => setSaisie(e.target.value.replace(/\D/g, '').slice(0, 9))}
                readOnly={nature === 'TOTAL' || !!demande}
                inputMode="numeric"
                placeholder="0"
                aria-label="Montant remis en francs CFA"
                className="flex-1 min-w-0 h-14 bg-transparent text-2xl font-extrabold tabular-nums outline-none read-only:text-neutral-500"
              />
              <span className="text-xl font-bold text-neutral-400">F</span>
            </span>
            {nature === 'TOTAL' && <span className="mt-1 block text-xs text-neutral-500">Tout le solde est remis.</span>}
            {demande && nature === 'PARTIEL' && <span className="mt-1 block text-xs text-neutral-500">Montant demandé par {prenom}.</span>}
          </label>

          <fieldset>
            <legend className="text-sm font-semibold text-neutral-700">Moyen de remise</legend>
            <div className="mt-1.5 grid grid-cols-3 gap-2">
              {MOYENS_REMISE.filter((m) => proposes.includes(m.value)).map((m) => (
                <button
                  key={m.value}
                  type="button"
                  aria-pressed={methode === m.value}
                  onClick={() => setMethode(m.value)}
                  className={clsx('h-11 rounded-2xl text-sm font-semibold', methode === m.value ? 'bg-primary-700 text-white' : 'bg-neutral-100 text-neutral-700')}
                >
                  {m.label}
                </button>
              ))}
            </div>
            {frais && <p className="mt-1.5 text-sm text-neutral-600 tabular-nums">{texteFrais(frais)}</p>}
          </fieldset>
          {avecReference && (
            <input value={reference} onChange={(e) => setReference(e.target.value.slice(0, 30))} placeholder="Référence de la transaction" aria-label="Référence de la transaction" className={champ} />
          )}

          <label className="block">
            <span className="text-sm font-semibold text-neutral-700">Date de remise</span>
            <input
              type="date"
              value={jour}
              max={aujourdhuiDakar()}
              min={dateDebut?.slice(0, 10) || undefined}
              onChange={(e) => setJour(e.target.value)}
              aria-label="Date de remise"
              aria-describedby="aide-date-remise"
              className={clsx(champ, 'mt-1.5')}
            />
            <span id="aide-date-remise" className="mt-1 block text-xs text-neutral-500">Aujourd’hui par défaut ; une date passée pour reporter un retrait noté dans le cahier.</span>
          </label>

          {!demande && (
            <input value={motif} onChange={(e) => setMotif(e.target.value.slice(0, 200))} placeholder="Motif (facultatif)" aria-label="Motif (facultatif)" className={champ} />
          )}

          {(controle || erreur) && <p role="alert" className="text-sm font-medium text-red-700">{controle ?? erreur?.texte}</p>}
          {erreur?.aValider && (
            <Link to={`/a-valider?tontine=${tontineId}`} className="flex h-11 items-center justify-center rounded-full bg-neutral-100 text-sm font-semibold text-primary-800">Ouvrir À valider</Link>
          )}
          {erreur?.reglages && (
            <Link to={`/tontine/${tontineId}/reglages`} className="flex h-11 items-center justify-center rounded-full bg-neutral-100 text-sm font-semibold text-primary-800">Voir la règle dans les Réglages</Link>
          )}

          <div className="grid grid-cols-2 gap-3 pt-1">
            <button type="button" onClick={fermer} className="h-12 rounded-full bg-neutral-100 font-semibold">Annuler</button>
            <button type="button" onClick={continuer} disabled={!online || solde <= 0} className="h-12 rounded-full bg-primary-700 text-white font-bold disabled:opacity-50">Continuer</button>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <p className="text-[17px] leading-snug text-neutral-900">{phraseRemise({ prenom, montant, methode, nature, solde })}</p>
          {frais && (
            <p className="rounded-2xl bg-neutral-50 px-3 py-2.5 text-sm text-neutral-700">
              {frais.frais > 0
                ? `${prenom} reçoit ${formatF(frais.montantVerse)} (${formatF(frais.frais)} de frais ${paymentMethodLabel(methode)}).`
                : `${prenom} reçoit ${formatF(frais.montantVerse)}, sans frais.`}
              {` Le solde baisse de ${formatF(montant)}.`}
            </p>
          )}
          {jour !== aujourdhuiDakar() && <p className="text-sm text-neutral-500">Remis le {jour.split('-').reverse().join('/')} (report du cahier).</p>}
          <div className="grid grid-cols-2 gap-3">
            <button type="button" onClick={() => setEtape('formulaire')} disabled={isPending} className="h-12 rounded-full bg-neutral-100 font-semibold">Modifier</button>
            <button
              type="button"
              onClick={confirmer}
              disabled={!online || isPending}
              className={clsx('h-12 rounded-full text-white font-bold disabled:opacity-50', nature === 'TOTAL' ? 'bg-red-600' : 'bg-primary-700')}
            >
              {isPending ? 'Enregistrement…' : 'Confirmer le retrait'}
            </button>
          </div>
        </div>
      )}
    </Modal>
  )
}
