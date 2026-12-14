/**
 * FR39 — Saisie d'un numéro de réception Wave ou Orange Money (8 à 15 chiffres, B57).
 */
import { useId, useState } from 'react'
import { Modal } from '@/components/ui/Modal'
import { numeroValide, normaliserNumero } from '@/lib/moyensPaiement'

export function NumeroModal({ titre, valeur, onValider, onClose, enCours = false, note }: {
  /** « Numéro Wave » : titre de la fenêtre et nom du champ */
  titre: string
  valeur: string
  onValider: (numero: string) => void
  onClose: () => void
  enCours?: boolean
  /** Phrase sous le champ (ex. « Les membres actifs seront prévenus. ») */
  note?: string
}) {
  const [saisie, setSaisie] = useState(valeur)
  const [erreur, setErreur] = useState<string | null>(null)
  // FR41 : erreur et note reliées au champ (lues par TalkBack / VoiceOver après le nom du champ)
  const id = useId()
  const description = [erreur && `${id}-erreur`, note && `${id}-note`].filter(Boolean).join(' ') || undefined
  const valider = () => {
    if (!numeroValide(saisie)) { setErreur('Le numéro doit avoir 8 à 15 chiffres.'); return }
    onValider(normaliserNumero(saisie))
  }
  return (
    <Modal isOpen onClose={onClose} title={titre} size="sm">
      <label className="block">
        <span className="text-sm font-semibold text-neutral-700">{titre}</span>
        <input
          value={saisie}
          onChange={(e) => { setSaisie(e.target.value.replace(/[^\d+ ]/g, '').slice(0, 20)); setErreur(null) }}
          inputMode="tel"
          autoComplete="tel"
          aria-invalid={!!erreur}
          aria-describedby={description}
          className="mt-1 w-full h-14 px-4 rounded-2xl bg-neutral-100 text-[20px] font-semibold tabular-nums outline-none focus:ring-2 focus:ring-primary-600"
        />
      </label>
      {erreur && <p id={`${id}-erreur`} role="alert" className="mt-2 text-sm font-medium text-red-700">{erreur}</p>}
      {note && <p id={`${id}-note`} className="mt-2 text-sm text-neutral-600">{note}</p>}
      <div className="mt-5 grid grid-cols-2 gap-3">
        <button type="button" onClick={onClose} className="h-12 rounded-full bg-neutral-100 font-semibold">Annuler</button>
        <button type="button" onClick={valider} disabled={enCours} className="h-12 rounded-full bg-primary-700 text-white font-bold disabled:opacity-50">
          {enCours ? 'Envoi…' : 'Valider'}
        </button>
      </div>
    </Modal>
  )
}
